import { HttpError, json, body, text } from './http.js';

const statuses = ['todo', 'in_progress', 'done'];
const priorities = ['low', 'medium', 'high'];
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const route = new RegExp(`^/api/(tasks|projects)(?:/(${UUID}))?$`);

function choice(value, values) {
  if (!values.includes(value)) throw new HttpError(400, 'Invalid value');
  return value;
}

function date(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime())
    || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, 'Invalid date');
  }
  return value;
}

async function values(db, table, data, owner) {
  const description = text(data.description ?? '', 2000, false);
  if (table === 'projects') return [text(data.name, 100), description];
  const project = data.projectId ?? null;
  if (project !== null) {
    if (typeof project !== 'string') throw new HttpError(400, 'Invalid project');
    const row = await db.prepare(`SELECT id FROM projects
      WHERE id = ? AND owner_id = ?`).bind(project, owner).first();
    if (!row) throw new HttpError(404, 'Project not found');
  }
  return [text(data.title, 150), description,
    choice(data.status ?? 'todo', statuses),
    choice(data.priority ?? 'medium', priorities), project, date(data.dueDate)];
}

// owner — це user.id із перевіреної сесії. Поле owner_id з JSON клієнта не читається.
export async function resourceRoute(request, db, path, owner) {
  const match = path.match(route);
  if (!match) throw new HttpError(404, 'Not found');
  const [, table, id = null] = match;
  const method = request.method;
  const fields = table === 'projects' ? ['name', 'description'] :
    ['title', 'description', 'status', 'priority', 'projectId', 'dueDate'];

  if (method === 'GET' && id === null) {
    const { results } = await db.prepare(`SELECT * FROM ${table}
      WHERE owner_id = ? ORDER BY createdAt DESC, id DESC`).bind(owner).all();
    return json(results);
  }
  if (method === 'GET' && id !== null) {
    const row = await db.prepare(`SELECT * FROM ${table}
      WHERE id = ? AND owner_id = ?`).bind(id, owner).first();
    if (!row) throw new HttpError(404, 'Not found');
    return json(row);
  }
  if (method === 'POST' && id === null) {
    const v = await values(db, table, await body(request), owner);
    const time = new Date().toISOString();
    const columns = ['id', ...fields, 'createdAt', 'updatedAt', 'owner_id'];
    const row = await db.prepare(`INSERT INTO ${table}
      (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
      RETURNING *`)
      .bind(crypto.randomUUID(), ...v, time, time, owner).first();
    return json(row, 201);
  }
  if (method === 'PUT' && id !== null) {
    const v = await values(db, table, await body(request), owner);
    const assignments = fields.map((f) => `${f} = ?`).join(', ');
    const row = await db.prepare(`UPDATE ${table}
      SET ${assignments}, updatedAt = ?
      WHERE id = ? AND owner_id = ? RETURNING *`)
      .bind(...v, new Date().toISOString(), id, owner).first();
    if (!row) throw new HttpError(404, 'Not found');
    return json(row);
  }
  if (method === 'DELETE' && id !== null) {
    if (table === 'projects') {
      const task = await db.prepare(`SELECT id FROM tasks
        WHERE projectId = ? AND owner_id = ? LIMIT 1`)
        .bind(id, owner).first();
      if (task) throw new HttpError(409, 'Project is not empty');
    }
    const result = await db.prepare(`DELETE FROM ${table}
      WHERE id = ? AND owner_id = ?`).bind(id, owner).run();
    if (!result.meta.changes) throw new HttpError(404, 'Not found');
    return json({ ok: true });
  }
  throw new HttpError(405, 'Method not allowed');
}

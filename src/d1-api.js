const origins = new Set([
  'http://localhost:5173', 'http://127.0.0.1:5173',
]);

const statuses = ['todo', 'in_progress', 'done'];
const priorities = ['low', 'medium', 'high'];
const resources = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId', 'dueDate'],
};

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function textField(value, name, max, required = false) {
  if (typeof value !== 'string') {
    throw new ApiError(400, `${name}: expected string`);
  }
  const s = value.trim();
  if ((required && !s) || s.length > max) {
    throw new ApiError(400, `${name}: invalid length`);
  }
  return s;
}

// Додаткове завдання 3: лише реальна календарна дата або порожнє значення.
function dateField(value, name) {
  if (value === null || value === undefined || value === '') return null;
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, `${name}: expected YYYY-MM-DD`);
  }
  return value;
}

async function readBody(request) {
  if (!request.headers.get('Content-Type')?.includes('application/json')) {
    throw new ApiError(415, 'Expected application/json');
  }
  let body;
  try { body = await request.json(); }
  catch { throw new ApiError(400, 'Invalid JSON'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Expected JSON object');
  }
  return body;
}

async function validate(db, resource, input) {
  const description = textField(input.description ?? '', 'description', 2000);
  if (resource === 'projects') {
    return { name: textField(input.name, 'name', 100, true), description };
  }
  const title = textField(input.title, 'title', 150, true);
  const status = input.status ?? 'todo';
  const priority = input.priority ?? 'medium';
  if (!statuses.includes(status)) throw new ApiError(400, 'Invalid status');
  if (!priorities.includes(priority)) throw new ApiError(400, 'Invalid priority');
  const dueDate = dateField(input.dueDate, 'dueDate');
  const projectId = input.projectId ?? null;
  if (projectId !== null) {
    if (typeof projectId !== 'string' || !projectId) {
      throw new ApiError(400, 'Invalid projectId');
    }
    const project = await db.prepare('SELECT id FROM projects WHERE id = ?')
      .bind(projectId).first();
    if (!project) throw new ApiError(400, 'Project not found');
  }
  return { title, description, status, priority, projectId, dueDate };
}

function pageNumber(params, name, min, max, fallback) {
  const raw = params.get(name);
  if (raw === null) return fallback;
  const value = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!(value >= min && value <= max)) {
    throw new ApiError(400, `${name}: expected integer ${min}..${max}`);
  }
  return value;
}

// Додаткові завдання 1, 2, 5: ?status=, ?q=, ?limit=, ?offset=
function listFilter(resource, params) {
  const where = [];
  const values = [];
  if (resource === 'tasks') {
    const status = params.get('status');
    if (status !== null) {
      if (!statuses.includes(status)) throw new ApiError(400, 'Invalid status');
      where.push('status = ?');
      values.push(status);
    }
    const search = (params.get('q') ?? '').trim();
    if (search) {
      // Символи % і _ у пошуковому рядку шукаються буквально.
      where.push("title LIKE ? ESCAPE '\\'");
      values.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    }
  }
  const limit = pageNumber(params, 'limit', 1, 100, 100);
  const offset = pageNumber(params, 'offset', 0, 1_000_000, 0);
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', values, limit, offset };
}

async function crud(request, db, resource, id, json) {
  // Назви таблиць і колонок беруться лише з фіксованого переліку resources.
  const fields = resources[resource];
  const method = request.method;
  if (method === 'GET' && !id) {
    const params = new URL(request.url).searchParams;
    const { sql, values, limit, offset } = listFilter(resource, params);
    const [rows, count] = await db.batch([
      db.prepare(`SELECT * FROM ${resource} ${sql}
        ORDER BY createdAt DESC, id DESC LIMIT ? OFFSET ?`)
        .bind(...values, limit, offset),
      db.prepare(`SELECT COUNT(*) AS total FROM ${resource} ${sql}`).bind(...values),
    ]);
    return json({ data: rows.results, total: count.results[0].total, limit, offset });
  }
  if (method === 'GET' && id) {
    const row = await db.prepare(`SELECT * FROM ${resource} WHERE id = ?`)
      .bind(id).first();
    if (!row) throw new ApiError(404, 'Not found');
    return json({ data: row });
  }
  if (method === 'POST' && !id) {
    const body = await validate(db, resource, await readBody(request));
    const now = new Date().toISOString();
    const values = fields.map((key) => body[key]);
    const columns = ['id', ...fields, 'createdAt', 'updatedAt'];
    const marks = columns.map(() => '?').join(', ');
    const row = await db.prepare(
      `INSERT INTO ${resource} (${columns.join(', ')})
       VALUES (${marks}) RETURNING *`,
    ).bind(crypto.randomUUID(), ...values, now, now).first();
    return json({ data: row }, 201);
  }
  if (method === 'PUT' && id) {
    const body = await validate(db, resource, await readBody(request));
    const assignments = fields.map((key) => `${key} = ?`).join(', ');
    const row = await db.prepare(
      `UPDATE ${resource} SET ${assignments}, updatedAt = ?
       WHERE id = ? RETURNING *`,
    ).bind(...fields.map((key) => body[key]), new Date().toISOString(), id)
      .first();
    if (!row) throw new ApiError(404, 'Not found');
    return json({ data: row });
  }
  if (method === 'DELETE' && id) {
    // RETURNING id показує, чи існував запис.
    const row = await db.prepare(`DELETE FROM ${resource} WHERE id = ? RETURNING id`)
      .bind(id).first();
    if (!row) throw new ApiError(404, 'Not found');
    return new Response(null, { status: 204, headers: json.headers });
  }
  throw new ApiError(405, 'Method not allowed');
}

// Додаткове завдання 4: кількість завдань у кожному статусі.
async function statistics(db, json) {
  const { results } = await db.prepare(
    'SELECT status, COUNT(*) AS count FROM tasks GROUP BY status',
  ).all();
  const byStatus = Object.fromEntries(statuses.map((status) => [status, 0]));
  for (const row of results) byStatus[row.status] = row.count;
  return json({ data: { total: results.reduce((sum, r) => sum + r.count, 0), byStatus } });
}

export async function handleApi(request, env) {
  const origin = request.headers.get('Origin');
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  });
  if (origins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });
  json.headers = headers;
  try {
    if (origin && !origins.has(origin)) {
      throw new ApiError(403, 'Origin not allowed');
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }
    const path = new URL(request.url).pathname;
    if (path === '/api/health' && request.method === 'GET') {
      await env.DB.prepare('SELECT 1 AS ok').first();
      return json({ status: 'ok', database: 'connected' });
    }
    if (path === '/api/statistics' && request.method === 'GET') {
      return await statistics(env.DB, json);
    }
    const match = /^\/api\/(projects|tasks)(?:\/([^/]+))?\/?$/.exec(path);
    if (!match) throw new ApiError(404, 'Route not found');
    return await crud(request, env.DB, match[1], match[2], json);
  } catch (error) {
    if (error instanceof ApiError) {
      return json({ error: error.message }, error.status);
    }
    console.error(error);
    return json({ error: 'Internal server error' }, 500);
  }
}

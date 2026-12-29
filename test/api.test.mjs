// Інтеграційні тести CRUD API. Спершу: npm run migrate, потім npm run dev.
import test from 'node:test';
import assert from 'node:assert/strict';

const base = `${process.env.API_URL ?? 'http://localhost:8787'}/api`;
async function call(method, path, body, headers = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await response.text();
  const result = { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  if (process.env.VERBOSE) console.log(`${method} ${path} -> ${result.status} ${text.slice(0, 230)}`);
  return result;
}
let project, task;
const step = (name, fn) => test(name, { concurrency: false }, fn);

step('01 GET /health', async () => {
  const r = await call('GET', '/health');
  assert.equal(r.status, 200); assert.equal(r.body.database, 'connected');
});
step('02 POST /projects', async () => {
  const r = await call('POST', '/projects', { name: 'TaskFlow Lab 10', description: 'D1 practice' });
  assert.equal(r.status, 201); project = r.body.data;
  assert.match(project.id, /^[0-9a-f-]{36}$/);
});
step('03 GET /projects/:id', async () => {
  const r = await call('GET', `/projects/${project.id}`);
  assert.equal(r.status, 200); assert.equal(r.body.data.name, 'TaskFlow Lab 10');
});
step('04 POST /tasks з projectId', async () => {
  const r = await call('POST', '/tasks', { title: 'Implement CRUD', description: 'Test D1 persistence',
    status: 'todo', priority: 'high', projectId: project.id });
  assert.equal(r.status, 201); task = r.body.data; assert.equal(task.projectId, project.id);
});
step('05 PUT /tasks/:id, status = done', async () => {
  const r = await call('PUT', `/tasks/${task.id}`, { ...task, status: 'done' });
  assert.equal(r.status, 200); assert.equal(r.body.data.status, 'done');
});
step('07 порожня назва', async () => assert.equal((await call('POST', '/tasks', { title: ' ' })).status, 400));
step('08 невідомий статус', async () =>
  assert.equal((await call('POST', '/tasks', { title: 'T', status: 'invalid' })).status, 400));
step('09 неіснуючий projectId', async () => {
  const r = await call('POST', '/tasks', { title: 'T', projectId: 'missing' });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'Project not found');
});
step('10 GET /tasks/nonexistent', async () => assert.equal((await call('GET', '/tasks/nonexistent')).status, 404));
step('Д1 ?status=done', async () => {
  const r = await call('GET', '/tasks?status=done');
  assert.ok(r.body.data.length >= 1 && r.body.data.every((t) => t.status === 'done'));
  assert.equal((await call('GET', '/tasks?status=later')).status, 400);
});
step('Д2 ?q=crud (LIKE), символ % шукається буквально', async () => {
  assert.ok((await call('GET', '/tasks?q=crud')).body.total >= 1);
  assert.equal((await call('GET', '/tasks?q=%25')).body.total, 0);
});
step('Д3 dueDate', async () => {
  const r = await call('PUT', `/tasks/${task.id}`, { ...task, dueDate: '2027-01-15' });
  assert.equal(r.body.data.dueDate, '2027-01-15');
  assert.equal((await call('POST', '/tasks', { title: 'T', dueDate: '2027-02-30' })).status, 400);
});
step('Д4 GET /statistics', async () => {
  const { data } = (await call('GET', '/statistics')).body;
  assert.equal(data.total, data.byStatus.todo + data.byStatus.in_progress + data.byStatus.done);
});
step('Д5 limit і offset', async () => {
  assert.equal((await call('GET', '/tasks?limit=1&offset=0')).body.data.length, 1);
  assert.equal((await call('GET', '/tasks?limit=101')).status, 400);
  assert.equal((await call('GET', '/tasks?offset=-1')).status, 400);
});
step('11 DELETE /projects/:id', async () =>
  assert.equal((await call('DELETE', `/projects/${project.id}`)).status, 204));
step('12 projectId = null після видалення проєкту', async () => {
  const r = await call('GET', `/tasks/${task.id}`);
  assert.equal(r.status, 200); assert.equal(r.body.data.projectId, null);
});
step('13 DELETE /tasks/:id', async () => {
  assert.equal((await call('DELETE', `/tasks/${task.id}`)).status, 204);
  assert.equal((await call('GET', `/tasks/${task.id}`)).status, 404);
});
step('14 OPTIONS /tasks', async () => {
  const r = await call('OPTIONS', '/tasks', undefined, { Origin: 'http://localhost:5173' });
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost:5173');
});
step('Д6 повторне видалення та некоректний JSON', async () => {
  assert.equal((await call('DELETE', `/tasks/${task.id}`)).status, 404);
  assert.equal((await call('POST', '/tasks', '{"title":')).status, 400);
  assert.equal((await call('POST', '/tasks', 'text', { 'Content-Type': 'text/plain' })).status, 415);
});

// Сценарії 1–17 роботи 2/14 і додаткові перевірки. Спершу: npm run migrate, npm run dev.
import test from 'node:test';
import assert from 'node:assert/strict';

const base = `${process.env.API_URL ?? 'http://localhost:8787'}/api`;
async function call(method, path, { token, body } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
}
const run = crypto.randomUUID().slice(0, 8);
const password = `Lab-only-${crypto.randomUUID()}`;
const user = (name) => ({ email: `${name}-${run}@example.test`, password });
let a, b, project, task;
const check = (name, expected, action, verify = () => {}) => test(name, async () => {
  const result = await action();
  assert.equal(result.status, expected, JSON.stringify(result.body));
  await verify(result.body, result);
});

check('01 реєстрація нового email', 201, () => call('POST', '/auth/register', { body: user('a') }),
  (r) => assert.match(r.token, /^[a-f0-9]{64}$/));
check('02 повторна реєстрація', 409, () => call('POST', '/auth/register', { body: user('a') }));
check('03 вхід, неправильний пароль', 401,
  () => call('POST', '/auth/login', { body: { ...user('a'), password: 'wrong-password-1' } }));
check('04 вхід, правильний пароль', 200, () => call('POST', '/auth/login', { body: user('a') }),
  (r) => { a = r.token; });
check('05 GET /tasks без токена', 401, () => call('GET', '/tasks'));
check('06 GET /auth/me з tokenA', 200, () => call('GET', '/auth/me', { token: a }),
  (r) => assert.equal(r.email, user('a').email));
check('07 POST /projects з tokenA', 201, () => call('POST', '/projects', { token: a, body: { name: 'Project A' } }),
  (r) => { project = r; });
check('07 POST /tasks з tokenA', 201, () => call('POST', '/tasks',
  { token: a, body: { title: 'Task A', projectId: project.id } }), (r) => { task = r; });
check('08 реєстрація B, список без записів A', 200, async () => {
  b = (await call('POST', '/auth/register', { body: user('b') })).body.token;
  return call('GET', '/tasks', { token: b });
}, (r) => assert.deepEqual(r, []));
check('09 GET /tasks/{idA} з tokenB', 404, () => call('GET', `/tasks/${task.id}`, { token: b }));
check('10 PUT /tasks/{idA} з tokenB', 404, () => call('PUT', `/tasks/${task.id}`, { token: b, body: { title: 'X' } }));
check('11 DELETE /tasks/{idA} з tokenB', 404, () => call('DELETE', `/tasks/${task.id}`, { token: b }));
check('12 POST /tasks з чужим projectId', 404,
  () => call('POST', '/tasks', { token: b, body: { title: 'X', projectId: project.id } }));
check('13 PUT /tasks/{idA} з tokenA', 200, () => call('PUT', `/tasks/${task.id}`,
  { token: a, body: { ...task, status: 'in_progress', priority: 'high' } }),
(r) => assert.equal(r.status, 'in_progress'));
check('14 DELETE проєкту із завданням', 409, () => call('DELETE', `/projects/${project.id}`, { token: a }));

// Додаткове завдання 3: owner_id з JSON ігнорується.
check('Д3 owner_id у POST і PUT не змінює власника', 200, async () => {
  const meB = (await call('GET', '/auth/me', { token: b })).body.id;
  const created = (await call('POST', '/tasks', { token: a, body: { title: 'Mine', owner_id: meB } })).body;
  assert.notEqual(created.owner_id, meB);
  const updated = (await call('PUT', `/tasks/${created.id}`,
    { token: a, body: { ...created, owner_id: meB } })).body;
  assert.equal(updated.owner_id, created.owner_id);
  assert.equal((await call('GET', `/tasks/${created.id}`, { token: b })).status, 404);
  return call('DELETE', `/tasks/${created.id}`, { token: a });
});
check('15 POST /auth/logout з tokenA', 200, () => call('POST', '/auth/logout', { token: a }));
check('16 GET /auth/me зі старим tokenA', 401, () => call('GET', '/auth/me', { token: a }));
check('17 GET /tasks з вигаданим токеном', 401, () => call('GET', '/tasks', { token: 'f'.repeat(64) }));
// Додаткове завдання 2: шоста поспіль невдала спроба блокується, інший акаунт працює.
check('Д2 6-та невдала спроба входу', 429, async () => {
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await call('POST', '/auth/login', { body: { ...user('b'), password: 'wrong-password-1' } })).status, 401);
  }
  assert.equal((await call('POST', '/auth/login', { body: user('a') })).status, 200);
  return call('POST', '/auth/login', { body: user('b') });
}, (r, { headers }) => assert.ok(Number(headers.get('retry-after')) > 0));
check('Cache-Control: no-store', 200, () => call('GET', '/health'),
  (r, { headers }) => assert.equal(headers.get('cache-control'), 'no-store'));

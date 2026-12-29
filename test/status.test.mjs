// Робота 2/15: версія статусу, повтор, конфлікт та ізоляція власників.
import test from 'node:test';
import assert from 'node:assert/strict';

const base = `${process.env.API_URL ?? 'http://127.0.0.1:8787'}/api`;
async function call(method, path, token, body) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
const register = async (name) => (await call('POST', '/auth/register', undefined, {
  email: `${name}-${crypto.randomUUID()}@example.test`, password: `Lab-only-${crypto.randomUUID()}`,
})).body.token;

test('версія статусу', async (t) => {
  const a = await register('sync-a');
  const b = await register('sync-b');
  const { body: task } = await call('POST', '/tasks', a, { title: 'Перевірити мобільну версію' });
  const patch = (token, status, version) => call('PATCH', `/tasks/${task.id}/status`, token, { status, version });
  const read = async () => (await call('GET', `/tasks/${task.id}`, a)).body;

  await t.test('1. нова картка має версію 0', () => assert.equal(task.status_version, 0));
  await t.test('3. PATCH з чинною версією: 200, версія 1', async () => {
    assert.equal((await patch(a, 'in_progress', 0)).status, 200);
    const row = await read();
    assert.deepEqual([row.status, row.status_version], ['in_progress', 1]);
  });
  await t.test('4. повтор того самого PATCH: 200, версія не зростає', async () => {
    assert.equal((await patch(a, 'in_progress', 0)).status, 200);
    assert.equal((await read()).status_version, 1);
  });
  await t.test('5. застаріла версія та інший статус: 409', async () => {
    assert.equal((await patch(a, 'done', 0)).status, 409);
    assert.equal((await read()).status, 'in_progress');
  });
  await t.test('зміна опису через форму не збільшує версію, зміна статусу збільшує', async () => {
    const row = await read();
    await call('PUT', `/tasks/${task.id}`, a, { ...row, description: 'Новий опис' });
    assert.equal((await read()).status_version, 1);
    await call('PUT', `/tasks/${task.id}`, a, { ...row, status: 'todo' });
    assert.equal((await read()).status_version, 2);
  });
  await t.test('7. друга сесія з чужим id: 404', async () => assert.equal((await patch(b, 'done', 2)).status, 404));
  await t.test('некоректна версія: 400', async () => assert.equal((await patch(a, 'done', -1)).status, 400));
  await t.test('6. видалена картка: 404', async () => {
    await call('DELETE', `/tasks/${task.id}`, a);
    assert.equal((await patch(a, 'done', 2)).status, 404);
  });
});

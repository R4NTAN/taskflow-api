// Перевірка контракту навчального API. Спершу запустіть npm run dev.
import test from 'node:test'
import assert from 'node:assert/strict'

const base = process.env.API_URL ?? 'http://localhost:8787'
const send = async (method, path, body, headers = {}) => {
  const response = await fetch(base + path, {
    method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
  const text = await response.text()
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null }
}
const check = (name, method, path, body, status, verify = () => {}, headers) =>
  test(name, async () => {
    const result = await send(method, path, body, headers)
    assert.equal(result.status, status)
    verify(result)
  })

const total = (n) => (r) => assert.equal(r.body.total, n)
const field = (name) => (r) => assert.ok(r.body.fields[name])
const validate = '/api/tasks/validate'

check('01 GET /api/health', 'GET', '/api/health', undefined, 200, (r) => assert.equal(r.body.status, 'ok'))
check('02 GET /api/tasks', 'GET', '/api/tasks', undefined, 200, total(3))
check('03 ?status=done', 'GET', '/api/tasks?status=done', undefined, 200, total(1))
check('04 ?q=kanban', 'GET', '/api/tasks?q=kanban', undefined, 200, total(1))
check('05 GET /api/tasks/1', 'GET', '/api/tasks/1', undefined, 200, (r) => assert.equal(r.body.data.id, 1))
check('06 GET /api/tasks/999', 'GET', '/api/tasks/999', undefined, 404)
check('07 ?status=invalid', 'GET', '/api/tasks?status=invalid', undefined, 422, field('status'))
check('08 validate: коректні дані', 'POST', validate, { title: 'Тест', priority: 'high' }, 200,
  (r) => assert.equal(r.body.valid, true))
check('09 validate: порожня назва', 'POST', validate, { title: ' ' }, 422, field('title'))
check('10 validate: некоректний JSON', 'POST', validate, '{"title":', 400)
check('11 DELETE /api/tasks', 'DELETE', '/api/tasks', undefined, 405,
  (r) => assert.equal(r.headers.get('allow'), 'GET, OPTIONS'))
check('12 OPTIONS, дозволений Origin', 'OPTIONS', validate, undefined, 204,
  (r) => assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost:5173'),
  { Origin: 'http://localhost:5173' })
check('13 назва 121 символ', 'POST', validate, { title: 'я'.repeat(121) }, 422, field('title'))
check('14 опис 501 символ', 'POST', validate, { title: 'Т', description: 'я'.repeat(501) }, 422, field('description'))
check('15 невідомий статус', 'POST', validate, { title: 'Т', status: 'later' }, 422, field('status'))
check('16 невідомий пріоритет', 'POST', validate, { title: 'Т', priority: 'urgent' }, 422, field('priority'))
check('17 неіснуючий маршрут', 'GET', '/api/unknown', undefined, 404)
check('18 OPTIONS, чужий Origin', 'OPTIONS', validate, undefined, 403,
  (r) => assert.equal(r.headers.get('access-control-allow-origin'), null), { Origin: 'http://example.com' })
check('Д1 ?priority=high', 'GET', '/api/tasks?priority=high', undefined, 200, total(1))
check('Д1 ?priority=urgent', 'GET', '/api/tasks?priority=urgent', undefined, 422, field('priority'))
check('Д2 ?limit=2&offset=1', 'GET', '/api/tasks?limit=2&offset=1', undefined, 200,
  (r) => { assert.deepEqual(r.body.data.map((t) => t.id), [2, 3]); assert.equal(r.body.total, 3) })
check('Д2 ?offset=-1', 'GET', '/api/tasks?offset=-1', undefined, 422, field('offset'))
check('Д2 ?limit=0', 'GET', '/api/tasks?limit=0', undefined, 422, field('limit'))
check('Д3 GET /api/stats', 'GET', '/api/stats', undefined, 200,
  (r) => assert.deepEqual(r.body, { total: 3, byStatus: { todo: 1, progress: 1, done: 1 } }))

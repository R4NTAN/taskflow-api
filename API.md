# TaskFlow API (практична робота 2/12)

Базова адреса під час розробки: `http://localhost:8787`. Усі відповіді — JSON у UTF-8,
`Cache-Control: no-store`. Дані демонстраційні, запис до бази не виконується.

| Метод | URL | Параметри | Успіх | Помилки |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | – | 200 | 405 |
| GET | `/api/stats` | – | 200 | 405 |
| GET | `/api/tasks` | `status`, `priority`, `q`, `limit` (1–100), `offset` (від 0) | 200 | 405, 422 |
| GET | `/api/tasks/{id}` | `id` – ціле число | 200 | 404, 405 |
| POST | `/api/tasks/validate` | JSON: `title`, `description`, `status`, `priority` | 200 | 400, 405, 422 |
| OPTIONS | `/api/...` | заголовок `Origin` | 204 | 403 |

Статуси: `todo`, `progress`, `done`. Пріоритети: `low`, `medium`, `high`.

## Приклади

`GET /api/tasks?limit=1&offset=1`

```json
{"data":[{"id":2,"title":"Реалізувати Kanban-дошку","description":"Налаштувати колонки за статусами","status":"progress","priority":"high"}],"total":3,"limit":1,"offset":1}
```

`GET /api/stats`

```json
{"total":3,"byStatus":{"todo":1,"progress":1,"done":1}}
```

`POST /api/tasks/validate`, запит:

```json
{"title":"Підготувати практичну роботу","status":"todo","priority":"high"}
```

Відповідь 200:

```json
{"valid":true,"normalized":{"title":"Підготувати практичну роботу","description":"","status":"todo","priority":"high"},"message":"Дані перевірено. Збереження до D1 буде в роботі № 10."}
```

Відповідь 422 для `{"title":" ","priority":"urgent"}`:

```json
{"error":"Validation Error","fields":{"title":"Назва повинна містити від 1 до 120 символів.","priority":"Недопустимий пріоритет завдання."}}
```

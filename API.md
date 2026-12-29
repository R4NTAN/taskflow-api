# TaskFlow API з Cloudflare D1 (практична робота 2/13)

Базова адреса: `http://localhost:8787/api`. Успішна відповідь — `{"data": ...}`, помилка — `{"error": "..."}`.

| Метод | Маршрут | Результат |
| --- | --- | --- |
| GET | `/health` | стан підключення до D1 |
| GET | `/statistics` | кількість завдань за статусами |
| GET | `/projects`, `/tasks` | список; `limit` (1–100), `offset`; для завдань ще `status`, `q` |
| GET | `/projects/:id`, `/tasks/:id` | один запис або 404 |
| POST | `/projects`, `/tasks` | 201, новий запис (UUID створює сервер) |
| PUT | `/projects/:id`, `/tasks/:id` | 200, повна заміна редагованих полів |
| DELETE | `/projects/:id`, `/tasks/:id` | 204 без тіла |

Поля завдання: `title` (1–150), `description` (до 2000), `status` (`todo`, `in_progress`, `done`),
`priority` (`low`, `medium`, `high`), `projectId` (UUID або `null`), `dueDate` (`РРРР-ММ-ДД` або `null`).

API не має авторизації: до роботи 2/14 запускати лише локально, без `wrangler deploy`.

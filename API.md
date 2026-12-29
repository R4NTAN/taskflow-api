# TaskFlow API (практичні роботи 2/14 і 2/15)

Базова адреса: `/api`. Помилка завжди має вигляд `{"error": "..."}`, відповіді не кешуються (`no-store`).
Маршрути `/tasks` і `/projects` потребують заголовка `Authorization: Bearer <токен>`.

| Метод і маршрут | Результат | Помилки |
| --- | --- | --- |
| GET `/health` | 200 `{"ok":true}` | |
| POST `/auth/register` | 201 `token`, `user` | 400, 409 |
| POST `/auth/login` | 200 `token`, `user` | 400, 401, 429 + `Retry-After` |
| GET `/auth/me` | 200 `id`, `email` | 401 |
| POST `/auth/logout` | 200 | 401 |
| GET `/tasks`, `/projects` | 200, масив власних записів | 401 |
| POST `/tasks`, `/projects` | 201, новий запис | 400, 401, 404 (чужий проєкт), 415 |
| GET, PUT, DELETE `/tasks/{id}`, `/projects/{id}` | 200 | 401, 404, 409 (проєкт із завданнями) |
| PATCH `/tasks/{id}/status` | 200; тіло `{"status":"done","version":3}` | 400, 401, 404, 409 (версія застаріла) |

Поля завдання: `title` (1–150), `description`, `status`, `priority`, `projectId`, `dueDate`.
Поле `owner_id` у запиті ігнорується: власника визначає сесія.

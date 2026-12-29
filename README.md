# taskflow-api

Cloudflare Worker для TaskFlow: REST API, база D1, облікові записи та роздача зібраного клієнта.
Каталог `taskflow-demo` (клієнт) має лежати поруч із `taskflow-api`.

## Локальний запуск

```
cd taskflow-demo
npm install
npm run build
cd ../taskflow-api
npm install
npm run migrate
npm run local
```

Застосунок: http://127.0.0.1:8787, перевірка сервера: http://127.0.0.1:8787/api/health.
Тести (у другому терміналі, сервер працює): `npm test`.

## Публікація

```
npx wrangler login
npx wrangler d1 create taskflow-db
```

Отриманий `database_id` впишіть у `wrangler.jsonc`, потім:

```
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

# Enterprise AI Data Assistant — Backend

Express API for cookie-based authentication, backend-enforced role authorization,
schema-aware SQL previews, safe read-only execution, and user-scoped query
history.

## Runtime configuration

The Compose stack supplies the backend configuration from the project-root
`.env`. For standalone development, copy this directory's `.env.example` to
`.env` and set both PostgreSQL role passwords and a unique `JWT_SECRET` of at
least 32 bytes. Never commit `.env` or use the sample values with real data.

The backend uses two database roles:

- `textsql_reader` reads only allowlisted business tables and runs business
  queries in read-only transactions.
- `textsql_app` accesses application users, server-held query requests, and
  audit records. It is not supplied to Ollama.

## Bootstrap the first administrator

Start the Compose stack and run the interactive command from the project root:

```powershell
docker compose exec -it backend npm run create-admin
```

The password is entered without terminal echo and stored only as a bcrypt
hash. There is no built-in administrator account or default password.

## API outline

- `GET /api/auth/csrf` — issue a signed CSRF token for the browser session.
- `POST /api/auth/login` — email/password login; the JWT is set in an HttpOnly
  cookie.
- `GET /api/auth/me`, `POST /api/auth/logout` — restore and end a session.
- `POST /api/query/generate` — generate, validate, and store an expiring SQL
  preview for the signed-in user.
- `POST /api/query/execute` — accepts only `{ "requestId": "..." }`; SQL is
  loaded from server storage, ownership-checked, revalidated, and consumed once.
- `GET /api/query/history` — return the caller's audit history; Admins can view
  all users' history.
- `/api/admin/users` and `/api/admin/audit` — Admin-only user administration
  and audit dashboard.
- `GET /api/health` — checks both database connections.

Admin and Analyst users may execute approved queries. Viewer users may generate
previews and view their own history, but cannot execute queries. These checks
are enforced by Express, not only by the UI. State-changing browser requests
require the signed double-submit CSRF token.

Admins can restrict Analyst and Viewer permissions within each role's defined
capability ceiling. Admin permissions are fixed, and the backend rejects
permission grants outside those ceilings.

## Run and verify

```powershell
npm install
npm start
npm test
```

Standalone operation requires PostgreSQL, its initialization schema, and
Ollama to be reachable at the configured addresses. The main supported setup
is Docker Compose from the project root.

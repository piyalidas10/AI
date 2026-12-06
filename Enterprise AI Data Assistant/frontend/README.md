# Enterprise AI Data Assistant — Frontend

Angular 22 workspace for signing in, generating SQL previews, viewing query
results and history, and using Admin-only account and audit tools.

## Local development

Use Node.js 22.22.3 or newer from Angular CLI's supported range. The
development server binds to `0.0.0.0:4200` and proxies `/api` to the Docker
service named `backend`; use the project Compose stack for the supported
configuration.

```bash
npm ci
npm start
npm run build
npm test
```

The browser session uses an HttpOnly JWT cookie. Angular does not store access
tokens in local storage. State-changing requests use Angular's XSRF header
support with the server-issued `XSRF-TOKEN` cookie.

Admin and Analyst users can execute approved queries. Viewer users can request
SQL previews and see their own history, but do not receive query execution
controls. The API independently enforces these permissions.

Admins can restrict Analyst and Viewer capabilities from the role-permissions
panel. The server prevents changes to the Admin permission set and rejects
grants outside the selected role's allowed capabilities.

The workspace shows controls based on the enabled permissions returned for the
signed-in user's role. Reload or sign in again to refresh the displayed controls
after an Admin changes a role's permissions; the API checks the current
permissions independently on every request.

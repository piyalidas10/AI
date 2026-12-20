# CSRF Protection with NGINX, Angular and Node.js

Yes. This architecture can support **CSRF protection**, and NGINX makes the implementation simpler because Angular and the Node.js backend are exposed through the same origin.

However, there is one important correction: **the JWT authentication cookie should normally use `httpOnly: true`, not `false`.**

---

## 1. How the architecture helps

```
USER / BROWSER
  http://localhost
        |
  NGINX – Port 80
  Single origin / Reverse proxy
     |                    |
  Angular              Node.js API
  Port 4200            Port 3000

Same browser origin: scheme + host + port
```

| Resource    | Browser URL                      |
| ----------- | -------------------------------- |
| Angular     | `http://localhost/`              |
| Backend API | `http://localhost/api/customers` |

Although Angular and Node.js run on different internal ports, the browser accesses both through NGINX.

Benefits:

- No cross-origin browser API calls.
- No CORS configuration is normally needed for these requests.
- Cookies can be shared with the API under the same origin.
- CSRF protection can be implemented using a CSRF token.

**Important:** a same-origin architecture does not automatically prevent CSRF attacks.

---

## 2. Correct JWT cookie configuration

Proposed configuration (not recommended):

```js
{
  httpOnly: false,
  maxAge: config.jwtCookieMaxAgeMs,
  path: '/',
  sameSite: 'strict',
  secure: config.jwtCookieSecure
}
```

Recommended configuration for the JWT authentication cookie:

```js
{
  httpOnly: true,
  maxAge: config.jwtCookieMaxAgeMs,
  path: '/',
  sameSite: 'strict',
  secure: config.jwtCookieSecure
}
```

| Property | Recommended          | Purpose                              |
| -------- | -------------------- | ------------------------------------ |
| httpOnly | `true`               | Prevents JavaScript from reading JWT |
| maxAge   | Configurable         | Controls cookie expiration           |
| path     | `/`                  | Makes cookie available to API paths  |
| sameSite | `strict`             | Restricts cross-site cookie sending  |
| secure   | `true` in production | Sends cookie only over HTTPS         |

### Why `httpOnly: true`?

If an attacker injects malicious JavaScript through an XSS vulnerability:

With `httpOnly: false`, JavaScript could potentially read the JWT:

```js
const token = document.cookie;
```

With `httpOnly: true`, JavaScript cannot access the JWT cookie. The browser still automatically sends the cookie with eligible API requests.

---

## 3. How CSRF protection works

Even with an HttpOnly cookie, browsers automatically attach eligible cookies to requests. This is where CSRF protection becomes important.

Consider the **Double Submit Cookie Pattern**.

### Login flow

1. Angular sends username and password to Node.js.
2. Node.js validates credentials.
3. Node.js generates a JWT and a CSRF token.
4. Node.js sets two cookies:
   - JWT cookie: `HttpOnly`
   - CSRF cookie: readable by Angular

### Subsequent API request

1. Angular reads the CSRF token.
2. Angular sends it in a custom HTTP header.
3. The browser automatically attaches the JWT cookie.
4. Node.js validates the JWT and verifies the CSRF token.
5. The request proceeds if both validations succeed.

### Example

**JWT cookie:**

```js
res.cookie('access_token', jwtToken, {
  httpOnly: true,
  secure: config.jwtCookieSecure,
  sameSite: 'strict',
  path: '/',
  maxAge: config.jwtCookieMaxAgeMs
});
```

**CSRF cookie:**

```js
res.cookie('XSRF-TOKEN', csrfToken, {
  httpOnly: false,
  secure: config.jwtCookieSecure,
  sameSite: 'strict',
  path: '/'
});
```

Notice the difference:

- JWT cookie → `httpOnly: true`
- CSRF cookie → `httpOnly: false`

Angular can read the CSRF cookie and send its value in a header such as:

```
X-XSRF-TOKEN: <csrf-token>
```

Node.js validates that header against the expected CSRF token associated with the authenticated session.

Use a properly implemented, session-bound or cryptographically signed double-submit pattern; don't simply trust an arbitrary cookie/header pair.

---

## 4. Final architecture: where security controls belong

| Layer      | Responsibility                                        |
| ---------- | ----------------------------------------------------- |
| NGINX      | Reverse proxy, HTTPS termination, request-size limits |
| Angular    | Attach CSRF token to state-changing API requests      |
| Node.js    | JWT validation, CSRF validation, RBAC                 |
| PostgreSQL | User data and audit records                           |
| Ollama     | Local LLM inference                                   |

For the Angular + Node.js banking Text-to-SQL learning project, implement:

1. JWT authentication using HttpOnly cookies.
2. Double-submit CSRF protection.
3. Angular HTTP interceptor for CSRF headers.
4. Node.js CSRF middleware.
5. RBAC and read-only SQL enforcement.

**Important distinction:** `SameSite: 'strict'` provides additional CSRF protection, but it should not be treated as a replacement for explicit CSRF validation.

This gives a much stronger authentication architecture without introducing Redis or another infrastructure dependency for the initial local Docker Compose deployment.

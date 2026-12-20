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

## **Why are we using SameSite=Strict?**

```
**NGINX**

Single browser origin

**SameSite=Strict**

Restricts cross-site cookie transmission.

**HttpOnly=false**

Allows Angular to read the CSRF token and send it in a request header.

**HttpOnly=true for authentication cookie**

Prevents JavaScript from reading the authentication cookie.

**The most important thing to remember:**

NGINX provides a common entry point. `SameSite=Strict` provides an additional browser-level CSRF defense. They solve two different problems.
```

No. `sameSite: 'strict'` is **not used because NGINX provides a common IP address.**

It is used to protect your application against **Cross-Site Request Forgery (CSRF)**.

However, your NGINX architecture makes `SameSite=Strict` a practical choice because your Angular frontend and Node.js backend communicate through the same browser origin.

Let's understand this using your Enterprise AI Data Assistant architecture.

### **1. First, understand your NGINX architecture**

Your current architecture is:

```

              USER / BROWSER
                    |
                    |
             http://localhost
                 Port 80
                    |
                    v
                  NGINX
              Reverse Proxy
                    |
             +------+------+
             |             |
             v             v
         Angular         Node.js
         Frontend        Backend
         :4200           :3000
                           |
                           v
                       PostgreSQL

```

Your browser accesses the application through:

```
http://localhost
```

NGINX internally routes requests:

| Browser request     | NGINX forwards to |
| ------------------- | ----------------- |
| `/`                 | Angular:4200      |
| `/api/login`        | Node.js:3000      |
| `/api/customers`    | Node.js:3000      |
| `/api/transactions` | Node.js:3000      |

**Important:** The browser doesn't directly communicate with Angular on port 4200 or Node.js on port 3000.

From the browser's perspective, both are accessed through `http://localhost`.

This means they share the same origin.

### **2. What is SameSite?**

SameSite determines when a browser sends a cookie in requests initiated from another site.

There are three values:

| SameSite | Behaviour                                                      |
| -------- | -------------------------------------------------------------- |
| Strict   | Sends cookies only in same-site contexts                       |
| Lax      | Allows certain cross-site top-level navigations                |
| None     | Allows cross-site cookie requests, subject to browser policies |

Let's understand Strict.

#### **Scenario A: Request from your own application**

Emma opens:

```
http://localhost
```

Angular sends:

```
POST /api/customers
```

The browser attaches eligible cookies.

Cookie sent

Because the request originates from your own application.

#### **Scenario B: Request from a malicious website**

Emma is logged into your application.

She opens:

```
https://malicious-website.com
```

That website attempts to submit:

```
POST http://localhost/api/customers
```

With `SameSite=Strict`, the browser does not attach the Strict cookie in this cross-site context.

Cookie withheld

This helps prevent CSRF attacks.

### **3. Why your CSRF cookie has httpOnly: false**

Let's examine your code.

```
export function csrfCookieOptions() {
  return {
    httpOnly: false,
    maxAge: config.jwtCookieMaxAgeMs,
    path: '/',
    sameSite: 'strict',
    secure: config.jwtCookieSecure,
  };
}
```

Notice this:

```
httpOnly: false
```

You might wonder why we are allowing JavaScript to read this cookie when we previously discussed HTTP-only cookies.

The reason is that **CSRF cookies and authentication cookies have different responsibilities.**

| Property          | Authentication cookie                | CSRF cookie             |
| ----------------- | ------------------------------------ | ----------------------- |
| Purpose           | Authenticate user                    | Protect against CSRF    |
| HttpOnly          | true                                 | false                   |
| JavaScript access | No                                   | Yes                     |
| SameSite          | Strict/Lax depending on architecture | Strict is suitable here |
| Secure            | true in production                   | true in production      |

#### **Why JavaScript needs access to the CSRF cookie**

Your Angular application needs to read the CSRF token and send it in a custom HTTP header.

For example:

**Step 1: Browser receives CSRF cookie**

```
Set-Cookie: csrfToken=abc123;
            SameSite=Strict;
            Path=/
```

**Step 2: Angular reads the cookie**

```
const csrfToken = getCookie('csrfToken');
```

**Step 3: Angular sends the token in a request header**

```
POST /api/customers

Cookie: csrfToken=abc123
X-CSRF-Token: abc123
```

**Step 4: Express validates the CSRF token**

The server checks whether the token in the cookie matches the token in the request header, according to the CSRF protection scheme being used.

This is an example of the Double Submit Cookie pattern.

Important: A plain matching-cookie/header implementation should use a properly designed, session-bound or cryptographically signed token. Simply comparing two attacker-injectable values is not sufficient protection.

### **4. Why SameSite=Strict is suitable for your project**

Your architecture has:

- Angular frontend.
- Node.js + Express backend.
- NGINX reverse proxy.
- PostgreSQL database.
- One browser-facing entry point.

Because NGINX exposes the frontend and backend through one origin, your browser-side API requests remain same-origin.

Therefore:

```
sameSite: 'strict'
```

is a reasonable security setting.

You don't need `SameSite=None` just because Angular and Node.js run in separate containers.

**Remember: Docker containers being separate does not mean browser origins are separate.**

### **5. One important distinction: Origin vs Site**

These concepts are not identical.

| Concept                      | Example                                                 |
| ---------------------------- | ------------------------------------------------------- |
| Same origin                  | `https://example.com` and `https://example.com/api`     |
| Different origins, same site | `https://app.example.com` and `https://api.example.com` |
| Different sites              | `https://example.com` and `https://another-site.com`    |

Origin considers scheme, hostname and port.

Site generally considers scheme and registrable domain (with special handling for public suffixes).

NGINX helps you expose multiple internal services through one browser-facing origin. It does not need to give containers a common IP address.

### **6. My recommendation for your Enterprise AI Data Assistant**

Keep your CSRF cookie configuration conceptually like this:

```
export function csrfCookieOptions() {
  return {
    httpOnly: false,
    maxAge: config.jwtCookieMaxAgeMs,
    path: '/',
    sameSite: 'strict',
    secure: config.jwtCookieSecure,
  };
}
```

For production, ensure:

- HTTPS is enabled.
- `config.jwtCookieSecure` is true.
- CSRF tokens are properly validated.
- State-changing endpoints require CSRF protection.
- Authentication cookies are separately configured with `httpOnly: true`.
- CORS and cookie credentials are configured correctly if you later introduce cross-origin requests.

One caveat: Strict can withhold cookies during navigation from an external website. If your application later needs authentication cookies on certain external entry flows, evaluate Lax instead.

### **Final understanding**

**NGINX**

Single browser origin

**SameSite=Strict**

Restricts cross-site cookie transmission.

**HttpOnly=false**

Allows Angular to read the CSRF token and send it in a request header.

**HttpOnly=true for authentication cookie**

Prevents JavaScript from reading the authentication cookie.

**The most important thing to remember:**

NGINX provides a common entry point. `SameSite=Strict` provides an additional browser-level CSRF defense. They solve two different problems.

For your Angular + Node.js + NGINX project, I would keep this architecture and implement Angular's XSRF interceptor alongside Express-side CSRF validation.
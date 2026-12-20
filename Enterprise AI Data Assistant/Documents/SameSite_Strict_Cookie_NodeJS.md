# Configure SameSite: Strict in Node.js

## Example (Express)

```js
app.set('trust proxy', 1);

res.cookie('access_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 15 * 60 * 1000
});
```

## Explanation

| Setting | Purpose |
|---|---|
| `httpOnly: true` | JavaScript cannot read the authentication cookie |
| `secure: true` | Cookie is sent only over HTTPS |
| `sameSite: 'strict'` | Restricts cookie transmission in cross-site requests |
| `path: '/'` | Cookie is available to both frontend and API paths |
| `maxAge` | Cookie expiration |

You can also consider a `__Host-` cookie prefix, with `Secure`, `Path=/` and no `Domain` attribute. (Source: MDN)

## Important

`SameSite=Strict` is additional CSRF protection, **not a complete CSRF defence**. Use a CSRF token strategy or appropriate `Origin` validation for state-changing requests.

Also consider whether `Strict` interferes with external login/SSO redirects. (Source: OWASP Cheat Sheet Series)

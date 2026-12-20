# How This Helps with CSRF and SameSite Cookies

This is the most important part of the question.

Consider two different architectures.

## Architecture A: Separate Domains

```text
Angular:  https://frontend.example.com
Node.js:  https://api.example.com
```

## Architecture B: Single Origin

```text
Angular:  https://banking.example.com/
Node.js:  https://banking.example.com/api/
```

Architecture B is preferable when you want a simple same-origin cookie-based authentication design.

## Why?

Both Angular and Node.js communicate through the same browser origin:

| Property | Angular | Node.js |
|---|---|---|
| Protocol | HTTPS | HTTPS |
| Hostname | banking.example.com | banking.example.com |
| Port | 443 | 443 |
| **Origin** | **Same** | **Same** |

This avoids the need for cross-origin CORS configuration between your frontend and backend.

It also allows your authentication cookie to be scoped to the application host.

## Important

`SameSite` is a cookie security attribute, **not an NGINX feature**. Node.js sets the cookie; NGINX simply proxies the HTTP response. (Source: MDN)

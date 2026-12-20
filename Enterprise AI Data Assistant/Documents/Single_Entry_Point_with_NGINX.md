# Single Entry Point Using NGINX

## Architecture

```text
Users / Browser
https://banking.example.com
        |
        v
AWS Elastic IP + NGINX (EC2)
Single public entry point · HTTPS · Reverse proxy
        |
        +-- /      --> Angular   (Docker container, port 4200)
        |
        +-- /api/* --> Node.js   (Docker container, port 3000)
                            |
                            v
                       PostgreSQL
                       (Private Docker container or private RDS, port 5432)
```

Only NGINX is publicly accessible. Application and database containers remain private.

## Single Domain

Your browser accesses only one domain:

```text
https://banking.example.com
```

## Internal Routing

NGINX routes requests internally:

| Browser URL | NGINX forwards to |
|---|---|
| `/` | Angular:4200 |
| `/customers` | Angular:4200 |
| `/api/customers` | Node.js:3000 |
| `/api/auth/login` | Node.js:3000 |
| `/api/transactions` | Node.js:3000 |

PostgreSQL is never directly accessible from the internet.

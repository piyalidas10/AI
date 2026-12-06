

## Start the application
Open PowerShell in the project root.

Step 1 – Configure local secrets

```
Copy-Item .env.example .env
```

Replace the sample values for `POSTGRES_PASSWORD`, `DB_READER_PASSWORD`,
`DB_APP_PASSWORD`, and `JWT_SECRET` before running the stack. Do not commit
`.env` or use the sample passwords with real data.

Step 2 – Validate Compose configuration

```
docker compose config
```

Step 3 – Build and start services
```
docker compose up -d --build
```

Step 4 – Check running containers
```
docker compose ps
```

Step 5 – Create the first administrator

```
docker compose exec -it backend npm run create-admin
```

The password is entered without terminal echo; the database stores only its
bcrypt hash. There is no default administrator account.

Step 6 – View logs
```
docker compose logs -f
```

Step 7 – Open application
```
Application URL
http://localhost
```

## Important implementation checks
1. Your Angular development server must listen on 0.0.0.0:4200, not only localhost, inside its container.
2. Your NGINX configuration must route / to frontend:4200 and /api/ to backend:3000.
3. Your Express API routes must match the /api/ prefix expected by NGINX.
4. The PostgreSQL initialization scripts execute only when the database volume is initialized for the first time. Changing .env later does not automatically change an existing database user's password.
5. model-init downloads Phi-3 when the model is not already available in the persistent Ollama volume.

## Architecture

<img src="./imgs/Enterprise AI Data Assistant Architecture.png" />

```
                 USER / BROWSER
                       |
                       v
                NGINX (Port 80)
                Reverse Proxy
                       |
             +---------+---------+
             |                   |
             v                   v
       Angular Frontend     Node.js Backend
          (Port 4200)         (Port 3000)
                                  |
                         +--------+--------+
                         |                 |
                         v                 v
                    PostgreSQL          Ollama
                     (5432)            (11434)
                                          |
                                          v
                                      Phi-3 Mini
```

In your **Enterprise AI Data Assistant**, NGINX acts as the **front door of your entire application**.

Think of NGINX as a receptionist in a large office.

When a visitor enters an office, the receptionist checks where they want to go and directs them to the correct department.

Similarly, NGINX receives browser requests and forwards them to the correct application service.

### **1. Without NGINX**

Imagine your application has three different entry points:

**USER / BROWSER**

Angular

#### **4200**

Node.js API

### **3000**

PostgreSQL

#### **5432**

Browser-facing ports are separately exposed on your machine.

You need to know different URLs:

- Angular: `http://localhost:4200`
- Node.js: `http://localhost:3000`
- PostgreSQL: `localhost:5432` (database clients, not a normal browser page)

This creates multiple entry points.

### **2. With NGINX**

Now introduce NGINX as the single entry point.

Only NGINX exposes the browser-facing port to the host. The other services communicate over the Docker network.

### **3. How does NGINX identify where to send requests?**

This is the most important concept: **URL-based routing**.

Your NGINX configuration contains:

```
location / {
    proxy_pass http://frontend;
}

location /api/ {
    proxy_pass http://backend;
}
```

Let's understand with real requests.

| Browser request                       | NGINX forwards to |
| ------------------------------------- | ----------------- |
| `http://localhost/`                   | Angular frontend  |
| `http://localhost/dashboard`          | Angular frontend  |
| `http://localhost/api/health`         | Node.js backend   |
| `http://localhost/api/query/generate` | Node.js backend   |
| `http://localhost/api/query/execute`  | Node.js backend   |

For example:

**Scenario: User asks a database question**

1. User opens `http://localhost`.
2. NGINX forwards the page request to Angular.
3. Angular displays the Text-to-SQL dashboard.
4. User signs in; the backend sets a short-lived HttpOnly JWT cookie.
5. User enters: "Show customers from Kolkata."
6. Angular sends `POST /api/query/generate`.
7. NGINX recognizes `/api/` and forwards it to Node.js.
8. Node.js retrieves the permitted schema and asks Ollama for SQL.
9. Node.js validates the SQL, stores it with the user's ID and expiry, then
   returns the preview.
10. An Admin or Analyst may submit only the request ID to execute it. The
    backend checks ownership and expiry, revalidates the stored SQL, runs it
    read-only, and records the outcome. A Viewer can preview but cannot execute.

Notice: NGINX does not generate SQL, communicate with Phi-3 for AI reasoning, or execute database queries. Those are backend responsibilities.

### **4. What else does NGINX do?**

Apart from routing requests, it provides additional infrastructure capabilities.

| Responsibility      | What it means                                     |
| ------------------- | ------------------------------------------------- |
| Reverse proxy       | Forwards requests to Angular or Node.js           |
| Single entry point  | One public application URL                        |
| SSL/TLS termination | Handles HTTPS encryption at the proxy             |
| Security headers    | Adds browser security-related HTTP headers        |
| Rate limiting       | Can restrict excessive incoming requests          |
| Request size limits | Can reject oversized requests                     |
| Static file serving | Can serve Angular production build files directly |

Important: NGINX rate limiting is an additional infrastructure layer. Your Node.js rate limiter should remain because it can enforce application-specific rules.

### **5. Why do we need NGINX if Node.js can already handle requests?**

Good question!

Node.js can serve frontend files and API requests itself. NGINX is not mandatory.

But in larger applications, separating responsibilities is useful:

| NGINX                         | Node.js                           |
| ----------------------------- | --------------------------------- |
| Handles incoming HTTP traffic | Handles business logic            |
| Routes requests               | Builds AI prompts                 |
| Serves static files           | Communicates with Ollama          |
| Handles TLS termination       | Validates generated SQL           |
| Applies proxy-level limits    | Enforces application-level limits |
| Forwards API requests         | Executes approved SQL             |

**Real-world analogy:**

- NGINX = Office receptionist
- Angular = Customer service desk
- Node.js = Business operations department
- Ollama = AI specialist
- PostgreSQL = Company records department

### **6. How NGINX fits into your Docker Compose**

Your Docker Compose configuration exposes only:

```
nginx:
  ports:
    - "80:80"
```

Other services use internal Docker networking:

```
frontend:
  expose:
    - "4200"

backend:
  expose:
    - "3000"

postgres:
  expose:
    - "5432"

ollama:
  expose:
    - "11434"
```

This means the browser accesses:

`http://localhost`

It does not need direct access to the backend, PostgreSQL, or Ollama ports.

Key takeaway

**NGINX is the traffic controller and reverse proxy in your architecture.** It provides a single entry point and directs requests to the right service. It does not replace Angular, Node.js, PostgreSQL, or Ollama.

**Next, I can walk you through one complete HTTP request in your project, showing exactly how NGINX receives it, how&#x20;**`proxy_pass`**&#x20;works, and how the response travels back to Angular.**
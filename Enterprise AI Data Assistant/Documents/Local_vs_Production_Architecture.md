# **Enterprise AI Data Assistant: Local vs Production Architecture**

<img src="../imgs/Local vs Production CSRF Cookie Architecture.png" />

Yes. Your approach of developing the Enterprise AI Data Assistant locally with Ollama and Docker Compose, then deploying it to a production environment, is a good architectural approach.

However, there are two separate things to design correctly:

1. **Application security:** CSRF cookies, authentication, HTTPS, NGINX and API communication.
2. **AI infrastructure:** Local Ollama versus production LLM hosting, model management, scalability and security.

Let's design both environments and compare them.

# **Part 1. Local vs Production – CSRF Cookie Architecture**

## **1. Local development architecture**

Development environment

Your local environment uses Docker Compose and NGINX as the single browser-facing entry point.

```

                 DEVELOPER / BROWSER
                         |
                         |
                  http://localhost
                       :80
                         |
                         v
                +------------------+
                |      NGINX       |
                |  Reverse Proxy   |
                +------------------+
                         |
             +-----------+-----------+
             |                       |
             v                       v
      +-------------+         +-------------+
      |   ANGULAR   |         |   NODE.JS   |
      |  Frontend   |         |   EXPRESS   |
      |   :4200     |         |    :3000    |
      +-------------+         +-------------+
                                      |
                          +-----------+-----------+
                          |           |           |
                          v           v           v
                     PostgreSQL    Ollama      AI Model
                       :5432       :11434       Phi-3

```

### **Browser communication**

The browser accesses everything through:

```
http://localhost
```

NGINX routes requests internally:

| URL      | Destination  |
| -------- | ------------ |
| `/`      | Angular:4200 |
| `/api/*` | Express:3000 |

The browser sees one origin.

### **Local CSRF cookie configuration**

```js
export function csrfCookieOptions() {
  return {
    httpOnly: false,
    maxAge: config.jwtCookieMaxAgeMs,
    path: '/',
    sameSite: 'strict',
    secure: false, // Local HTTP
  };
}
```

Why?

- `httpOnly: false` – Angular needs to read the CSRF token.
- `sameSite: 'strict'` – Restricts cross-site cookie transmission.
- `secure: false` – Local development uses HTTP.
- `path: '/'` – Cookie is available to the application paths.

If your local environment uses HTTPS, set Secure to true there as well.

## **2. Production architecture**

Production environment

In production, you should use HTTPS and expose only the reverse proxy to the internet.

```

                   INTERNET
                       |
                       v
                USER / BROWSER
                       |
                       |
              https://ai.example.com
                       |
                       v
              +------------------+
              |   AWS ALB /      |
              |   LOAD BALANCER  |
              |   (Optional)     |
              +------------------+
                       |
                       v
              +------------------+
              |      NGINX       |
              |  Reverse Proxy   |
              +------------------+
                       |
             +---------+---------+
             |                   |
             v                   v
      +-------------+      +-------------+
      |   ANGULAR   |      |   NODE.JS   |
      |  Frontend   |      |   EXPRESS   |
      +-------------+      +-------------+
                                  |
                    +-------------+-------------+
                    |             |             |
                    v             v             v
               PostgreSQL    LLM Service    AI Gateway
                    |             |             |
                    v             v             v
                 Database     Ollama /       Hosted LLM
                              GPU Model       Provider

```

The important production differences:

- Public HTTPS endpoint.
- Secure cookie transmission.
- Database not publicly accessible.
- AI service not publicly accessible.
- Only NGINX or the load balancer exposes the application entry point.
- Authentication and CSRF validation happen on the backend.

### **Production CSRF cookie configuration**

```js
export function csrfCookieOptions() {
  return {
    httpOnly: false,
    maxAge: config.jwtCookieMaxAgeMs,
    path: '/',
    sameSite: 'strict',
    secure: true,
  };
}
```

### **Local vs Production comparison**

| Configuration          | Local        | Production         |
| ---------------------- | ------------ | ------------------ |
| Protocol               | HTTP         | HTTPS              |
| Browser URL            | localhost:80 | ai.example.com     |
| NGINX                  | Yes          | Yes                |
| Angular                | Container    | Container / hosted |
| Express                | Container    | Container / hosted |
| HttpOnly (CSRF cookie) | false        | false              |
| SameSite               | Strict       | Strict             |
| Secure                 | false        | true               |
| CSRF validation        | Yes          | Yes                |
| Database exposure      | Internal     | Private network    |

**Important:** The CSRF cookie should not be confused with your authentication cookie. The authentication cookie should normally have `httpOnly: true`, `secure: true` in production and an appropriate SameSite policy.

## **3. Important improvement to your CSRF configuration**

I would make the configuration environment-driven rather than maintaining two separate implementations.

```js
export function csrfCookieOptions() {
  return {
    httpOnly: false,
    maxAge: config.csrfCookieMaxAgeMs,
    path: '/',
    sameSite: 'strict',
    secure: config.cookieSecure,
  };
}
```

Environment configuration:

**Local** `.env`

```
NODE_ENV=development
COOKIE_SECURE=false
CSRF_COOKIE_MAX_AGE_MS=3600000
```

**Production environment**

```
NODE_ENV=production
COOKIE_SECURE=true
CSRF_COOKIE_MAX_AGE_MS=3600000
```

A few important corrections:

- Use `csrfCookieMaxAgeMs`, not `jwtCookieMaxAgeMs`, unless you deliberately want both cookies to share the same lifetime.
- `SameSite=Strict` is a reasonable choice for your same-site browser application, but it is not a replacement for CSRF token validation.
- Your backend must validate the CSRF token on state-changing requests.
- The CSRF token should be bound to the user's session or cryptographically protected. Do not rely only on comparing two freely injectable values.
- If you use a CSRF cookie with `Path=/`, Angular can read it and send its value in a request header.

# **Part 2. Local Ollama vs Production AI Architecture**

This is the more important architectural decision for your Enterprise AI Data Assistant.

Your current project has:

- Angular dashboard
- Node.js + Express API gateway
- Ollama + Phi-3 Mini
- PostgreSQL
- NGINX
- JWT authentication
- RBAC
- Read-only banking data access
- SQL validation and audit logging

I recommend keeping the same application architecture across local and production environments, but changing the AI infrastructure behind the backend.

## **4. Local AI architecture – Docker Compose + Ollama**

Development / Learning

```

                DEVELOPER / BROWSER
                        |
                        v
                 http://localhost
                       :80
                        |
                        v
                 +-------------+
                 |    NGINX    |
                 | Reverse     |
                 | Proxy       |
                 +-------------+
                        |
               +--------+--------+
               |                 |
               v                 v
         +-----------+     +-----------+
         |  ANGULAR  |     |  NODE.JS  |
         | Dashboard |     | EXPRESS   |
         +-----------+     +-----------+
                                 |
                  +--------------+--------------+
                  |              |              |
                  v              v              v
             +----------+  +-----------+  +-----------+
             | OLLAMA   |  | POSTGRES  |  | AUDIT     |
             | Phi-3    |  | Database  |  | LOGS      |
             | :11434   |  | :5432     |  |           |
             +----------+  +-----------+  +-----------+
                  |
                  v
             Local LLM
             Inference

```

### **How the local application works**

1. User enters a natural-language question.
2. Angular sends it to Node.js.
3. Node.js identifies the user's role and permissions.
4. Node.js retrieves the permitted database schema.
5. Node.js sends the schema and question to Ollama.
6. Phi-3 generates SQL.
7. Node.js validates the SQL.
8. PostgreSQL executes the approved read-only query.
9. Angular displays the results.

Example:

```
User:
Show the top 10 Kolkata customers
with account balance above ₹50,000.

         |
         v

Node.js + Express
         |
         v
Ollama + Phi-3 Mini
         |
         v
Generated SQL
         |
         v
SQL Parser + Security Validation
         |
         v
PostgreSQL
         |
         v
Angular Dashboard
```

### **Why Ollama is suitable locally**

- Runs models on your own machine.
- No cloud LLM API is required.
- Works with your 16 GB RAM learning environment.
- Easy to manage through Docker Compose.
- No need to purchase cloud GPU infrastructure for development.

Your existing `OLLAMA_BASE_URL` can remain:

```
OLLAMA_BASE_URL=http://ollama:11434
OLLAMA_MODEL=phi3
```

One important rule: **Angular must never communicate directly with Ollama.** Only your Node.js backend should access it through the internal Docker network.

## **5. Production AI architecture – Enterprise / Banking**

Production deployment

For production, you have two choices:

- **Option A:** Self-host an LLM in your private infrastructure.
- **Option B:** Use a managed enterprise LLM service.

For a banking application, the choice depends on data confidentiality, regulatory requirements, infrastructure budget and operational capability.

```

                    BANK EMPLOYEE
                         |
                         v
                  HTTPS / TLS
                         |
                         v
                 +---------------+
                 | AWS ALB / WAF |
                 +---------------+
                         |
                         v
                 +---------------+
                 |     NGINX     |
                 | Reverse Proxy |
                 +---------------+
                         |
                 +-------+-------+
                 |               |
                 v               v
          +-------------+  +-------------+
          |   ANGULAR   |  |   NODE.JS   |
          |  Dashboard  |  | API Gateway |
          +-------------+  +-------------+
                                  |
                   +--------------+--------------+
                   |              |              |
                   v              v              v
             Authentication   AI Gateway    Audit Service
             JWT / RBAC            |
                                   v
                            Prompt Builder
                                   |
                                   v
                           Schema Retrieval
                                   |
                                   v
                           LLM Inference
                                   |
                    +--------------+--------------+
                    |                             |
                    v                             v
              Private LLM                  Managed LLM
              GPU Cluster                  Enterprise API
                    |                             |
                    +--------------+--------------+
                                   |
                                   v
                            Generated SQL
                                   |
                                   v
                         SQL Security Validator
                                   |
                                   v
                         Read-only DB Gateway
                                   |
                                   v
                             PostgreSQL
                         Private DB Network
                                   |
                                   v
                           Query Results
                                   |
                                   v
                            Angular UI

```

The two LLM deployment choices are alternatives, not services that must both run simultaneously.

### **Option A: Self-hosted production LLM**

You can deploy a model within your private infrastructure.

For example:

| Component      | Technology                       |
| -------------- | -------------------------------- |
| Model serving  | vLLM / Ollama                    |
| Model          | Approved enterprise model        |
| Infrastructure | Private GPU servers / Kubernetes |
| API gateway    | Node.js                          |
| Database       | PostgreSQL                       |
| Network        | Private VPC                      |
| Authentication | JWT / RBAC                       |

Advantages:

- Greater control over model hosting.
- Data can remain within your infrastructure.
- No dependency on an external LLM API.
- Custom model deployment and governance.

However, you need to manage GPUs, model serving, monitoring, scaling and availability.

For larger production workloads, I would evaluate vLLM or another dedicated model-serving platform rather than assuming your local Ollama deployment can handle production traffic.

### **Option B: Managed enterprise LLM**

Instead of managing GPU servers, your backend communicates with an enterprise LLM provider.

Examples:

- Azure OpenAI.
- Amazon Bedrock.
- Google Vertex AI.

Advantages:

- Managed model infrastructure.
- Easier scaling.
- Less GPU infrastructure management.
- Access to multiple models.

For banking data, use only an approved enterprise configuration with appropriate data-processing agreements, privacy controls and network security.

## **6. Local vs Production AI comparison**

| Component        | Local development      | Production                                  |
| ---------------- | ---------------------- | ------------------------------------------- |
| Frontend         | Angular                | Angular                                     |
| API              | Node.js + Express      | Node.js + Express                           |
| Reverse proxy    | NGINX                  | NGINX + ALB/WAF (optional)                  |
| LLM              | Ollama + Phi-3         | Private model serving / Managed LLM         |
| Database         | PostgreSQL container   | Managed/private PostgreSQL                  |
| Authentication   | JWT + RBAC             | Enterprise identity + RBAC                  |
| CSRF             | Strict cookie          | Strict cookie (if suitable)                 |
| HTTPS            | Optional locally       | Mandatory                                   |
| Network          | Docker Compose network | Private VPC/network                         |
| Secrets          | Local environment      | Secrets Manager / Vault                     |
| Logging          | Local logs             | Centralized monitoring                      |
| Scaling          | Single machine         | Horizontal scaling                          |
| Model monitoring | Basic logs             | Model quality, latency and usage monitoring |

## **7. What should remain identical in both environments?**

This is an important architectural principle.

## **Keep the application logic consistent**

**Same application architecture**

Angular → Node.js → AI Gateway → SQL Validator → PostgreSQL

**Local**

Development

Ollama + Phi-3

Docker Compose

**Production**

Enterprise

Private LLM / Managed LLM

Private infrastructure

Use environment variables to switch the model infrastructure.

**Local** `.env`

```
NODE_ENV=development

AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://ollama:11434
OLLAMA_MODEL=phi3

DB_HOST=postgres
DB_PORT=5432
```

**Production configuration**

```
NODE_ENV=production

AI_PROVIDER=enterprise
AI_MODEL=approved-model

DB_HOST=private-postgres-endpoint
DB_PORT=5432
```

Your Node.js AI Gateway should hide the provider-specific implementation behind a common interface.

For example:

```js
async function generateSQL(question, schema) {
  switch (config.aiProvider) {
    case 'ollama':
      return ollamaProvider.generateSQL(question, schema);

    case 'enterprise':
      return enterpriseProvider.generateSQL(question, schema);

    default:
      throw new Error('Unsupported AI provider');
  }
}
```

This means you won't need to rewrite your Angular application or your SQL validation logic when moving from local to production.

## **8. Five production improvements I recommend for your banking AI application**

Your current architecture is a good learning foundation. Before considering it production-ready, add these controls:

| Improvement                    | Why it matters                                                         |
| ------------------------------ | ---------------------------------------------------------------------- |
| 1. SQL policy enforcement      | Allow only approved SELECT queries and permitted tables/columns        |
| 2. Database least privilege    | LLM-generated SQL must never execute with administrator credentials    |
| 3. PII protection              | Avoid sending unnecessary customer information to the LLM              |
| 4. AI observability            | Track model latency, failures, token usage and SQL validation failures |
| 5. Human and access governance | Enforce employee permissions and audit sensitive customer-data access  |

Especially important: **Never trust SQL generated by the LLM.** Validate it independently on the backend, enforce row limits and timeouts, and use a dedicated read-only database role.

# **Final recommendation**

Recommended approach

For your current 16 GB RAM laptop and Enterprise AI Data Assistant project, I would use this roadmap:

1. **Phase 1 – Local development**

   Angular + Node.js + NGINX + PostgreSQL + Ollama + Phi-3.

   Use Docker Compose. Implement authentication, CSRF, RBAC and SQL validation.
2. **Phase 2 – Enterprise architecture**

   Introduce an AI Gateway, model-provider abstraction, structured prompts, audit logs, monitoring and model evaluation.
3. **Phase 3 – Production deployment**

   Deploy behind HTTPS, use private networking, managed secrets, centralized logging and an approved production LLM.
4. **Phase 4 – Enterprise scaling**

   Introduce Kubernetes, model-serving infrastructure, high availability, rate limiting and horizontal scaling when actual workload requires them.

**My architectural verdict:** Your local Ollama → production enterprise LLM strategy is correct. Don't build two different applications. Build one secure application with interchangeable AI infrastructure.

This is also a valuable enterprise modernization and AI transformation design to demonstrate in your portfolio.

## So i can say that NGINX as reverse proxy is giving facility to use sameSite: 'strict'
Yes, but I would phrase it slightly differently for technical accuracy:

**NGINX, acting as a reverse proxy, provides a single browser-facing origin for the Angular frontend and Node.js backend. This allows the browser to make same-origin API requests, making&#x20;**`SameSite: 'strict'`**&#x20;a suitable cookie policy without requiring&#x20;**`SameSite: 'None'`**&#x20;just because the services run in separate Docker containers.**

### **How it works in your architecture**

```
Browser
  |
  | http://localhost
  v
 NGINX
  |
  |----> Angular :4200
  |
  |----> Node.js / Express :3000
```

The browser communicates with one origin:

`http://localhost`

NGINX internally routes requests to different containers.

### **Important distinction**

- NGINX enables the **single-origin architecture**.
- `SameSite: 'strict'` controls when the browser sends cookies in cross-site contexts.
- Same-origin architecture makes Strict practical, but NGINX does not itself enforce SameSite.

**Interview-ready takeaway:** NGINX helps us maintain a same-origin frontend/backend architecture, while `SameSite: 'Strict'` provides an additional browser-level CSRF protection layer.
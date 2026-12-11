Your project already has a good enterprise architecture. However, I recommend **reducing the initial scope** so that you can finish a working application without making it unnecessarily complicated.

My recommendation is to build a **minimum enterprise-style version with 3 user roles, 6 core features and 1 main query workflow**.

# **1. How many login types should we have?**

First, let's distinguish two concepts:

- **Login method:** How a user authenticates (email/password, Google login, SSO, etc.).
- **User role:** What an authenticated user is allowed to do.

For your Text-to-SQL application, start with **one login method and three user roles**.

## **Three recommended user roles**

[Manager Generic Blue icon | Freepik](https://images.openai.com/static-rsc-4/w6ZYQjejZKDBTwuf1BDztnjMWPHLLIaAtFhXdS7EABR6d9pDzRhlLO7r9J_gi3LNYItrmQUNXDelZtYRbuMDtMQzEw3vR78oSTjn2W1tGzAO0oAGT2e1fbN9YDNlykUPkv53VLaxGCZYQ4mX9OMYrGib7i3YTeHHb6g5Cr16RWw?purpose=inline)

**1. Admin**

Full application management

- Manage users and roles.
- View all query audit records.
- Manage database schema permissions.
- Monitor application health.

[Werken als Business Analist: Salaris, Taken & Vacatures (2026) | DataJobs.nl](https://images.openai.com/static-rsc-4/2amL7BCE5TsyLvYEDTz2PTvcvt-9Somzm7kiHaCEeI9-cg494XoEPUp_4OgUBPUri3OiZt1aDfQoUBaT81ynbtaSd2PffsP11JI4kLz-y5yPYxzwfT6i_-f_cMjpIl1G5fMhw-iN94ixfz9rFqBBoGZwnfU3-AanGSJBrYDCPPc?purpose=inline)

**2. Analyst**

Query access

- Ask questions in natural language.
- Generate SQL.
- Preview and execute approved SELECT queries.
- View their own query history.

[Trámites en Línea](https://images.openai.com/static-rsc-4/L3KVXUrMrQlhxjNFRZdbq0o989n3P3bJDyusKMOhr_aP9uiNTRfO2jY40fU_-ng4TXiVGyJqpjODqaRFKO3wHv275WNlXLkU4ibI44_carLFK4i7u9focrPMK7-d1-Wz4yfwQ-1hVY63TdC9XeLLElTqaBO9OseX2b2_WyZMvec?purpose=inline)

**3. Viewer**

Read-only application access

- Ask questions.
- Generate SQL previews.
- View permitted results.
- Cannot execute queries or manage users.

### **Role permission matrix**

| Feature              | Admin     | Analyst     | Viewer      |
| -------------------- | --------- | ----------- | ----------- |
| Login                |           |             |             |
| Generate SQL         |           |             |             |
| Execute SQL          |           |             |             |
| View query history   | All users | Own history | Own history |
| Manage users         |           |             |             |
| View audit dashboard |           |             |             |

These are application roles, not three different login mechanisms.

**Keep one login screen for everyone.** After login, the backend returns the user's role and Angular displays the appropriate features.

# **2. Minimal features to build first**

I would reduce your current scope to these six features.

**Phase 1 — Core application**

Essential

1. **Login and RBAC**

   Email/password login, bcrypt password hashing, JWT authentication and three roles.
2. **Natural-language question**

   User enters a business question in Angular.
3. **AI SQL generation**

   Node.js retrieves database schema and sends the question and relevant schema to Ollama Phi-3.
4. **SQL validation**

   Allow only one approved SELECT query, enforce table permissions and reject unsafe SQL.
5. **Safe query execution**

   Read-only PostgreSQL role, statement timeout and maximum 100 returned rows.
6. **Query history and audit**

   Store user ID, question, SQL, execution status, duration and timestamp.

**Phase 2 — Improvements**

Later

- Admin user-management dashboard.
- Prompt injection detection and testing.
- SQL correction with limited retries.
- PII masking.
- Query evaluation and monitoring dashboard.
- Dynamic schema retrieval improvements.

  **Phase 3 — Advanced AI**

  Optional
- Qdrant for schema RAG.
- MCP integration.
- AI agent orchestration.
- Multi-database support.

# **3. Simplified application architecture**

You don't need to change your existing technology stack.

[NL-to-SQL AI Query System — Local LLM Architecture | Diagrams.so](https://images.openai.com/static-rsc-4/CPqcHHZIf03jdlA-oodBrdavUN6lb5gW1dy9DM9P2ZsY0tcVgGFghPerPAwCQzgmkM7ZNv4kVQd6usVkwRn3GoH8I6O_wGOSqQrSjfYSYv2k6HKJymh_w5msPpg4499XO1kJgXylV7eY95lCRN7dJDG6tPYo6X4gqmRR73ttrfk?purpose=inline)

[diagrams.so](https://diagrams.so/d/nl-to-sql-ai-query-conversion-system-uhqU5w?utm_source=chatgpt.com)

The responsibilities should be:

| Component      | Responsibility                         |
| -------------- | -------------------------------------- |
| NGINX          | Reverse proxy                          |
| Angular 22     | Login, dashboard, query interface      |
| Node.js        | Authentication, RBAC, AI orchestration |
| Ollama         | SQL generation                         |
| SQL Validator  | Validate and authorize SQL             |
| PostgreSQL     | Store business data and audit history  |
| Docker Compose | Run the application locally            |

# **4. Recommended login workflow**

For example, an analyst logs in.

1. **Angular Login**

   User enters email and password.
2. **Node.js Authentication API**

   Verifies the password using bcrypt.
3. **JWT generation**

   Backend issues a token containing the user identity and role.
4. **Angular Dashboard**

   Displays the features permitted for the analyst.
5. **Backend authorization**

   Every protected API independently verifies the JWT and checks the user's permissions.

Important: Hiding the Execute button from a Viewer is not sufficient security. Node.js must reject the Viewer even if they manually call the execute API.

For a learning implementation, use short-lived JWT access tokens. You can introduce refresh tokens and secure cookie handling later.

# **5. Two important improvements to your existing design**

Before adding login, I would correct two things in your current backend.

**A. Don't trust SQL sent by Angular**

Your current `/execute` endpoint accepts SQL from the browser. A user could modify that SQL before submitting it.

Instead:

1. Generate SQL on the backend.
2. Store the generated SQL against a server-side request ID.
3. Return the request ID and SQL preview to Angular.
4. When the user clicks Execute, send the request ID.
5. Backend retrieves the original SQL, checks authorization and validates it again.
6. Execute using the restricted database role.

This prevents a user from replacing the generated SQL with arbitrary SQL.

**B. Enforce permissions at multiple levels**

For example, a Viewer should not be able to access account balances if their role does not permit it.

Use:

- JWT authentication.
- Backend RBAC.
- Table/column allowlists.
- PostgreSQL read-only permissions.
- Query timeout and row limits.

These controls work together.

# **6. My final recommended scope**

| Area           | Initial implementation      |
| -------------- | --------------------------- |
| Login method   | Email + password            |
| User roles     | 3                           |
| Frontend       | Angular 22                  |
| Backend        | Node.js + Express           |
| Authentication | JWT + bcrypt                |
| Authorization  | RBAC                        |
| LLM            | Ollama Phi-3 Mini           |
| Database       | PostgreSQL                  |
| SQL validation | node-sql-parser + allowlist |
| Audit          | PostgreSQL audit table      |
| Deployment     | Docker Compose + NGINX      |
| RAM target     | 16 GB                       |

**Don't add Google login, SSO, Qdrant, Redis, Kafka or multiple agents yet.** They increase complexity without being necessary for your first enterprise-style demonstration.

My suggested implementation order is:

1. Build login and three roles.
2. Protect backend APIs with JWT and RBAC.
3. Connect Angular to the Text-to-SQL APIs.
4. Implement SQL validation and safe execution.
5. Add audit logging and query history.
6. Test the complete application using all three roles.

This will give you a strong portfolio project demonstrating Angular, Node.js, authentication, authorization, LLM integration, SQL security, PostgreSQL and Docker.

## System Architecture Overview

| Layer | Components | Responsibility |
| --- | --- | --- |
| **Entry** | NGINX | Reverse proxy, SSL termination |
| **Presentation** | Angular | Dashboard |
| **Application** | Node.js + Express | API, authentication, orchestration |
| **AI** | Ollama + Phi-3 | Natural language to SQL |
| **Database** | PostgreSQL | Customer, account, transaction data |
| **Security** | JWT, RBAC, SQL parser | Authentication and query validation |
| **Storage** | Docker volumes | Persistent database and model storage |
| **Networking** | Private + Egress | Network isolation and outbound connectivity |
| **Monitoring** | Logging, Prometheus, Grafana | Observability |
| **Backup** | pg_dump | Database recovery |

## Docker

| **Security feature** | **Purpose** |
| --- | --- |
| **Docker secrets** | Protect database passwords and JWT secrets |
| **`read_only: true`** | Restrict container filesystem writes where practical |
| **`no-new-privileges:true`** | Prevent processes from gaining additional privileges |
| **`cap_drop: [ALL]`** | Remove unnecessary Linux capabilities |
| **Non-root user** | Run application processes without root privileges |
| **Rate limiting** | Protect APIs from excessive requests |
| **CORS policy** | Restrict browser origins |
| **SQL query timeout** | Prevent expensive queries from running indefinitely |
| **SQL allowlist** | Restrict generated SQL to approved operations |

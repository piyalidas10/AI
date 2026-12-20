# **Security requirements for your Enterprise AI Data Assistant**

For your project, I recommend designing security around one fundamental principle:

**The LLM can suggest SQL, but the Node.js backend and PostgreSQL must control what actually gets executed and what data the user can access.**

Your application handles banking-style customer records, account balances and transactions. Therefore, security needs to cover both conventional enterprise application risks and AI-specific risks.

Your current architecture:

- Angular 22 – Frontend
- NGINX – Reverse proxy
- Node.js + Express – API gateway and orchestration
- Ollama + Phi-3 Mini – Local LLM
- PostgreSQL – Banking database
- `node-sql-parser` – SQL validation
- JWT + bcrypt – Authentication
- RBAC – Role-based access control
- Docker Compose – Container deployment

Below is the security blueprint I recommend.

## **1. Security architecture for your application**

**Users / Banking Help Desk Executives**

Login, MFA, authenticated sessions

**Edge Security**

WAF · DDoS Protection · HTTPS/TLS

**NGINX – Reverse Proxy**

Routing · Rate Limiting · Security Headers

**Private Application Environment**

Internal

**Angular 22**

XSS protection · CSP · Secure session handling

**Node.js + Express**

JWT · RBAC · Input validation · API security

**AI Security Gateway**

Prompt validation

SQL validation

Allowlist

Query limits

**Ollama**

SQL generation

**PostgreSQL**

Read-only execution

Node.js controls access to both services. The LLM does not receive database credentials.

**Data & Operational Security**

Encryption · Audit Logs · Monitoring · Backups · Alerts

The database and Ollama should never be directly accessible from the public internet. Only the required application entry point should be published.

## **2. Security controls you should implement**

### **A. Network and infrastructure security**

| Security                | Implementation in your project                           | Priority  |
| ----------------------- | -------------------------------------------------------- | --------- |
| WAF                     | Protect public HTTP endpoints                            | High      |
| NGINX                   | Reverse proxy and TLS termination                        | Essential |
| Docker private networks | Separate frontend, backend, database and AI connectivity | Essential |
| Private IPs             | Internal service communication                           | Essential |
| Firewall                | Restrict exposed ports                                   | Essential |
| DDoS protection         | Protect public-facing endpoints                          | High      |
| Network segmentation    | Prevent unnecessary service-to-service access            | High      |
| Egress filtering        | Restrict outbound traffic from containers                | Medium    |
| VPN / private access    | Restrict administrative access                           | Medium    |

**Recommended Docker network design:**

- `frontend-network`: NGINX, Angular and backend connectivity.
- `database-network`: Node.js and PostgreSQL.
- `ai-network`: Node.js and Ollama.

Publish only the NGINX port. Do not publish PostgreSQL `5432` or Ollama `11434` to the host in a production deployment.

### **B. Authentication and authorization security**

| Security           | Implementation                                               |
| ------------------ | ------------------------------------------------------------ |
| Authentication     | Verify the user's identity before granting access.           |
| JWT validation     | Validate signature, issuer, audience and expiration.         |
| RBAC               | Create roles such as Admin, Help Desk Executive and Auditor. |
| MFA                | Require additional verification for sensitive access.        |
| Password hashing   | Use bcrypt or Argon2id.                                      |
| Session management | Secure token expiration and refresh mechanisms.              |
| Least privilege    | Give each user only the permissions they require.            |
| API authorization  | Check permissions on every protected backend endpoint.       |
| Account throttling | Limit repeated login attempts.                               |

Important: Angular route guards are useful for the user interface, but they are not security enforcement. Node.js must independently verify authorization.

For a future bank-integrated version, prefer corporate SSO using OpenID Connect and MFA.

### **C. API and backend security**

| Security                 | Implementation                                                      |
| ------------------------ | ------------------------------------------------------------------- |
| Input validation         | Validate all incoming request bodies.                               |
| SQL injection prevention | Parameterized queries and strict SQL validation.                    |
| XSS prevention           | Output encoding and safe rendering.                                 |
| CSRF protection          | Protect cookie-authenticated requests.                              |
| CORS                     | Allow only trusted frontend origins.                                |
| Rate limiting            | Limit API calls per user and IP.                                    |
| Request size limits      | Restrict large payloads.                                            |
| SSRF protection          | Restrict server-side outbound requests.                             |
| Security headers         | Configure CSP, HSTS and other suitable headers.                     |
| Error handling           | Avoid exposing database credentials, SQL internals or stack traces. |

For SQL injection prevention, OWASP recommends parameterized queries and allowlists for SQL structures that cannot be parameterized. See the [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/).

### **D. Text-to-SQL and AI security — highest priority for your project**

This is where your application needs additional protection beyond a normal Angular + Node.js application.

| Security                    | What you should implement                                                        |
| --------------------------- | -------------------------------------------------------------------------------- |
| Prompt Injection Protection | Prevent user instructions from overriding SQL generation rules.                  |
| SQL AST Validation          | Parse generated SQL and inspect its structure.                                   |
| SQL Allowlisting            | Allow only approved schemas, tables, columns and operations.                     |
| Read-Only SQL Execution     | Permit only approved SELECT queries.                                             |
| Query Ownership Validation  | Ensure users can execute only their own generated query requests.                |
| Query Timeout               | Stop expensive or long-running queries.                                          |
| Row Limits                  | Restrict the amount of customer data returned.                                   |
| Sensitive Data Filtering    | Mask account numbers and sensitive customer information.                         |
| LLM Output Validation       | Validate generated SQL before execution and generated answers before display.    |
| Model Access Restriction    | Keep Ollama available only to authorized internal services.                      |
| Model Supply Chain Security | Use trusted model sources and controlled model updates.                          |
| AI Audit Logging            | Record questions, generated queries, validation results and execution decisions. |

OWASP's 2026 GenAI security guidance highlights prompt injection, sensitive information disclosure, excessive agency, unbounded consumption and improper output handling among important risks. See the [OWASP GenAI Security Project](https://genai.owasp.org/).

**Recommended Text-to-SQL execution flow**

1. **User submits a natural-language question**

   Example: Show the top 10 Kolkata customers with account balances above ₹50,000.
2. **Node.js authenticates and authorizes the user**

   Check JWT, role and data-access permissions.
3. **Prompt security and schema retrieval**

   Supply only approved database schema information to Phi-3.
4. **Ollama generates candidate SQL**

   Treat the generated SQL as untrusted input.
5. **SQL security validation**

   Parse SQL using `node-sql-parser`; check statement type, schema, tables, columns, functions and query limits.
6. **Store approved SQL on the backend**

   Generate a request ID and associate the SQL with the authenticated user.
7. **Angular receives request ID and SQL preview**

   The browser can display the SQL but cannot change the stored executable query.
8. **User requests execution**

   Node.js retrieves the stored SQL using the request ID and checks ownership, permissions and expiry.
9. **PostgreSQL executes using restricted credentials**

   Enforce read-only permissions, query timeout and row limits.
10. **Return filtered results**

    Mask sensitive data, record the audit event and display the result in Angular.

**Three especially important implementation rules:**

1. Never accept executable SQL directly from Angular. Accept a server-generated query ID instead.
2. Never give Ollama PostgreSQL credentials. Node.js alone should control database connectivity.
3. Never rely only on `node-sql-parser`. PostgreSQL permissions must independently prevent unauthorized operations.

For PostgreSQL, use a dedicated non-owner, non-superuser read-only role. Grant access only to approved tables or, preferably, controlled views. Where customer-level restrictions apply, consider [PostgreSQL Row-Level Security (RLS)](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).

### **E. Database and customer-data security**

| Security                  | What you should implement                                               |
| ------------------------- | ----------------------------------------------------------------------- |
| Database RBAC             | Separate database users by responsibility.                              |
| Read-only DB role         | Prevent application-level data modifications.                           |
| Row-Level Security        | Restrict which customer records each user can access, where applicable. |
| Column-level restrictions | Restrict access to sensitive columns.                                   |
| Data masking              | Mask account numbers, phone numbers and other sensitive fields.         |
| Encryption at rest        | Encrypt database files and backups.                                     |
| TLS in transit            | Encrypt database connections, especially across hosts.                  |
| Database auditing         | Track access and query execution.                                       |
| Backup encryption         | Protect backup files.                                                   |
| Backup recovery testing   | Verify backups can actually be restored.                                |
| Data retention            | Delete data when retention requirements expire.                         |

For your demo, create controlled views such as:

```sql
CREATE VIEW banking_demo.customer_support_view AS
SELECT
    customer_id,
    customer_name,
    city,
    masked_account_number
FROM banking_demo.customers;
```

Then grant the application role access to approved views rather than automatically granting access to every table and column.

### **F. Docker and container security**

| Security                  | What you should implement                                  |
| ------------------------- | ---------------------------------------------------------- |
| Non-root containers       | Run Node.js and other services without root privileges.    |
| Docker private networks   | Keep database and AI services internal.                    |
| No Docker socket mounting | Prevent containers from gaining Docker daemon control.     |
| Docker Secrets            | Avoid placing credentials in source code and image layers. |
| Read-only filesystem      | Restrict unnecessary filesystem writes.                    |
| Resource limits           | Control CPU and memory consumption.                        |
| Image scanning            | Detect vulnerable packages and base images.                |
| Trusted base images       | Use maintained, pinned images.                             |
| Capability restrictions   | Drop unnecessary Linux capabilities.                       |
| Container updates         | Patch vulnerable images and dependencies.                  |

For your 16 GB laptop, you do not need a complex container-security platform to start. Begin with private networks, non-root execution, protected secrets and resource limits.

### **G. DevSecOps and monitoring**

| Security           | What you should implement                                           |
| ------------------ | ------------------------------------------------------------------- |
| SAST               | Scan source code for security flaws.                                |
| DAST               | Test the running application for vulnerabilities.                   |
| SCA                | Scan third-party npm and Python dependencies.                       |
| Secret scanning    | Detect credentials accidentally committed to Git.                   |
| Container scanning | Identify vulnerable Docker images.                                  |
| SIEM               | Centralize and correlate security events in enterprise deployments. |
| IDS/IPS            | Detect and potentially block suspicious network activity.           |
| Audit logging      | Record user access and administrative changes.                      |
| Alerting           | Notify administrators about suspicious activity.                    |
| Incident response  | Define containment and recovery procedures.                         |

## **3. What should you implement first?**

Don't try to implement all 86 security controls at once. I recommend three phases.

### **Phase 1 – Essential security**

Start here. Implement before exposing your application to other users.

0 of 12 completed

- [ ] JWT authentication and password hashing
- [ ] RBAC and backend authorization
- [ ] NGINX reverse proxy and HTTPS
- [ ] Docker private networks
- [ ] No public PostgreSQL or Ollama ports
- [ ] Backend-owned SQL generation and execution
- [ ] SQL AST validation and allowlisting
- [ ] PostgreSQL read-only database role
- [ ] Query timeout and result row limits
- [ ] Input validation and API rate limiting
- [ ] Secrets outside source code
- [ ] Audit logging

### **Phase 2 – Enterprise hardening**

Prepare the application for a controlled enterprise deployment.

0 of 10 completed

- [ ] Corporate SSO and MFA
- [ ] WAF and DDoS protection
- [ ] TLS for internal service communication
- [ ] Container image vulnerability scanning
- [ ] SAST, DAST and dependency scanning
- [ ] Data masking and column-level restrictions
- [ ] PostgreSQL Row-Level Security where required
- [ ] Encrypted backups and restore testing
- [ ] Centralized security monitoring
- [ ] Incident response procedures

### **Phase 3 – Advanced production security**

For larger deployments and regulated environments.

0 of 9 completed

- [ ] Zero Trust architecture
- [ ] mTLS and service identity
- [ ] SIEM integration
- [ ] IDS/IPS and runtime threat detection
- [ ] KMS and centralized secrets management
- [ ] SBOM and image signing
- [ ] Penetration testing
- [ ] Formal disaster recovery and business continuity
- [ ] Security governance and periodic access reviews

## **4. Security testing scenarios you should perform**

A security implementation is not complete until you test whether the controls actually work.

| Test scenario                               | Expected result                                       |
| ------------------------------------------- | ----------------------------------------------------- |
| Access API without login                    | HTTP 401 Unauthorized                                 |
| Help Desk user accesses Admin API           | HTTP 403 Forbidden                                    |
| User submits modified SQL from browser      | Rejected; stored server-side SQL remains unchanged    |
| User executes another user's request ID     | HTTP 403 or 404                                       |
| User generates `DROP TABLE` SQL             | Rejected by SQL validator                             |
| User generates `DELETE` SQL                 | Rejected by SQL validator and database permissions    |
| User requests unlimited records             | Row limit enforced                                    |
| User submits prompt injection               | Cannot bypass backend SQL policies                    |
| User tries PostgreSQL public IP             | Connection blocked                                    |
| User tries Ollama public IP                 | Connection blocked                                    |
| User sends repeated API requests            | Rate limiting enforced                                |
| User requests sensitive account information | Only permitted and appropriately masked data returned |

## **5. Recommended security references**

Use these as your learning and implementation references:

1. [OWASP GenAI Security Project](https://genai.owasp.org/) – AI and LLM security.
2. [OWASP API Security Top 10](https://owasp.org/www-project-api-security/) – API security.
3. [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/) – Practical security implementation.
4. [PostgreSQL Row-Level Security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) – Database access control.
5. [Docker Engine Security](https://docs.docker.com/engine/security/) – Container security.

## **My final recommendation**

For your Enterprise AI Data Assistant, I would give the highest priority to these five areas:

**1. Identity security**

JWT, RBAC, MFA and backend authorization.

**2. Network security**

WAF, NGINX, private Docker networks and firewall restrictions.

**3. Database security**

Read-only DB role, approved views, RLS where required and data masking.

**4. AI security**

Prompt injection protection, SQL validation, execution control and output validation.

**5. Operational security**

Audit logs, vulnerability scanning, monitoring, backups and incident response.

**One important boundary:** Your current project is an enterprise-style learning implementation. These controls provide a strong learning foundation, but they do not certify it for real banking data or production banking use. That would require a formal threat model, independent security testing, organizational security approval and applicable regulatory reviews.

My suggested next step is to create a dedicated `SECURITY.md` for your project, documenting each control, its implementation location, configuration and test cases.

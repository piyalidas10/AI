# PRODUCTION

## Below is the corrected **AWS Multi-AZ Enterprise Architecture** using Angular, Node.js, PostgreSQL, Docker, NGINX and AWS ALB.

The diagram separates public and private subnets, shows different private IPs for application services, and maintains one public domain for users.

### **AWS Multi-AZ Enterprise Architecture**

```
                         INTERNET USERS
                               |
                               |
                               v
                     +--------------------+
                     |     Route 53       |
                     |   DNS Resolution   |
                     +--------------------+
                               |
                               v
                https://banking.example.com
                               |
                               v
              +--------------------------------+
              |       AWS APPLICATION LB       |
              |              ALB               |
              |                                |
              | HTTPS : 443                    |
              | SSL Certificate: AWS ACM       |
              | Health Checks                  |
              +--------------------------------+
                         /          \
                        /            \
                       v              v
     =====================================================
                       AWS VPC
     =====================================================

        AVAILABILITY ZONE A          AVAILABILITY ZONE B
        ===================          ===================

      +----------------------+    +----------------------+
      |    PUBLIC SUBNET A   |    |    PUBLIC SUBNET B   |
      |                      |    |                      |
      |       ALB Node       |    |       ALB Node       |
      +----------------------+    +----------------------+
                 |                           |
                 v                           v

      +----------------------+    +----------------------+
      |   PRIVATE APP A      |    |   PRIVATE APP B      |
      |                      |    |                      |
      |  ECS / EC2           |    |  ECS / EC2           |
      |                      |    |                      |
      |  +----------------+  |    |  +----------------+  |
      |  | NGINX          |  |    |  | NGINX          |  |
      |  | Private IP     |  |    |  | Private IP     |  |
      |  | 10.0.11.10     |  |    |  | 10.0.21.10     |  |
      |  +----------------+  |    |  +----------------+  |
      |         |            |    |         |            |
      |    +----+----+       |    |    +----+----+       |
      |    |         |       |    |    |         |       |
      |    v         v       |    |    v         v       |
      | Angular    Node.js   |    | Angular    Node.js   |
      | Container  Container |    | Container  Container |
      |    |         |       |    |    |         |       |
      | 10.0.11.11 10.0.11.12|    |10.0.21.11 10.0.21.12|
      |              |       |    |              |       |
      +--------------|-------+    +--------------|-------+
                     |                           |
                     |                           |
                     +-------------+-------------+
                                   |
                                   v

                  +--------------------------------+
                  |      PRIVATE DB SUBNETS        |
                  |                                |
                  |    AMAZON RDS POSTGRESQL       |
                  |                                |
                  |       MULTI-AZ DEPLOYMENT     |
                  |                                |
                  |   +------------------------+   |
                  |   | AZ-A: PRIMARY DB        |   |
                  |   | Read / Write            |   |
                  |   +------------------------+   |
                  |              |                 |
                  |      Synchronous Replication  |
                  |              |                 |
                  |   +------------------------+   |
                  |   | AZ-B: STANDBY DB        |   |
                  |   | Automatic Failover      |   |
                  |   +------------------------+   |
                  |                                |
                  +--------------------------------+
```

### **1. How requests flow**

| Request             | NGINX routing  | Destination |
| ------------------- | -------------- | ----------- |
| `/`                 | Frontend route | Angular     |
| `/customers`        | Frontend route | Angular     |
| `/api/customers`    | API route      | Node.js     |
| `/api/login`        | API route      | Node.js     |
| `/api/transactions` | API route      | Node.js     |

The important point is that the browser sees only:

`https://banking.example.com`

Internally, NGINX routes requests to different private services.

### **2. IP address allocation**

Each service has its own private IP.

| Component  | AZ-A         | AZ-B            |
| ---------- | ------------ | --------------- |
| NGINX      | 10.0.11.10   | 10.0.21.10      |
| Angular    | 10.0.11.11   | 10.0.21.11      |
| Node.js    | 10.0.11.12   | 10.0.21.12      |
| PostgreSQL | RDS endpoint | Standby in AZ-B |

These are illustrative IPs, not actual allocated addresses.

**Important:** With ECS using `awsvpc` networking, tasks receive their own private IPs. NGINX can communicate with Node.js through an internal ECS service-discovery name rather than hardcoding task IPs.

### **3. NGINX configuration**

Each AZ has an NGINX instance/container.

```
upstream angular_frontend {
    server angular:4200;
}

upstream node_backend {
    server nodejs:3000;
}

server {
    listen 80;

    location / {
        proxy_pass http://angular_frontend;
    }

    location /api/ {
        proxy_pass http://node_backend;
    }
}
```

The ALB forwards traffic to healthy NGINX targets. NGINX then routes requests to Angular or Node.js.

### **4. CSRF and cookie architecture**

Because both frontend and backend use the same public origin:

```
Angular:
https://banking.example.com/

Node.js:
https://banking.example.com/api/
```

You can configure:

```
res.cookie('__Host-access_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 900000
});
```

This provides a convenient same-origin authentication architecture. Continue using CSRF tokens or appropriate Origin validation for state-changing API requests.

### **5. AWS services used**

| AWS service         | Responsibility                   |
| ------------------- | -------------------------------- |
| Route 53            | Domain resolution                |
| ALB                 | External load balancing          |
| ACM                 | HTTPS certificate                |
| VPC                 | Private AWS network              |
| Public subnets      | ALB                              |
| Private app subnets | NGINX, Angular, Node.js          |
| ECS / EC2           | Docker container hosting         |
| ECR                 | Docker image registry            |
| RDS PostgreSQL      | Managed Multi-AZ database        |
| CloudWatch          | Logs and monitoring              |
| Secrets Manager     | Database credentials and secrets |

**My final architecture recommendation:** Route 53 → ALB → NGINX → Angular/Node.js → RDS PostgreSQL Multi-AZ.

This gives you one public domain, multiple private service IPs, same-origin cookie authentication, and application availability across two Availability Zones.

---

## NGINX Rate Limiting Behind a Load Balancer (X-Forwarded-For and Real IP)

When your application runs behind a load balancer or Cloudflare, NGINX rate limiting can break unless NGINX is told how to find the real client IP.

Architecture used in this note: Angular + Node.js + NGINX + AWS ALB.

### 1. What is the problem?

```
Users / Browsers
  User A (103.10.10.1)
  User B (103.10.10.2)
  User C (103.10.10.3)
        |
AWS Application Load Balancer (ALB)   private IP: 10.0.1.50
        |
NGINX   (rate limiting enabled)
        |
Node.js Backend API
```

| User   | Actual IP   |
| ------ | ----------- |
| User A | 103.10.10.1 |
| User B | 103.10.10.2 |
| User C | 103.10.10.3 |

But NGINX sees every request coming from `10.0.1.50` (the ALB private IP), because the ALB forwards the requests to NGINX.

If NGINX uses the immediate connection's source IP for rate limiting, it treats all users as the same client.

### 2. How does this break rate limiting?

Suppose NGINX allows a maximum of 10 requests per second per IP. User A sends 10 requests and User B sends 2.

| Request | IP seen by NGINX | Request count |
| ------- | ---------------- | ------------- |
| User A  | 10.0.1.50        | 1-10          |
| User B  | 10.0.1.50        | 11-12         |

Requests 11-12 get **429 Too Many Requests**, so User B is blocked even though they sent only two requests.

NGINX is limiting the ALB's IP instead of individual users' IPs.

### 3. What is X-Forwarded-For?

`X-Forwarded-For` is an HTTP request header used by proxies and load balancers to communicate the originating client's IP address.

```
GET /api/accounts HTTP/1.1
Host: banking.example.com
X-Forwarded-For: 103.10.10.1
```

With this header, NGINX can identify the original client IP.

### 4. How to fix it in NGINX

NGINX provides the `ngx_http_realip_module`, which replaces the apparent client address with the address supplied by a trusted proxy.

Example (`http` context shown for clarity):

```nginx
http {

    # Trust only your ALB's private network
    set_real_ip_from 10.0.1.50;

    # Read original client IP
    real_ip_header X-Forwarded-For;

    # Rate limit based on the real client IP
    limit_req_zone $binary_remote_addr
                   zone=api_limit:10m
                   rate=10r/s;

    server {
        listen 80;

        location /api/ {
            limit_req zone=api_limit burst=20 nodelay;

            proxy_pass http://backend:3000;
        }
    }
}
```

> If you put this in `conf.d/default.conf`, omit the outer `http { }` wrapper. Files in `conf.d` are already included inside the `http` block of `nginx.conf`.

| Directive             | Purpose                                                       |
| --------------------- | ------------------------------------------------------------- |
| `set_real_ip_from`    | Specifies trusted proxy IP addresses                          |
| `real_ip_header`      | Identifies the header containing the client IP                |
| `$binary_remote_addr` | Uses the resolved client IP as the rate-limit key             |
| `limit_req_zone`      | Defines the rate-limiting zone and request rate               |
| `limit_req`           | Applies the rate limit                                        |

> **Important:** Trust only your actual proxy infrastructure. Do not blindly trust `0.0.0.0/0` or arbitrary client-supplied forwarding headers. An ALB has multiple IPs (one per AZ/subnet, and they can change), so in practice use the trusted subnet CIDRs, for example the ALB's public subnets such as `10.0.1.0/24` and `10.0.2.0/24`. Also secure the backend so requests cannot bypass the ALB.

### 5. What happens after the fix?

| | User A | User B | User C |
| --- | --- | --- | --- |
| **Before** | blocked with 429 (all share ALB IP) | blocked with 429 | blocked with 429 |
| **After** | independent limit (103.10.10.1) | independent limit (103.10.10.2) | independent limit (103.10.10.3) |

### 6. How does this apply to an AWS production architecture?

| Component  | Responsibility                                     |
| ---------- | -------------------------------------------------- |
| Cloudflare | Edge protection, WAF, rate limiting                |
| AWS ALB    | Distributes traffic across application targets     |
| NGINX      | Reverse proxy, routing, additional rate limiting   |
| Node.js    | Application-level authorization and business logic |
| PostgreSQL | Data storage                                       |

- AWS ALB normally adds the `X-Forwarded-For` header. NGINX must be configured to trust the ALB before using that header for client identification.
- If Cloudflare is in front of the ALB, configure the trusted proxy chain carefully so the actual client IP is extracted rather than blindly trusting a spoofable header. When `X-Forwarded-For` contains a chain of IPs, `real_ip_recursive on;` makes NGINX skip trusted proxies and pick the last untrusted address.

## Interview takeaway

> When an application is behind a reverse proxy or load balancer, rate limiting based on the immediate connection IP can accidentally group all users together. Configure trusted proxy handling to identify the real client IP before applying per-client rate limits.

This is particularly important when deploying an Angular + Node.js banking application behind AWS ALB and NGINX.

See also: [`X-Real-IP.md`](./X-Real-IP.md)

---

## Can we run angular, nodejs & postgreesql with single entry-point IP/domain in AWS cloud using NGINX which can helps for csrf cookie settings sameSite: 'strict'?

Yes! You can run Angular, Node.js and PostgreSQL in AWS using a single public entry-point IP/domain with NGINX as a reverse proxy. This is a perfectly valid architecture, and it can simplify your CSRF cookie configuration.

In fact, for your Angular + Node.js enterprise application, I would recommend using a single-origin architecture rather than exposing separate frontend and backend domains.

There is one important distinction:
- Single public entry point: Yes.
- Single public IP: Yes, with a self-managed NGINX EC2 instance and Elastic IP.
- High availability across multiple AZs: A single NGINX EC2 instance is not sufficient. You need additional infrastructure.

### **How this helps with CSRF and SameSite cookies**

This is the most important part of your question.

Consider two different architectures.

**Architecture A: Separate domains**

```
Angular:
https://frontend.example.com

Node.js:
https://api.example.com
```

**Architecture B: Single origin**

```
Angular:
https://banking.example.com/

Node.js:
https://banking.example.com/api/
```

Architecture B is preferable when you want a simple same-origin cookie-based authentication design.

**Why?**

Because both Angular and Node.js communicate through the same browser origin:

| Property | Angular             | Node.js             |
| -------- | ------------------- | ------------------- |
| Protocol | HTTPS               | HTTPS               |
| Hostname | banking.example.com | banking.example.com |
| Port     | 443                 | 443                 |
| Origin   | Same                | Same                |

This avoids the need for cross-origin CORS configuration between your frontend and backend.

It also allows your authentication cookie to be scoped to the application host.

Importantly, **SameSite is a cookie security attribute, not an NGINX feature.** Node.js sets the cookie; NGINX simply proxies the HTTP response.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developer.mozilla.org\&sz=32)

### **4. Configure SameSite: Strict in Node.js**

For example, in Express:

```
app.set('trust proxy', 1);

res.cookie('access_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 15 * 60 * 1000
});
```

**Explanation:**

| Setting              | Purpose                                              |
| -------------------- | ---------------------------------------------------- |
| `httpOnly: true`     | JavaScript cannot read the authentication cookie     |
| `secure: true`       | Cookie is sent only over HTTPS                       |
| `sameSite: 'strict'` | Restricts cookie transmission in cross-site requests |
| `path: '/'`          | Cookie is available to both frontend and API paths   |
| `maxAge`             | Cookie expiration                                    |

You can also consider a `__Host-` cookie prefix, with `Secure`, `Path=/` and no `Domain` attribute.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developer.mozilla.org\&sz=32)

### **Can we achieve Multi-AZ with a single public IP?**

Here we need to distinguish two requirements.

**Option A: One EC2 + one Elastic IP**

Single point of failure

```
Route 53
    |
    v
Elastic IP (Single IP)
    |
    v
EC2 – AZ-A
    |
    +-- NGINX
    +-- Angular
    +-- Node.js
    +-- PostgreSQL
```

This works, but if AZ-A fails, your entire application becomes unavailable.

It is suitable for development, demonstrations and smaller deployments, but not ideal for enterprise high availability.

**Option B: Multi-AZ with one application domain**

Recommended for enterprise

```
             Users
               |
               v
       Route 53 DNS
               |
               v
       banking.example.com
               |
               v
        AWS ALB (HTTPS)
          /         \
         /           \
        v             v
     AZ-A             AZ-B
      |                 |
    NGINX             NGINX
      |                 |
   Angular           Angular
   Node.js           Node.js
      |                 |
      +--------+--------+
               |
               v
       RDS PostgreSQL
         Multi-AZ
```

Both AZs serve the same application hostname.

ALB has nodes in multiple AZs and its IP addresses are managed through its DNS name. You don't need to expose separate IPs for each application instance.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://docs.aws.amazon.com\&sz=32)

### **My recommendation for your application**

| Component               | Recommended deployment         |
| ----------------------- | ------------------------------ |
| Public entry point      | Route 53 + ALB                 |
| SSL                     | ACM                            |
| Reverse proxy           | NGINX                          |
| Angular                 | Docker container               |
| Node.js                 | Docker container               |
| PostgreSQL              | RDS Multi-AZ                   |
| Container orchestration | ECS                            |
| Availability            | Minimum two AZs                |
| Authentication          | HttpOnly cookie                |
| Cookie policy           | Secure + SameSite Strict       |
| CSRF protection         | CSRF token + Origin validation |

You don't actually need a separate NGINX container for every application service. You can use NGINX to serve Angular and proxy /api/* to Node.js, with ALB distributing traffic across NGINX instances in multiple AZs.

> **My final advice: Use one domain (banking.example.com) for Angular and Node.js, even if the infrastructure runs across multiple AZs. This gives you a clean browser security model without sacrificing AWS high availability.**

> The key is that single origin does not mean single server or single Availability Zone.

<img src="./imgs/AWS Multi-AZ Banking Architecture Diagram.png" />

Angular, Node.js and PostgreSQL do not share the same IP address just because they are connected through NGINX.

Instead:
- Each container/service can have its own private IP.
- NGINX provides a common application entry point and routes / to Angular and /api/* to Node.js.
- PostgreSQL has its own private database endpoint and is accessed directly by Node.js, not through NGINX.
- Both Availability Zones serve the same public domain through ALB.
So, we will show different private IPs, one public application domain, and Multi-AZ database availability.

The diagram below uses the AWS-style layout. One correction to keep in mind: ALB uses its managed DNS endpoint, not a fixed Elastic IP. The EC2/container private IPs are different in each AZ, while the browser sees one domain.
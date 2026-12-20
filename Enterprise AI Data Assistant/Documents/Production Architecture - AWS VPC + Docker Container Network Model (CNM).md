# **Production Architecture: AWS VPC + Docker Container Network Model (CNM)**

We'll use the **Enterprise AI Data Assistant** architecture as an example:

- Angular frontend
- NGINX reverse proxy
- Node.js backend
- PostgreSQL database
- Ollama (local LLM)

One important production distinction: Docker bridge networks normally operate on one Docker host. If your application spans multiple EC2 instances, you need a multi-host networking solution, such as an appropriate orchestrator networking layer or Docker Swarm overlay networking.

## **Understand the separation**

| AWS VPC Public Subnet                                  | AWS VPC Private Subnet                |
| ------------------------------------------------------ | ------------------------------------- |
| Internet-facing entry points                           | Application and data infrastructure   |
| Internet Gateway route                                 | No direct Internet Gateway route      |
| AWS WAF / Public ALB                                   | EC2 / ECS / Docker workloads          |
| Public IP for public-facing resources, where needed    | Private IP addresses                  |
| Receives external requests                             | Handles internal application traffic  |

## **Important production architecture detail**

There are two different networking layers here:

1. **AWS VPC networking:** Connects infrastructure across AWS using subnets, route tables, security groups and private IPs.
2. **Docker networking:** Connects containers running on a Docker host using bridge networks, endpoints and Docker DNS.

### **Additional AWS services**

- **IAM** – permissions for AWS resources
- **Secrets Manager** – database credentials
- **CloudWatch** – logs and monitoring
- **NAT Gateway** – controlled outbound internet access, if needed

### **Think of it this way**

- **VPC** = Your entire office campus.
- **Subnet** = Different buildings inside the campus.
- **Security Group** = Security permission at each building.
- **Docker Private Network** = Internal communication network inside one building.
- **Container** = Individual department inside that building.

### **Subnet and Docker network placement**

- **Public subnet:** Internet Gateway, public ALB.
- **Private application subnet:** NGINX, Angular, Node.js and Ollama containers.
- **Private database subnet:** PostgreSQL / Amazon RDS.
- **Docker `frontend_net`:** NGINX, Angular and Node.js.
- **Docker `backend_net`:** Node.js, PostgreSQL and Ollama.

### **Component recommendations**

| Component       | Recommendation                                                                           |
| --------------- | ---------------------------------------------------------------------------------------- |
| AWS WAF         | Associate with the public ALB.                                                           |
| ALB             | Forward traffic to NGINX in the private subnet.                                          |
| NGINX           | Use as an internal reverse proxy if ALB already handles public ingress.                  |
| Angular         | Can be served by NGINX; a separate Angular container isn't mandatory.                    |
| Node.js         | Keep in private infrastructure.                                                          |
| PostgreSQL      | Prefer Amazon RDS in private DB subnets for managed production databases.                |
| Ollama          | Keep private; use only if self-hosted AI is required.                                    |
| Docker networks | Use custom bridge networks for container-level isolation.                                |

### **What is correct?**

**Correct**

- Separating AWS VPC into Public and Private Subnets.
- Using AWS WAF to protect the public-facing application.
- Using an Application Load Balancer (ALB) as the public entry point.
- Running application containers on EC2/ECS in private subnets.
- Using separate Docker networks (`frontend_net` and `backend_net`).
- Connecting Node.js to both Docker networks.
- Keeping PostgreSQL inaccessible directly from the Internet.
- Using Docker DNS names instead of hardcoded container IPs.

---

# **Final Production Architecture: AWS VPC + Docker Container Network Model (CNM)**

Let's combine everything into one enterprise-style banking application architecture, including AWS networking, Docker networking, container communication, Docker CNM internals, practical commands and Docker Compose configuration.

We'll use your **Enterprise AI Data Assistant** as the example.

### **Application technology stack**

| Layer                | Technology                |
| -------------------- | ------------------------- |
| Cloud infrastructure | AWS VPC                   |
| Web protection       | AWS WAF                   |
| Traffic entry        | Application Load Balancer |
| Reverse proxy        | NGINX                     |
| Frontend             | Angular                   |
| Backend              | Node.js + Express         |
| Database             | PostgreSQL                |
| Local AI             | Ollama + Phi-3            |
| Containerization     | Docker + Docker Compose   |

# **1. Final production architecture diagram**

```
BANK EMPLOYEE
Browser · HTTPS
      |
      |  Internet traffic · HTTPS :443
      v
+------------------------------------------------------------------------------+
| AWS Cloud                                                                    |
| AWS VPC – 10.0.0.0/16                                                        |
|                                                                              |
|  +------------------------------------------------------------------------+  |
|  | PUBLIC SUBNET  10.0.1.0/24                                             |  |
|  |                                                                        |  |
|  |   Internet Gateway                                                     |  |
|  |         |                                                              |  |
|  |   AWS WAF  (Web Application Firewall)                                  |  |
|  |         |                                                              |  |
|  |   Application Load Balancer  (Public HTTPS entry point)                |  |
|  +---------|--------------------------------------------------------------+  |
|            |  Private IP · VPC internal routing                              |
|            v                                                                 |
|  +------------------------------------------------------------------------+  |
|  | PRIVATE APPLICATION SUBNET  10.0.2.0/24                                |  |
|  |                                                                        |  |
|  |  EC2 / ECS – Docker Host                                               |  |
|  |  Docker Engine + Docker Compose / Orchestrator                         |  |
|  |                                                                        |  |
|  |  NGINX Container (Reverse Proxy)                                       |  |
|  |  Receives requests forwarded by the ALB.                               |  |
|  |         |                                                              |  |
|  |  +--------------------------------------------------------------+      |  |
|  |  | Docker Network A – frontend_net  (Bridge network)            |      |  |
|  |  |                                                              |      |  |
|  |  |   Angular (Frontend :4200)      Node.js (Backend :3000)      |      |  |
|  |  |                                                              |      |  |
|  |  |  NGINX and Angular and Node.js can communicate on this       |      |  |
|  |  |  network.                                                    |      |  |
|  |  +-------------------------------|------------------------------+      |  |
|  |                                  |  Node.js has a second network       |  |
|  |                                  |  connection                         |  |
|  |  +-------------------------------|------------------------------+      |  |
|  |  | Docker Network B – backend_net  (Internal bridge network)    |      |  |
|  |  |                                                              |      |  |
|  |  |   PostgreSQL (5432)             Ollama (11434)               |      |  |
|  |  |                                                              |      |  |
|  |  |  Only containers connected to this network can use its       |      |  |
|  |  |  Docker DNS names.                                           |      |  |
|  |  +--------------------------------------------------------------+      |  |
|  +---------|--------------------------------------------------------------+  |
|            v                                                                 |
|  +------------------------------------------------------------------------+  |
|  | PRIVATE DATABASE SUBNET  10.0.3.0/24                                   |  |
|  |                                                                        |  |
|  |   Amazon RDS PostgreSQL                                                |  |
|  |   Private database endpoint · Port 5432                                |  |
|  |                                                                        |  |
|  |   Alternative deployment: PostgreSQL container on backend_net.         |  |
|  |   Do not expose its port publicly.                                     |  |
|  +------------------------------------------------------------------------+  |
+------------------------------------------------------------------------------+

Security controls:
AWS Security Groups · Network ACLs · Docker network isolation ·
JWT/RBAC · Restricted DB user · TLS · Audit logging
```

### **Important architecture notes**

- AWS Public and Private Subnets are AWS networking boundaries.
- Docker `frontend_net` and `backend_net` are container networking boundaries inside a Docker host.
- Node.js connects to both Docker networks.
- For this diagram, PostgreSQL is shown as Amazon RDS in a separate database subnet. If you use containerized PostgreSQL for your learning deployment, place it on `backend_net` instead.
- In production, use multiple Availability Zones and private application/database subnets for high availability.

# **2. Understand the two Docker networks**

Think of Docker networks as two separate office departments.

- `frontend_net` = Frontend department.
- `backend_net` = Backend department.

Each network is like a virtual switch. Containers connected to the same network can discover and communicate with each other.

## **Network A – frontend_net**

Frontend communication

```
Docker Network: frontend_net
Example subnet: 172.20.0.0/24

   +---------+     +---------+     +---------+
   |  NGINX  |     | Angular |     | Node.js |
   | Reverse |     |   UI    |     |   API   |
   |  proxy  |     |         |     |         |
   +---------+     +---------+     +---------+

These containers can resolve each other's Docker service names.
```

What happens?

1. User opens the banking application.
2. NGINX receives the request.
3. NGINX serves Angular's frontend.
4. Angular calls the Node.js API.
5. Node.js processes the request.

Example:

```
Browser
   |
   v
NGINX
   |
   v
Angular
   |
   v
Node.js
```

## **Network B – backend_net**

Backend communication

```
Docker Network: backend_net
Example subnet: 172.21.0.0/24 · Internal network

   +---------+     +------------+     +--------+
   | Node.js |     | PostgreSQL |     | Ollama |
   |   API   |     |  Database  |     |  LLM   |
   +---------+     +------------+     +--------+

Internal communication between application services.
```

What happens?

1. Node.js receives a request from Angular.
2. Node.js queries PostgreSQL for customer data.
3. Node.js can also send a prompt to Ollama.
4. Both services return their responses to Node.js.

Example:

```
Node.js
   |
   +------> PostgreSQL
   |
   +------> Ollama
```

## **Why does Node.js belong to both networks?**

This is the most important concept in this architecture.

```
frontend_net                         backend_net
NGINX + Angular + Node.js            Node.js + PostgreSQL + Ollama
              \                     /
               +-----  Node.js  ---+
          Node.js connects both networks
```

Node.js acts as a bridge between the frontend and backend application layers.

**Security benefit:** PostgreSQL does not need to join `frontend_net`. Therefore, the frontend containers cannot directly discover PostgreSQL through Docker DNS.

Note that network isolation alone does not prevent all possible access: additional routes, published ports, host access and firewall rules must also be controlled.

# **3. How Docker CNM works internally**

CNM stands for **Container Network Model**.

It describes how Docker connects containers to networks.

There are three important concepts:

**1. Network**

A virtual switch that allows connected containers to communicate.

Example: `frontend_net`

**2. Endpoint**

A connection between a container and a network.

Docker creates the network attachment and assigns network configuration, including an IP address.

**3. Sandbox**

The container's isolated networking environment. It includes network interfaces, IP configuration and routing information.

## **Internal working diagram**

Let's assume Node.js connects to both networks.

```
Node.js Container
+--------------------------------------------+
| Network Sandbox                            |
| Isolated networking environment            |
|                                            |
|   eth0  172.20.0.5  (frontend_net)         |
|   eth1  172.21.0.5  (backend_net)          |
+-------|------------------------|-----------+
        |                        |
   Endpoint A               Endpoint B
   frontend_net             backend_net
        |                        |
 Virtual Network A        Virtual Network B
```

Here is the important relationship:

```
Container
   |
   v
Network Sandbox
   |
   +---- eth0 ---- Endpoint A ---- frontend_net
   |
   +---- eth1 ---- Endpoint B ---- backend_net
```

Each network attachment provides a virtual network interface inside the container.

This is how one container can participate in multiple Docker networks.

# **4. How containers communicate**

Let's understand the communication using an actual banking application request.

Suppose the employee searches:

`Show the top 10 Kolkata customers with account balance above ₹50,000.`

## **Complete request flow**

1. **Browser → NGINX**

   Employee opens the application over HTTPS.
2. **NGINX → Angular**

   NGINX serves the Angular application. In a single-page application, Angular runs in the browser.
3. **Angular → Node.js**

   Angular sends an API request to the backend.
4. **Node.js → PostgreSQL**

   Backend executes an authorized, read-only database query.
5. **Node.js → Ollama**

   Backend optionally requests SQL generation from Phi-3.
6. **Node.js → Angular → Browser**

   Results are returned to the employee.

## **How does Node.js find PostgreSQL?**

You might expect to use a database IP address.

But Docker provides DNS-based service discovery on custom networks.

Example Node.js configuration:

```
const dbConfig = {
  host: "postgres",
  port: 5432,
  database: "text_to_sql_demo",
  user: "textsql_reader"
};
```

Here, `postgres` is the Docker Compose service name.

Docker DNS resolves it to the PostgreSQL container's current network IP.

```
Node.js
   |
   | DNS query: postgres
   v
Docker Embedded DNS
   |
   | Returns: 172.21.0.3
   v
PostgreSQL
   |
   | TCP :5432
   v
Database response
```

The IP address is an example, not a fixed value.

**Remember:**

- Use service names, not container IPs.
- Containers must share a network to resolve one another through that network.
- A container connected to two networks can have two network interfaces.
- A Docker network alias can provide an alternative service name.

# **5. Docker commands – practical implementation**

Let's implement the same architecture on your Windows laptop using Docker Desktop.

## **Step 1 – Create Docker networks**

Create the frontend network:

```
docker network create frontend_net
```

Create the private backend network:

```
docker network create --internal backend_net
```

Why `--internal`?

It creates an isolated network without an external default gateway for normal outbound connectivity.

## **Step 2 – Check the networks**

```
docker network ls
```

Expected output (simplified):

```
NETWORK ID     NAME           DRIVER
123456         bridge         bridge
456789         frontend_net   bridge
789123         backend_net    bridge
```

## **Step 3 – Create containers**

Start NGINX:

```
docker run -d \
  --name nginx \
  --network frontend_net \
  nginx:alpine
```

Start Node.js:

```
docker run -d \
  --name backend \
  --network frontend_net \
  node:22-alpine
```

Connect Node.js to the second network:

```
docker network connect backend_net backend
```

Start PostgreSQL:

```
docker run -d \
  --name postgres \
  --network backend_net \
  -e POSTGRES_PASSWORD=change-me \
  -e POSTGRES_DB=text_to_sql_demo \
  postgres:17
```

Start Ollama:

```
docker run -d \
  --name ollama \
  --network backend_net \
  ollama/ollama
```

These commands illustrate networking. A complete runnable application also needs its application images, configuration, database initialization and health checks.

## **Step 4 – Inspect the network**

```
docker network inspect frontend_net
```

```
docker network inspect backend_net
```

You can see which containers are connected to each network.

## **Step 5 – Check the interfaces**

```
docker exec -it backend sh
```

Inside the Node.js container:

```
ip addr
```

You should see two network interfaces (typically `eth0` and `eth1`).

## **Step 6 – Test DNS resolution**

Inside the backend container, use a suitable diagnostic image or install a DNS utility.

For example, with an Alpine-based diagnostic container:

```
docker run --rm \
  --network backend_net \
  alpine:3.21 \
  nslookup postgres
```

This should resolve the PostgreSQL container's name.

You can also test connectivity using:

```
docker exec backend sh
```

Then, if the image has the required tools:

```
ping postgres
```

Note: Some container images don't include `ping`, and ICMP availability isn't proof of application-level connectivity. Testing the actual TCP port is more useful.

## **Step 7 – Disconnect dynamically**

```
docker network disconnect backend_net backend
```

Now the backend container no longer has a connection to PostgreSQL through `backend_net`.

Reconnect:

```
docker network connect backend_net backend
```

This demonstrates dynamic network attachment in Docker CNM.

# **6. How to apply this to your Docker Compose project**

Now let's translate the entire architecture into your existing **Enterprise AI Data Assistant** project.

Instead of manually creating networks and containers, Docker Compose will create and manage them automatically.

## **A. Project structure**

```
Enterprise-AI-Data-Assistant/
│
├── docker-compose.yml
│
├── nginx/
│   ├── Dockerfile
│   └── nginx.conf
│
├── frontend/
│   └── Dockerfile
│
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│
└── database/
    └── init.sql
```

## **B. Docker Compose configuration**

This example uses containerized PostgreSQL for your local learning environment.

```yaml

services:

  # 1. NGINX - Reverse Proxy
  nginx:
    build: ./nginx
    ports:
      - "80:80"
    depends_on:
      - frontend
      - backend
    networks:
      - frontend_net

  # 2. Angular Frontend
  frontend:
    build: ./frontend
    expose:
      - "4200"
    networks:
      - frontend_net

  # 3. Node.js Backend
  backend:
    build: ./backend
    expose:
      - "3000"
    environment:
      DB_HOST: postgres
      DB_PORT: 5432
      DB_NAME: text_to_sql_demo
      DB_USER: textsql_reader
      OLLAMA_URL: http://ollama:11434
      OLLAMA_MODEL: phi3
    depends_on:
      - postgres
      - ollama
    networks:
      - frontend_net
      - backend_net

  # 4. PostgreSQL Database
  postgres:
    image: postgres:17
    environment:
      POSTGRES_DB: text_to_sql_demo
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres-data:/var/lib/postgresql/data
    expose:
      - "5432"
    networks:
      - backend_net

  # 5. Ollama LLM
  ollama:
    image: ollama/ollama
    volumes:
      - ollama-data:/root/.ollama
    expose:
      - "11434"
    networks:
      - backend_net

# Docker networks
networks:

  frontend_net:
    driver: bridge

  backend_net:
    driver: bridge
    internal: true

# Persistent storage
volumes:

  postgres-data:
  ollama-data:

```

For this example, configure the database credentials and create the restricted `textsql_reader` user through database initialization. The Compose environment above uses the PostgreSQL administrative account for initial container setup; your Node.js application must use the restricted reader account.

## **C. Understand the network configuration**

This is the most important section of the Compose file.

```yaml
networks:

  frontend_net:
    driver: bridge

  backend_net:
    driver: bridge
    internal: true
```

What does it mean?

| Configuration    | Meaning                                             |
| ---------------- | --------------------------------------------------- |
| `frontend_net`   | Creates a custom Docker bridge network              |
| `backend_net`    | Creates another custom bridge network               |
| `internal: true` | Isolates backend network from external connectivity |
| `driver: bridge` | Connects containers on the same Docker host         |

Now look at the network assignments.

```yaml
nginx:
  networks:
    - frontend_net

frontend:
  networks:
    - frontend_net

backend:
  networks:
    - frontend_net
    - backend_net

postgres:
  networks:
    - backend_net

ollama:
  networks:
    - backend_net
```

This configuration automatically creates the following network topology:

**Compose-generated network topology**

```
frontend_net                         backend_net
  NGINX                                Node.js
  Angular                              PostgreSQL
  Node.js                              Ollama

Node.js belongs to both networks
```

## **D. Run your application**

Start all services:

```
docker compose up -d --build
```

Check running containers:

```
docker compose ps
```

Check networks:

```
docker network ls
```

Inspect your Compose-generated frontend network:

```
docker network inspect enterprise-ai-data-assistant_frontend_net
```

The actual network name depends on your Compose project name.

Check the backend network:

```
docker network inspect enterprise-ai-data-assistant_backend_net
```

Check application logs:

```
docker compose logs -f backend
```

## **E. Important production considerations**

Your local Compose example and actual AWS deployment have some differences:

| Local learning                | AWS production                                  |
| ----------------------------- | ----------------------------------------------- |
| Docker Compose                | ECS / Kubernetes / managed orchestration        |
| Docker bridge network         | Container networking within the host/task       |
| Local PostgreSQL container    | Amazon RDS PostgreSQL                           |
| `localhost:80` published port | ALB HTTPS listener                              |
| Docker environment variables  | AWS Secrets Manager / secure configuration      |
| Single Docker host            | Multiple Availability Zones                     |
| Local Ollama                  | Private AI infrastructure or managed AI service |

A few important adjustments:

1. `internal: true` prevents Ollama from reaching the Internet to download models. Preload the Phi-3 model or provide a separately controlled model-download process.
2. Do not publish PostgreSQL or Ollama ports to the host in production.
3. Add health checks, restart policies, resource limits and proper secrets management.
4. In a production deployment using RDS, remove the PostgreSQL container and configure Node.js with the private RDS endpoint. Docker DNS will not resolve an RDS endpoint using the service name `postgres`.
5. If you deploy NGINX behind an ALB, configure the ALB target group and security groups to allow only the required traffic to NGINX.

# **7. Final revision – concepts you must understand**

| Topic            | What you should understand                                           |
| ---------------- | -------------------------------------------------------------------- |
| AWS VPC          | Private network boundary for AWS infrastructure                      |
| Public subnet    | Contains public-facing infrastructure such as an internet-facing ALB |
| Private subnet   | Contains internal application and database infrastructure            |
| Docker CNM       | Model for connecting containers to networks                          |
| Sandbox          | Isolated container networking environment                            |
| Endpoint         | Connection between container and network                             |
| Bridge network   | Single-host Docker network                                           |
| Embedded DNS     | Resolves container/service names                                     |
| Network alias    | Alternative network-specific service name                            |
| Internal network | Network isolated from external connectivity                          |
| Overlay network  | Docker networking across multiple hosts                              |
| CNI              | Container Network Interface commonly used by Kubernetes              |

## **8. Test your understanding**

**Docker networking knowledge check** – 5/5 answered

**1. Which container belongs to both frontend_net and backend_net?**

- NGINX
- Angular
- **Node.js** ✔ Correct
- PostgreSQL

Node.js receives frontend requests and communicates with PostgreSQL and Ollama.

**2. What does a Docker endpoint represent?**

- A database connection
- **A container's connection to a Docker network** ✔ Correct
- A public IP address
- An NGINX route

An endpoint attaches a container to a network.

**3. How does Node.js resolve the PostgreSQL container?**

- Hardcoded IP
- Public DNS
- **Docker embedded DNS using service name** ✔ Correct
- AWS WAF

Docker DNS resolves the Compose service name `postgres`.

**4. Which AWS component provides the public HTTPS entry point in this architecture?**

- PostgreSQL
- Docker bridge
- **Application Load Balancer** ✔ Correct
- Ollama

The internet-facing ALB accepts public traffic and forwards it to private application targets.

**5. What does `internal: true` do in Docker Compose?**

- Makes a container public
- **Creates an isolated network without external connectivity** ✔ Correct
- Enables overlay networking
- Enables port publishing

An internal Docker network is isolated from external network connectivity.

### **Result: 5 / 5 correct**

**My recommended learning sequence:** First implement the two Docker bridge networks on your laptop. Verify Node.js can resolve PostgreSQL but NGINX cannot. Then understand AWS VPC routing, public/private subnets and Security Groups. Finally combine both in the production architecture.

That will give you a strong foundation in real-world enterprise application networking.

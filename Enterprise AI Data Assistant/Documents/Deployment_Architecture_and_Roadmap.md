# How Does Deployment Work in a Real Application?

Applied to the **Enterprise AI Data Assistant** project.

## 1. Project Components

| Layer | Technology |
|-------|------------|
| Frontend | Angular |
| Backend | Node.js + Express |
| LLM runtime | Ollama + Phi-3 Mini |
| Database | PostgreSQL |

## 2. Deployment Architecture (Local / Docker)

Use case: **Bank Help Desk Executive** querying banking demo data.

```mermaid
flowchart TD
    A[Browser / Angular Dashboard] --> B[NGINX Reverse Proxy<br/>Single entry point / HTTPS]
    B --> C[Node.js + Express API<br/>Authentication / RBAC / Agent orchestration]
    C --> D[AI Agent<br/>Intent analysis → Schema retrieval → SQL generation → Validation<br/>Read-only execution]
    D --> E[Ollama<br/>Phi-3 Mini LLM]
    D --> F[(PostgreSQL<br/>Banking demo data)]
```

*Illustrative deployment architecture based on the local project.*

## 3. Cloud Deployment (AWS)

For cloud deployment, replace the local infrastructure with AWS-managed services:

| Local component | AWS equivalent |
|-----------------|----------------|
| Angular (served by NGINX) | S3 + CloudFront |
| Node.js + Express API | ECS or Lambda |
| Ollama + Phi-3 Mini | Amazon Bedrock (foundation model) |
| PostgreSQL | Amazon RDS |
| Authentication | Amazon Cognito |

```mermaid
flowchart TD
    U[Browser] --> CF[CloudFront + S3<br/>Angular app]
    U --> API[ECS / Lambda<br/>Node.js + Express API]
    API --> COG[Amazon Cognito<br/>Authentication]
    API --> BR[Amazon Bedrock<br/>Foundation model]
    API --> RDS[(Amazon RDS<br/>PostgreSQL)]
```

## 4. Why Use Cloud Services?

| Benefit | Explanation |
|---------|-------------|
| Scalability | Handle increasing user requests |
| Reliability | Managed infrastructure and availability features |
| Readiness | Deployment and operational capabilities |
| Integration | Connect applications, databases and AI services |
| Monitoring | Track application performance and errors |

> **Caveat:** Cloud services don't automatically guarantee reliability or scalability. You still need appropriate architecture, security, monitoring and capacity planning.

## 5. Learning Roadmap

Recommended order of deployment:

1. **Local deployment**
   Run the AI agent using FastAPI or Node.js and Ollama.
2. **Containerization**
   Package the agent and its dependencies using Docker.
3. **Application integration**
   Connect the agent to Angular through REST APIs or streaming.
4. **Cloud deployment**
   Deploy the application using AWS ECS, Lambda or other suitable compute services.
5. **AI operations (LLMOps / AgentOps)**
   Introduce monitoring, tracing, evaluation, security and cost management.

## 6. Key Takeaway

You **don't need AWS** to deploy an AI agent. You can deploy one locally using Docker and expose it through an API. Cloud platforms simply provide managed infrastructure and additional operational capabilities.

## 7. Recommendation

First deploy the existing Enterprise AI Data Assistant **locally using Docker Compose**. Once that works, migrate the same architecture to AWS. This helps you understand what AWS is actually managing behind the scenes.

## Related Documents

- [Docker_Compose_Complete_Practical_Guide.md](Docker_Compose_Complete_Practical_Guide.md)
- [Docker_commands.md](Docker_commands.md)
- [Local_vs_Production_Architecture.md](Local_vs_Production_Architecture.md)
- [Production_setup.md](Production_setup.md)
- [Production-security-checklist.md](Production-security-checklist.md)

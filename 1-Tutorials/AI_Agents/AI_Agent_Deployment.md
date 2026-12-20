# AI Agent Deployment

This section explains **how to deploy an AI agent so that real users or applications can interact with it**, rather than keeping it inside a Jupyter Notebook.

The examples use a local AI agent and the Enterprise AI Data Assistant project.

## 1. Why Do We Need Agent Deployment?

During development, an AI agent might run inside a Jupyter Notebook.

```mermaid
flowchart TD
    A[Development environment<br/>Jupyter Notebook] --> B[Python AI Agent<br/>LLM + Tools + Memory + Reasoning]
```

Only the developer directly interacts with the agent. Real users need a way to access it, for example:

- A customer wants to ask questions through a website.
- A bank employee wants to retrieve customer account information.
- A student wants to ask questions inside an online learning platform.
- An automated backend agent processes incoming requests without a chat interface.

Therefore, we need to deploy the agent into an application environment.

## 2. Two Ways to Deploy AI Agents

### Option 1: Interactive AI Agent

Users interact directly with the agent through a UI.

- Website chatbot
- Learning platform Q&A
- Banking support assistant

### Option 2: Background AI Agent

The agent operates without direct user interaction.

- Document processing
- Automated report generation
- Fraud alert investigation
- Background workflow automation

The important difference is the **interaction model**, not necessarily the underlying AI technology.

## 3. AWS Services for AI Agent Deployment

AWS provides several services that can help deploy and operate AI-powered applications.

### 3.1 AWS Lambda

Serverless compute service. You can execute backend code in response to events without managing servers.

*Example:* A user submits a question, and Lambda invokes your agent workflow.

### 3.2 Amazon Bedrock

Managed service for accessing foundation models and building generative AI applications and agents.

*Example:* Your agent uses an LLM through Bedrock to answer customer queries and invoke permitted tools.

### 3.3 Amazon SageMaker AI

Managed platform for building, training, customizing and deploying machine learning models.

*Example:* Deploy a trained or customized ML model as an endpoint that your application can call.

### 3.4 Amazon Lex

Service for building conversational interfaces using voice and text.

*Example:* Build a customer-support chatbot that understands user questions and manages conversational flows.

> **Important distinction:** These services solve different problems. Bedrock provides foundation-model capabilities, Lambda executes code, SageMaker handles ML development and deployment, and Lex provides conversational interfaces.

| Service | Purpose |
|---------|---------|
| AWS Lambda | Execute code without managing servers |
| Amazon Bedrock | Foundation models and generative AI agents |
| Amazon SageMaker AI | Build, customize and deploy ML models |
| Amazon Lex | Voice and text conversational interfaces |

## 4. How Does Deployment Work in a Real Application?

Consider the Enterprise AI Data Assistant project. It has:

- Angular frontend
- Node.js + Express backend
- Ollama + Phi-3 Mini
- PostgreSQL database

The application could follow this architecture:

### Enterprise AI Agent Deployment

```mermaid
flowchart TD
    A[Bank Help Desk Executive<br/>Browser / Angular Dashboard] --> B[NGINX Reverse Proxy<br/>Single entry point / HTTPS]
    B --> C[Node.js + Express API<br/>Authentication / RBAC / Agent orchestration]
    C --> D[AI Agent<br/>Intent analysis → Schema retrieval → SQL generation → Validation<br/>Read-only execution]
    D --> E[Ollama<br/>Phi-3 Mini LLM]
    D --> F[(PostgreSQL<br/>Banking demo data)]
```

*Illustrative deployment architecture based on the local project.*

For cloud deployment, you could replace the local infrastructure with AWS-managed services:

| Local component | AWS equivalent |
|-----------------|----------------|
| Angular | S3 + CloudFront |
| Node.js API | ECS or Lambda |
| Foundation model | Amazon Bedrock |
| PostgreSQL | Amazon RDS |
| Authentication | Amazon Cognito |

## 5. Why Use Cloud Services?

| Benefit | Explanation |
|---------|-------------|
| Scalability | Handle increasing user requests |
| Reliability | Managed infrastructure and availability features |
| Readiness | Deployment and operational capabilities |
| Integration | Connect applications, databases and AI services |
| Monitoring | Track application performance and errors |

However, cloud services don't automatically guarantee reliability or scalability. You still need appropriate architecture, security, monitoring and capacity planning.

## 6. What Does This Mean for Your Learning Roadmap?

Since you are building local AI applications with Docker, Node.js, Angular and Ollama, approach deployment in this order:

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

**One important takeaway:** You don't need AWS to deploy an AI agent. You can deploy one locally using Docker and expose it through an API. Cloud platforms simply provide managed infrastructure and additional operational capabilities.

**Recommendation:** First deploy your existing Enterprise AI Data Assistant locally using Docker Compose. Once that works, migrate the same architecture to AWS. This will help you understand what AWS is actually managing behind the scenes.

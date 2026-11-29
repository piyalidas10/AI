# Text-to-SQL Using LLMs

Text-to-SQL is a technique where a user asks a question in normal English, and an LLM (Large Language Model) converts that question into an SQL query, executes it against a database, and returns the result in understandable language.

<img src="./Text-to-SQL Workflow Infographic.png" />

In simple words:

> You speak English → LLM generates SQL → Database executes SQL → You get the answer.

This tutorial walks through Text-to-SQL from a fresher-to-enterprise architecture perspective.

---

## 1. What problem does Text-to-SQL solve?

Earlier, developers or business analysts had to write SQL queries manually.

For example, suppose you have a banking database and want to know:

> "Show me all customers who have a balance greater than ₹50,000."

Previously, you would write:

```sql
SELECT customer_id, customer_name, balance
FROM customers
WHERE balance > 50000;
```

With Text-to-SQL, you simply ask the question in English. The LLM generates the SQL query for you.

---

## 2. How does Text-to-SQL work?

1. **User asks a question**
   "Show customers whose balance is above ₹50,000."
2. **LLM understands the question**
   Identifies tables, columns, filters and relationships.
3. **SQL query generation**
   Generates a `SELECT` query using database schema information.
4. **SQL validation and security**
   Checks permissions, allowed operations and query safety.
5. **Database executes SQL**
   PostgreSQL / MySQL / SQL Server.
6. **Natural-language response**
   "There are 125 customers with balances above ₹50,000."

---

## 3. How does the LLM know which tables and columns to use?

This is one of the most important concepts. Suppose your database has three tables:

**customers**

| customer_id | customer_name | city    |
|-------------|---------------|---------|
| 101         | Rahul         | Kolkata |
| 102         | Amit          | Mumbai  |

**accounts**

| account_id | customer_id | balance |
|------------|-------------|---------|
| 501        | 101         | 75000   |
| 502        | 102         | 30000   |

**transactions**

| transaction_id | account_id | amount |
|----------------|------------|--------|
| 9001           | 501        | 5000   |
| 9002           | 502        | 2000   |

The LLM needs to understand the database schema. For example:

- `customers.customer_id` is the primary key.
- `accounts.customer_id` is a foreign key.
- `accounts.account_id` is the primary key.
- `transactions.account_id` is a foreign key.

The LLM can use this schema information to generate `JOIN` queries.

User asks:

> "Show customer names and their account balances."

LLM generates:

```sql
SELECT
    c.customer_name,
    a.balance
FROM customers c
JOIN accounts a
    ON c.customer_id = a.customer_id;
```

Result:

| customer_name | balance |
|---------------|---------|
| Rahul         | 75000   |
| Amit          | 30000   |

Notice something important: the LLM generates the `JOIN` condition based on the database relationships. This is similar to the primary-key and foreign-key joins you have worked with previously.

---

## 4. What is the role of Metadata in Text-to-SQL?

Metadata is extremely important for Text-to-SQL. The LLM needs information about the database, not necessarily the entire database contents.

| Metadata             | Example                                |
|----------------------|----------------------------------------|
| Table name           | `customers`                            |
| Column name          | `customer_id`                          |
| Data type            | `INTEGER`                              |
| Primary key          | `customer_id`                          |
| Foreign key          | `accounts.customer_id`                 |
| Description          | Stores customer details                |
| Relationships        | `customers` → `accounts`               |
| Business definition  | Active customer means `status = ACTIVE` |

This information helps the LLM understand the database structure and business terminology.

For example, the user asks:

> "Show me active customers."

But the database contains:

```text
customers
---------
customer_id
customer_name
status
```

Metadata tells the LLM that an active customer means `status = 'ACTIVE'`. It can generate:

```sql
SELECT *
FROM customers
WHERE status = 'ACTIVE';
```

> **Important:** Metadata does not automatically mean a separate metadata database is required. Schema information can be retrieved from database catalogs, schema registries, documentation, or a dedicated metadata store.

---

## 5. What if the database has 1,000 tables?

This is where Text-to-SQL becomes more challenging. You should not send all 1,000 table definitions to the LLM for every question. Why?

- More input tokens.
- Higher LLM cost.
- More irrelevant context.
- Greater chance of selecting the wrong tables.
- Increased latency.

A better approach:

1. User asks a question.
2. Retrieve relevant table and column metadata.
3. Identify relevant relationships.
4. Send only the relevant schema to the LLM.
5. Generate SQL.

This is often called **Schema Retrieval** or **Schema Linking**.

For example, the user asks:

> "Show customers who made transactions above ₹10,000."

The system identifies these relevant tables:

- `customers`
- `accounts`
- `transactions`

It does not need to send information about unrelated tables such as `employees`, `branches`, `loans` or `credit_cards`.

---

## 6. Enterprise Text-to-SQL architecture

A typical architecture contains:

| Component          | Responsibility                              |
|--------------------|---------------------------------------------|
| Angular UI         | Accepts natural-language questions          |
| FastAPI            | Handles API requests                        |
| LLM                | Converts questions into SQL                 |
| Metadata Store     | Stores schema and business definitions      |
| Schema Retriever   | Finds relevant tables and relationships     |
| SQL Validator      | Checks generated SQL                        |
| Database           | Executes approved SQL                       |
| Response Formatter | Converts results into understandable answers |

For a local GenAI learning environment, you could build this with:

- **Angular 19** – frontend
- **FastAPI** – backend
- **Ollama + Phi-3** – local LLM
- **PostgreSQL** – relational database
- **SQLAlchemy** – database connectivity
- **LangChain** – LLM orchestration (optional)

---

## 7. Critical security considerations

Text-to-SQL can introduce serious security risks, especially in banking applications.

| Risk                              | Protection                                          |
|-----------------------------------|-----------------------------------------------------|
| LLM generates `DELETE` query      | Allow only approved read-only SQL                   |
| SQL injection                     | Use query validation and parameterization           |
| Unauthorized customer data        | Enforce database-level permissions                  |
| Access to another customer's account | Apply row-level security                         |
| Expensive queries                 | Query timeout and row limits                        |
| Sensitive columns exposed         | Column-level access control                         |

For example, if a customer asks:

> "Show me all bank customers' account balances."

The LLM must not be allowed to bypass authorization.

> **Important architectural rule:** Never trust the LLM as the security enforcement layer. Authorization must happen independently in the backend and database.

---

## 8. Text-to-SQL vs RAG

These are related GenAI techniques, but they solve different problems.

| Feature      | Text-to-SQL                | RAG                              |
|--------------|----------------------------|----------------------------------|
| Main purpose | Query structured data      | Retrieve information from documents |
| Data source  | SQL databases              | PDFs, Word files, knowledge bases |
| Retrieval    | SQL queries                | Semantic/vector search           |
| Output       | Database records           | Relevant document content        |
| Example      | Total customers in Kolkata | Explain bank loan policy         |

You can also combine both in one AI application. For example, a banking AI assistant:

- "What is the home loan eligibility policy?" → **RAG**
- "How many customers have active home loans?" → **Text-to-SQL**
- "Show customers with active loans who qualify under this policy." → Potentially **both RAG and Text-to-SQL**, with additional business-rule validation.

---

## 9. Practical learning project

Build a small **AI Database Assistant** as a local project.

Example user interface:

> **Ask your database a question**
>
> *Show all customers from Kolkata whose account balance is above ₹50,000.*

Build it in these phases:

1. Create `customers`, `accounts` and `transactions` tables in PostgreSQL.
2. Extract database metadata.
3. Connect Ollama with Phi-3.
4. Implement schema retrieval.
5. Generate SQL from natural-language questions.
6. Validate SQL before execution.
7. Execute SQL using a read-only database user.
8. Display results in Angular.

> **Recommendation:** Learn Schema Retrieval, Schema Linking, SQL Validation and Database Authorization carefully. These are the concepts that turn a simple Text-to-SQL demo into a production-ready enterprise AI system.

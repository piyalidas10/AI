# Database Security: Separate Reader and Application Users

This is an important part of the Text-to-SQL project's database security.

This guide explains what the two database users do and how to create them automatically when PostgreSQL starts for the first time.

The application should use **separate database identities for reading banking data and writing application audit records**.

## 1. Why do we need two PostgreSQL users?

Imagine the application is used by a bank help-desk executive.

The executive asks:

> Show the top 10 Kolkata customers with account balances above ₹50,000.

The Node.js backend generates SQL and executes it against PostgreSQL.

We don't want the LLM-generated SQL to have permission to modify customer records or delete transactions.

```text
Node.js Backend (database connection management)
        │
        ├── textsql_reader  (read-only)
        │     - SELECT
        │     - Read customers
        │     - Read accounts
        │     - Read transactions
        │     - No INSERT / UPDATE / DELETE
        │
        └── textsql_app  (application)
              - INSERT audit logs
              - Read query history
              - Update permitted audit fields
              - No banking data modification
```

## 2. Create the PostgreSQL initialization scripts

The project structure should look like this:

```text
database/
└── init/
    ├── 01-create-schema.sql
    ├── 02-create-tables.sql
    ├── 03-create-roles.sh
    └── 04-seed-data.sql
```

We use a shell script for creating database users because Docker Compose environment variables are not automatically substituted inside `.sql` files.

## 3. Create `03-create-roles.sh`

```bash
#!/bin/bash

set -e

echo "Creating PostgreSQL application roles..."

psql \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v ON_ERROR_STOP=1 \
  -v reader_password="$DB_READER_PASSWORD" \
  -v app_password="$DB_APP_PASSWORD" <<'SQL'

-- ---------------------------------------
-- 1. Create read-only database user
-- ---------------------------------------

CREATE ROLE textsql_reader
LOGIN
PASSWORD :'reader_password';

-- ---------------------------------------
-- 2. Create application database user
-- ---------------------------------------

CREATE ROLE textsql_app
LOGIN
PASSWORD :'app_password';

-- ---------------------------------------
-- 3. Reader permissions
-- ---------------------------------------

-- Allow access to banking_demo schema
GRANT USAGE ON SCHEMA banking_demo
TO textsql_reader;

-- Allow SELECT on existing tables
GRANT SELECT ON ALL TABLES IN SCHEMA banking_demo
TO textsql_reader;

-- Ensure future tables are also readable
ALTER DEFAULT PRIVILEGES
FOR ROLE postgres
IN SCHEMA banking_demo
GRANT SELECT ON TABLES TO textsql_reader;

-- ---------------------------------------
-- 4. Application permissions
-- ---------------------------------------

-- Allow access to schema
GRANT USAGE ON SCHEMA banking_demo
TO textsql_app;

-- Application can read and insert audit records
GRANT SELECT, INSERT
ON TABLE banking_demo.query_audit
TO textsql_app;

-- Allow sequence access if query_audit
-- uses SERIAL or an owned sequence
GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA banking_demo
TO textsql_app;

-- Future sequences created by postgres
ALTER DEFAULT PRIVILEGES
FOR ROLE postgres
IN SCHEMA banking_demo
GRANT USAGE, SELECT ON SEQUENCES TO textsql_app;

-- ---------------------------------------
-- 5. Explicitly prevent elevated privileges
-- ---------------------------------------

ALTER ROLE textsql_reader
NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;

ALTER ROLE textsql_app
NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;

-- ---------------------------------------
-- 6. Confirm role creation
-- ---------------------------------------

SELECT rolname, rolsuper, rolcreatedb, rolcreaterole
FROM pg_roles
WHERE rolname IN ('textsql_reader', 'textsql_app');

SQL

echo "PostgreSQL application roles created successfully."
```

> **Important:** This assumes `banking_demo.query_audit` already exists and the tables are owned by `postgres`. The script grants audit access only; it does not grant the application user permission to modify customer, account, or transaction records.

## 4. Docker Compose initialization order

The PostgreSQL container mounts this directory:

```yaml
volumes:
  - postgres-data:/var/lib/postgresql/data
  - ./database/init:/docker-entrypoint-initdb.d:ro
```

The official PostgreSQL Docker image executes initialization files in alphabetical order when the database is initialized for the first time.

**First-time PostgreSQL initialization**

1. **`01-create-schema.sql`** – Create the `banking_demo` schema.
2. **`02-create-tables.sql`** – Create customers, accounts, transactions and query_audit.
3. **`03-create-roles.sh`** – Create `textsql_reader` and `textsql_app`, then grant permissions.
4. **`04-seed-data.sql`** – Insert sample banking data.

Database initialization complete.

Make the shell script executable on Linux:

```bash
chmod +x database/init/03-create-roles.sh
```

On Windows, ensure Git preserves the executable bit, or set it using:

```bash
git update-index --chmod=+x database/init/03-create-roles.sh
```

## 5. Verify database permissions

After starting the application:

```bash
docker compose up -d --build
```

Connect to PostgreSQL:

```bash
docker exec -it textsql-postgres \
  psql -U postgres -d text_to_sql_demo
```

Check users:

```text
\du
```

Check table permissions:

```text
\dp banking_demo.*
```

Test the read-only user:

```sql
SET ROLE textsql_reader;

SELECT * FROM banking_demo.customers;

UPDATE banking_demo.customers
SET city = 'Kolkata';

RESET ROLE;
```

Expected:

- `SELECT` succeeds.
- `UPDATE` fails with a permission-denied error.

Test the application user:

```sql
SET ROLE textsql_app;

INSERT INTO banking_demo.query_audit
DEFAULT VALUES;

RESET ROLE;
```

The `INSERT` test assumes your audit table allows default values; otherwise use an `INSERT` with its actual required columns.

## 6. One security refinement (recommended)

For stricter least-privilege permissions, replace the broad reader grant with:

```sql
GRANT SELECT ON
    banking_demo.customers,
    banking_demo.accounts,
    banking_demo.transactions
TO textsql_reader;
```

Also, instead of granting access to every sequence in the schema, grant access only to the audit table's sequence if it has one.

This avoids giving either user unnecessary access to future tables or sequences.

## 7. What happens when you restart Docker?

| Command                  | Database initialization scripts                                   |
| ------------------------ | ----------------------------------------------------------------- |
| `docker compose up -d`   | Not rerun                                                         |
| `docker compose restart` | Not rerun                                                         |
| `docker compose down`    | Not rerun on next start                                           |
| `docker compose down -v` | Deletes database volume; scripts run again on next initialization |

> **Caution:** `docker compose down -v` deletes your persistent PostgreSQL data. Never use it on a database containing data you need to preserve.

## Recommendation

Keep these two database identities separate throughout the project. The LLM-generated SQL execution path should exclusively use `textsql_reader`, while the audit-writing path should use `textsql_app`. This is an important enterprise security design principle: **least privilege and separation of duties.**

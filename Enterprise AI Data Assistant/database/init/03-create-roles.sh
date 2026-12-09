
#!/bin/bash

set -e

echo "======================================"
echo " Creating PostgreSQL Application Roles"
echo "======================================"

psql \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v ON_ERROR_STOP=1 \
  -v reader_password="$DB_READER_PASSWORD" \
  -v app_password="$DB_APP_PASSWORD" <<'SQL'

-- ======================================
-- 1. Create Database Users
-- ======================================

CREATE ROLE textsql_reader
LOGIN
PASSWORD :'reader_password';

CREATE ROLE textsql_app
LOGIN
PASSWORD :'app_password';


-- ======================================
-- 2. Reader Permissions
-- ======================================

GRANT CONNECT ON DATABASE text_to_sql_demo
TO textsql_reader;

GRANT USAGE ON SCHEMA banking_demo
TO textsql_reader;

-- Read-only access to banking tables
GRANT SELECT ON
    banking_demo.customers,
    banking_demo.accounts,
    banking_demo.transactions
TO textsql_reader;


-- ======================================
-- 3. Application Permissions
-- ======================================

GRANT CONNECT ON DATABASE text_to_sql_demo
TO textsql_app;

GRANT USAGE ON SCHEMA banking_demo
TO textsql_app;

-- Read and insert audit records only
GRANT SELECT, INSERT
ON TABLE banking_demo.query_audit
TO textsql_app;


-- ======================================
-- 4. Audit Sequence Permissions
-- ======================================

-- Required if query_audit uses SERIAL
-- or an identity/sequence-backed column.

GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA banking_demo
TO textsql_app;


-- ======================================
-- 5. Restrict Elevated Privileges
-- ======================================

ALTER ROLE textsql_reader
NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;

ALTER ROLE textsql_app
NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;


-- ======================================
-- 6. Verify Roles
-- ======================================

SELECT
    rolname,
    rolsuper,
    rolcreatedb,
    rolcreaterole
FROM pg_roles
WHERE rolname IN (
    'textsql_reader',
    'textsql_app'
);

SQL

echo "======================================"
echo " PostgreSQL Roles Created Successfully"
echo "======================================"

\getenv reader_password DB_READER_PASSWORD
\getenv app_password DB_APP_PASSWORD

CREATE ROLE textsql_reader
LOGIN
PASSWORD :'reader_password';

CREATE ROLE textsql_app
LOGIN
PASSWORD :'app_password';

CREATE SCHEMA app;
CREATE SCHEMA banking_demo;

CREATE TABLE app.users (
    user_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email VARCHAR(254) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'ANALYST', 'VIEWER')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_users_email_normalized
    ON app.users (LOWER(email));

CREATE TABLE app.role_permissions (
    role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'ANALYST', 'VIEWER')),
    permission VARCHAR(30) NOT NULL CHECK (
        permission IN (
            'query:generate',
            'query:execute',
            'history:own',
            'history:all',
            'users:manage',
            'audit:read',
            'permissions:manage'
        )
    ),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by BIGINT REFERENCES app.users(user_id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role, permission)
);

CREATE TABLE app.query_requests (
    request_id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES app.users(user_id),
    question TEXT NOT NULL,
    generated_sql TEXT NOT NULL,
    validation_status VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (
        status IN ('PENDING', 'EXECUTING', 'SUCCESS', 'FAILED', 'REJECTED', 'EXPIRED')
    ),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    executed_at TIMESTAMPTZ
);

CREATE INDEX idx_query_requests_owner_created
    ON app.query_requests (user_id, created_at DESC);

INSERT INTO app.role_permissions (role, permission)
VALUES
    ('ADMIN', 'query:generate'),
    ('ADMIN', 'query:execute'),
    ('ADMIN', 'history:own'),
    ('ADMIN', 'history:all'),
    ('ADMIN', 'users:manage'),
    ('ADMIN', 'audit:read'),
    ('ADMIN', 'permissions:manage'),
    ('ANALYST', 'query:generate'),
    ('ANALYST', 'query:execute'),
    ('ANALYST', 'history:own'),
    ('VIEWER', 'query:generate'),
    ('VIEWER', 'history:own');

CREATE TABLE banking_demo.customers (
    customer_id INTEGER PRIMARY KEY,
    customer_name VARCHAR(100) NOT NULL,
    city VARCHAR(80),
    status VARCHAR(20)
);

CREATE TABLE banking_demo.accounts (
    account_id INTEGER PRIMARY KEY,
    customer_id INTEGER REFERENCES banking_demo.customers(customer_id),
    account_type VARCHAR(30),
    balance NUMERIC(14, 2)
);

CREATE TABLE banking_demo.transactions (
    transaction_id INTEGER PRIMARY KEY,
    account_id INTEGER REFERENCES banking_demo.accounts(account_id),
    amount NUMERIC(14, 2),
    transaction_type VARCHAR(20),
    transaction_date DATE
);

CREATE TABLE banking_demo.query_audit (
    audit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id UUID NOT NULL,
    user_id BIGINT REFERENCES app.users(user_id),
    question TEXT NOT NULL,
    generated_sql TEXT,
    validation_status VARCHAR(30),
    execution_status VARCHAR(30),
    execution_ms INTEGER,
    returned_rows INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_query_audit_user_created
    ON banking_demo.query_audit (user_id, created_at DESC);

CREATE INDEX idx_customers_city
    ON banking_demo.customers(city);

CREATE INDEX idx_accounts_customer
    ON banking_demo.accounts(customer_id);

CREATE INDEX idx_transactions_account
    ON banking_demo.transactions(account_id);

GRANT USAGE ON SCHEMA banking_demo TO textsql_reader;
GRANT USAGE ON SCHEMA app TO textsql_app;

GRANT SELECT ON
    banking_demo.customers,
    banking_demo.accounts,
    banking_demo.transactions
TO textsql_reader;

GRANT SELECT, INSERT, UPDATE ON app.users TO textsql_app;
GRANT SELECT, INSERT, UPDATE ON app.role_permissions TO textsql_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.query_requests TO textsql_app;

GRANT SELECT, INSERT ON banking_demo.query_audit TO textsql_app;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO textsql_app;
GRANT USAGE, SELECT ON SEQUENCE banking_demo.query_audit_audit_id_seq TO textsql_app;

ALTER ROLE textsql_reader
    IN DATABASE text_to_sql_demo
    SET search_path = banking_demo, public;

ALTER ROLE textsql_app
    IN DATABASE text_to_sql_demo
    SET search_path = app, banking_demo, public;

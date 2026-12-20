import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSQL } from '../src/services/sql-validator.service.js';
import { AppError } from '../src/utils/app-error.js';

test('accepts a single SELECT from an explicitly qualified allowed table', () => {
  assert.equal(
    validateSQL('SELECT c.customer_name FROM banking_demo.customers AS c;', 'ANALYST'),
    'SELECT c.customer_name FROM banking_demo.customers AS c',
  );
});

test('accepts joins when each table is explicitly qualified and allowed', () => {
  const sql = `
    SELECT c.customer_name, a.balance
    FROM banking_demo.customers c
    JOIN banking_demo.accounts a ON a.customer_id = c.customer_id
  `;
  assert.match(validateSQL(sql, 'ANALYST'), /JOIN banking_demo\.accounts/);
});

test('accepts an approved aggregate query', () => {
  assert.equal(
    validateSQL('SELECT COUNT(*) FROM banking_demo.accounts', 'ANALYST'),
    'SELECT COUNT(*) FROM banking_demo.accounts',
  );
});

test('rejects unqualified or non-allowlisted table references', () => {
  for (const sql of [
    'SELECT * FROM customers',
    'SELECT * FROM public.customers',
    'SELECT * FROM banking_demo.query_audit',
  ]) {
    assert.throws(() => validateSQL(sql, 'ANALYST'), (error) => error instanceof AppError && error.status === 400);
  }
});

test('rejects wildcard columns, unknown columns, subqueries, and unsafe functions', () => {
  for (const sql of [
    'SELECT * FROM banking_demo.customers',
    'SELECT password_hash FROM app.users',
    'SELECT (SELECT city FROM banking_demo.customers) FROM banking_demo.accounts',
    'SELECT pg_sleep(1) FROM banking_demo.customers',
    'SELECT c.customer_id FROM banking_demo.customers c JOIN banking_demo.accounts a ON customer_id = 1',
  ]) {
    assert.throws(() => validateSQL(sql, 'ANALYST'), (error) => error instanceof AppError && error.status === 400);
  }
});

test('rejects non-SELECT and stacked statements', () => {
  assert.throws(() => validateSQL('DELETE FROM banking_demo.customers', 'ANALYST'));
  assert.throws(() => validateSQL('SELECT * FROM banking_demo.customers; SELECT 1', 'ANALYST'));
});

test('rejects queries without an approved table and SQL comments', () => {
  assert.throws(() => validateSQL('SELECT 1', 'ANALYST'));
  assert.throws(() => validateSQL('SELECT * FROM banking_demo.customers -- comment', 'ANALYST'));
});

test('rejects unapproved CTE table references', () => {
  assert.throws(() => validateSQL(
    'WITH c AS (SELECT * FROM banking_demo.customers) SELECT * FROM c',
    'ANALYST',
  ));
});

test('rejects empty or oversized SQL', () => {
  assert.throws(() => validateSQL('   ', 'ANALYST'));
  assert.throws(() => validateSQL(`SELECT '${'x'.repeat(8000)}' FROM banking_demo.customers`, 'ANALYST'));
});

test('applies role-specific column policy', () => {
  const sql = 'SELECT a.balance FROM banking_demo.accounts AS a';
  assert.equal(validateSQL(sql, 'ANALYST'), sql);
  assert.throws(() => validateSQL(sql, 'VIEWER'), (error) => error instanceof AppError && error.status === 400);
  assert.equal(
    validateSQL('SELECT a.account_type FROM banking_demo.accounts AS a', 'VIEWER'),
    'SELECT a.account_type FROM banking_demo.accounts AS a',
  );
  assert.throws(() => validateSQL('SELECT 1', 'UNKNOWN'), (error) => error instanceof AppError && error.status === 403);
});
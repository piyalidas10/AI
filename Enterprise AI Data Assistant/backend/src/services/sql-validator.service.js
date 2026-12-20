import parserPackage from 'node-sql-parser';
import { config } from '../config.js';
import { AppError } from '../utils/app-error.js';
import { getAllowedColumns } from './data-policy.service.js';

const { Parser } = parserPackage;
const parser = new Parser();
const allowedFunctions = new Set([
  'abs',
  'avg',
  'coalesce',
  'count',
  'date_trunc',
  'lower',
  'max',
  'min',
  'nullif',
  'round',
  'sum',
  'upper',
]);

function reject(message) {
  throw new AppError(400, message, 'SQL_NOT_ALLOWED');
}

function inspectAst(node, root = true, countStarContext = false, state = { hasCountStar: false }) {
  if (!node || typeof node !== 'object') {
    return state;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      inspectAst(item, false, countStarContext, state);
    }
    return state;
  }

  if (node.type === 'select' && !root) {
    reject('Subqueries are not supported');
  }
  if (node.type === 'window_func' || node.type === 'cast' || node.type === 'type_cast') {
    reject('Window functions and explicit casts are not supported');
  }
  if (node.type === 'function') {
    const functionName = node.name?.name?.at(-1)?.value?.toLowerCase();
    if (!allowedFunctions.has(functionName)) {
      reject('The query uses a function that is not approved');
    }
  }
  if (node.type === 'aggr_func') {
    const functionName = node.name?.toLowerCase();
    if (!allowedFunctions.has(functionName)) {
      reject('The query uses an aggregate that is not approved');
    }
    if (functionName === 'count' && node.args?.expr?.type === 'star') {
      state.hasCountStar = true;
    }
  }
  if (node.type === 'star' && !countStarContext) {
    reject('Wildcard column selection is not allowed');
  }

  for (const [key, value] of Object.entries(node)) {
    if (key === 'with' && value) {
      reject('Common table expressions are not supported');
    }
    if (key === 'into' && value?.position) {
      reject('SELECT INTO is not allowed');
    }
    const childCountStarContext = countStarContext
      || (node.type === 'aggr_func' && node.name?.toLowerCase() === 'count' && key === 'args');
    inspectAst(value, false, childCountStarContext, state);
  }
  return state;
}

function validateColumns(sql, tables, ast, allowedColumns) {
  let columns;
  try {
    columns = parser.columnList(sql, { database: 'PostgreSQL' });
  } catch (error) {
    throw new AppError(400, 'SQL columns could not be validated', 'INVALID_SQL', { cause: error });
  }

  const referencedTables = new Set(tables.map((entry) => entry.split('::').at(-1)));
  const state = inspectAst(ast);

  for (const entry of columns) {
    const [, table, column] = entry.split('::');
    if (column === '(.*)' && state.hasCountStar) {
      continue;
    }
    if (!column || column === '(.*)') {
      reject('Wildcard column selection is not allowed');
    }

    if (table && table !== 'null') {
      if (!allowedColumns.get(table)?.has(column)) {
        reject('The query references a column that is not approved');
      }
      continue;
    }

    const matches = [...referencedTables].filter((tableName) => allowedColumns.get(tableName)?.has(column));
    if (matches.length !== 1) {
      reject('Columns must be valid and unambiguous in the approved tables');
    }
  }
}

/**
 * validateSQL parses and validates SQL against the data-scope policy of the given role.
 * @param {string} rawSQL - The SQL text to validate.
 * @param {string} role - The authenticated user's role.
 * @returns {string} The normalized, approved SQL.
 */
export function validateSQL(rawSQL, role) {
  const allowedColumns = getAllowedColumns(role);
  if (typeof rawSQL !== 'string') {
    throw new AppError(400, 'SQL must be a string', 'INVALID_SQL');
  }

  const sql = rawSQL
    .replace(/^```(?:sql)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!sql || sql.length > 8000 || /--|\/\*|\*\//.test(sql)) {
    throw new AppError(400, 'SQL is empty, too long, or contains comments', 'INVALID_SQL');
  }

  let ast;
  let tables;
  try {
    ast = parser.astify(sql, { database: 'PostgreSQL' });
    tables = parser.tableList(sql, { database: 'PostgreSQL' });
  } catch (error) {
    throw new AppError(400, 'SQL syntax is not valid PostgreSQL', 'INVALID_SQL', { cause: error });
  }

  const statements = Array.isArray(ast) ? ast : [ast];
  if (statements.length !== 1 || statements[0]?.type !== 'select') {
    reject('Only one SELECT statement is allowed');
  }
  const statement = statements[0];
  if (statement.with) {
    reject('Common table expressions are not supported');
  }
  if (!tables.length) {
    reject('The query must read from an approved database table');
  }

  for (const entry of tables) {
    const [, schema, table] = entry.split('::');
    if (schema !== config.schema || !allowedColumns.has(table)) {
      reject('Queries must reference approved, schema-qualified tables only');
    }
  }

  validateColumns(sql, tables, statement, allowedColumns);
  return sql.replace(/;+\s*$/, '');
}

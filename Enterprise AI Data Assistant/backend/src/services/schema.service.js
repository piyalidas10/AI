import { config } from '../config.js';
import { AppError } from '../utils/app-error.js';
import { getAllowedColumns } from './data-policy.service.js';
import { pool } from './database.service.js';

/**
 * getDatabaseSchema describes only the tables and columns the given role may access.
 * @param {string} role - The authenticated user's role.
 * @returns {Promise<string>} Schema text to send to the LLM.
 */
export async function getDatabaseSchema(role) {
  const allowedColumns = getAllowedColumns(role);
  let result;
  try {
    result = await pool.query(
      `SELECT table_name, column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = $1
         AND table_name = ANY($2::text[])
       ORDER BY table_name, ordinal_position`,
      [config.schema, [...allowedColumns.keys()]],
    );
  } catch (error) {
    throw new AppError(503, 'The database schema is unavailable', 'SCHEMA_UNAVAILABLE', { cause: error });
  }

  const tables = new Map();
  for (const row of result.rows) {
    if (!allowedColumns.get(row.table_name)?.has(row.column_name)) {
      continue;
    }
    const columns = tables.get(row.table_name) ?? [];
    columns.push(`${row.column_name} (${row.data_type})`);
    tables.set(row.table_name, columns);
  }

  if (tables.size === 0) {
    throw new AppError(503, 'The configured database schema has no queryable tables', 'SCHEMA_EMPTY');
  }

  return [...tables]
    .map(([table, columns]) => `Table ${config.schema}.${table}:\n- ${columns.join('\n- ')}`)
    .join('\n\n');
}

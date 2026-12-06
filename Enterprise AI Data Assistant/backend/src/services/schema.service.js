import { config } from '../config.js';
import { AppError } from '../utils/app-error.js';
import { pool } from './database.service.js';

export async function getDatabaseSchema() {
  let result;
  try {
    result = await pool.query(
      `SELECT table_name, column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = $1
         AND table_name = ANY($2::text[])
       ORDER BY table_name, ordinal_position`,
      [config.schema, ['customers', 'accounts', 'transactions']],
    );
  } catch (error) {
    throw new AppError(503, 'The database schema is unavailable', 'SCHEMA_UNAVAILABLE', { cause: error });
  }

  const tables = new Map();
  for (const row of result.rows) {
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

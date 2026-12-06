import pg from 'pg';
import { config } from '../config.js';
import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';

const { Pool } = pg;

export const pool = new Pool(config.database);
export const appPool = new Pool(config.appDatabase);

pool.on('error', (error) => {
  logger.error('Unexpected idle database client error', { code: error.code || error.name });
});

appPool.on('error', (error) => {
  logger.error('Unexpected idle application database client error', { code: error.code || error.name });
});

/**
 * executeQuery executes a SQL query against the database and returns the results, enforcing read-only access and query limits.
 * @param {string} sql - The SQL query to execute.
 * @returns {Promise<Object>} An object containing the query results, including columns, rows, rowCount, and whether the results were truncated.
 * @throws {AppError} Throws an AppError if the database is unavailable, the query fails, or the query exceeds execution time limits.
 */
export async function executeQuery(sql) {
  let client;
  try {
    client = await pool.connect();
  } catch (error) {
    throw new AppError(503, 'The database is unavailable', 'DATABASE_UNAVAILABLE', { cause: error });
  }

  let transactionStarted = false;
  try {
    await client.query('BEGIN READ ONLY');
    transactionStarted = true;
    await client.query(
      "SELECT set_config('statement_timeout', $1, true)",
      [`${config.queryTimeout}ms`],
    );

    const result = await client.query(`SELECT * FROM (${sql}) AS _limited_result LIMIT ${config.maxRows + 1}`);
    await client.query('COMMIT');
    transactionStarted = false;

    return {
      columns: result.fields.map((field) => field.name),
      rows: result.rows.slice(0, config.maxRows),
      rowCount: Math.min(result.rows.length, config.maxRows),
      truncated: result.rows.length > config.maxRows,
    };
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        logger.error('Failed to roll back query transaction', {
          code: rollbackError.code || rollbackError.name,
        });
      }
    }

    if (error instanceof AppError) {
      throw error;
    }
    if (error.code === '57014') {
      throw new AppError(408, 'The query exceeded the execution time limit', 'QUERY_TIMEOUT', { cause: error });
    }
    throw new AppError(400, 'The database could not execute this query', 'QUERY_FAILED', { cause: error });
  } finally {
    client.release();
  }
}

import { appPool } from './database.service.js';

function redactSql(sql) {
  if (typeof sql !== 'string') {
    return null;
  }
  return sql
    .replace(/'(?:''|[^'])*'/g, "'[REDACTED]'")
    .replace(/\b\d+(?:\.\d+)?\b/g, '?')
    .slice(0, 8000);
}

export async function saveAudit(data) {
  await appPool.query(
    `INSERT INTO banking_demo.query_audit
       (request_id, user_id, question, generated_sql, validation_status,
        execution_status, execution_ms, returned_rows)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      data.requestId,
      data.userId || null,
      typeof data.question === 'string' ? data.question.slice(0, 1000) : '',
      redactSql(data.sql),
      data.validationStatus,
      data.executionStatus,
      data.executionMs ?? null,
      data.returnedRows ?? null,
    ],
  );
}

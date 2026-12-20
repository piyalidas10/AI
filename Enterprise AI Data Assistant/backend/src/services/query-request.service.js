import { config } from '../config.js';
import { appPool } from './database.service.js';

/**
 * cleanupQueryRequests removes expired or completed query requests from the database to maintain performance and storage efficiency.
 * It deletes requests that are not in 'PENDING' or 'EXECUTING' status, have expired, or have been executing for more than 30 minutes.
 * @returns {Promise<void>} A promise that resolves when the cleanup operation is complete.
 * @throws {AppError} Throws an AppError if the database operation fails.
 */
export async function cleanupQueryRequests() {
  await appPool.query(
    `DELETE FROM app.query_requests
     WHERE status NOT IN ('PENDING', 'EXECUTING')
        OR expires_at <= NOW()
        OR (status = 'EXECUTING' AND created_at < NOW() - INTERVAL '30 minutes')`,
  );
}

/**
 * storeQueryRequest saves a new query request in the database with the provided details, setting its status to 'PENDING' and calculating its expiration time based on the configured TTL.
 * @param {Object} params - The parameters for the query request.
 * @param {string} params.requestId - The unique identifier for the query request.
 * @returns {Promise<Date>} A promise that resolves with the request's expiry timestamp.
 */
export async function storeQueryRequest({ requestId, userId, question, sql }) {
  await cleanupQueryRequests();
  const result = await appPool.query(
    `INSERT INTO app.query_requests
       (request_id, user_id, question, generated_sql, validation_status, status, expires_at)
     VALUES
       ($1, $2, $3, $4, 'APPROVED', 'PENDING',
        NOW() + ($5 * INTERVAL '1 minute'))
     RETURNING expires_at`,
    [requestId, userId, question, sql, config.queryRequestTtlMinutes],
  );
  return result.rows[0].expires_at;
}

/**
 * claimQueryRequest attempts to claim a pending query request for execution by updating its status to 'EXECUTING' if it is still valid and belongs to the specified user.
 * @param {string} requestId - The unique identifier of the query request to claim.
 * @param {string} userId - The ID of the user attempting to claim the query request.
 * @returns {Promise<Object|null>} A promise that resolves with the query request details if successfully claimed, or null if the request could not be claimed.
 * @throws {AppError} Throws an AppError if the database operation fails. 
 */
export async function claimQueryRequest(requestId, userId) {
  const result = await appPool.query(
    `UPDATE app.query_requests
     SET status = 'EXECUTING'
     WHERE request_id = $1
       AND user_id = $2
       AND status = 'PENDING'
       AND expires_at > NOW()
     RETURNING question, generated_sql, validation_status`,
    [requestId, userId],
  );
  return result.rows[0] ?? null;
}

/**
 * finishQueryRequest updates the status of a query request to indicate that it has completed execution, either successfully or with an error.
 * @param {string} requestId - The unique identifier of the query request to update.
 * @param {string} status - The final status of the query request, either 'COMPLETED' or 'FAILED'.
 * @returns {Promise<void>} A promise that resolves when the update operation is complete.
 * @throws {AppError} Throws an AppError if the database operation fails. 
 */
export async function finishQueryRequest(requestId, status) {
  await appPool.query(
    `UPDATE app.query_requests
     SET status = $2, executed_at = NOW()
     WHERE request_id = $1 AND status = 'EXECUTING'`,
    [requestId, status],
  );
}

/**
 * getQueryHistory retrieves the history of query requests for a specific user or all users, depending on the provided parameters.
 * It returns the most recent 200 query requests, ordered by creation time and audit ID.
 * @param {string} userId - The ID of the user whose query history is being requested.
 */
export async function getQueryHistory(userId, includeAll) {
  const result = await appPool.query(
    `SELECT a.audit_id, a.request_id, a.user_id, u.email, a.question,
            a.generated_sql, a.validation_status, a.execution_status,
            a.execution_ms, a.returned_rows, a.created_at
     FROM banking_demo.query_audit AS a
     LEFT JOIN app.users AS u ON u.user_id = a.user_id
     WHERE $1::boolean OR a.user_id = $2
     ORDER BY a.created_at DESC, a.audit_id DESC
     LIMIT 200`,
    [includeAll, userId],
  );
  return result.rows;
}

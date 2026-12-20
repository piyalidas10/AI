import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Router } from 'express';
import { requireCsrf } from '../middleware/csrf.middleware.js';
import { hasPermission, requireAnyPermission, requirePermission } from '../middleware/permissions.middleware.js';
import { saveAudit } from '../services/audit.service.js';
import { executeQuery } from '../services/database.service.js';
import { generateSQL } from '../services/ollama.service.js';
import { getQueryHistory, storeQueryRequest, claimQueryRequest, finishQueryRequest } from '../services/query-request.service.js';
import { getDatabaseSchema } from '../services/schema.service.js';
import { validateSQL } from '../services/sql-validator.service.js';
import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';

const router = Router();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * writeAudit is a helper function to save an audit record and handle errors.
 * @param {Object} data - The audit data to be saved.
 * @param {string} requestId - The unique identifier for the request.
 * @throws {AppError} Throws an AppError if the audit record cannot be saved.
 */
async function writeAudit(data, requestId) {
  try {
    await saveAudit(data);
  } catch (error) {
    logger.error('Audit write failed', { requestId, code: error.code || 'AUDIT_WRITE_FAILED' });
    throw new AppError(503, 'The audit record could not be saved', 'AUDIT_WRITE_FAILED', { cause: error });
  }
}

/**
 * @route POST /api/query/generate
 * @desc Generate SQL from a natural language question and store it for execution
 * @access Requires 'query:generate' permission and CSRF token
 */
router.post('/generate', requirePermission('query:generate'), requireCsrf, async (req, res, next) => {
  const started = performance.now();
  const requestId = randomUUID();
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  let sql = null;
  let validationStatus = 'REJECTED';

  try {
    if (!question || question.length > 1000) {
      throw new AppError(400, 'Question must contain 1–1000 characters', 'INVALID_QUESTION');
    }

    const schema = await getDatabaseSchema(req.user.role);
    const generatedSql = await generateSQL(question, schema);
    if (!generatedSql || generatedSql.toUpperCase() === 'CANNOT_ANSWER') {
      throw new AppError(422, 'Question cannot be answered from this schema', 'QUESTION_NOT_ANSWERABLE');
    }

    sql = validateSQL(generatedSql, req.user.role);
    validationStatus = 'APPROVED';
    const expiresAt = await storeQueryRequest({
      requestId,
      userId: req.user.userId,
      question,
      sql,
    });
    await writeAudit({
      requestId,
      userId: req.user.userId,
      question,
      sql,
      validationStatus,
      executionStatus: 'PREVIEW_GENERATED',
      executionMs: Math.round(performance.now() - started),
    }, requestId);
    res.json({
      requestId,
      sqlPreview: sql,
      status: 'READY_FOR_REVIEW',
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    try {
      await writeAudit({
        requestId,
        userId: req.user.userId,
        question,
        sql,
        validationStatus,
        executionStatus: 'GENERATION_FAILED',
        executionMs: Math.round(performance.now() - started),
        returnedRows: 0,
      }, requestId);
    } catch (auditError) {
      next(auditError);
      return;
    }
    next(error);
  }
});

/**
 * @route POST /api/query/execute
 * @desc Execute a stored query by request ID only; the request body must not carry SQL
 * @access Requires 'query:execute' permission and CSRF token
 */
router.post('/execute', requireCsrf, async (req, res, next) => {
  const started = performance.now();
  const suppliedId = typeof req.body?.requestId === 'string' ? req.body.requestId : '';
  const requestId = uuidPattern.test(suppliedId) ? suppliedId : randomUUID();
  let auditWritten = false;
  let storedRequest = null;
  let sql = null;
  let question = '';
  let validationStatus = 'REJECTED';
  let executionStatus = 'FAILED';

  try {
    if (!uuidPattern.test(suppliedId)) {
      throw new AppError(400, 'A valid request ID is required', 'INVALID_REQUEST_ID');
    }
    if (req.body && Object.hasOwn(req.body, 'sql')) {
      throw new AppError(400, 'SQL must not be submitted for execution', 'SQL_NOT_ACCEPTED');
    }
    if (!await hasPermission(req.user.role, 'query:execute')) {
      executionStatus = 'ROLE_DENIED';
      await writeAudit({
        requestId,
        userId: req.user.userId,
        validationStatus,
        executionStatus,
        executionMs: Math.round(performance.now() - started),
        returnedRows: 0,
      }, requestId);
      auditWritten = true;
      throw new AppError(403, 'Your role cannot execute queries', 'QUERY_EXECUTION_FORBIDDEN');
    }

    storedRequest = await claimQueryRequest(requestId, req.user.userId);
    if (!storedRequest) {
      executionStatus = 'REQUEST_UNAVAILABLE';
      throw new AppError(404, 'The query request is unavailable, expired, or already used', 'QUERY_REQUEST_UNAVAILABLE');
    }

    question = storedRequest.question;
    sql = storedRequest.generated_sql;
    if (storedRequest.validation_status !== 'APPROVED') {
      throw new AppError(400, 'The stored query is not approved', 'SQL_NOT_APPROVED');
    }

    sql = validateSQL(sql, req.user.role);
    validationStatus = 'APPROVED';
    const result = await executeQuery(sql);
    executionStatus = 'SUCCESS';
    try {
      await finishQueryRequest(requestId, 'SUCCESS');
    } catch (error) {
      throw new AppError(503, 'The query ran, but its request state could not be updated', 'QUERY_STATE_UPDATE_FAILED', {
        cause: error,
      });
    }
    await writeAudit({
      requestId,
      userId: req.user.userId,
      question,
      sql,
      validationStatus,
      executionStatus,
      executionMs: Math.round(performance.now() - started),
      returnedRows: result.rowCount,
    }, requestId);
    auditWritten = true;
    res.json({
      requestId,
      sql,
      executionMs: Math.round(performance.now() - started),
      ...result,
    });
  } catch (error) {
    let stateUpdateError = null;
    if (storedRequest && executionStatus !== 'SUCCESS') {
      try {
        await finishQueryRequest(requestId, validationStatus === 'APPROVED' ? 'FAILED' : 'REJECTED');
      } catch (updateError) {
        logger.error('Could not update query request state', {
          requestId,
          code: updateError.code || 'QUERY_STATE_UPDATE_FAILED',
        });
        stateUpdateError = new AppError(503, 'The query request state could not be updated', 'QUERY_STATE_UPDATE_FAILED', {
          cause: updateError,
        });
      }
    }
    if (!auditWritten) {
      try {
        await writeAudit({
          requestId,
          userId: req.user.userId,
          question,
          sql,
          validationStatus,
          executionStatus,
          executionMs: Math.round(performance.now() - started),
          returnedRows: 0,
        }, requestId);
        auditWritten = true;
      } catch (auditError) {
        next(auditError);
        return;
      }
    }
    next(stateUpdateError || error);
  }
});

/**
 * @route GET /api/query/history
 * @desc Retrieve the query history for the authenticated user or all users if permitted
 * @access Requires 'history:own' or 'history:all' permission
 */
router.get('/history', requireAnyPermission('history:own', 'history:all'), async (req, res, next) => {
  try {
    const includeAll = await hasPermission(req.user.role, 'history:all');
    const entries = await getQueryHistory(req.user.userId, includeAll);
    res.json({ entries });
  } catch (error) {
    next(new AppError(503, 'Query history is temporarily unavailable', 'HISTORY_UNAVAILABLE', { cause: error }));
  }
});

export default router;

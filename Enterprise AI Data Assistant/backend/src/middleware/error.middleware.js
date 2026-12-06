import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  const status = error instanceof AppError
    ? error.status
    : Number.isInteger(error.status) && error.status >= 400 && error.status < 500
      ? error.status
      : 500;
  const requestId = req.requestId;

  logger.error('API request failed', {
    requestId,
    method: req.method,
    path: req.path,
    code: error.code || 'INTERNAL_ERROR',
    message: error instanceof AppError ? error.publicMessage : 'Unexpected API error',
  });

  res.status(status).json({
    error: error instanceof AppError
      ? error.publicMessage
      : status === 413
        ? 'Request body is too large'
        : status >= 500
          ? 'Request could not be completed'
          : 'Request is invalid',
    requestId,
  });
}

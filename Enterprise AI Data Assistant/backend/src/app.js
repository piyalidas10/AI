import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import adminRoutes from './routes/admin.routes.js';
import authRoutes from './routes/auth.routes.js';
import { config } from './config.js';
import { requireAuth } from './middleware/auth.middleware.js';
import { errorHandler } from './middleware/error.middleware.js';
import { authLimiter, queryLimiter } from './middleware/rate-limit.middleware.js';
import queryRoutes from './routes/query.routes.js';
import { appPool, pool } from './services/database.service.js';
import { cleanupQueryRequests } from './services/query-request.service.js';
import { logger } from './utils/logger.js';

export const app = express();

// Disable the 'X-Powered-By' header to prevent exposing the server technology and reduce potential attack vectors.
app.disable('x-powered-by');

// Trust the first proxy in front of the application (e.g., a load balancer) to correctly handle secure cookies and client IP addresses.
app.set('trust proxy', config.trustProxy);

// Set a unique request ID for each incoming request to facilitate tracing and debugging across logs and services.
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
});

// Use Helmet to set various HTTP headers for security, including Content Security Policy, XSS protection, and others.
app.use(helmet());

// Use JSON body parsing middleware with a size limit of 20KB to prevent large payloads from overwhelming the server and to enforce strict JSON parsing.
app.use(express.json({ limit: '20kb', strict: true }));

/**
 * healthCheck is an endpoint that verifies the health of the API, including database connectivity and model availability.
 * It responds with a JSON object indicating the status of the API, database, and model.
 * @route GET /api/health
 * @access Public
 */
app.get('/api/health', async (req, res) => {
  try {
    await Promise.all([
      pool.query('SELECT 1'),
      appPool.query('SELECT 1')
    ]);

    res.json({
      status: 'UP',
      database: 'CONNECTED',
      model: config.model
    });

  } catch (error) {
    logger.error('Health check could not reach PostgreSQL', {
      requestId: req.requestId,
      message: error.message || error.code || error.name || 'Unknown database error',
    });

    res.status(503).json({
      status: 'DOWN',
      database: 'DISCONNECTED',
      requestId: req.requestId,
    });
  }
});

/**
 * /api/auth, /api/query, and /api/admin routes are mounted with appropriate rate limiting and authentication middleware.
 * The /api/auth route handles user authentication and CSRF token issuance.
 * The /api/query route handles SQL query generation and execution, requiring authentication.
 * The /api/admin route provides administrative functions for user management, requiring authentication and appropriate permissions.
 */
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/query', queryLimiter, requireAuth, queryRoutes);
app.use('/api/admin', queryLimiter, adminRoutes);
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found', requestId: req.requestId });
});
app.use(errorHandler);

/**
 * startServer initializes the Express server, sets up a periodic cleanup of expired query requests, and handles graceful shutdown on termination signals.
 * @returns {http.Server} The HTTP server instance. 
 */
export function startServer() {
  const server = app.listen(config.port, () => {
    logger.info('API listening', { port: config.port });
  });
  const cleanupTimer = setInterval(() => {
    // cleanupQueryRequests is called every 60 seconds to remove expired or completed query requests from the database.
    cleanupQueryRequests().catch((error) => {
      logger.error('Expired query cleanup failed', { code: error.code || error.name });
    });
  }, 60_000);
  cleanupTimer.unref();

  // Graceful shutdown logic to close the server and database connections on SIGINT or SIGTERM signals.
  async function shutdown(signal) {
    logger.info('Shutting down API', { signal });
    clearInterval(cleanupTimer);
    server.close(async (error) => {
      try {
        await Promise.all([pool.end(), appPool.end()]);
      } catch (poolError) {
        logger.error('Failed to close database pool', { message: poolError.message });
        process.exitCode = 1;
      }
      if (error) {
        logger.error('Failed to close HTTP server', { message: error.message });
        process.exitCode = 1;
      }
    });
  }

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer();
}

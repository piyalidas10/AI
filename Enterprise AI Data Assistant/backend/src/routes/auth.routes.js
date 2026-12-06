import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { requireAuth, setAccessCookie, clearAuthCookies } from '../middleware/auth.middleware.js';
import { csrfCookieOptions, issueCsrfToken, requireCsrf } from '../middleware/csrf.middleware.js';
import { appPool } from '../services/database.service.js';
import { AppError } from '../utils/app-error.js';

const router = Router();
const dummyPasswordHash = bcrypt.hashSync(randomBytes(32).toString('hex'), 12);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @route GET /api/csrf
 * @desc Issue a CSRF token and set it in a cookie
 * @access Public
 */
router.get('/csrf', (_req, res) => {
  const csrfToken = issueCsrfToken();
  res.cookie('XSRF-TOKEN', csrfToken, csrfCookieOptions());
  res.json({ csrfToken });
});

/**
 * @route POST /api/login
 * @desc Authenticate a user and issue a JWT access token
 * @access Public
 */
router.post('/login', requireCsrf, async (req, res, next) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!emailPattern.test(email) || email.length > 254 || !password || Buffer.byteLength(password) > 72) {
      throw new AppError(400, 'Enter a valid email address and password', 'INVALID_CREDENTIALS_FORMAT');
    }

    const result = await appPool.query(
      `SELECT u.user_id, u.email, u.password_hash, u.role, u.is_active,
              ARRAY(
                SELECT permission
                FROM app.role_permissions
                WHERE role = u.role AND enabled = TRUE
              ) AS permissions
       FROM app.users AS u
       WHERE LOWER(u.email) = $1`,
      [email],
    );
    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, user?.password_hash || dummyPasswordHash);
    if (!user || !user.is_active || !passwordMatches) {
      throw new AppError(401, 'Email or password is incorrect', 'INVALID_CREDENTIALS');
    }

    const token = jwt.sign(
      { role: user.role },
      config.jwtSecret,
      {
        algorithm: 'HS256',
        audience: config.jwtAudience,
        expiresIn: config.jwtTtl,
        issuer: config.jwtIssuer,
        subject: String(user.user_id),
      },
    );
    setAccessCookie(res, token);
    res.json({
      user: {
        userId: String(user.user_id),
        email: user.email,
        role: user.role,
        permissions: user.permissions,
      },
    });
  } catch (error) {
    if (error.code && !(error instanceof AppError)) {
      next(new AppError(503, 'Sign-in is temporarily unavailable', 'AUTH_UNAVAILABLE', { cause: error }));
      return;
    }
    next(error);
  }
});

/**
 * @route GET /api/me
 * @desc Retrieve the authenticated user's details
 * @access Requires authentication
 */
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

/**
 * @route POST /api/logout
 * @desc Log out the authenticated user by clearing the authentication cookies
 * @access Requires CSRF token
 */
router.post('/logout', requireCsrf, (req, res) => {
  clearAuthCookies(res);
  res.status(204).end();
});

export default router;

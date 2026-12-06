import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { appPool } from '../services/database.service.js';
import { AppError } from '../utils/app-error.js';

const accessCookie = 'access_token';
const validRoles = new Set(['ADMIN', 'ANALYST', 'VIEWER']);

function readCookie(req, name) {
  const cookies = req.headers.cookie?.split(';') ?? [];
  const cookie = cookies.map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  if (!cookie) {
    return '';
  }
  try {
    return decodeURIComponent(cookie.slice(name.length + 1));
  } catch {
    return '';
  }
}

export function accessCookieOptions() {
  return {
    httpOnly: true,
    maxAge: config.jwtCookieMaxAgeMs,
    path: '/',
    sameSite: 'strict',
    secure: config.jwtCookieSecure,
  };
}

export function setAccessCookie(res, token) {
  res.cookie(accessCookie, token, accessCookieOptions());
}

export function clearAuthCookies(res) {
  const options = accessCookieOptions();
  delete options.maxAge;
  res.clearCookie(accessCookie, options);
  res.clearCookie('XSRF-TOKEN', { ...options, httpOnly: false });
}

export async function requireAuth(req, res, next) {
  const token = readCookie(req, accessCookie);
  if (!token) {
    next(new AppError(401, 'Sign in to continue', 'AUTH_REQUIRED'));
    return;
  }

  let claims;
  try {
    claims = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      audience: config.jwtAudience,
      issuer: config.jwtIssuer,
    });
  } catch {
    clearAuthCookies(res);
    next(new AppError(401, 'Your session has expired. Sign in again.', 'SESSION_EXPIRED'));
    return;
  }

  if (
    typeof claims !== 'object'
    || !/^[1-9]\d*$/.test(claims.sub || '')
    || !validRoles.has(claims.role)
  ) {
    clearAuthCookies(res);
    next(new AppError(401, 'Your session is invalid. Sign in again.', 'SESSION_INVALID'));
    return;
  }

  try {
    const result = await appPool.query(
      `SELECT u.user_id, u.email, u.role, u.is_active,
              ARRAY(
                SELECT permission
                FROM app.role_permissions
                WHERE role = u.role AND enabled = TRUE
              ) AS permissions
       FROM app.users AS u
       WHERE u.user_id = $1`,
      [claims.sub],
    );
    const row = result.rows[0];
    if (!row || !row.is_active || row.role !== claims.role) {
      clearAuthCookies(res);
      next(new AppError(401, 'Your session is no longer active. Sign in again.', 'SESSION_INACTIVE'));
      return;
    }

    req.user = {
      userId: String(row.user_id),
      email: row.email,
      role: row.role,
      permissions: row.permissions,
    };
    next();
  } catch (error) {
    next(new AppError(503, 'Authentication is temporarily unavailable', 'AUTH_UNAVAILABLE', { cause: error }));
  }
}

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { AppError } from '../utils/app-error.js';

const cookieName = 'XSRF-TOKEN';

function signature(nonce) {
  return createHmac('sha256', config.jwtSecret).update(nonce).digest('base64url');
}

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

export function issueCsrfToken() {
  const nonce = randomBytes(32).toString('base64url');
  return `${nonce}.${signature(nonce)}`;
}

/**
 * Why SameSite=Strict is suitable ?
 * NGINX exposes the frontend and backend through one origin, your browser-side API requests remain same-origin.
 * One browser-facing entry point
 * 
 * You don't need SameSite=None just because Angular and Node.js run in separate containers. 
 * Remember: Docker containers being separate does not mean browser origins are separate.
 * 
 */
export function csrfCookieOptions() {
  return {
    httpOnly: false,
    maxAge: config.jwtCookieMaxAgeMs,
    path: '/',
    sameSite: 'strict',
    secure: config.jwtCookieSecure,
  };
}

export function requireCsrf(req, _res, next) {
  const cookieToken = readCookie(req, cookieName);
  const headerToken = req.get('x-xsrf-token') || '';
  const [nonce, suppliedSignature, extra] = cookieToken.split('.');

  if (!nonce || !suppliedSignature || extra || headerToken !== cookieToken) {
    next(new AppError(403, 'Request verification failed. Refresh the page and try again.', 'CSRF_INVALID'));
    return;
  }

  const expected = Buffer.from(signature(nonce));
  const supplied = Buffer.from(suppliedSignature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    next(new AppError(403, 'Request verification failed. Refresh the page and try again.', 'CSRF_INVALID'));
    return;
  }

  next();
}

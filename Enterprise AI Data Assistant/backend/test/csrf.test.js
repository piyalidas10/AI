import assert from 'node:assert/strict';
import test from 'node:test';
import { issueCsrfToken, requireCsrf } from '../src/middleware/csrf.middleware.js';

function runCsrf(cookieToken, headerToken) {
  let receivedError;
  let continued = false;
  requireCsrf({
    headers: { cookie: `XSRF-TOKEN=${cookieToken}` },
    get: () => headerToken,
  }, {}, (error) => {
    receivedError = error;
    continued = !error;
  });
  return { receivedError, continued };
}

test('accepts a signed CSRF token when cookie and request header match', () => {
  const token = issueCsrfToken();
  assert.deepEqual(runCsrf(token, token), { receivedError: undefined, continued: true });
});

test('rejects missing, mismatched, and tampered CSRF tokens', () => {
  const token = issueCsrfToken();
  assert.equal(runCsrf(token, 'different').receivedError?.status, 403);
  assert.equal(runCsrf(token.slice(0, -1) + 'x', token.slice(0, -1) + 'x').receivedError?.status, 403);
  assert.equal(runCsrf('', '').receivedError?.status, 403);
});

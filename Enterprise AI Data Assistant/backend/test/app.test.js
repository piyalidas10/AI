import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { app } from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test('health endpoint reports database availability', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.match(response.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i);
  const body = await response.json();
  if (response.status === 503) {
    assert.equal(body.status, 'DOWN');
    assert.equal(body.database, 'DISCONNECTED');
  } else {
    assert.equal(response.status, 200);
    assert.equal(body.status, 'UP');
    assert.equal(body.database, 'CONNECTED');
  }
});

test('query endpoints require an authenticated session', async () => {
  const response = await fetch(`${baseUrl}/api/query/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: '   ' }),
  });

  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'Sign in to continue');
});

test('login rejects requests without a valid CSRF token', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@example.com', password: 'not-a-real-password' }),
  });

  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'Request verification failed. Refresh the page and try again.');
});

test('unknown routes return a JSON 404 response', async () => {
  const response = await fetch(`${baseUrl}/not-found`);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, 'Route not found');
});

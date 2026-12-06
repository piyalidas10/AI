import assert from 'node:assert/strict';
import test from 'node:test';
import { permissionsForRole } from '../src/middleware/permissions.middleware.js';

test('permission ceilings preserve the Admin, Analyst, and Viewer role capabilities', () => {
  assert.deepEqual([...permissionsForRole('ADMIN')].sort(), [
    'audit:read',
    'history:all',
    'history:own',
    'permissions:manage',
    'query:execute',
    'query:generate',
    'users:manage',
  ]);
  assert.deepEqual([...permissionsForRole('ANALYST')].sort(), [
    'history:own',
    'query:execute',
    'query:generate',
  ]);
  assert.deepEqual([...permissionsForRole('VIEWER')].sort(), [
    'history:own',
    'query:generate',
  ]);
  assert.equal(permissionsForRole('VIEWER').has('query:execute'), false);
  assert.equal(permissionsForRole('ANALYST').has('users:manage'), false);
  assert.equal(permissionsForRole('UNKNOWN').size, 0);
});

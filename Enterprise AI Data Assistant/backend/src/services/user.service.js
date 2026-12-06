import bcrypt from 'bcryptjs';
import { appPool } from './database.service.js';
import { AppError } from '../utils/app-error.js';

const roles = new Set(['ADMIN', 'ANALYST', 'VIEWER']);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'A valid email address is required', 'INVALID_EMAIL');
  }
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !emailPattern.test(email)) {
    throw new AppError(400, 'A valid email address is required', 'INVALID_EMAIL');
  }
  return email;
}

export function validateRole(role) {
  if (!roles.has(role)) {
    throw new AppError(400, 'Role must be ADMIN, ANALYST, or VIEWER', 'INVALID_ROLE');
  }
  return role;
}

export function validatePassword(password) {
  if (
    typeof password !== 'string'
    || Buffer.byteLength(password, 'utf8') < 12
    || Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new AppError(400, 'Password must be between 12 and 72 UTF-8 bytes', 'INVALID_PASSWORD');
  }
  return password;
}

export async function createUser({ email: rawEmail, password: rawPassword, role: rawRole }) {
  const email = normalizeEmail(rawEmail);
  const password = validatePassword(rawPassword);
  const role = validateRole(rawRole);
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const result = await appPool.query(
      `INSERT INTO app.users (email, password_hash, role)
       VALUES ($1, $2, $3)
       RETURNING user_id AS "userId", email, role, is_active, created_at,
                 updated_at`,
      [email, passwordHash, role],
    );
    return result.rows[0];
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError(409, 'A user with that email already exists', 'EMAIL_ALREADY_EXISTS');
    }
    throw error;
  }
}

export async function updateUser(userId, changes, actorId) {
  if (!/^[1-9]\d*$/.test(userId)) {
    throw new AppError(400, 'User ID is invalid', 'INVALID_USER_ID');
  }

  const hasRole = Object.hasOwn(changes, 'role');
  const hasActive = Object.hasOwn(changes, 'isActive');
  if (!hasRole && !hasActive) {
    throw new AppError(400, 'Provide a role or active-state change', 'NO_USER_CHANGES');
  }

  const role = hasRole ? validateRole(changes.role) : undefined;
  const isActive = hasActive ? changes.isActive : undefined;
  if (hasActive && typeof isActive !== 'boolean') {
    throw new AppError(400, 'isActive must be a boolean', 'INVALID_ACTIVE_STATE');
  }
  if (userId === actorId && (role !== undefined && role !== 'ADMIN' || isActive === false)) {
    throw new AppError(409, 'You cannot remove your own administrator access', 'SELF_DEMOTION_NOT_ALLOWED');
  }

  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    const activeAdmins = await client.query(
      `SELECT user_id
       FROM app.users
       WHERE role = 'ADMIN' AND is_active = TRUE
       ORDER BY user_id
       FOR UPDATE`,
    );
    const currentResult = await client.query(
      `SELECT user_id, role, is_active
       FROM app.users
       WHERE user_id = $1
       FOR UPDATE`,
      [userId],
    );
    const current = currentResult.rows[0];
    if (!current) {
      throw new AppError(404, 'User was not found', 'USER_NOT_FOUND');
    }

    const nextRole = role ?? current.role;
    const nextActive = isActive ?? current.is_active;
    if (
      current.role === 'ADMIN'
      && current.is_active
      && (nextRole !== 'ADMIN' || !nextActive)
      && activeAdmins.rowCount <= 1
    ) {
      throw new AppError(409, 'The last active administrator cannot be disabled or demoted', 'LAST_ADMIN_REQUIRED');
    }

    const result = await client.query(
      `UPDATE app.users
       SET role = $2, is_active = $3, updated_at = NOW()
       WHERE user_id = $1
       RETURNING user_id AS "userId", email, role, is_active, created_at, updated_at`,
      [userId, nextRole, nextActive],
    );
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

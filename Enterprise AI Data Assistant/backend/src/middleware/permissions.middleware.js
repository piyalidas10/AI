import { appPool } from '../services/database.service.js';
import { AppError } from '../utils/app-error.js';

const grantablePermissions = Object.freeze({
  ADMIN: new Set([
    'query:generate',
    'query:execute',
    'history:own',
    'history:all',
    'users:manage',
    'audit:read',
    'permissions:manage',
  ]),
  ANALYST: new Set(['query:generate', 'query:execute', 'history:own']),
  VIEWER: new Set(['query:generate', 'history:own']),
});

export function permissionsForRole(role) {
  return new Set(grantablePermissions[role] ?? []);
}

export async function hasPermission(role, permission) {
  if (!grantablePermissions[role]?.has(permission)) {
    return false;
  }
  const result = await appPool.query(
    `SELECT enabled
     FROM app.role_permissions
     WHERE role = $1 AND permission = $2`,
    [role, permission],
  );
  return result.rows[0]?.enabled === true;
}

function guardAnyPermission(permissions) {
  return async function permissionGuard(req, _res, next) {
    try {
      const allowed = await Promise.all(
        permissions.map((permission) => hasPermission(req.user?.role, permission)),
      );
      if (!req.user || !allowed.some(Boolean)) {
        next(new AppError(403, 'Your role is not permitted to perform this action', 'FORBIDDEN'));
        return;
      }
      next();
    } catch (error) {
      next(new AppError(503, 'Permission checks are temporarily unavailable', 'PERMISSION_CHECK_UNAVAILABLE', {
        cause: error,
      }));
    }
  };
}

export function requirePermission(permission) {
  return guardAnyPermission([permission]);
}

export function requireAnyPermission(...permissions) {
  return guardAnyPermission(permissions);
}

export async function listRolePermissions() {
  const roles = ['ANALYST', 'VIEWER'];
  const result = await appPool.query(
    `SELECT role, permission, enabled
     FROM app.role_permissions
     WHERE role = ANY($1::text[])
     ORDER BY role, permission`,
    [roles],
  );
  return roles.map((role) => ({
    role,
    permissions: [...permissionsForRole(role)].map((permission) => ({
      permission,
      enabled: result.rows.find((row) => row.role === role && row.permission === permission)?.enabled ?? false,
    })),
  }));
}

/**
 * @param {string} role - The role to update permissions for (ANALYST or VIEWER)
 * @param {string[]} requestedPermissions - The list of permissions to enable for the role
 * @param {string} actorId - The ID of the user performing the update
 * @returns {Promise<Array<{role: string, permissions: Array<{permission: string, enabled: boolean}>}>>} - The updated list of role permissions
 * @throws {AppError} - Throws an error if the role is not ANALYST or VIEWER, or if the requested permissions are invalid 
 */
export async function updateRolePermissions(role, requestedPermissions, actorId) {
  const allowedPermissions = permissionsForRole(role);
  if (role === 'ADMIN' || !allowedPermissions.size) {
    throw new AppError(400, 'Only Analyst and Viewer permissions can be changed', 'ROLE_PERMISSIONS_LOCKED');
  }
  if (
    !Array.isArray(requestedPermissions)
    || requestedPermissions.some((permission) => typeof permission !== 'string' || !allowedPermissions.has(permission))
  ) {
    throw new AppError(400, 'The permission list contains unsupported capabilities for this role', 'INVALID_PERMISSIONS');
  }

  const enabledPermissions = [...new Set(requestedPermissions)];
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO app.role_permissions (role, permission, enabled, updated_by, updated_at)
       SELECT $1, permission, permission = ANY($2::text[]), $3, NOW()
       FROM UNNEST($4::text[]) AS allowed(permission)
       ON CONFLICT (role, permission)
       DO UPDATE SET enabled = EXCLUDED.enabled,
                     updated_by = EXCLUDED.updated_by,
                     updated_at = EXCLUDED.updated_at`,
      [role, enabledPermissions, actorId, [...allowedPermissions]],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  return listRolePermissions();
}

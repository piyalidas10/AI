import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireCsrf } from '../middleware/csrf.middleware.js';
import {
  listRolePermissions,
  requirePermission,
  updateRolePermissions,
} from '../middleware/permissions.middleware.js';
import { appPool } from '../services/database.service.js';
import { getQueryHistory } from '../services/query-request.service.js';
import { createUser, updateUser } from '../services/user.service.js';
import { AppError } from '../utils/app-error.js';

const router = Router();

router.use(requireAuth);

/**
 * @route GET /api/admin/users
 * @desc Retrieve a list of all users with their details
 * @access Requires 'users:manage' permission
 */
router.get('/users', requirePermission('users:manage'), async (_req, res, next) => {
  try {
    const result = await appPool.query(
      `SELECT user_id AS "userId", email, role, is_active, created_at, updated_at
       FROM app.users
       ORDER BY created_at DESC, user_id DESC`,
    );
    res.json({ users: result.rows });
  } catch (error) {
    next(new AppError(503, 'User management is temporarily unavailable', 'USER_LIST_UNAVAILABLE', { cause: error }));
  }
});

/**
 * @route POST /api/admin/users
 * @desc Create a new user with the specified email, password, and role
 * @access Requires 'users:manage' permission
 */
router.post('/users', requirePermission('users:manage'), requireCsrf, async (req, res, next) => {
  try {
    const user = await createUser({
      email: req.body?.email,
      password: req.body?.password,
      role: req.body?.role,
    });
    res.status(201).json({ user });
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError(503, 'User could not be created', 'USER_CREATE_FAILED', { cause: error }));
  }
});

/**
 * @route PATCH /api/admin/users/:userId
 * @desc Update a user's role or active status
 * @access Requires 'users:manage' permission
 */
router.patch('/users/:userId', requirePermission('users:manage'), requireCsrf, async (req, res, next) => {
  try {
    const changes = {};
    if (Object.hasOwn(req.body ?? {}, 'role')) {
      changes.role = req.body.role;
    }
    if (Object.hasOwn(req.body ?? {}, 'isActive')) {
      changes.isActive = req.body.isActive;
    }
    const user = await updateUser(req.params.userId, changes, req.user.userId);
    res.json({ user });
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError(503, 'User could not be updated', 'USER_UPDATE_FAILED', { cause: error }));
  }
});

/**
 * @route GET /api/admin/permissions
 * @desc Retrieve the list of permissions for all roles (ADMIN, ANALYST, VIEWER)
 * @access Requires 'permissions:manage' permission
 */
router.get('/permissions', requirePermission('permissions:manage'), async (_req, res, next) => {
  try {
    const roles = await listRolePermissions();
    res.json({ roles });
  } catch (error) {
    next(new AppError(503, 'Role permissions are temporarily unavailable', 'PERMISSIONS_UNAVAILABLE', { cause: error }));
  }
});

/**
 * @route PUT /api/admin/permissions/:role
 * @desc Update the permissions for a specific role (ANALYST or VIEWER)
 * @access Requires 'permissions:manage' permission
 */
router.put('/permissions/:role', requirePermission('permissions:manage'), requireCsrf, async (req, res, next) => {
  try {
    const roles = await updateRolePermissions(
      req.params.role,
      req.body?.permissions,
      req.user.userId,
    );
    res.json({ roles });
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError(503, 'Role permissions could not be updated', 'PERMISSIONS_UPDATE_FAILED', { cause: error }));
  }
});

/**
 * audit:read permission is required to access the audit dashboard, which displays all query history entries across all users.
 * @route GET /api/admin/audit
 * @desc Retrieve all query history entries for the audit dashboard
 * @access Requires 'audit:read' permission
 */
router.get('/audit', requirePermission('audit:read'), async (_req, res, next) => {
  try {
    const entries = await getQueryHistory(null, true);
    res.json({ entries });
  } catch (error) {
    next(new AppError(503, 'The audit dashboard is temporarily unavailable', 'AUDIT_LIST_UNAVAILABLE', { cause: error }));
  }
});

export default router;

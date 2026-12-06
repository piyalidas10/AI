export type UserRole = 'ADMIN' | 'ANALYST' | 'VIEWER';

export interface AuthUser {
  userId: string;
  email: string;
  role: UserRole;
  permissions: string[];
}

export interface ManagedUser {
  userId: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface AuditEntry {
  audit_id: string;
  request_id: string;
  user_id: string | null;
  email: string | null;
  question: string;
  generated_sql: string | null;
  validation_status: string;
  execution_status: string;
  execution_ms: number | null;
  returned_rows: number | null;
  created_at: string;
}

export interface RolePermissions {
  role: 'ANALYST' | 'VIEWER';
  permissions: Array<{
    permission: string;
    enabled: boolean;
  }>;
}

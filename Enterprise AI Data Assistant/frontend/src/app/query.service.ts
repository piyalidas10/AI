import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { AuditEntry, ManagedUser, RolePermissions, UserRole } from './models/auth.model';
import { GenerateResponse, QueryResult } from './models/query.model';

export interface UserInput {
  email: string;
  password: string;
  role: UserRole;
}

@Injectable({
  providedIn: 'root',
})
export class QueryService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/query';

  generate(question: string): Observable<GenerateResponse> {
    return this.http.post<GenerateResponse>(`${this.api}/generate`, { question });
  }

  execute(requestId: string): Observable<QueryResult> {
    return this.http.post<QueryResult>(`${this.api}/execute`, { requestId });
  }

  history(): Observable<{ entries: AuditEntry[] }> {
    return this.http.get<{ entries: AuditEntry[] }>(`${this.api}/history`);
  }

  users(): Observable<{ users: ManagedUser[] }> {
    return this.http.get<{ users: ManagedUser[] }>('/api/admin/users');
  }

  /**
   * createUser creates a new user with the specified email, password, and role.
   * @param user - An object containing the email, password, and role of the new user
   * @returns An Observable that emits the created user information 
   */
  createUser(user: UserInput): Observable<{ user: ManagedUser }> {
    return this.http.post<{ user: ManagedUser }>('/api/admin/users', user);
  }

  /**
   * updateUser updates the role and/or active status of a user.
   * @param userId - The ID of the user to update
   * @param changes - An object containing the changes to apply (role and/or isActive)
   * @returns An Observable that emits the updated user information
   */
  updateUser(userId: string, changes: { role?: UserRole; isActive?: boolean }): Observable<{ user: ManagedUser }> {
    return this.http.patch<{ user: ManagedUser }>(`/api/admin/users/${encodeURIComponent(userId)}`, changes);
  }

  /**
   * audit fetches the audit log entries for all users.
   * @returns An Observable that emits the list of audit log entries
   */
  audit(): Observable<{ entries: AuditEntry[] }> {
    return this.http.get<{ entries: AuditEntry[] }>('/api/admin/audit');
  }

  /**
   * rolePermissions fetches the current permissions for all roles (ANALYST and VIEWER).
   * @returns An Observable that emits the list of role permissions 
   */
  rolePermissions(): Observable<{ roles: RolePermissions[] }> {
    return this.http.get<{ roles: RolePermissions[] }>('/api/admin/permissions');
  }

  /**
   * updateRolePermissions updates the permissions for a specific role (ANALYST or VIEWER).
   * @param role - The role to update permissions for (ANALYST or VIEWER)
   * @param permissions - The list of permissions to enable for the role
   * @returns An Observable that emits the updated list of role permissions 
   */
  updateRolePermissions(role: RolePermissions['role'], permissions: string[]): Observable<{ roles: RolePermissions[] }> {
    return this.http.put<{ roles: RolePermissions[] }>(`/api/admin/permissions/${role}`, { permissions });
  }
}

import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AuthService } from './auth.service';
import { AuditEntry, ManagedUser, RolePermissions, UserRole } from './models/auth.model';
import { QueryResult } from './models/query.model';
import { QueryService } from './query.service';

@Component({
  imports: [DatePipe, FormsModule],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly authService = inject(AuthService);
  private readonly queryService = inject(QueryService);

  question = '';
  loginEmail = '';
  loginPassword = '';
  createEmail = '';
  createPassword = '';
  createRole: UserRole = 'ANALYST';
  requestId = signal('');
  generatedSql = signal('');
  result = signal<QueryResult | null>(null);
  history = signal<AuditEntry[]>([]);
  users = signal<ManagedUser[]>([]);
  auditEntries = signal<AuditEntry[]>([]);
  rolePermissions = signal<RolePermissions[]>([]);
  isRestoringSession = signal(true);
  isLoggingIn = signal(false);
  isGenerating = signal(false);
  isExecuting = signal(false);
  isLoadingHistory = signal(false);
  isCreatingUser = signal(false);
  errorMessage = signal('');
  loginError = signal('');
  adminMessage = signal('');
  expiresAt = signal<string | null>(null);
  readonly permissionLabels: Record<string, string> = {
    'query:generate': 'Generate SQL previews',
    'query:execute': 'Execute approved queries',
    'history:own': 'View own query history',
  };

  constructor() {
    this.authService.restoreSession().subscribe({
      next: (user) => {
        this.isRestoringSession.set(false);
        if (user) {
          this.loadWorkspace();
        }
      },
      error: () => {
        this.isRestoringSession.set(false);
        this.loginError.set('The service is temporarily unavailable. Please try again.');
      },
    });
  }

  currentUser() {
    return this.authService.user();
  }

  isAdmin(): boolean {
    return this.currentUser()?.role === 'ADMIN';
  }

  canExecute(): boolean {
    return this.currentUser()?.permissions.includes('query:execute') ?? false;
  }

  canGenerate(): boolean {
    return this.currentUser()?.permissions.includes('query:generate') ?? false;
  }

  canViewHistory(): boolean {
    const permissions = this.currentUser()?.permissions ?? [];
    return permissions.includes('history:own') || permissions.includes('history:all');
  }

  login(): void {
    if (this.isLoggingIn() || !this.loginEmail.trim() || !this.loginPassword) {
      return;
    }

    this.isLoggingIn.set(true);
    this.loginError.set('');
    this.authService.login(this.loginEmail, this.loginPassword).subscribe({
      next: () => {
        this.isLoggingIn.set(false);
        this.loginPassword = '';
        this.loadWorkspace();
      },
      error: (error: unknown) => {
        this.loginError.set(this.describeError(error, 'Sign-in failed. Please try again.'));
        this.isLoggingIn.set(false);
      },
    });
  }

  logout(): void {
    this.authService.logout().subscribe({
      next: () => this.resetWorkspace(),
      error: () => this.resetWorkspace(),
    });
  }

  useExample(question: string): void {
    this.onQuestionChange(question);
  }

  onQuestionChange(question: string): void {
    this.question = question;
    this.requestId.set('');
    this.generatedSql.set('');
    this.result.set(null);
    this.expiresAt.set(null);
    this.errorMessage.set('');
  }

  generateSQL(): void {
    const question = this.question.trim();
    if (!question || this.isGenerating() || !this.canGenerate()) {
      return;
    }

    this.isGenerating.set(true);
    this.errorMessage.set('');
    this.generatedSql.set('');
    this.requestId.set('');
    this.result.set(null);
    this.expiresAt.set(null);

    this.queryService.generate(question).subscribe({
      next: (response) => {
        this.requestId.set(response.requestId);
        this.generatedSql.set(response.sqlPreview);
        this.expiresAt.set(response.expiresAt);
        this.isGenerating.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(this.describeError(error, 'SQL generation failed. Please try again.'));
        this.isGenerating.set(false);
      },
    });
  }

  executeSQL(): void {
    if (!this.requestId() || !this.generatedSql().trim() || this.isExecuting() || !this.canExecute()) {
      return;
    }

    this.isExecuting.set(true);
    this.errorMessage.set('');
    this.result.set(null);

    this.queryService.execute(this.requestId()).subscribe({
      next: (response) => {
        this.result.set(response);
        this.requestId.set('');
        this.isExecuting.set(false);
        this.loadHistory();
      },
      error: (error: unknown) => {
        this.errorMessage.set(this.describeError(error, 'SQL execution failed. Please try again.'));
        this.requestId.set('');
        this.isExecuting.set(false);
        this.loadHistory();
      },
    });
  }

  loadHistory(): void {
    this.isLoadingHistory.set(true);
    this.queryService.history().subscribe({
      next: ({ entries }) => {
        this.history.set(entries);
        this.isLoadingHistory.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(this.describeError(error, 'Query history could not be loaded.'));
        this.isLoadingHistory.set(false);
      },
    });
  }

  loadAdminData(): void {
    if (!this.isAdmin()) {
      return;
    }
    this.queryService.users().subscribe({
      next: ({ users }) => this.users.set(users),
      error: (error: unknown) => this.adminMessage.set(this.describeError(error, 'Users could not be loaded.')),
    });
    this.queryService.audit().subscribe({
      next: ({ entries }) => this.auditEntries.set(entries),
      error: (error: unknown) => this.adminMessage.set(this.describeError(error, 'The audit log could not be loaded.')),
    });
    this.queryService.rolePermissions().subscribe({
      next: ({ roles }) => this.rolePermissions.set(roles),
      error: (error: unknown) => this.adminMessage.set(this.describeError(error, 'Role permissions could not be loaded.')),
    });
  }

  createUser(): void {
    if (this.isCreatingUser()) {
      return;
    }
    this.isCreatingUser.set(true);
    this.adminMessage.set('');
    this.queryService.createUser({
      email: this.createEmail,
      password: this.createPassword,
      role: this.createRole,
    }).subscribe({
      next: ({ user }) => {
        this.users.update((users) => [user, ...users]);
        this.createEmail = '';
        this.createPassword = '';
        this.createRole = 'ANALYST';
        this.adminMessage.set(`Created ${user.role.toLowerCase()} account for ${user.email}.`);
        this.isCreatingUser.set(false);
      },
      error: (error: unknown) => {
        this.adminMessage.set(this.describeError(error, 'User could not be created.'));
        this.isCreatingUser.set(false);
      },
    });
  }

  setUserActive(user: ManagedUser, isActive: boolean): void {
    this.queryService.updateUser(user.userId, { isActive }).subscribe({
      next: ({ user: updated }) => this.replaceUser(updated),
      error: (error: unknown) => this.adminMessage.set(this.describeError(error, 'User could not be updated.')),
    });
  }

  setUserRole(user: ManagedUser, role: UserRole): void {
    this.queryService.updateUser(user.userId, { role }).subscribe({
      next: ({ user: updated }) => this.replaceUser(updated),
      error: (error: unknown) => this.adminMessage.set(this.describeError(error, 'User could not be updated.')),
    });
  }

  onUserRoleChange(user: ManagedUser, role: string): void {
    if (role === 'ADMIN' || role === 'ANALYST' || role === 'VIEWER') {
      this.setUserRole(user, role);
    }
  }

  toggleRolePermission(role: RolePermissions['role'], permission: string, enabled: boolean): void {
    this.rolePermissions.update((roles) => roles.map((entry) => entry.role !== role
      ? entry
      : {
          ...entry,
          permissions: entry.permissions.map((item) => item.permission === permission
            ? { ...item, enabled }
            : item),
        }));
  }

  onRolePermissionToggle(role: RolePermissions['role'], permission: string, event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.toggleRolePermission(role, permission, event.target.checked);
    }
  }

  saveRolePermissions(role: RolePermissions['role']): void {
    const permissions = this.rolePermissions()
      .find((entry) => entry.role === role)
      ?.permissions.filter((item) => item.enabled)
      .map((item) => item.permission) ?? [];
    this.queryService.updateRolePermissions(role, permissions).subscribe({
      next: ({ roles }) => {
        this.rolePermissions.set(roles);
        this.adminMessage.set(`${role} permissions updated.`);
      },
      error: (error: unknown) => this.adminMessage.set(this.describeError(error, 'Role permissions could not be updated.')),
    });
  }

  formatValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '—';
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }

  private loadWorkspace(): void {
    this.loadHistory();
    this.loadAdminData();
  }

  private resetWorkspace(): void {
    this.authService.clearSession();
    this.question = '';
    this.loginPassword = '';
    this.requestId.set('');
    this.generatedSql.set('');
    this.result.set(null);
    this.history.set([]);
    this.users.set([]);
    this.auditEntries.set([]);
    this.rolePermissions.set([]);
    this.errorMessage.set('');
    this.adminMessage.set('');
  }

  private replaceUser(user: ManagedUser): void {
    this.users.update((users) => users.map((entry) => entry.userId === user.userId ? user : entry));
    this.adminMessage.set('User settings updated.');
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401 && this.currentUser()) {
        this.resetWorkspace();
      }
      const body: unknown = error.error;
      if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
        return body.error;
      }
    }
    return fallback;
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, switchMap, tap } from 'rxjs';
import { AuthUser } from './models/auth.model';

interface UserResponse {
  user: AuthUser;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly currentUser = signal<AuthUser | null>(null);
  readonly user = this.currentUser.asReadonly();

  restoreSession(): Observable<AuthUser | null> {
    return this.http.get('/api/auth/csrf').pipe(
      switchMap(() => this.http.get<UserResponse>('/api/auth/me')),
      map(({ user }) => {
        this.currentUser.set(user);
        return user;
      }),
      catchError((error: unknown) => {
        if (typeof error === 'object' && error !== null && 'status' in error && error.status === 401) {
          this.currentUser.set(null);
          return of(null);
        }
        throw error;
      }),
    );
  }

  login(email: string, password: string): Observable<AuthUser> {
    return this.http.get('/api/auth/csrf').pipe(
      switchMap(() => this.http.post<UserResponse>('/api/auth/login', { email, password })),
      map(({ user }) => user),
      tap((user) => this.currentUser.set(user)),
    );
  }

  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', {}).pipe(
      tap(() => this.currentUser.set(null)),
    );
  }

  clearSession(): void {
    this.currentUser.set(null);
  }
}

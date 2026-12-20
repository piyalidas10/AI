import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from './auth.service';
import { App } from './app';
import { AuthUser } from './models/auth.model';

describe('App', () => {
  let httpTesting: HttpTestingController;
  let fixture: ComponentFixture<App>;
  let sessionUser: WritableSignal<AuthUser | null>;
  const analyst: AuthUser = {
    userId: '5',
    email: 'analyst@example.com',
    role: 'ANALYST',
    permissions: ['query:generate', 'query:execute', 'history:own'],
  };

  beforeEach(async () => {
    sessionUser = signal<AuthUser | null>(analyst);
    const authStub = {
      user: sessionUser,
      restoreSession: () => of(analyst),
      login: () => of(analyst),
      logout: () => of(undefined),
      clearSession: () => undefined,
    };

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authStub },
      ],
    }).compileComponents();
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    httpTesting.expectOne('/api/query/history').flush({ entries: [] });
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should render the authenticated query workspace', () => {
    expect(fixture.componentInstance).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Ask your data a question');
    expect(compiled.querySelector('textarea')).toBeTruthy();
    expect(compiled.querySelector('.query-footer .primary-button')?.textContent).toContain('Generate SQL');
  });

  it('should generate a preview and execute using only its request ID', async () => {
    const app = fixture.componentInstance;
    app.question = 'List account balances by city';

    app.generateSQL();
    httpTesting.expectOne('/api/query/generate').flush({
      requestId: 'request-1',
      sqlPreview: 'SELECT city, balance FROM banking_demo.accounts;',
      status: 'READY_FOR_REVIEW',
      expiresAt: '2026-12-11T17:00:00Z',
    });
    await fixture.whenStable();
    fixture.detectChanges();

    app.executeSQL();
    const executeRequest = httpTesting.expectOne('/api/query/execute');
    expect(executeRequest.request.body).toEqual({ requestId: 'request-1' });
    executeRequest.flush({
      requestId: 'request-1',
      sql: 'SELECT city, balance FROM banking_demo.accounts',
      columns: ['city', 'balance'],
      rows: [{ city: 'Kolkata', balance: 60000 }],
      rowCount: 1,
      executionMs: 12,
      truncated: false,
    });
    httpTesting.expectOne('/api/query/history').flush({ entries: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.sql-block')?.textContent).toContain('SELECT city');
    expect(compiled.querySelector('tbody')?.textContent).toContain('Kolkata');
    expect(compiled.querySelector('.result-metrics')?.textContent).toContain('12');
  });

  it('should not show execution controls to viewers', async () => {
    sessionUser.set({ ...analyst, role: 'VIEWER', permissions: ['query:generate', 'history:own'] });
    fixture.componentInstance.generatedSql.set('SELECT 1');
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.execute-row button')).toBeNull();
    expect(compiled.querySelector('.execute-row')?.textContent).toContain('does not currently have permission');
  });

  it('should disable SQL generation when the current role lacks permission', () => {
    sessionUser.set({ ...analyst, permissions: ['history:own'] });
    fixture.componentInstance.question = 'List account balances by city';
    fixture.detectChanges();

    const generateButton = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.query-footer .primary-button',
    );
    expect(generateButton?.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('does not currently have permission to generate SQL previews');
  });

  it('should report API errors and clear the generating state', async () => {
    const app = fixture.componentInstance;
    app.question = 'List account balances by city';

    app.generateSQL();
    httpTesting.expectOne('/api/query/generate').flush(
      { error: 'SQL generation failed' },
      { status: 502, statusText: 'Bad Gateway' },
    );
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('SQL generation failed');
    expect(compiled.querySelector('.query-footer .primary-button')?.textContent).toContain('Generate SQL');
  });
});

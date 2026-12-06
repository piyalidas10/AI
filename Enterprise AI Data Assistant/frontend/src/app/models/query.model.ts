export interface GenerateResponse {
  requestId: string;
  sql: string;
  expiresInSeconds: number;
}

export interface QueryResult {
  requestId: string;
  sql: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionMs: number;
  truncated: boolean;
}

export interface QueryHistoryResponse {
  entries: import('./auth.model').AuditEntry[];
}

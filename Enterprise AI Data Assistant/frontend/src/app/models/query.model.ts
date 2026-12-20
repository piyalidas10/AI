export interface GenerateResponse {
  requestId: string;
  sqlPreview: string;
  status: 'READY_FOR_REVIEW';
  expiresAt: string;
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

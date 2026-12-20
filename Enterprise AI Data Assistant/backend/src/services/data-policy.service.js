import { AppError } from '../utils/app-error.js';

const approvedColumns = Object.freeze({
  customers: ['customer_id', 'customer_name', 'city', 'status'],
  accounts: ['account_id', 'customer_id', 'account_type', 'balance'],
  transactions: ['transaction_id', 'account_id', 'amount', 'transaction_type', 'transaction_date'],
});

// Starting policy: Admin and Analyst may use all approved fields. Viewer may only preview
// queries and must not be shown monetary values, so those columns are never sent to the LLM
// and are rejected by the SQL validator for that role.
const hiddenColumnsByRole = Object.freeze({
  ADMIN: {},
  ANALYST: {},
  VIEWER: {
    accounts: ['balance'],
    transactions: ['amount'],
  },
});

/**
 * getAllowedColumns returns the tables and columns the given application role may reference.
 * @param {string} role - The authenticated user's role.
 * @returns {Map<string, Set<string>>} Map of table name to the set of permitted column names.
 * @throws {AppError} Throws a 403 AppError when the role has no data-scope policy.
 */
export function getAllowedColumns(role) {
  const hidden = hiddenColumnsByRole[role];
  if (!hidden) {
    throw new AppError(403, 'Your role has no data access policy', 'DATA_POLICY_MISSING');
  }
  return new Map(Object.entries(approvedColumns).map(([table, columns]) => [
    table,
    new Set(columns.filter((column) => !hidden[table]?.includes(column))),
  ]));
}

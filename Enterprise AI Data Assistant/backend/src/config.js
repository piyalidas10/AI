import 'dotenv/config';

function positiveInteger(value, fallback, name) {
  const parsed = Number(value ?? fallback);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

const schema = process.env.DB_SCHEMA || 'banking_demo';
if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) {
  throw new Error('DB_SCHEMA must be a valid lowercase PostgreSQL identifier');
}

const jwtSecret = process.env.JWT_SECRET || '';
if (Buffer.byteLength(jwtSecret, 'utf8') < 32) {
  throw new Error('JWT_SECRET must be at least 32 bytes');
}

const jwtTtl = process.env.JWT_TTL || '15m';
if (!/^\d+[smhd]$/.test(jwtTtl)) {
  throw new Error('JWT_TTL must be a positive duration such as 15m');
}
const [, ttlValue, ttlUnit] = /^(\d+)([smhd])$/.exec(jwtTtl);
const jwtTtlMs = Number(ttlValue) * ({ s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 })[ttlUnit];
if (!Number.isSafeInteger(jwtTtlMs) || jwtTtlMs < 1) {
  throw new Error('JWT_TTL is outside the supported range');
}

const nodeEnv = process.env.NODE_ENV || 'development';
const trustProxy = Number(process.env.TRUST_PROXY ?? (nodeEnv === 'production' ? 1 : 0));
if (!Number.isSafeInteger(trustProxy) || trustProxy < 0) {
  throw new Error('TRUST_PROXY must be a non-negative integer');
}
const cookieSecureSetting = process.env.JWT_COOKIE_SECURE;
if (cookieSecureSetting !== undefined && cookieSecureSetting !== 'true' && cookieSecureSetting !== 'false') {
  throw new Error('JWT_COOKIE_SECURE must be true or false');
}

export const config = Object.freeze({
  port: positiveInteger(process.env.PORT, 3000, 'PORT'),
  ollamaUrl: (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, ''),
  model: process.env.OLLAMA_MODEL || 'phi3',
  ollamaTimeout: positiveInteger(process.env.OLLAMA_TIMEOUT, 120_000, 'OLLAMA_TIMEOUT'),
  nodeEnv,
  trustProxy,
  jwtSecret,
  jwtIssuer: process.env.JWT_ISSUER || 'enterprise-ai-data-assistant',
  jwtAudience: process.env.JWT_AUDIENCE || 'enterprise-ai-data-assistant',
  jwtTtl,
  jwtCookieMaxAgeMs: jwtTtlMs,
  jwtCookieSecure: cookieSecureSetting === undefined ? nodeEnv === 'production' : cookieSecureSetting === 'true',
  queryRequestTtlMinutes: positiveInteger(process.env.QUERY_REQUEST_TTL_MINUTES, 10, 'QUERY_REQUEST_TTL_MINUTES'),
  database: Object.freeze({
    host: process.env.DB_HOST || 'localhost',
    port: positiveInteger(process.env.DB_PORT, 5432, 'DB_PORT'),
    database: process.env.DB_NAME || 'text_to_sql_demo',
    user: process.env.DB_USER || 'textsql_reader',
    password: process.env.DB_PASSWORD || '',
    max: 3,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  }),
  appDatabase: Object.freeze({
    host: process.env.DB_APP_HOST || process.env.DB_HOST || 'localhost',
    port: positiveInteger(process.env.DB_APP_PORT, process.env.DB_PORT || 5432, 'DB_APP_PORT'),
    database: process.env.DB_APP_NAME || process.env.DB_NAME || 'text_to_sql_demo',
    user: process.env.DB_APP_USER || 'textsql_app',
    password: process.env.DB_APP_PASSWORD || '',
    max: 5,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  }),
  schema,
  maxRows: 100,
  queryTimeout: positiveInteger(process.env.QUERY_TIMEOUT_MS, 5_000, 'QUERY_TIMEOUT_MS'),
});

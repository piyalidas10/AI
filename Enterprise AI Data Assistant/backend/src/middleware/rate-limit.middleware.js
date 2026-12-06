import rateLimit from 'express-rate-limit';

// This is an initial per-IP rate limit. 
// For multi-user enterprise deployment, rate limits should be enforced per authenticated user and coordinated across API instances.
export const queryLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again later.' },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many authentication requests. Try again later.' },
});

import { config } from '../config.js';
import { AppError } from '../utils/app-error.js';
import { buildPrompt } from './prompt.service.js';

/**
 * generateSQL sends a natural language question and database schema to the Ollama API to generate a safe, read-only SQL query.
 * @param {string} question - The natural language question to convert into SQL.
 * @param {Object} schema - The database schema to provide context for SQL generation.
 * @returns {Promise<string>} A promise that resolves with the generated SQL query.
 * @throws {AppError} Throws an AppError if the Ollama service is unavailable, returns an error, or provides an invalid response.
 */
export async function generateSQL(question, schema) {
  let response;
  try {
    response = await fetch(`${config.ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: 'Generate only safe, read-only PostgreSQL SELECT queries.' },
          { role: 'user', content: buildPrompt(question, schema) },
        ],
        stream: false,
        options: { temperature: 0, num_ctx: 4096 },
      }),
      signal: AbortSignal.timeout(config.ollamaTimeout),
    });
  } catch (error) {
    throw new AppError(502, 'The SQL generation service is unavailable', 'OLLAMA_UNAVAILABLE', { cause: error });
  }

  if (!response.ok) {
    throw new AppError(502, 'The SQL generation service could not complete the request', 'OLLAMA_FAILED');
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new AppError(502, 'The SQL generation service returned an invalid response', 'OLLAMA_INVALID_RESPONSE', { cause: error });
  }

  const content = data?.message?.content;
  if (typeof content !== 'string') {
    throw new AppError(502, 'The SQL generation service returned an invalid response', 'OLLAMA_INVALID_RESPONSE');
  }
  return content.trim();
}

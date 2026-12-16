import { HttpError } from './errors.js';

export const MAX_QUERY_LENGTH = 200;
export const MAX_NAME_LENGTH = 200;

/** Reads a single string query parameter, rejecting missing, repeated or oversized values. */
export function requireQueryParam(value: unknown, name: string, maxLength = MAX_QUERY_LENGTH): string {
  if (value === undefined) {
    throw new HttpError(400, 'VALIDATION_ERROR', `Missing required query parameter "${name}"`);
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, 'VALIDATION_ERROR', `Query parameter "${name}" must be a single string`);
  }
  if (value.length > maxLength) {
    throw new HttpError(400, 'VALIDATION_ERROR', `Query parameter "${name}" must be at most ${maxLength} characters`);
  }
  return value;
}

/** Reads a required, non-blank string field from a JSON body or path parameter. */
export function requireNonEmptyString(value: unknown, name: string, maxLength = MAX_NAME_LENGTH): string {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'VALIDATION_ERROR', `"${name}" is required and must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    throw new HttpError(400, 'VALIDATION_ERROR', `"${name}" must not be empty`);
  }
  if (trimmed.length > maxLength) {
    throw new HttpError(400, 'VALIDATION_ERROR', `"${name}" must be at most ${maxLength} characters`);
  }
  return trimmed;
}

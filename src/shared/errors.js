// Error codes and the one error type every tier throws. The UI switches on
// `code`, never on the message, so messages stay free to change.

export const CODES = {
  INVALID_URL: 'INVALID_URL',
  INVALID_TYPE_KEY: 'INVALID_TYPE_KEY',
  INVALID_LABEL: 'INVALID_LABEL',
  INVALID_INPUT: 'INVALID_INPUT',
  TYPE_EXISTS: 'TYPE_EXISTS',
  TYPE_NOT_FOUND: 'TYPE_NOT_FOUND',
  TYPE_IN_USE: 'TYPE_IN_USE',
  TAG_NOT_FOUND: 'TAG_NOT_FOUND',
  TAG_EXISTS: 'TAG_EXISTS',
  TAG_IN_USE: 'TAG_IN_USE',
  BOOKMARK_NOT_FOUND: 'BOOKMARK_NOT_FOUND',
  DUPLICATE_URL: 'DUPLICATE_URL',
  MIGRATION_INVALID: 'MIGRATION_INVALID',
  MERGE_STALE: 'MERGE_STALE',
  SCHEMA_UNSUPPORTED: 'SCHEMA_UNSUPPORTED',
  DOCUMENT_INVALID: 'DOCUMENT_INVALID',
  IMMUTABLE_FIELD: 'IMMUTABLE_FIELD',
}

export class FavoritosError extends Error {
  constructor(code, message, details = undefined) {
    super(message)
    this.name = 'FavoritosError'
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export function fail(code, message, details) {
  throw new FavoritosError(code, message, details)
}

export function isFavoritosError(error, code = null) {
  if (!(error instanceof FavoritosError)) return false
  return code === null || error.code === code
}

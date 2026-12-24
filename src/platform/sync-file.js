// The envelope the server store carries: the database wrapped with the few
// facts a second browser needs before it merges — which app wrote it, which
// version of the envelope this is, and the revision inside. The document itself
// is the same shape the local database holds, so a copy can be imported as-is.

export const SYNC_KIND = 'favoritos-sync'
export const SYNC_VERSION = 1

export class SyncFileError extends Error {
  constructor(message) {
    super(message)
    this.name = 'SyncFileError'
    this.code = 'SYNC_FILE_INVALID'
  }
}

export function wrapDocument(document, { now = new Date().toISOString() } = {}) {
  return JSON.stringify({
    kind: SYNC_KIND,
    version: SYNC_VERSION,
    uploaded_at: now,
    revision: document.revision ?? 0,
    document,
  })
}

export function unwrapDocument(text, { label = 'the server copy' } = {}) {
  let parsed = null
  try {
    parsed = JSON.parse(String(text ?? ''))
  } catch {
    throw new SyncFileError(`${label} is not JSON.`)
  }

  if (parsed?.kind !== SYNC_KIND) {
    throw new SyncFileError(`${label} is not a Favoritos document.`)
  }
  if (parsed.version !== SYNC_VERSION) {
    throw new SyncFileError(`${label} uses version ${parsed.version}; this build reads ${SYNC_VERSION}.`)
  }
  if (!parsed.document || typeof parsed.document !== 'object') {
    throw new SyncFileError(`${label} has no document in it.`)
  }

  return {
    revision: Number(parsed.revision ?? parsed.document.revision ?? 0),
    uploadedAt: parsed.uploaded_at ?? null,
    document: parsed.document,
  }
}

export function documentCounts(document) {
  const count = (map) => (map && typeof map === 'object' ? Object.keys(map).length : 0)
  const links = Object.values(document?.bookmarks ?? {}).filter((row) => !row.deleted_at).length
  return {
    links,
    tags: Object.values(document?.tags ?? {}).filter((row) => !row.deleted_at).length,
    types: count(document?.types),
  }
}

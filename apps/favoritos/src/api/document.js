// The document: assembling it for export, accepting one on import, and the
// housekeeping that keeps tombstones from growing forever.

import { CODES, fail } from '../shared/errors.js'
import { SCHEMA_VERSION, clone, emptyDocument, publicMigration } from './model.js'
import { assertDocument, validateDocument } from './validate.js'
import { canonicalUrl } from './core/url.js'
import { sha256Hex } from './core/hash.js'
import { addDays } from './core/time.js'
import { buildKeyIndex, fullKeyOf, normalizeKeys } from './core/fullKey.js'

const KEY_FIELD = { types: 'key', tags: 'id', bookmarks: 'id' }

export function readDocument(tx) {
  const doc = emptyDocument(tx.getMeta('updated_at') ?? null)
  doc.revision = tx.getMeta('revision') ?? 0
  for (const type of tx.list('types')) doc.types[type.key] = clone(type)
  for (const tag of tx.list('tags')) doc.tags[tag.id] = clone(tag)
  for (const bookmark of tx.list('bookmarks')) {
    doc.bookmarks[bookmark.id] = { ...clone(bookmark), tag_keys: [...bookmark.tag_keys].sort() }
  }
  return doc
}

function clear(tx, namespace) {
  for (const record of tx.list(namespace)) tx.remove(namespace, record[KEY_FIELD[namespace]])
}

// Makes an incoming document canonical: recomputes every url_hash from its url,
// sorts tag_keys, and (when repairing) drops references that cannot resolve.
// Structural damage is never repaired: it is reported.
export async function canonicalizeDocument(input, repair) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    fail(CODES.DOCUMENT_INVALID, 'document must be an object', [])
  }
  if (input.schema_version !== SCHEMA_VERSION) {
    fail(CODES.SCHEMA_UNSUPPORTED, `unsupported schema_version ${JSON.stringify(input.schema_version)}`, {
      expected: SCHEMA_VERSION,
      found: input.schema_version,
    })
  }

  const doc = clone(input)
  doc.types = doc.types ?? {}
  doc.tags = doc.tags ?? {}
  doc.bookmarks = doc.bookmarks ?? {}
  const repairs = []

  // A tag whose type is gone can never resolve, so it and every reference to it
  // are dropped before the strict pass. A redirect into a dropped tag is cut.
  if (repair) {
    for (const tag of Object.values(doc.tags)) {
      if (tag && typeof tag === 'object' && !doc.types[tag.type_key]) {
        repairs.push({ path: `/tags/${tag.id}`, code: 'unknown_type', message: `dropped tag from missing type "${tag.type_key}"` })
        delete doc.tags[tag.id]
      }
    }
    const known = new Set(Object.values(doc.tags).map((tag) => fullKeyOf(tag)))
    for (const tag of Object.values(doc.tags)) {
      if (tag.merged_into && !known.has(tag.merged_into)) {
        repairs.push({ path: `/tags/${tag.id}/merged_into`, code: 'bad_redirect', message: `cleared redirect to ${tag.merged_into}` })
        tag.merged_into = null
      }
    }
  }

  const index = buildKeyIndex(Object.values(doc.tags))

  for (const bookmark of Object.values(doc.bookmarks)) {
    if (!bookmark || typeof bookmark !== 'object') continue
    const canonical = typeof bookmark.url === 'string' ? canonicalUrl(bookmark.url) : null
    if (canonical && canonical !== bookmark.url) {
      repairs.push({ path: `/bookmarks/${bookmark.id}/url`, code: 'url', message: 'rewritten to its canonical form' })
      bookmark.url = canonical
    }
    if (canonical) {
      const hash = await sha256Hex(canonical)
      if (bookmark.url_hash !== hash) {
        repairs.push({ path: `/bookmarks/${bookmark.id}/url_hash`, code: 'url_hash', message: 'recomputed from the canonical url' })
        bookmark.url_hash = hash
      }
    }

    const keys = Array.isArray(bookmark.tag_keys) ? bookmark.tag_keys : []
    if (!repair) {
      bookmark.tag_keys = [...new Set(keys)].sort()
      continue
    }
    const { keys: kept, missing } = normalizeKeys(keys, index)
    for (const key of missing) {
      repairs.push({ path: `/bookmarks/${bookmark.id}/tag_keys`, code: 'unresolved_tag_key', message: `dropped ${key}` })
    }
    bookmark.tag_keys = kept
  }

  return { doc, repairs }
}

export function createDocument(ctx, writer) {
  return {
    async toDocument() {
      return writer.inspect((tx) => readDocument(tx))
    },

    async revision() {
      return writer.inspect((tx) => tx.getMeta('revision') ?? 0)
    },

    // A sync target now holds this database as it stands, so a later merge
    // measures from here. Bookkeeping, not a content change: the revision and
    // updated_at stay put and no listener is told anything happened.
    async markSynced() {
      return writer.mutate(
        async (tx) => {
          const current = readDocument(tx)
          tx.setMeta('base', current)
          return { changed: false, value: { base: current.revision } }
        },
        'document.markSynced',
      )
    },

    // One consistent read of everything the tests and a bug report need.
    async snapshot() {
      return writer.inspect((tx) => ({
        revision: tx.getMeta('revision') ?? 0,
        document: readDocument(tx),
        lastMigration: publicMigration(tx.getMeta('lastMigration')),
      }))
    },

    async importDocument(input, { repair = true } = {}) {
      return writer.mutate(
        async (tx, revision) => {
          const { doc, repairs } = await canonicalizeDocument(input, repair)
          const result = validateDocument(doc)
          if (!result.ok) {
            fail(CODES.DOCUMENT_INVALID, `invalid document (${result.errors.length} problem(s))`, result.errors)
          }

          clear(tx, 'types')
          clear(tx, 'tags')
          clear(tx, 'bookmarks')
          for (const type of Object.values(doc.types)) tx.put('types', type)
          for (const tag of Object.values(doc.tags)) tx.put('tags', tag)
          for (const bookmark of Object.values(doc.bookmarks)) tx.put('bookmarks', bookmark)

          return {
            value: {
              imported: {
                types: Object.keys(doc.types).length,
                tags: Object.keys(doc.tags).length,
                bookmarks: Object.keys(doc.bookmarks).length,
              },
              repairs,
            },
            // Importing into a store that already has data always moves the
            // revision forward, even when the file carries a lower one: a plan
            // made before the import must never apply to the replaced content.
            revisionOverride:
              revision === 0 ? (doc.revision ?? 0) : Math.max(doc.revision ?? 0, revision + 1),
            updatedAtOverride: doc.updated_at ?? undefined,
          }
        },
        'document.import',
      )
    },

    // Tombstones are kept for 180 days so a delete can still lose a merge to an
    // old remote copy. They also have to predate the merge base: a tombstone the
    // base has never seen cannot be purged, or the merge would resurrect it.
    async purgeTombstones({ olderThanDays = 180 } = {}) {
      return writer.mutate(
        async (tx) => {
          const at = ctx.now()
          const cutoff = addDays(at, -olderThanDays)
          const base = tx.getMeta('base')
          const baseAt = base?.updated_at ?? null
          const eligible = (deletedAt) => deletedAt && deletedAt < cutoff && (!baseAt || deletedAt <= baseAt)

          const purged = { bookmarks: 0, tags: 0, types: 0 }
          for (const bookmark of tx.list('bookmarks')) {
            if (eligible(bookmark.deleted_at)) {
              tx.remove('bookmarks', bookmark.id)
              purged.bookmarks += 1
            }
          }

          const tags = tx.list('tags')
          const bookmarks = tx.list('bookmarks')
          const referenced = new Set()
          for (const bookmark of bookmarks) for (const key of bookmark.tag_keys) referenced.add(key)

          for (const tag of tags) {
            if (!eligible(tag.deleted_at)) continue
            if (referenced.has(fullKeyOf(tag))) continue
            tx.remove('tags', tag.id)
            purged.tags += 1
          }

          const remainingTags = tx.list('tags')
          for (const type of tx.list('types')) {
            if (!eligible(type.deleted_at)) continue
            if (remainingTags.some((tag) => tag.type_key === type.key)) continue
            tx.remove('types', type.key)
            purged.types += 1
          }

          const total = purged.bookmarks + purged.tags + purged.types
          if (total === 0) return { changed: false, value: { purged, at } }

          tx.setMeta('purgedAt', at)
          return { value: { purged, at } }
        },
        'document.purge',
      )
    },

    async assertValid() {
      const doc = await writer.inspect((tx) => readDocument(tx))
      assertDocument(doc)
      return { ok: true }
    },

    // Exposed for the import preview in part 2: report problems without writing.
    async check(input) {
      const { doc, repairs } = await canonicalizeDocument(input, true)
      const result = validateDocument(doc)
      return { ok: result.ok, errors: result.errors, repairs, counts: { types: Object.keys(doc.types).length, tags: Object.keys(doc.tags).length, bookmarks: Object.keys(doc.bookmarks).length } }
    },
  }
}

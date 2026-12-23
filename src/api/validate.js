// Document validation. Two layers: the shape (fields, patterns, types) and the
// invariants a schema cannot express (references, redirects, uniqueness).
// Returns every problem, each with a JSON pointer, so an import can report all
// of them at once instead of failing on the first.

import { MAX_REDIRECT_HOPS } from './core/fullKey.js'
import { isTimestamp } from './core/time.js'
import { FavoritosError, CODES } from '../shared/errors.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const TYPE_KEY = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const FULL_KEY = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/
const ICON = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const HASH = /^[0-9a-f]{64}$/

function push(errors, path, code, message) {
  errors.push({ path, code, message })
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function checkString(errors, value, path, code, { min = 1, max = Infinity, pattern = null } = {}) {
  if (typeof value !== 'string') {
    push(errors, path, 'not_a_string', 'expected a string')
    return false
  }
  if (value.length < min || value.length > max) {
    push(errors, path, 'length', `expected ${min}..${max} characters, got ${value.length}`)
    return false
  }
  if (pattern && !pattern.test(value)) {
    push(errors, path, code, `does not match ${pattern}`)
    return false
  }
  return true
}

function checkTimestamp(errors, value, path, nullable) {
  if (value === null && nullable) return true
  if (!isTimestamp(value)) {
    push(errors, path, nullable ? 'bad_timestamp_or_null' : 'bad_timestamp', 'expected an ISO-8601 UTC timestamp with milliseconds')
    return false
  }
  return true
}

function checkRequired(errors, record, field, path) {
  if (!(field in record)) {
    push(errors, `${path}/${field}`, 'required', 'field is required (null when empty)')
    return false
  }
  return true
}

export function validateDocument(doc) {
  const errors = []

  if (!isPlainObject(doc)) {
    push(errors, '', 'not_an_object', 'document must be an object')
    return { ok: false, errors }
  }

  if (doc.schema_version !== '1.0.0') {
    push(
      errors,
      '/schema_version',
      'schema_version',
      doc.schema_version === undefined ? 'schema_version is required' : `unsupported schema_version ${JSON.stringify(doc.schema_version)}`,
    )
  }

  if (!Number.isInteger(doc.revision) || doc.revision < 0) {
    push(errors, '/revision', 'revision', 'revision must be an integer >= 0')
  }

  if (!('updated_at' in doc)) {
    push(errors, '/updated_at', 'required', 'updated_at must be present (null before the first write)')
  } else if (doc.updated_at === null) {
    if (doc.revision !== 0) push(errors, '/updated_at', 'bad_timestamp', 'updated_at may be null only while revision is 0')
  } else {
    checkTimestamp(errors, doc.updated_at, '/updated_at', false)
  }

  const types = isPlainObject(doc.types) ? doc.types : null
  const tags = isPlainObject(doc.tags) ? doc.tags : null
  const bookmarks = isPlainObject(doc.bookmarks) ? doc.bookmarks : null
  if (!types) push(errors, '/types', 'not_an_object', 'types must be an object')
  if (!tags) push(errors, '/tags', 'not_an_object', 'tags must be an object')
  if (!bookmarks) push(errors, '/bookmarks', 'not_an_object', 'bookmarks must be an object')
  if (!types || !tags || !bookmarks) return { ok: false, errors }

  for (const [key, type] of Object.entries(types)) validateType(errors, key, type)
  for (const [id, tag] of Object.entries(tags)) validateTag(errors, id, tag)
  for (const [id, bookmark] of Object.entries(bookmarks)) validateBookmark(errors, id, bookmark)

  validateInvariants(errors, { types, tags, bookmarks })

  return { ok: errors.length === 0, errors }
}

function validateType(errors, key, type) {
  const path = `/types/${key}`
  if (!isPlainObject(type)) return push(errors, path, 'not_an_object', 'type must be an object')
  if (!TYPE_KEY.test(key) || key.length < 2 || key.length > 24) {
    push(errors, `/types/${key}`, 'type_key', 'type key must be a lowercase slug of 2..24 characters')
  }
  if (type.key !== key) push(errors, `${path}/key`, 'key_mismatch', `type.key must equal its map key "${key}"`)
  checkString(errors, type.name, `${path}/name`, 'name', { max: 32 })
  checkString(errors, type.icon, `${path}/icon`, 'icon', { min: 2, max: 48, pattern: ICON })
  checkString(errors, type.color_token, `${path}/color_token`, 'color_token', { min: 2, max: 24, pattern: TYPE_KEY })
  if (!Number.isInteger(type.sort_order)) push(errors, `${path}/sort_order`, 'sort_order', 'sort_order must be an integer')
  if (checkRequired(errors, type, 'updated_at', path)) checkTimestamp(errors, type.updated_at, `${path}/updated_at`, false)
  if (checkRequired(errors, type, 'deleted_at', path)) checkTimestamp(errors, type.deleted_at, `${path}/deleted_at`, true)
}

function validateTag(errors, id, tag) {
  const path = `/tags/${id}`
  if (!isPlainObject(tag)) return push(errors, path, 'not_an_object', 'tag must be an object')
  if (!UUID.test(id)) push(errors, `/tags/${id}`, 'uuid', 'tag map key must be a UUID')
  if (tag.id !== id) push(errors, `${path}/id`, 'key_mismatch', `tag.id must equal its map key "${id}"`)
  checkString(errors, tag.type_key, `${path}/type_key`, 'type_key', { min: 2, max: 24, pattern: TYPE_KEY })
  checkString(errors, tag.label, `${path}/label`, 'label', { max: 48, pattern: SLUG })
  if (typeof tag.is_archived !== 'boolean') push(errors, `${path}/is_archived`, 'not_a_boolean', 'is_archived must be a boolean')
  if (tag.merged_into !== null && (typeof tag.merged_into !== 'string' || !FULL_KEY.test(tag.merged_into) || tag.merged_into.length > 64)) {
    push(errors, `${path}/merged_into`, 'full_key', 'merged_into must be a full key or null')
  }
  // Optional: tags from before order existed are still valid and sort by label.
  if (tag.sort_order !== undefined && !Number.isInteger(tag.sort_order)) {
    push(errors, `${path}/sort_order`, 'sort_order', 'sort_order must be an integer when present')
  }
  if (checkRequired(errors, tag, 'updated_at', path)) checkTimestamp(errors, tag.updated_at, `${path}/updated_at`, false)
  if (checkRequired(errors, tag, 'deleted_at', path)) checkTimestamp(errors, tag.deleted_at, `${path}/deleted_at`, true)
}

function validateBookmark(errors, id, bookmark) {
  const path = `/bookmarks/${id}`
  if (!isPlainObject(bookmark)) return push(errors, path, 'not_an_object', 'bookmark must be an object')
  if (!UUID.test(id)) push(errors, `/bookmarks/${id}`, 'uuid', 'bookmark map key must be a UUID')
  if (bookmark.id !== id) push(errors, `${path}/id`, 'key_mismatch', `bookmark.id must equal its map key "${id}"`)
  if (checkString(errors, bookmark.url, `${path}/url`, 'url', { max: 2048 })) {
    if (!/^https?:\/\//.test(bookmark.url)) push(errors, `${path}/url`, 'url', 'only http(s) URLs are supported')
  }
  if (checkString(errors, bookmark.url_hash, `${path}/url_hash`, 'url_hash', { pattern: HASH })) {
    // shape only; the value is recomputed on import and on every write
  }
  checkString(errors, bookmark.title, `${path}/title`, 'title', { min: 0, max: 512 })
  if (!('description' in bookmark)) {
    push(errors, `${path}/description`, 'required', 'description must be present (null when empty)')
  } else if (bookmark.description !== null) {
    checkString(errors, bookmark.description, `${path}/description`, 'description', { min: 0, max: 4000 })
  }
  if (!Array.isArray(bookmark.tag_keys)) {
    push(errors, `${path}/tag_keys`, 'not_an_array', 'tag_keys must be an array (empty is valid)')
  } else {
    if (bookmark.tag_keys.length > 50) push(errors, `${path}/tag_keys`, 'too_many', 'at most 50 tags per bookmark')
    bookmark.tag_keys.forEach((key, index) => {
      if (typeof key !== 'string' || !FULL_KEY.test(key) || key.length > 64) {
        push(errors, `${path}/tag_keys/${index}`, 'full_key', 'tag key must be a full key')
      }
    })
    if (new Set(bookmark.tag_keys).size !== bookmark.tag_keys.length) {
      push(errors, `${path}/tag_keys`, 'duplicate', 'tag keys must be unique')
    }
  }
  if (checkRequired(errors, bookmark, 'created_at', path)) checkTimestamp(errors, bookmark.created_at, `${path}/created_at`, false)
  if (checkRequired(errors, bookmark, 'updated_at', path)) checkTimestamp(errors, bookmark.updated_at, `${path}/updated_at`, false)
  if (checkRequired(errors, bookmark, 'last_opened_at', path)) checkTimestamp(errors, bookmark.last_opened_at, `${path}/last_opened_at`, true)
  if (!Number.isInteger(bookmark.open_count) || bookmark.open_count < 0) {
    push(errors, `${path}/open_count`, 'open_count', 'open_count must be an integer >= 0')
  }
  if (checkRequired(errors, bookmark, 'deleted_at', path)) checkTimestamp(errors, bookmark.deleted_at, `${path}/deleted_at`, true)
}

// Reference and uniqueness rules. Paths point at the record that breaks them,
// not at the record it references.
function validateInvariants(errors, { types, tags, bookmarks }) {
  const byKey = new Map()
  const liveKeys = new Map()

  for (const tag of Object.values(tags)) {
    if (!isPlainObject(tag) || tag.deleted_at) continue
    const key = `${tag.type_key}:${tag.label}`
    byKey.set(key, tag)
    if (liveKeys.has(key)) {
      push(
        errors,
        `/tags/${tag.id}`,
        'duplicate_full_key',
        `two live tags share ${key} (${liveKeys.get(key).id} and ${tag.id})`,
      )
    } else {
      liveKeys.set(key, tag)
    }
  }

  for (const tag of Object.values(tags)) {
    if (!isPlainObject(tag)) continue
    const path = `/tags/${tag.id}`
    const type = types[tag.type_key]
    if (!type) {
      push(errors, `${path}/type_key`, 'unknown_type', `no such type "${tag.type_key}"`)
    } else if (!tag.deleted_at && type.deleted_at) {
      push(errors, `${path}/type_key`, 'type_tombstoned', `type "${tag.type_key}" is deleted but the tag is live`)
    }

    // A tombstone is never resolved through, so a redirect left on one is
    // harmless and is not checked. Only live redirects must land somewhere.
    if (!tag.merged_into || tag.deleted_at) continue
    let current = byKey.get(tag.merged_into)
    let hops = current ? 1 : 0
    let broken = current ? null : 'missing'
    const seen = new Set([tag.id])
    while (current && current.merged_into) {
      if (seen.has(current.id)) {
        broken = 'cycle'
        break
      }
      seen.add(current.id)
      // The first redirect is already counted, so the chain may make at most
      // MAX_REDIRECT_HOPS-1 more transitions.
      if (hops >= MAX_REDIRECT_HOPS) {
        broken = 'too_deep'
        break
      }
      const next = byKey.get(current.merged_into)
      if (!next) {
        broken = 'missing'
        break
      }
      current = next
      hops += 1
    }
    if (broken) {
      push(errors, `${path}/merged_into`, 'bad_redirect', `${tag.merged_into} does not resolve (${broken})`)
    }
  }

  for (const bookmark of Object.values(bookmarks)) {
    if (!isPlainObject(bookmark) || !Array.isArray(bookmark.tag_keys)) continue
    bookmark.tag_keys.forEach((key, index) => {
      if (typeof key !== 'string') return
      let current = byKey.get(key)
      let hops = 0
      while (current && current.merged_into) {
        if (hops >= MAX_REDIRECT_HOPS) {
          current = null
          break
        }
        current = byKey.get(current.merged_into) ?? null
        hops += 1
      }
      if (!current) {
        push(errors, `/bookmarks/${bookmark.id}/tag_keys/${index}`, 'unresolved_tag_key', `${key} does not resolve to a live tag`)
      }
    })
  }

  for (const type of Object.values(types)) {
    if (!isPlainObject(type) || !type.deleted_at) continue
    const used = Object.values(tags).filter((tag) => isPlainObject(tag) && tag.type_key === type.key && !tag.deleted_at)
    if (used.length > 0) {
      push(errors, `/types/${type.key}`, 'type_in_use', `type "${type.key}" is deleted while ${used.length} tag(s) still use it`)
    }
  }
}

export function assertDocument(doc) {
  const result = validateDocument(doc)
  if (!result.ok) {
    throw new FavoritosError(CODES.DOCUMENT_INVALID, `invalid document (${result.errors.length} problem(s))`, result.errors)
  }
  return doc
}

// Bookmarks. Saving is an upsert keyed by the hash of the canonical URL, so the
// same page can only be saved once while it is live. Opening a link records a
// statistic and never touches the content timestamp.

import { CODES, fail } from '../shared/errors.js'
import { canonicalUrl, domainOf } from './core/url.js'
import { sha256Hex } from './core/hash.js'
import { buildKeyIndex, fullKeyOf, normalizeKeys, resolveThrough } from './core/fullKey.js'
import { liveTags } from './tags.js'
import { sameValue, sortedUnique } from './core/stable.js'

const COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true })
const EDITABLE = ['url', 'title', 'description', 'tag_keys']

function normalizeTags(tx, tagKeys) {
  if (tagKeys === undefined) return undefined
  const { keys, missing } = normalizeKeys(tagKeys, buildKeyIndex(liveTags(tx)))
  if (missing.length > 0) {
    fail(CODES.TAG_NOT_FOUND, `unknown tag key(s): ${missing.join(', ')}`, { keys: missing })
  }
  return keys
}

function liveByHash(tx, hash, exceptId = null) {
  return (
    tx
      .list('bookmarks')
      .find((bookmark) => !bookmark.deleted_at && bookmark.url_hash === hash && bookmark.id !== exceptId) ?? null
  )
}

function requireBookmark(tx, id) {
  const bookmark = tx.get('bookmarks', id)
  if (!bookmark) fail(CODES.BOOKMARK_NOT_FOUND, `no such bookmark ${id}`, { id })
  return bookmark
}

function matches(bookmark, query, index) {
  if (query.deletedOnly) {
    if (!bookmark.deleted_at) return false
  } else if (!query.includeDeleted && bookmark.deleted_at) {
    return false
  }

  if (query.tag) {
    const target = resolveThrough(query.tag, index)
    const key = target ? fullKeyOf(target) : query.tag
    if (!bookmark.tag_keys.includes(key)) return false
  }
  if (query.type && !bookmark.tag_keys.some((key) => key.startsWith(`${query.type}:`))) return false
  if (query.untagged && bookmark.tag_keys.length > 0) return false
  if (query.domain && domainOf(bookmark.url) !== query.domain) return false
  if (query.text) {
    const needle = query.text.toLowerCase()
    const haystack = `${bookmark.title}\n${bookmark.url}\n${bookmark.description ?? ''}`.toLowerCase()
    if (!haystack.includes(needle)) return false
  }
  return true
}

function comparator(sort) {
  switch (sort) {
    case 'title':
      return (a, b) => COLLATOR.compare(a.title, b.title) || COLLATOR.compare(a.url, b.url)
    case 'domain':
      return (a, b) => COLLATOR.compare(domainOf(a.url), domainOf(b.url)) || COLLATOR.compare(a.title, b.title)
    case 'most-opened':
      return (a, b) => b.open_count - a.open_count || (b.last_opened_at ?? '').localeCompare(a.last_opened_at ?? '') || b.id.localeCompare(a.id)
    case 'created':
      return (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)
    case 'recent':
    default:
      return (a, b) => b.updated_at.localeCompare(a.updated_at) || b.id.localeCompare(a.id)
  }
}

export function createBookmarks(ctx, writer) {
  return {
    async get(id) {
      return writer.inspect((tx) => tx.get('bookmarks', id))
    },

    async save(input = {}) {
      return writer.mutate(
        async (tx) => {
          const url = canonicalUrl(input.url)
          if (!url) fail(CODES.INVALID_URL, `"${input.url}" is not a supported http(s) URL`, { url: input.url })

          const hash = await sha256Hex(url)
          const existing = liveByHash(tx, hash)
          if (existing) return { changed: false, value: { bookmark: existing, created: false } }

          const tag_keys = normalizeTags(tx, input.tag_keys ?? [])
          const at = ctx.now()
          const bookmark = {
            id: ctx.newId(),
            url,
            url_hash: hash,
            title: String(input.title ?? '').slice(0, 512),
            description: input.description == null ? null : String(input.description).slice(0, 4000),
            tag_keys,
            created_at: at,
            updated_at: at,
            last_opened_at: null,
            open_count: 0,
            deleted_at: null,
          }
          tx.put('bookmarks', bookmark)
          return { value: { bookmark, created: true } }
        },
        'bookmark.save',
      )
    },

    async update(id, patch = {}) {
      const unknown = Object.keys(patch).filter((field) => !EDITABLE.includes(field))
      if (unknown.length > 0) {
        fail(CODES.IMMUTABLE_FIELD, `bookmark field(s) cannot be changed: ${unknown.join(', ')}`, { fields: unknown })
      }

      return writer.mutate(
        async (tx) => {
          const bookmark = requireBookmark(tx, id)
          if (bookmark.deleted_at) fail(CODES.BOOKMARK_NOT_FOUND, `bookmark ${id} is deleted`, { id })

          let url = bookmark.url
          let url_hash = bookmark.url_hash
          if (patch.url !== undefined) {
            const canonical = canonicalUrl(patch.url)
            if (!canonical) fail(CODES.INVALID_URL, `"${patch.url}" is not a supported http(s) URL`, { url: patch.url })
            if (canonical !== bookmark.url) {
              const hash = await sha256Hex(canonical)
              const clash = liveByHash(tx, hash, id)
              if (clash) {
                fail(CODES.DUPLICATE_URL, 'another bookmark already points at this URL', { id: clash.id, url: canonical })
              }
              url = canonical
              url_hash = hash
            }
          }

          const next = {
            ...bookmark,
            url,
            url_hash,
            title: patch.title === undefined ? bookmark.title : String(patch.title).slice(0, 512),
            description:
              patch.description === undefined
                ? bookmark.description
                : patch.description == null
                  ? null
                  : String(patch.description).slice(0, 4000),
            tag_keys: patch.tag_keys === undefined ? bookmark.tag_keys : normalizeTags(tx, patch.tag_keys),
            updated_at: ctx.now(),
          }

          if (sameValue(next, { ...bookmark, updated_at: next.updated_at })) {
            return { changed: false, value: { bookmark, updated: false } }
          }

          tx.put('bookmarks', next)
          return { value: { bookmark: next, updated: true } }
        },
        'bookmark.update',
      )
    },

    async delete(id) {
      return writer.mutate(
        (tx) => {
          const bookmark = requireBookmark(tx, id)
          if (bookmark.deleted_at) return { changed: false, value: { bookmark } }
          const at = ctx.now()
          const next = { ...bookmark, deleted_at: at, updated_at: at }
          tx.put('bookmarks', next)
          return { value: { bookmark: next } }
        },
        'bookmark.delete',
      )
    },

    async restore(id) {
      return writer.mutate(
        (tx) => {
          const bookmark = requireBookmark(tx, id)
          if (!bookmark.deleted_at) return { changed: false, value: { bookmark } }
          const clash = liveByHash(tx, bookmark.url_hash, id)
          if (clash) {
            fail(CODES.DUPLICATE_URL, 'a live bookmark already points at this URL', { id: clash.id })
          }
          // Tags may have been merged, renamed or deleted while the link was in
          // the bin. Redirects are followed; keys with no live tag are dropped
          // and reported rather than failing the restore.
          const { keys, missing } = normalizeKeys(bookmark.tag_keys, buildKeyIndex(liveTags(tx)))
          const next = { ...bookmark, tag_keys: keys, deleted_at: null, updated_at: ctx.now() }
          tx.put('bookmarks', next)
          return { value: { bookmark: next, dropped: missing } }
        },
        'bookmark.restore',
      )
    },

    // Statistics only: last_opened_at and open_count change, updated_at does not.
    async open(id) {
      return writer.mutate(
        (tx) => {
          const bookmark = requireBookmark(tx, id)
          if (bookmark.deleted_at) fail(CODES.BOOKMARK_NOT_FOUND, `bookmark ${id} is deleted`, { id })
          const at = ctx.now()
          const next = {
            ...bookmark,
            last_opened_at: bookmark.last_opened_at && bookmark.last_opened_at > at ? bookmark.last_opened_at : at,
            open_count: bookmark.open_count + 1,
          }
          tx.put('bookmarks', next)
          return { value: { bookmark: next } }
        },
        'bookmark.open',
      )
    },

    async list(query = {}) {
      return writer.inspect((tx) => {
        const index = buildKeyIndex(liveTags(tx))
        const rows = tx
          .list('bookmarks')
          .filter((bookmark) => matches(bookmark, query, index))
          .sort(comparator(query.sort))
        const offset = query.offset ?? 0
        return query.limit == null ? rows.slice(offset) : rows.slice(offset, offset + query.limit)
      })
    },

    async count(query = {}) {
      return writer.inspect((tx) => {
        const index = buildKeyIndex(liveTags(tx))
        return tx.list('bookmarks').filter((bookmark) => matches(bookmark, query, index)).length
      })
    },

    // Every live bookmark that references a key, directly or through a redirect.
    async byTagKey(fullKey) {
      return writer.inspect((tx) => {
        const index = buildKeyIndex(liveTags(tx))
        const target = resolveThrough(fullKey, index)
        const key = target ? fullKeyOf(target) : fullKey
        return tx.list('bookmarks').filter((bookmark) => !bookmark.deleted_at && bookmark.tag_keys.includes(key))
      })
    },

    async tagsOf(id) {
      return writer.inspect((tx) => {
        const bookmark = tx.get('bookmarks', id)
        if (!bookmark) return []
        const index = buildKeyIndex(liveTags(tx))
        return sortedUnique(bookmark.tag_keys)
          .map((key) => index.get(key) ?? null)
          .filter(Boolean)
      })
    },
  }
}

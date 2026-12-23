// Tags. A tag is one label inside one type; its full key (`type:label`) is what
// bookmarks store, so rename and retype rewrite every reference in the same
// revision instead of leaving links pointing at a key nobody can resolve.

import { CODES, fail } from '../shared/errors.js'
import { coerceLabel, coerceTypeKey, isValidLabel, isValidTypeKey } from './core/slug.js'
import { buildKeyIndex, fullKeyOf, makeFullKey, resolveThrough } from './core/fullKey.js'

const orderOf = (tag) => tag.sort_order ?? 0

export function liveTags(tx) {
  return tx.list('tags').filter((tag) => !tag.deleted_at)
}

// Order is scoped by type: a tag moves inside its type's group, and a new tag
// lands after the ones already there. Tags written before sort_order existed
// read as 0 and tie-break by label, which is the old alphabetical order.
function nextOrderFor(tx, typeKey) {
  return (
    liveTags(tx)
      .filter((tag) => tag.type_key === typeKey)
      .reduce((max, tag) => Math.max(max, orderOf(tag)), 0) + 10
  )
}

export function liveByKey(tx, fullKey) {
  return liveTags(tx).find((tag) => fullKeyOf(tag) === fullKey) ?? null
}

// Rewrites one full key on one bookmark. Returns the new record.
export function rewriteKey(tx, bookmark, fromKey, toKey, at) {
  const keys = bookmark.tag_keys.map((key) => (key === fromKey ? toKey : key))
  const next = { ...bookmark, tag_keys: [...new Set(keys)].sort(), updated_at: at }
  tx.put('bookmarks', next)
  return next
}

export function createTags(ctx, writer) {
  function requireTag(tx, id) {
    const tag = tx.get('tags', id)
    if (!tag || tag.deleted_at) fail(CODES.TAG_NOT_FOUND, `no such tag ${id}`, { id })
    return tag
  }

  // Moves a tag to a new (type_key, label) pair, rewriting bookmarks and any
  // redirect that pointed at it. Shared by rename and retype.
  function move(tx, tag, nextTypeKey, nextLabel, kind) {
    const fromKey = fullKeyOf(tag)
    const toKey = makeFullKey(nextTypeKey, nextLabel)
    if (fromKey === toKey) return { changed: false, value: { tag, rewritten: 0 } }

    const clash = liveByKey(tx, toKey)
    if (clash && clash.id !== tag.id) {
      fail(CODES.TAG_EXISTS, `tag ${toKey} already exists`, { id: clash.id, key: toKey })
    }

    const at = ctx.now()
    const next = {
      ...tag,
      type_key: nextTypeKey,
      label: nextLabel,
      // A retyped tag joins the end of its new type; a rename keeps its place.
      sort_order: nextTypeKey === tag.type_key ? tag.sort_order : nextOrderFor(tx, nextTypeKey),
      updated_at: at,
    }
    tx.put('tags', next)

    // Tombstones are rewritten too: a link restored months later must not come
    // back holding a key that no longer resolves.
    const affected = tx.findBookmarksByTagKey(fromKey)
    for (const bookmark of affected) rewriteKey(tx, bookmark, fromKey, toKey, at)

    // Redirects survive a rename: a tag merged into this one keeps working.
    for (const other of liveTags(tx)) {
      if (other.merged_into === fromKey && other.id !== tag.id) {
        tx.put('tags', { ...other, merged_into: toKey, updated_at: at })
      }
    }

    return { value: { tag: next, rewritten: affected.filter((bookmark) => !bookmark.deleted_at).length } }
  }

  return {
    async get(id) {
      return writer.inspect((tx) => tx.get('tags', id))
    },

    async getByKey(fullKey) {
      return writer.inspect((tx) => liveByKey(tx, fullKey))
    },

    // Follows merges, so a UI holding an old key still lands somewhere useful.
    async resolveKey(fullKey) {
      return writer.inspect((tx) => resolveThrough(fullKey, buildKeyIndex(liveTags(tx))))
    },

    async list({ includeArchived = false, includeDeleted = false, type_key = null } = {}) {
      return writer.inspect((tx) =>
        tx
          .list('tags')
          .filter((tag) => includeDeleted || !tag.deleted_at)
          .filter((tag) => includeArchived || !tag.is_archived)
          .filter((tag) => type_key === null || tag.type_key === type_key)
          .sort(
            (a, b) =>
              a.type_key.localeCompare(b.type_key) ||
              orderOf(a) - orderOf(b) ||
              a.label.localeCompare(b.label),
          ),
      )
    },

    async listAll() {
      return writer.inspect((tx) => tx.list('tags').filter((tag) => !tag.deleted_at))
    },

    // Returns the live tag that already holds the key instead of creating a
    // second one; (type_key, label) is unique among live tags.
    async create(input) {
      const typeKey = coerceTypeKey(input?.type_key)
      if (!isValidTypeKey(typeKey)) {
        fail(CODES.INVALID_TYPE_KEY, `"${input?.type_key}" is not a valid type key`, { key: input?.type_key })
      }
      const label = coerceLabel(input?.label)
      if (!isValidLabel(label)) {
        fail(CODES.INVALID_LABEL, `"${input?.label}" is not a valid tag label`, { label: input?.label })
      }

      return writer.mutate(
        async (tx) => {
          const type = tx.get('types', typeKey)
          if (!type || type.deleted_at) {
            fail(CODES.TYPE_NOT_FOUND, `no such type "${typeKey}"`, { key: typeKey })
          }

          const existing = liveByKey(tx, makeFullKey(typeKey, label))
          if (existing) return { changed: false, value: { tag: existing, created: false } }

          const tag = {
            id: ctx.newId(),
            type_key: typeKey,
            label,
            is_archived: false,
            merged_into: null,
            sort_order: nextOrderFor(tx, typeKey),
            updated_at: ctx.now(),
            deleted_at: null,
          }
          tx.put('tags', tag)
          return { value: { tag, created: true } }
        },
        'tag.create',
      )
    },

    // Presentation only: Settings writes the new place in the type's order.
    // Renaming and retyping have their own calls because they rewrite links.
    async update(id, patch = {}) {
      const allowed = ['sort_order']
      const unknown = Object.keys(patch).filter((field) => !allowed.includes(field))
      if (unknown.length > 0) {
        fail(CODES.INVALID_INPUT, `unknown tag field(s): ${unknown.join(', ')}`, { fields: unknown })
      }
      if (!Number.isInteger(patch.sort_order)) {
        fail(CODES.INVALID_INPUT, 'sort_order must be an integer')
      }

      return writer.mutate(
        (tx) => {
          const tag = requireTag(tx, id)
          if (orderOf(tag) === patch.sort_order) return { changed: false, value: { tag } }
          const next = { ...tag, sort_order: patch.sort_order, updated_at: ctx.now() }
          tx.put('tags', next)
          return { value: { tag: next } }
        },
        'tag.update',
      )
    },

    async rename(id, label) {
      const nextLabel = coerceLabel(label)
      if (!isValidLabel(nextLabel)) {
        fail(CODES.INVALID_LABEL, `"${label}" is not a valid tag label`, { label })
      }
      return writer.mutate(
        (tx) => {
          const tag = requireTag(tx, id)
          return move(tx, tag, tag.type_key, nextLabel, 'tag.rename')
        },
        'tag.rename',
      )
    },

    async retype(id, typeKey) {
      const nextTypeKey = coerceTypeKey(typeKey)
      if (!isValidTypeKey(nextTypeKey)) {
        fail(CODES.INVALID_TYPE_KEY, `"${typeKey}" is not a valid type key`, { key: typeKey })
      }
      return writer.mutate(
        (tx) => {
          const tag = requireTag(tx, id)
          const type = tx.get('types', nextTypeKey)
          if (!type || type.deleted_at) {
            fail(CODES.TYPE_NOT_FOUND, `no such type "${nextTypeKey}"`, { key: nextTypeKey })
          }
          return move(tx, tag, nextTypeKey, tag.label, 'tag.retype')
        },
        'tag.retype',
      )
    },

    async archive(id) {
      return writer.mutate(
        (tx) => {
          const tag = requireTag(tx, id)
          if (tag.is_archived) return { changed: false, value: { tag } }
          const next = { ...tag, is_archived: true, updated_at: ctx.now() }
          tx.put('tags', next)
          return { value: { tag: next } }
        },
        'tag.archive',
      )
    },

    async unarchive(id) {
      return writer.mutate(
        (tx) => {
          const tag = requireTag(tx, id)
          if (!tag.is_archived) return { changed: false, value: { tag } }
          const next = { ...tag, is_archived: false, updated_at: ctx.now() }
          tx.put('tags', next)
          return { value: { tag: next } }
        },
        'tag.unarchive',
      )
    },

    // A tag that links still hold cannot be removed: merge it into another tag
    // first, which rewrites the links, or archive it, which keeps them working.
    async delete(id) {
      return writer.mutate(
        (tx) => {
          const tag = tx.get('tags', id)
          if (!tag) fail(CODES.TAG_NOT_FOUND, `no such tag ${id}`, { id })
          if (tag.deleted_at) return { changed: false, value: { tag } }
          const key = fullKeyOf(tag)
          const inUse = tx
            .findBookmarksByTagKey(key)
            .filter((bookmark) => !bookmark.deleted_at)
          if (inUse.length > 0) {
            fail(CODES.TAG_IN_USE, `tag ${key} is used by ${inUse.length} bookmark(s)`, {
              key,
              bookmarks: inUse.length,
            })
          }
          const at = ctx.now()
          const next = { ...tag, is_archived: true, deleted_at: at, updated_at: at }
          tx.put('tags', next)
          return { value: { tag: next } }
        },
        'tag.delete',
      )
    },
  }
}

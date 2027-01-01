// Removing a tag, or a type and everything under it, for good. Two questions
// have to be answered before a key can disappear:
//
//   what happens to the links that carry it  — keep them, or delete them; and
//   what happens to the key itself           — retarget it (migration's job),
//                                              or tombstone it.
//
// Merging into another tag lives in migration.js because it rewrites the same
// keys and records an undo. This module owns the other two link policies and
// the type cascade, which is just those policies applied to every tag in turn.

import { CODES, fail } from '../shared/errors.js'
import { fullKeyOf } from './core/fullKey.js'
import { liveTags } from './tags.js'

export const LINK_POLICIES = ['detach', 'delete']

const liveBookmarks = (tx) => tx.list('bookmarks').filter((bookmark) => !bookmark.deleted_at)

function checkPolicy(policy) {
  if (!LINK_POLICIES.includes(policy)) {
    fail(CODES.INVALID_INPUT, `unknown link policy "${policy}"`, { policy })
  }
}

// Redirects that pointed at a key being removed would dangle; clearing them
// here keeps readers from following a key into nothing.
function clearRedirects(tx, keys, at) {
  const targets = new Set(keys)
  for (const tag of tx.list('tags')) {
    if (tag.deleted_at || !tag.merged_into) continue
    if (!targets.has(tag.merged_into)) continue
    tx.put('tags', { ...tag, merged_into: null, updated_at: at })
  }
}

// Counts are by distinct link: a bookmark carrying two tags of the same type is
// one link, not two, which is the number the dialog promised.
function detachKey(tx, key, at, touched) {
  for (const bookmark of liveBookmarks(tx)) {
    if (!bookmark.tag_keys.includes(key)) continue
    const tag_keys = bookmark.tag_keys.filter((candidate) => candidate !== key)
    tx.put('bookmarks', { ...bookmark, tag_keys, updated_at: at })
    touched.add(bookmark.id)
  }
}

function deleteLinksWith(tx, key, at, touched) {
  for (const bookmark of liveBookmarks(tx)) {
    if (!bookmark.tag_keys.includes(key)) continue
    tx.put('bookmarks', { ...bookmark, deleted_at: at, updated_at: at })
    touched.add(bookmark.id)
  }
}

export function createRetire(ctx, writer) {
  function usage(tx, { kind, ref }) {
    if (kind === 'tag') {
      const tag = tx.list('tags').find((row) => row.id === ref && !row.deleted_at)
      if (!tag) fail(CODES.TAG_NOT_FOUND, `no such tag ${ref}`, { id: ref })
      const key = fullKeyOf(tag)
      return {
        tags: 1,
        links: liveBookmarks(tx).filter((bookmark) => bookmark.tag_keys.includes(key)).length,
        keys: [key],
      }
    }

    const tags = liveTags(tx).filter((tag) => tag.type_key === ref)
    const keys = new Set(tags.map((tag) => fullKeyOf(tag)))
    const type = tx.get('types', ref)
    if (!type || type.deleted_at) fail(CODES.TYPE_NOT_FOUND, `no such type "${ref}"`, { key: ref })
    return {
      tags: tags.length,
      // Unique links: one bookmark carrying two tags of this type counts once.
      links: liveBookmarks(tx).filter((bookmark) => bookmark.tag_keys.some((key) => keys.has(key)))
        .length,
      keys: [...keys],
    }
  }

  return {
    // What the dialog says before anything is removed: how many tags and how
    // many distinct links the choice touches.
    async usage({ kind, ref }) {
      return writer.inspect((tx) => {
        const found = usage(tx, { kind, ref })
        return { tags: found.tags, links: found.links }
      })
    },

    async removeTag(id, { links = 'detach' } = {}) {
      checkPolicy(links)
      return writer.mutate(
        (tx) => {
          const tag = tx.list('tags').find((row) => row.id === id && !row.deleted_at)
          if (!tag) fail(CODES.TAG_NOT_FOUND, `no such tag ${id}`, { id })

          const key = fullKeyOf(tag)
          const at = ctx.now()
          const touched = new Set()
          if (links === 'delete') deleteLinksWith(tx, key, at, touched)
          else detachKey(tx, key, at, touched)

          clearRedirects(tx, [key], at)
          const next = { ...tag, is_archived: true, deleted_at: at, updated_at: at }
          tx.put('tags', next)

          return { value: { tag: next, key, links: touched.size, policy: links } }
        },
        'tag.retire',
      )
    },

    // The whole type goes: every tag under it is disposed of with the same
    // policy, then the type itself is tombstoned in the same revision.
    async removeType(key, { links = 'detach' } = {}) {
      checkPolicy(links)
      return writer.mutate(
        (tx) => {
          const type = tx.get('types', key)
          if (!type || type.deleted_at) fail(CODES.TYPE_NOT_FOUND, `no such type "${key}"`, { key })

          const doomed = liveTags(tx).filter((tag) => tag.type_key === key)
          const at = ctx.now()
          const keys = doomed.map((tag) => fullKeyOf(tag))

          const touched = new Set()
          for (const fullKey of keys) {
            if (links === 'delete') deleteLinksWith(tx, fullKey, at, touched)
            else detachKey(tx, fullKey, at, touched)
          }

          for (const tag of doomed) {
            tx.put('tags', {
              ...tag,
              is_archived: true,
              deleted_at: at,
              updated_at: at,
            })
          }

          clearRedirects(tx, keys, at)
          const next = { ...type, deleted_at: at, updated_at: at }
          tx.put('types', next)

          return {
            value: { type: next, key, tags: doomed.length, links: touched.size, policy: links },
          }
        },
        'type.retire',
      )
    },
  }
}

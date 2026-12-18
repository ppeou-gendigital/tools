// Migrating a tag into another one, and renaming/retyping as the same primitive.
// A plan is computed from current state, applied in one transaction, and recorded
// so the exact previous state can be restored until the next successful sync.

import { CODES, fail } from '../shared/errors.js'
import { buildKeyIndex, fullKeyOf, resolveThrough } from './core/fullKey.js'
import { sameValue } from './core/stable.js'
import { publicMigration } from './model.js'

export const SOURCE_DISPOSITIONS = ['keep', 'archive', 'delete']

// An endpoint may be a tag id, a full key, or a plan endpoint object, because a
// plan comes back through the UI as JSON and ids are what it carries.
function endpointRef(value) {
  if (value && typeof value === 'object') return value.id ?? value.key ?? null
  return value ?? null
}

function findTag(tags, ref) {
  const live = tags.filter((tag) => !tag.deleted_at)
  return live.find((tag) => tag.id === ref) ?? live.find((tag) => fullKeyOf(tag) === ref) ?? null
}

// Resolves both ends through redirects: migrating from an already merged tag is
// the same as migrating from its target.
function resolvePair(tx, fromRef, toRef) {
  const tags = tx.list('tags')
  const fromId = endpointRef(fromRef)
  const toId = endpointRef(toRef)
  const fromTag = findTag(tags, fromId)
  const toTag = findTag(tags, toId)
  if (!fromTag) fail(CODES.TAG_NOT_FOUND, `no live tag ${fromId}`, { ref: fromId })
  if (!toTag) fail(CODES.TAG_NOT_FOUND, `no live tag ${toId}`, { ref: toId })

  const index = buildKeyIndex(tags)
  const from = resolveThrough(fullKeyOf(fromTag), index)
  const to = resolveThrough(fullKeyOf(toTag), index)
  if (!from || !to) fail(CODES.MIGRATION_INVALID, 'a migration endpoint does not resolve', { fromId, toId })
  return { from, to, index }
}

function buildChanges(tx, index, fromKey, toKey) {
  const changes = []
  for (const bookmark of tx.list('bookmarks')) {
    if (bookmark.deleted_at) continue
    const resolved = bookmark.tag_keys.map((key) => {
      const tag = resolveThrough(key, index)
      return tag ? fullKeyOf(tag) : key
    })
    if (!resolved.includes(fromKey)) continue
    const after = [...new Set(resolved.map((key) => (key === fromKey ? toKey : key)))].sort()
    if (sameValue(after, bookmark.tag_keys)) continue
    changes.push({
      id: bookmark.id,
      before: [...bookmark.tag_keys],
      after,
      gained: !bookmark.tag_keys.includes(toKey),
      lost: bookmark.tag_keys.includes(fromKey),
    })
  }
  return changes
}

export function createMigration(ctx, writer) {
  const api = {}

  function plan(tx, input) {
    const source = input?.source ?? 'archive'
    if (!SOURCE_DISPOSITIONS.includes(source)) {
      fail(CODES.MIGRATION_INVALID, `unknown source disposition "${source}"`, { source })
    }

    const { from, to, index } = resolvePair(tx, input?.from, input?.to)
    if (from.id === to.id) {
      fail(CODES.MIGRATION_INVALID, 'source and target are the same tag', { id: from.id })
    }

    const fromKey = fullKeyOf(from)
    const toKey = fullKeyOf(to)
    const changes = buildChanges(tx, index, fromKey, toKey)

    return {
      from: { id: from.id, key: fromKey },
      to: { id: to.id, key: toKey },
      source,
      changes: changes.map(({ id, before, after }) => ({ id, before, after })),
      counts: {
        bookmarks: changes.length,
        added: changes.filter((change) => change.gained).length,
        removed: changes.filter((change) => change.lost).length,
      },
      _tags: { from, to },
      _index: index,
      _keys: { fromKey, toKey },
    }
  }

  Object.assign(api, {
    // Read-only: a plan never changes the store, so the UI can preview it freely.
    async plan(input) {
      return writer.inspect((tx) => {
        const preview = plan(tx, input)
        return {
          from: preview.from,
          to: preview.to,
          source: preview.source,
          changes: preview.changes,
          counts: preview.counts,
        }
      })
    },

    // One transaction, one revision: every link rewrite and the source tag's new
    // state land together or not at all.
    async apply(input) {
      return writer.mutate(
        async (tx, revision) => {
          const preview = plan(tx, input)
          const { fromKey, toKey } = preview._keys
          const from = preview._tags.from
          const at = ctx.now()

          const restored = []
          for (const change of preview.changes) {
            const bookmark = tx.get('bookmarks', change.id)
            if (!bookmark) continue
            restored.push({
              id: bookmark.id,
              before_tag_keys: [...bookmark.tag_keys],
              before_updated_at: bookmark.updated_at,
            })
            tx.put('bookmarks', { ...bookmark, tag_keys: change.after, updated_at: at })
          }

          const sourceBefore = {
            is_archived: from.is_archived,
            merged_into: from.merged_into,
            deleted_at: from.deleted_at,
            updated_at: from.updated_at,
          }

          if (preview.source === 'archive') {
            tx.put('tags', { ...from, is_archived: true, merged_into: toKey, updated_at: at })
          } else if (preview.source === 'delete') {
            const stillUsed = tx.findBookmarksByTagKey(fromKey).filter((bookmark) => !bookmark.deleted_at)
            if (stillUsed.length > 0) {
              fail(CODES.TAG_IN_USE, `tag ${fromKey} is still used by ${stillUsed.length} bookmark(s)`, {
                key: fromKey,
                bookmarks: stillUsed.length,
              })
            }
            tx.put('tags', { ...from, is_archived: true, deleted_at: at, updated_at: at })
          }

          const summary = {
            from: fromKey,
            to: toKey,
            source: preview.source,
            changes: preview.changes,
            counts: preview.counts,
          }
          if (preview.changes.length === 0 && preview.source === 'keep') {
            return { changed: false, value: summary }
          }

          const record = {
            from: fromKey,
            to: toKey,
            source: preview.source,
            appliedAt: at,
            bookmarkIds: preview.changes.map((change) => change.id),
            bookmarks: restored,
            sourceBefore,
            revisionBefore: revision,
            updatedAtBefore: tx.getMeta('updated_at') ?? null,
          }
          tx.setMeta('lastMigration', record)

          return {
            value: {
              ...summary,
              appliedAt: at,
              bookmarkIds: record.bookmarkIds,
            },
          }
        },
        'migration.apply',
      )
    },

    async merge(fromId, toId, options = {}) {
      const preview = await api.plan({ from: fromId, to: toId, source: options.source ?? 'archive' })
      return api.apply(preview)
    },

    // Restores the exact document the migration replaced: records, revision and
    // document timestamp. Valid until the next successful sync.
    async undo() {
      return writer.mutate(
        async (tx) => {
          const record = tx.getMeta('lastMigration')
          if (!record) fail(CODES.MIGRATION_INVALID, 'nothing to undo', {})

          for (const entry of record.bookmarks) {
            const bookmark = tx.get('bookmarks', entry.id)
            if (!bookmark) continue
            tx.put('bookmarks', {
              ...bookmark,
              tag_keys: [...entry.before_tag_keys],
              updated_at: entry.before_updated_at,
            })
          }

          const source = tx.list('tags').find((tag) => fullKeyOf(tag) === record.from)
          if (source && record.sourceBefore) {
            tx.put('tags', {
              ...source,
              is_archived: record.sourceBefore.is_archived,
              merged_into: record.sourceBefore.merged_into,
              deleted_at: record.sourceBefore.deleted_at,
              updated_at: record.sourceBefore.updated_at,
            })
          }

          tx.setMeta('lastMigration', null)

          return {
            value: { restored: record.bookmarks.length, from: record.from, to: record.to },
            revisionOverride: record.revisionBefore,
            updatedAtOverride: record.updatedAtBefore ?? undefined,
          }
        },
        'migration.undo',
      )
    },

    async migratedLast() {
      return writer.inspect((tx) => publicMigration(tx.getMeta('lastMigration')))
    },
  })

  return api
}

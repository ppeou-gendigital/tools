// Three-way merge between the last synced document (base), what this browser has
// (local) and what came back from the sync target (remote).
//
// Records are matched by id first, then by natural identity (tag full key,
// bookmark canonical URL hash). Fields are merged one by one; a field changed
// differently on both sides becomes a conflict the caller resolves. Everything
// that can be decided without asking — stats, redirect repairs, dropping a tag
// key that no longer resolves — is decided here.

import { CODES, fail } from '../shared/errors.js'
import { clone, emptyDocument } from './model.js'
import { canonicalizeDocument, readDocument } from './document.js'
import { validateDocument } from './validate.js'
import { buildKeyIndex, fullKeyOf, resolveThrough } from './core/fullKey.js'
import { maxTs } from './core/time.js'
import { sameValue } from './core/stable.js'
import { canonicalUrl } from './core/url.js'
import { sha256Hex } from './core/hash.js'

const COLLECTION = { type: 'types', tag: 'tags', bookmark: 'bookmarks' }

const FIELDS = {
  type: ['name', 'icon', 'color_token', 'sort_order', 'deleted_at'],
  tag: ['type_key', 'label', 'is_archived', 'merged_into', 'sort_order', 'deleted_at'],
  bookmark: ['url', 'title', 'description', 'deleted_at'],
}

function idOf(kind, record) {
  return kind === 'type' ? record.key : record.id
}

function naturalKeyOf(kind, record) {
  if (kind === 'type') return record.key
  if (kind === 'tag') return fullKeyOf(record)
  return record.url_hash
}

export function conflictKey(conflict) {
  return `${conflict.kind}:${conflict.id}:${conflict.field}`
}

// Adds every key present in any of the three sets when at least two sides agree
// it belongs there. A key added on one side and removed on the other after both
// moved is the only real conflict.
export function mergeKeySets(base, local, remote) {
  const inBase = new Set(base)
  const inLocal = new Set(local)
  const inRemote = new Set(remote)
  const keys = new Set()
  let conflict = false

  for (const key of new Set([...inBase, ...inLocal, ...inRemote])) {
    const b = inBase.has(key)
    const l = inLocal.has(key)
    const r = inRemote.has(key)
    if (l === r) {
      if (l) keys.add(key)
    } else if (l === b) {
      if (r) keys.add(key)
    } else if (r === b) {
      if (l) keys.add(key)
    } else {
      conflict = true
    }
  }

  return { keys: [...keys].sort(), conflict }
}

function groups(kind, base, local, remote) {
  const out = new Map()
  const baseById = new Map(base.map((record) => [idOf(kind, record), record]))
  const baseByNatural = new Map(
    base.filter((record) => !record.deleted_at).map((record) => [naturalKeyOf(kind, record), record]),
  )
  const localByNatural = new Map()

  for (const record of local) {
    const baseMatch = baseById.get(idOf(kind, record)) ?? baseByNatural.get(naturalKeyOf(kind, record)) ?? null
    const anchor = baseMatch ? idOf(kind, baseMatch) : idOf(kind, record)
    const group = out.get(anchor) ?? { anchor, base: null, local: null, remote: null }
    group.base = group.base ?? baseMatch
    group.local = record
    out.set(anchor, group)
    if (!record.deleted_at) localByNatural.set(naturalKeyOf(kind, record), group)
  }

  for (const record of remote) {
    const baseMatch = baseById.get(idOf(kind, record)) ?? baseByNatural.get(naturalKeyOf(kind, record)) ?? null
    if (baseMatch) {
      const anchor = idOf(kind, baseMatch)
      const group = out.get(anchor) ?? { anchor, base: baseMatch, local: null, remote: null }
      group.base = group.base ?? baseMatch
      group.remote = record
      out.set(anchor, group)
      continue
    }
    const localMatch = !record.deleted_at ? localByNatural.get(naturalKeyOf(kind, record)) : null
    if (localMatch) {
      localMatch.remote = record
      continue
    }
    const anchor = idOf(kind, record)
    const group = out.get(anchor) ?? { anchor, base: null, local: null, remote: null }
    group.remote = record
    out.set(anchor, group)
  }

  return [...out.values()]
}

function decide(base, local, remote, field) {
  const b = base ? base[field] : undefined
  const l = local[field]
  const r = remote[field]
  if (sameValue(l, r)) return { value: l }
  if (sameValue(l, b)) return { value: r }
  if (sameValue(r, b)) return { value: l }
  return { conflict: { base: b, local: l, remote: r } }
}

function contentOf(doc) {
  return { types: doc.types, tags: doc.tags, bookmarks: doc.bookmarks }
}

function mergeOne(kind, group) {
  const { base, local, remote } = group
  if (!local && !remote) return null
  if (!local) return { record: clone(remote), conflicts: [] }
  if (!remote) return { record: clone(local), conflicts: [] }

  const record = clone(local)
  const conflicts = []

  for (const field of FIELDS[kind]) {
    if (field === 'url') {
      const outcome = decide(base, local, remote, 'url')
      if (outcome.conflict) {
        conflicts.push({ field: 'url', fields: outcome.conflict })
        record.url = local.url
        record.url_hash = local.url_hash
      } else {
        record.url = outcome.value
        record.url_hash = outcome.value === local.url ? local.url_hash : remote.url_hash
      }
      continue
    }

    if (field === 'deleted_at' && Boolean(local.deleted_at) !== Boolean(remote.deleted_at)) {
      const tombstone = local.deleted_at ? local : remote
      const survivor = local.deleted_at ? remote : local
      // A copy that predates the delete cannot undo it: restoring is an explicit
      // edit, and edits bump updated_at. An edit made after the delete is a
      // conflict only a person can settle.
      if (survivor.updated_at > tombstone.deleted_at) {
        conflicts.push({
          field: 'deleted_at',
          fields: {
            base: base ? base.deleted_at : undefined,
            local: local.deleted_at,
            remote: remote.deleted_at,
          },
        })
        record.deleted_at = local.deleted_at
      } else {
        record.deleted_at = clone(tombstone.deleted_at)
      }
      continue
    }

    const outcome = decide(base, local, remote, field)
    if (outcome.conflict) {
      conflicts.push({ field, fields: outcome.conflict })
      record[field] = clone(local[field])
    } else {
      record[field] = clone(outcome.value)
    }
  }

  if (kind === 'bookmark') {
    const sets = mergeKeySets(base?.tag_keys ?? [], local.tag_keys, remote.tag_keys)
    if (sets.conflict) {
      conflicts.push({
        field: 'tag_keys',
        fields: {
          base: base ? base.tag_keys : undefined,
          local: local.tag_keys,
          remote: remote.tag_keys,
        },
      })
      record.tag_keys = [...local.tag_keys]
    } else {
      record.tag_keys = sets.keys
    }

    const baseCount = base ? base.open_count : null
    record.open_count =
      baseCount === null
        ? Math.max(local.open_count, remote.open_count)
        : Math.max(0, baseCount + (local.open_count - baseCount) + (remote.open_count - baseCount))
    record.last_opened_at = maxTs(local.last_opened_at, remote.last_opened_at)
    record.created_at = local.created_at <= remote.created_at ? local.created_at : remote.created_at
  }

  record.updated_at = maxTs(local.updated_at, remote.updated_at)
  return { record, conflicts }
}

function mergeDocuments(baseDoc, localDoc, remoteDoc) {
  const merged = emptyDocument(maxTs(localDoc.updated_at, remoteDoc.updated_at))
  merged.revision = Math.max(baseDoc?.revision ?? 0, localDoc.revision, remoteDoc.revision) + 1

  const conflicts = []
  let autoMerged = 0

  for (const kind of ['type', 'tag', 'bookmark']) {
    const collection = COLLECTION[kind]
    const base = baseDoc ? Object.values(baseDoc[collection]) : []
    const local = Object.values(localDoc[collection])
    const remote = Object.values(remoteDoc[collection])

    const rows = []
    for (const group of groups(kind, base, local, remote)) {
      const result = mergeOne(kind, group)
      if (!result) continue
      rows.push({ id: idOf(kind, result.record), record: result.record })
      if (result.conflicts.length === 0) autoMerged += 1
      for (const conflict of result.conflicts) {
        conflicts.push({ kind, id: idOf(kind, result.record), ...conflict })
      }
    }

    rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    for (const row of rows) merged[collection][row.id] = row.record
  }

  return {
    doc: merged,
    conflicts,
    autoMerged,
    counts: {
      types: Object.keys(merged.types).length,
      tags: Object.keys(merged.tags).length,
      bookmarks: Object.keys(merged.bookmarks).length,
    },
  }
}

// Merged tags can end up with a different key than local had (a rename won, or a
// conflict resolution picked one). Bookmarks still hold the old key, so keys are
// remapped by tag id first. Then anything that still does not resolve is reported,
// and dropped only when the merge is actually applied.
export function finalizeDocument(doc, beforeKeys) {
  const repairs = []
  const after = new Map(
    Object.values(doc.tags)
      .filter((tag) => !tag.deleted_at)
      .map((tag) => [tag.id, fullKeyOf(tag)]),
  )

  const remap = new Map()
  for (const [id, from] of Object.entries(beforeKeys ?? {})) {
    const to = after.get(id)
    if (to && to !== from) remap.set(from, to)
  }

  if (remap.size > 0) {
    for (const tag of Object.values(doc.tags)) {
      if (tag.merged_into && remap.has(tag.merged_into)) tag.merged_into = remap.get(tag.merged_into)
    }
    for (const bookmark of Object.values(doc.bookmarks)) {
      bookmark.tag_keys = [...new Set(bookmark.tag_keys.map((key) => remap.get(key) ?? key))].sort()
    }
  }

  const index = buildKeyIndex(Object.values(doc.tags))

  for (const tag of Object.values(doc.tags)) {
    if (!tag.merged_into) continue
    const target = resolveThrough(tag.merged_into, index)
    if (!target || target.id === tag.id) {
      repairs.push({ kind: 'tag', id: tag.id, field: 'merged_into', key: tag.merged_into, action: 'clear' })
      tag.merged_into = null
    }
  }

  for (const bookmark of Object.values(doc.bookmarks)) {
    const kept = bookmark.tag_keys.filter((key) => resolveThrough(key, index) !== null)
    for (const key of bookmark.tag_keys) {
      if (!kept.includes(key)) {
        repairs.push({ kind: 'bookmark', id: bookmark.id, field: 'tag_keys', key, action: 'drop' })
      }
    }
    if (kept.length !== bookmark.tag_keys.length) bookmark.tag_keys = kept
    bookmark.tag_keys = [...new Set(bookmark.tag_keys)].sort()
  }

  return { doc, repairs }
}

export function createMerge(ctx, writer) {
  return {
    // Read-only. The preview is the merged document with every unresolved
    // conflict defaulted to local, so the UI can show exactly what would land.
    async plan(remoteInput) {
      return writer.inspect(async (tx) => {
        const base = tx.getMeta('base')
        const local = readDocument(tx)
        const { doc: remote, repairs } = await canonicalizeDocument(remoteInput, true)
        const merged = mergeDocuments(base, local, remote)

        // Local tag keys, so a rename that won the merge can be remapped on the
        // links before the preview is shown. A key whose tag is gone is dropped
        // here exactly as it would be on apply, and reported in repairs.
        const localKeys = Object.fromEntries(
          Object.values(local.tags)
            .filter((tag) => !tag.deleted_at)
            .map((tag) => [tag.id, fullKeyOf(tag)]),
        )
        const preview = finalizeDocument(merged.doc, localKeys)
        const check = validateDocument(preview.doc)

        return {
          ok: check.ok,
          errors: check.errors,
          createdAt: ctx.now(),
          baseRevision: base?.revision ?? 0,
          localRevision: local.revision,
          remoteRevision: remote.revision,
          counts: merged.counts,
          autoMerged: merged.autoMerged,
          conflicts: merged.conflicts,
          repairs: [...repairs, ...preview.repairs],
          document: preview.doc,
        }
      })
    },

    // Applies a plan. Every conflict must be resolvable from the plan itself, so
    // a stale plan is refused instead of silently merging against newer data.
    async apply(plan, resolutions = {}) {
      return writer.mutate(
        async (tx, revision) => {
          if (!plan || plan.localRevision !== revision) {
            fail(CODES.MERGE_STALE, 'the plan was made against a different revision', {
              expected: revision,
              planned: plan?.localRevision,
            })
          }

          const doc = clone(plan.document)
          let unresolved = 0

          for (const conflict of plan.conflicts) {
            const key = conflictKey(conflict)
            const choice = resolutions[key]
            if (choice === undefined) unresolved += 1
            const value =
              choice === undefined || choice === 'local'
                ? conflict.fields.local
                : choice === 'remote'
                  ? conflict.fields.remote
                  : choice

            const record = doc[COLLECTION[conflict.kind]]?.[conflict.id]
            if (!record) {
              fail(CODES.MERGE_STALE, `conflict target ${conflict.id} is not in the plan`, { key })
            }
            if (conflict.field === 'url') {
              const url = canonicalUrl(String(value))
              if (!url) fail(CODES.INVALID_URL, `"${value}" is not a supported http(s) URL`, { key })
              record.url = url
              record.url_hash = await sha256Hex(url)
            } else {
              record[conflict.field] = clone(value)
            }
          }

          const beforeKeys = Object.fromEntries(
            Object.values(plan.document.tags)
              .filter((tag) => !tag.deleted_at)
              .map((tag) => [tag.id, fullKeyOf(tag)]),
          )
          const { doc: finalDoc, repairs } = finalizeDocument(doc, beforeKeys)
          const check = validateDocument(finalDoc)
          if (!check.ok) {
            fail(CODES.DOCUMENT_INVALID, `merged document is invalid (${check.errors.length} problem(s))`, check.errors)
          }

          // A remote that is already contained in local (a stale peer, or the
          // same sync applied twice) changes no record. The base still moves, so
          // the next merge measures from here, but the revision does not.
          const current = readDocument(tx)
          if (sameValue(contentOf(finalDoc), contentOf(current))) {
            tx.setMeta('base', current)
            return {
              changed: false,
              value: {
                revision: current.revision,
                counts: {
                  types: Object.keys(current.types).length,
                  tags: Object.keys(current.tags).length,
                  bookmarks: Object.keys(current.bookmarks).length,
                },
                conflicts: plan.conflicts.length,
                unresolved,
                repairs,
              },
            }
          }

          for (const collection of ['types', 'tags', 'bookmarks']) {
            const keyField = collection === 'types' ? 'key' : 'id'
            for (const record of tx.list(collection)) tx.remove(collection, record[keyField])
          }

          const at = ctx.now()
          finalDoc.updated_at = at
          for (const type of Object.values(finalDoc.types)) tx.put('types', type)
          for (const tag of Object.values(finalDoc.tags)) tx.put('tags', tag)
          for (const bookmark of Object.values(finalDoc.bookmarks)) tx.put('bookmarks', bookmark)
          tx.setMeta('base', finalDoc)
          tx.setMeta('merge', null)

          return {
            value: {
              revision: finalDoc.revision,
              counts: {
                types: Object.keys(finalDoc.types).length,
                tags: Object.keys(finalDoc.tags).length,
                bookmarks: Object.keys(finalDoc.bookmarks).length,
              },
              conflicts: plan.conflicts.length,
              unresolved,
              repairs,
            },
            revisionOverride: finalDoc.revision,
            updatedAtOverride: at,
          }
        },
        'merge.apply',
      )
    },
  }
}

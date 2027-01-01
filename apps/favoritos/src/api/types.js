// Tag types: the namespaces of the tag keys. Created, renamed and reordered by
// the user; the key itself never changes, because every full key starts with it.

import { CODES, fail } from '../shared/errors.js'
import { coerceTypeKey, isValidTypeKey, slugify } from './core/slug.js'
import { TYPE_FALLBACK_COLOR, TYPE_FALLBACK_ICON } from './model.js'
import { sameValue } from './core/stable.js'

export function createTypes(ctx, writer) {
  function requireType(tx, key) {
    const type = tx.get('types', key)
    if (!type) fail(CODES.TYPE_NOT_FOUND, `no such type "${key}"`, { key })
    return type
  }

  return {
    async get(key) {
      return writer.inspect((tx) => tx.get('types', key))
    },

    async list({ includeDeleted = false } = {}) {
      return writer.inspect((tx) =>
        tx
          .list('types')
          .filter((type) => includeDeleted || !type.deleted_at)
          .sort((a, b) => a.sort_order - b.sort_order || a.key.localeCompare(b.key)),
      )
    },

    async create(input) {
      const key = coerceTypeKey(input?.key)
      if (!isValidTypeKey(key)) {
        fail(CODES.INVALID_TYPE_KEY, `"${input?.key}" is not a valid type key`, { key: input?.key })
      }

      return writer.mutate(
        async (tx) => {
          const existing = tx.get('types', key)
          if (existing && !existing.deleted_at) {
            return { changed: false, value: { type: existing, created: false } }
          }

          const at = ctx.now()
          const type = {
            key,
            name: (String(input.name ?? key).trim() || key).slice(0, 32),
            icon: (slugify(input.icon ?? TYPE_FALLBACK_ICON) || TYPE_FALLBACK_ICON).slice(0, 48),
            color_token: (slugify(input.color_token ?? TYPE_FALLBACK_COLOR) || TYPE_FALLBACK_COLOR).slice(0, 24),
            sort_order: Number.isInteger(input.sort_order) ? input.sort_order : 100,
            updated_at: at,
            deleted_at: null,
          }
          tx.put('types', type)
          return { value: { type, created: true } }
        },
        'type.create',
      )
    },

    // The key is derived from the record, so it is immutable by construction:
    // a patch that changes it is a mistake worth reporting, not ignoring.
    async update(key, patch = {}) {
      if (patch.key !== undefined && patch.key !== key) {
        fail(CODES.IMMUTABLE_FIELD, 'a type key cannot change; create a new type instead', { key })
      }
      const allowed = ['key', 'name', 'icon', 'color_token', 'sort_order']
      const unknown = Object.keys(patch).filter((field) => !allowed.includes(field))
      if (unknown.length > 0) {
        fail(CODES.INVALID_INPUT, `unknown type field(s): ${unknown.join(', ')}`, { fields: unknown })
      }

      return writer.mutate(
        async (tx) => {
          const type = requireType(tx, key)
          if (type.deleted_at) fail(CODES.TYPE_NOT_FOUND, `type "${key}" is deleted`, { key })

          const next = {
            ...type,
            name:
              patch.name === undefined
                ? type.name
                : (String(patch.name).trim() || type.name).slice(0, 32),
            icon:
              patch.icon === undefined
                ? type.icon
                : (slugify(patch.icon) || TYPE_FALLBACK_ICON).slice(0, 48),
            color_token:
              patch.color_token === undefined
                ? type.color_token
                : (slugify(patch.color_token) || TYPE_FALLBACK_COLOR).slice(0, 24),
            sort_order: patch.sort_order === undefined ? type.sort_order : patch.sort_order,
            updated_at: ctx.now(),
          }
          if (!Number.isInteger(next.sort_order)) fail(CODES.INVALID_INPUT, 'sort_order must be an integer')

          if (sameValue({ ...next, updated_at: type.updated_at }, type)) {
            return { changed: false, value: { type } }
          }

          tx.put('types', next)
          return { value: { type: next } }
        },
        'type.update',
      )
    },

    // Deleting a type that still has tags would orphan their keys, so it is
    // refused with the count instead of cascading silently.
    async delete(key) {
      return writer.mutate(
        async (tx) => {
          const type = requireType(tx, key)
          if (type.deleted_at) return { changed: false, value: { type } }

          const inUse = tx.list('tags').filter((tag) => tag.type_key === key && !tag.deleted_at)
          if (inUse.length > 0) {
            fail(CODES.TYPE_IN_USE, `type "${key}" still has ${inUse.length} tag(s)`, {
              key,
              tags: inUse.length,
            })
          }

          const at = ctx.now()
          const next = { ...type, updated_at: at, deleted_at: at }
          tx.put('types', next)
          return { value: { type: next } }
        },
        'type.delete',
      )
    },
  }
}

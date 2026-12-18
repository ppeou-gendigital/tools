// The document shape shared by export, import and sync. Records are plain
// objects; nothing here needs a class or a type system.

export const SCHEMA_VERSION = '1.0.0'

export const SEED_TYPES = [
  { key: 'place', name: 'Place', icon: 'map-pin', color_token: 'blue', sort_order: 10 },
  { key: 'people', name: 'People', icon: 'users', color_token: 'purple', sort_order: 20 },
  { key: 'project', name: 'Project', icon: 'folders', color_token: 'orange', sort_order: 30 },
  { key: 'sector', name: 'Sector', icon: 'building', color_token: 'teal', sort_order: 40 },
  { key: 'technology', name: 'Technology', icon: 'cpu', color_token: 'green', sort_order: 50 },
  { key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 60 },
  { key: 'status', name: 'Status', icon: 'star', color_token: 'rose', sort_order: 70 },
]

export const TYPE_FALLBACK_ICON = 'tag'
export const TYPE_FALLBACK_COLOR = 'gray'

export function emptyDocument(updatedAt = null) {
  return {
    schema_version: SCHEMA_VERSION,
    revision: 0,
    updated_at: updatedAt,
    types: {},
    tags: {},
    bookmarks: {},
  }
}

export function clone(value) {
  return value === undefined ? undefined : structuredClone(value)
}

// The migration record lives in local meta; this is the shareable projection of
// it. Kept in the model so both the migration service and document snapshots
// describe it the same way.
export function publicMigration(record) {
  if (!record) return null
  return {
    from: record.from,
    to: record.to,
    source: record.source,
    appliedAt: record.appliedAt,
    bookmarkIds: [...record.bookmarkIds],
  }
}

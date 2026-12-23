// What Settings shows: the types in their authored order and the tags that
// exist, split into live and archived. Pure, like the board's model: the page
// reads the document once and this turns the records into rows.
//
// A type's tag count includes archived tags on purpose — the API refuses to
// delete a type while any live tag still uses it, and Settings must not offer a
// button that can only fail.

const fullKeyOf = (tag) => `${tag.type_key}:${tag.label}`

function collator() {
  return new Intl.Collator('en', { sensitivity: 'base', numeric: true })
}

export function settingsFrom({ types = [], tags = [], bookmarks = [] } = {}) {
  const compare = collator()
  const liveTypes = types.filter((type) => !type.deleted_at)
  const liveTags = tags.filter((tag) => !tag.deleted_at)
  const liveBookmarks = bookmarks.filter((bookmark) => !bookmark.deleted_at)

  // How many links a tag still holds. Archived tags keep their links, so this
  // is what makes "restore" meaningful rather than cosmetic.
  const linksByKey = new Map()
  for (const bookmark of liveBookmarks) {
    for (const key of new Set(bookmark.tag_keys ?? [])) {
      linksByKey.set(key, (linksByKey.get(key) ?? 0) + 1)
    }
  }

  const typeNames = new Map(liveTypes.map((type) => [type.key, type.name]))
  const ordered = [...liveTypes].sort(
    (a, b) => a.sort_order - b.sort_order || compare.compare(a.key, b.key),
  )

  const rowFor = (tag) => ({
    id: tag.id,
    key: fullKeyOf(tag),
    label: tag.label,
    typeKey: tag.type_key,
    typeName: typeNames.get(tag.type_key) ?? tag.type_key,
    sortOrder: tag.sort_order ?? 0,
    linkCount: linksByKey.get(fullKeyOf(tag)) ?? 0,
  })

  // Within a type, Settings shows the authored order; tags from before the
  // field existed read as 0 and fall back to the old alphabetical order.
  const orderTags = (a, b) =>
    compare.compare(a.type_key, b.type_key) ||
    (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
    compare.compare(a.label, b.label)

  return {
    types: ordered.map((type) => ({
      key: type.key,
      name: type.name,
      icon: type.icon || null,
      sortOrder: type.sort_order,
      tagCount: liveTags.filter((tag) => tag.type_key === type.key).length,
    })),
    // Live, unarchived tags only: a merged tag is a redirect, not a tag whose
    // links need a home, and the board already resolves it elsewhere.
    tags: liveTags
      .filter((tag) => !tag.is_archived && !tag.merged_into)
      .sort(orderTags)
      .map(rowFor),
    archived: liveTags
      .filter((tag) => tag.is_archived && !tag.merged_into)
      .sort(orderTags)
      .map(rowFor),
  }
}

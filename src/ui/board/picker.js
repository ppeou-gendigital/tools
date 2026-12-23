// The tag sheet's data and its result, without DOM.
//
// Choices are grouped by type, in the same order the board orders lanes. A tag
// is checked when every selected link has it, mixed when some do, unchecked
// when none do — so one sheet can add a tag to a batch and take it away from a
// batch that already had it.

const fullKeyOf = (tag) => `${tag.type_key}:${tag.label}`

const isAssignable = (tag) => !tag.deleted_at && !tag.is_archived && !tag.merged_into

function collator() {
  return new Intl.Collator('en', { sensitivity: 'base', numeric: true })
}

export function tagChoices({ types = [], tags = [], bookmarks = [], selectedIds = [] } = {}) {
  const compare = collator()
  const selected = new Set(selectedIds)
  const chosen = bookmarks.filter((bookmark) => selected.has(bookmark.id) && !bookmark.deleted_at)

  const liveTypes = types
    .filter((type) => !type.deleted_at)
    .sort((a, b) => a.sort_order - b.sort_order || compare.compare(a.key, b.key))

  const assignable = tags
    .filter(isAssignable)
    .sort(
      (a, b) =>
        (a.sort_order ?? 0) - (b.sort_order ?? 0) || compare.compare(a.label, b.label),
    )

  return liveTypes
    .map((type) => ({
      key: type.key,
      name: type.name,
      icon: type.icon || null,
      tags: assignable
        .filter((tag) => tag.type_key === type.key)
        .map((tag) => {
          const key = fullKeyOf(tag)
          const owned = chosen.filter((bookmark) => (bookmark.tag_keys ?? []).includes(key)).length
          const state = owned === 0 ? 'none' : owned === chosen.length ? 'all' : 'some'
          // `owned` is what the mixed chip shows as "2/5": how many of the
          // selected links already have the tag.
          return { key, label: tag.label, state, owned }
        }),
    }))
    .filter((group) => group.tags.length > 0)
}

// What to write: only the selected bookmarks whose key set actually changes.
// The result is sorted, because that is how the model stores tag_keys.
export function planTags({ bookmarks = [], selectedIds = [], adds = [], removes = [] } = {}) {
  const selected = new Set(selectedIds)
  const plan = []

  for (const bookmark of bookmarks) {
    if (!selected.has(bookmark.id) || bookmark.deleted_at) continue

    const before = bookmark.tag_keys ?? []
    const keys = new Set(before)
    for (const key of removes) keys.delete(key)
    for (const key of adds) keys.add(key)
    const next = [...keys].sort()

    const changed = next.length !== before.length || next.some((key, index) => key !== before[index])
    if (changed) plan.push({ id: bookmark.id, tag_keys: next })
  }

  return plan
}

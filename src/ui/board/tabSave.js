// Which live bookmark, if any, already holds this URL. The store keeps the
// canonical form, so the match goes through the same canonicaliser a save will
// use — a trailing slash or a tracking parameter must not read as "not saved".
// A tombstone is not a save: the link can be added again.

import { canonicalUrl } from '../../api/core/url.js'

export function savedBookmarkFor(bookmarks, url) {
  const canonical = canonicalUrl(url)
  if (!canonical) return null
  return bookmarks.find((bookmark) => !bookmark.deleted_at && bookmark.url === canonical) ?? null
}

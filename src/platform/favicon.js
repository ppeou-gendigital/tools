// A page's icon, as Chrome exposes it to extensions: `/_favicon/` under the
// extension's own origin answers with the icon Chrome already cached for a
// page URL. Nothing about the icon is stored, so the list does not grow with
// image bytes and the icons still resolve offline from that cache.
//
// There is no such URL on the dev server (no extension runtime), which is why
// the caller keeps the monogram it already had.

export const FAVICON_SIZE = 32

export function faviconFor(
  pageUrl,
  { getURL = globalThis.chrome?.runtime?.getURL, size = FAVICON_SIZE } = {},
) {
  if (typeof getURL !== 'function') return null

  const url = String(pageUrl ?? '')
  // The service looks up a page, not an image; only real web pages have one.
  if (!/^https?:\/\//i.test(url)) return null

  let src
  try {
    src = new URL(getURL('/_favicon/'))
  } catch {
    return null
  }

  src.searchParams.set('pageUrl', url)
  src.searchParams.set('size', String(size))
  return src.toString()
}

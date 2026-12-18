// In-memory search. The index is rebuilt from the stores on every call: part 1
// has no cache to keep coherent, and a few thousand bookmarks scan in a
// millisecond. Ranking is title first, then tags, then the description.

import { buildKeyIndex, fullKeyOf, resolveThrough } from './core/fullKey.js'
import { domainOf } from './core/url.js'
import { liveTags } from './tags.js'

const COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

export function fold(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function tokenize(query) {
  const parts = String(query ?? '')
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean)

  const parsed = { text: [], tags: [], types: [], sites: [], flags: [] }
  for (const part of parts) {
    if (part.startsWith('#')) {
      parsed.tags.push(part.slice(1))
    } else if (/^type:/i.test(part)) {
      parsed.types.push(part.slice(5).toLowerCase())
    } else if (/^site:/i.test(part)) {
      parsed.sites.push(part.slice(5).toLowerCase())
    } else if (/^is:/i.test(part)) {
      parsed.flags.push(part.slice(3).toLowerCase())
    } else {
      parsed.text.push(fold(part))
    }
  }
  return parsed
}

function scoreToken(token, bookmark, labels, domain) {
  const title = fold(bookmark.title)
  const description = fold(bookmark.description)
  const url = fold(bookmark.url)
  let score = 0

  if (title.startsWith(token)) score += 6
  else if (title.includes(token)) score += 4

  if (labels.some((label) => label === token)) score += 5
  else if (labels.some((label) => label.includes(token))) score += 3

  if (domain.includes(token)) score += 2
  if (description.includes(token)) score += 1
  if (url.includes(token)) score += 1

  return score
}

export function createSearch(ctx, writer) {
  return {
    async search(query = '', options = {}) {
      const parsed = tokenize(query)

      return writer.inspect((tx) => {
        const tags = liveTags(tx)
        const index = buildKeyIndex(tags)
        const all = tx.list('bookmarks').filter((bookmark) => !bookmark.deleted_at)

        const duplicateHashes = new Map()
        for (const bookmark of all) {
          duplicateHashes.set(bookmark.url_hash, (duplicateHashes.get(bookmark.url_hash) ?? 0) + 1)
        }

        const wantUntagged = parsed.flags.includes('untagged')
        const wantDuplicate = parsed.flags.includes('duplicate')

        const wants = parsed.tags.map((key) => {
          const tag = resolveThrough(key, index)
          return tag ? fullKeyOf(tag) : key
        })
        const wantedTypes = [...parsed.types, ...(options.type ? [options.type] : [])]

        const rows = []
        for (const bookmark of all) {
          if (wantUntagged && bookmark.tag_keys.length > 0) continue
          if (wantDuplicate && (duplicateHashes.get(bookmark.url_hash) ?? 0) < 2) continue
          if (options.untagged && bookmark.tag_keys.length > 0) continue
          if (wants.length > 0 && !wants.every((key) => bookmark.tag_keys.includes(key))) continue
          if (wantedTypes.length > 0) {
            const keys = bookmark.tag_keys.map((key) => resolveThrough(key, index)).filter(Boolean)
            const types = new Set(keys.map((tag) => tag.type_key))
            if (!wantedTypes.every((type) => types.has(type))) continue
          }
          if (parsed.sites.length > 0) {
            const domain = domainOf(bookmark.url)
            if (!parsed.sites.every((site) => domain === site || domain.endsWith(`.${site}`))) continue
          }

          const resolved = bookmark.tag_keys.map((key) => resolveThrough(key, index)).filter(Boolean)
          const labels = resolved.map((tag) => fold(tag.label))
          const domain = fold(domainOf(bookmark.url))

          let score = 0
          let matchedAll = true
          for (const token of parsed.text) {
            const tokenScore = scoreToken(token, bookmark, labels, domain)
            if (tokenScore === 0) {
              matchedAll = false
              break
            }
            score += tokenScore
          }
          if (!matchedAll) continue

          rows.push({ bookmark, score })
        }

        rows.sort(
          (a, b) =>
            b.score - a.score ||
            COLLATOR.compare(a.bookmark.title, b.bookmark.title) ||
            b.bookmark.updated_at.localeCompare(a.bookmark.updated_at) ||
            a.bookmark.id.localeCompare(b.bookmark.id),
        )

        const offset = options.offset ?? 0
        const sliced = options.limit == null ? rows.slice(offset) : rows.slice(offset, offset + options.limit)
        return sliced.map((row) => row.bookmark)
      })
    },
  }
}

export { COLLATOR as searchCollator }

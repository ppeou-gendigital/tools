export function fuzzyScore(query, target) {
  const needle = String(query).toLowerCase()
  const haystack = String(target).toLowerCase()
  if (!needle) return 0
  let score = 0
  let index = 0
  let last = -1
  for (const char of needle) {
    const found = haystack.indexOf(char, index)
    if (found === -1) return -1
    score += found === last + 1 ? 2 : 1
    if (found === 0 || haystack[found - 1] === '/' || haystack[found - 1] === ' ') score += 3
    last = found
    index = found + 1
  }
  return score - haystack.length * 0.01
}

export function fuzzyFilter(query, items, key = 'label') {
  return items
    .map((item) => ({ item, score: fuzzyScore(query, item[key] ?? '') }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item)
}

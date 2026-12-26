// Empty delimiter pairs are two glyphs wide with no gap to aim at. The editor
// uses this to send a click anywhere over `{}`. `[]`, `()` or `""` to the space
// between the delimiters, while clicks outside the pair keep normal behaviour.

const PAIRS = {
  '{': '}',
  '[': ']',
  '(': ')',
  '"': '"',
  "'": "'",
  '`': '`',
}

export function findEmptyPairAt(text, position) {
  if (!Number.isInteger(position) || position < 0) return null
  for (const from of [position - 2, position - 1, position]) {
    if (from < 0) continue
    const open = text[from]
    const close = text[from + 1]
    if (open && PAIRS[open] === close) {
      return { from, to: from + 1, inside: from + 1 }
    }
  }
  return null
}

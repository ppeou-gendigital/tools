// Type keys and tag labels. Both are lowercase slugs; the type key is also the
// namespace of every full key, so it never changes after creation.

const TYPE_KEY = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const LABEL = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const TYPE_KEY_MIN = 2
export const TYPE_KEY_MAX = 24
export const LABEL_MAX = 48

export function isValidTypeKey(value) {
  return (
    typeof value === 'string' &&
    value.length >= TYPE_KEY_MIN &&
    value.length <= TYPE_KEY_MAX &&
    TYPE_KEY.test(value)
  )
}

export function isValidLabel(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= LABEL_MAX && LABEL.test(value)
}

// "Frontend / CSS" -> "frontend-css". Diacritics are folded, not dropped, so
// "Café" and "Cafe" cannot become two tags by accident.
export function slugify(input, max = LABEL_MAX) {
  const folded = String(input ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  const slug = folded
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '')
  return slug
}

export function coerceLabel(input) {
  if (typeof input !== 'string') return ''
  const trimmed = input.trim()
  if (isValidLabel(trimmed)) return trimmed
  return slugify(trimmed)
}

export function coerceTypeKey(input) {
  if (typeof input !== 'string') return ''
  const trimmed = input.trim()
  if (isValidTypeKey(trimmed)) return trimmed
  return slugify(trimmed, TYPE_KEY_MAX)
}

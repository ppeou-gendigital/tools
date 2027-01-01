let counter = 0

export function newId(prefix = 'id') {
  counter += 1
  const random =
    globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${counter.toString(36)}`
  return `${prefix}-${random}`
}

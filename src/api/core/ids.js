// UUIDv7: 48-bit millisecond timestamp, version nibble, then randomness. Ids
// therefore sort by creation time, which keeps exports and diffs readable.
// The random source is injected so tests can be exact.

function hex(value, width) {
  return value.toString(16).padStart(width, '0')
}

function layout(ms, randomHex) {
  const ts = hex(ms, 12)
  return [
    ts.slice(0, 8),
    ts.slice(8, 12),
    `7${randomHex.slice(0, 3)}`,
    `8${randomHex.slice(3, 6)}`,
    randomHex.slice(6, 18),
  ].join('-')
}

export function uuidv7(date, randomBytes) {
  const bytes = randomBytes(10)
  let randomHex = ''
  for (const byte of bytes) randomHex += hex(byte, 2)
  return layout(date.getTime(), randomHex)
}

// Deterministic counter-based id used by the fixtures. Same layout, so the
// validator cannot tell it apart from a real one.
export function counterUuidv7(date, counter) {
  return layout(date.getTime(), hex(counter, 18))
}

export function isUuid(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
  )
}

export function defaultRandom(size) {
  const bytes = new Uint8Array(size)
  globalThis.crypto.getRandomValues(bytes)
  return bytes
}

// sha256 of the canonical URL, lowercase hex. Web Crypto exists in Node 18+ and
// in the extension service worker, so one implementation serves both.

const encoder = new TextEncoder()

export async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(text))
  const bytes = new Uint8Array(digest)
  let out = ''
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
  return out
}

export function isSha256Hex(value) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
}

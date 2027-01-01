// Byte-level read/write support for the encodings a text editor is expected to
// round-trip. In-memory text is always a JS string; this module is the only
// place that knows about BOMs and legacy code pages.

export const ENCODINGS = [
  { id: 'utf-8', label: 'UTF-8' },
  { id: 'utf-16le', label: 'UTF-16 LE' },
  { id: 'utf-16be', label: 'UTF-16 BE' },
  { id: 'windows-1252', label: 'Windows-1252' },
]

const CP1252 = new Map([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85],
  [0x2020, 0x86], [0x2021, 0x87], [0x02c6, 0x88], [0x2030, 0x89], [0x0160, 0x8a],
  [0x2039, 0x8b], [0x0152, 0x8c], [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92],
  [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
  [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b], [0x0153, 0x9c],
  [0x017e, 0x9e], [0x0178, 0x9f],
])

export function isBinary(bytes) {
  const length = Math.min(bytes?.length ?? 0, 8192)
  if (!length) return false
  let suspicious = 0
  for (let i = 0; i < length; i += 1) {
    const byte = bytes[i]
    if (byte === 0) suspicious += 1
  }
  return suspicious > 0
}

export function detectEncoding(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? [])
  if (view[0] === 0xef && view[1] === 0xbb && view[2] === 0xbf) {
    return { encoding: 'utf-8', bom: true }
  }
  if (view[0] === 0xff && view[1] === 0xfe) return { encoding: 'utf-16le', bom: true }
  if (view[0] === 0xfe && view[1] === 0xff) return { encoding: 'utf-16be', bom: true }

  // UTF-16 without a BOM: NULs land on the high byte of ASCII characters.
  const length = Math.min(view.length, 4096)
  let evenNul = 0
  let oddNul = 0
  for (let i = 0; i < length; i += 2) {
    if (view[i] === 0) evenNul += 1
    if (view[i + 1] === 0) oddNul += 1
  }
  const pairs = Math.max(1, Math.floor(length / 2))
  if (oddNul / pairs > 0.35 && evenNul / pairs < 0.05) return { encoding: 'utf-16le', bom: false }
  if (evenNul / pairs > 0.35 && oddNul / pairs < 0.05) return { encoding: 'utf-16be', bom: false }

  try {
    new TextDecoder('utf-8', { fatal: true }).decode(view)
    return { encoding: 'utf-8', bom: false }
  } catch {
    return { encoding: 'windows-1252', bom: false }
  }
}

export function decodeBytes(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input ?? [])
  const { encoding, bom } = detectEncoding(bytes)
  const body = bom ? bytes.subarray(encoding === 'utf-8' ? 3 : 2) : bytes
  const decoder = new TextDecoder(encoding, { fatal: false })
  return { text: decoder.decode(body), encoding, bom }
}

export function encodeText(text, encoding = 'utf-8', bom = false) {
  const value = String(text ?? '')
  if (encoding === 'utf-16le' || encoding === 'utf-16be') {
    const little = encoding === 'utf-16le'
    const includeBom = bom !== false
    const bytes = new Uint8Array(value.length * 2 + (includeBom ? 2 : 0))
    let offset = 0
    if (includeBom) {
      bytes[0] = little ? 0xff : 0xfe
      bytes[1] = little ? 0xfe : 0xff
      offset = 2
    }
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i)
      bytes[offset + i * 2] = little ? code & 0xff : code >> 8
      bytes[offset + i * 2 + 1] = little ? code >> 8 : code & 0xff
    }
    return bytes
  }

  if (encoding === 'windows-1252') {
    const includeBom = false
    const bytes = new Uint8Array(value.length + (includeBom ? 3 : 0))
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i)
      const mapped = CP1252.get(code)
      if (mapped !== undefined) bytes[i] = mapped
      else if (code <= 0xff) bytes[i] = code
      else bytes[i] = 0x3f
    }
    return bytes
  }

  const body = new TextEncoder().encode(value)
  if (!bom) return body
  const bytes = new Uint8Array(body.length + 3)
  bytes.set([0xef, 0xbb, 0xbf], 0)
  bytes.set(body, 3)
  return bytes
}

export function encodingLabel(encoding) {
  return ENCODINGS.find((entry) => entry.id === encoding)?.label ?? encoding ?? 'UTF-8'
}

export function byteLength(text, encoding = 'utf-8') {
  if (encoding === 'utf-16le' || encoding === 'utf-16be') return String(text).length * 2
  if (encoding === 'windows-1252') return String(text).length
  return new TextEncoder().encode(String(text)).length
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

// Documents live in memory with LF line endings. The chosen EOL and encoding
// are applied only when bytes are written, so converting EOL never rewrites the
// buffer and mixed files can be normalised deliberately.

export function detectEol(text) {
  let crlf = 0
  let lf = 0
  let cr = 0
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code === 13) {
      if (text.charCodeAt(i + 1) === 10) {
        crlf += 1
        i += 1
      } else {
        cr += 1
      }
    } else if (code === 10) {
      lf += 1
    }
  }
  const kinds = [crlf > 0, lf > 0, cr > 0].filter(Boolean).length
  const eol =
    kinds === 0 ? 'lf' : crlf >= lf && crlf >= cr ? 'crlf' : cr > lf ? 'cr' : 'lf'
  return { eol, mixed: kinds > 1, counts: { crlf, lf, cr } }
}

export function normalizeEol(text, target = 'lf') {
  const unified = String(text).replace(/\r\n?/g, '\n')
  if (target === 'crlf') return unified.replace(/\n/g, '\r\n')
  if (target === 'cr') return unified.replace(/\n/g, '\r')
  return unified
}

export function eolLabel(eol) {
  return eol === 'crlf' ? 'CRLF' : eol === 'cr' ? 'CR' : 'LF'
}

export function finalNewline(text) {
  return text.endsWith('\n')
}

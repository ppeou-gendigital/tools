// Parses the shell command Chrome's DevTools "Copy as cURL" produces into the
// request fields the compare picker needs.

function tokenize(input) {
  const text = String(input ?? '').replace(/\\\r?\n/g, ' ')
  const tokens = []
  let token = ''
  let quote = ''
  let escaped = false
  let started = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (escaped) {
      token += char
      escaped = false
      started = true
      continue
    }
    if (char === '\\' && quote !== "'") {
      escaped = true
      started = true
      continue
    }
    if (quote) {
      if (char === quote) {
        quote = ''
      } else {
        token += char
      }
      started = true
      continue
    }
    if (char === "'" || char === '"') {
      quote = char
      started = true
      continue
    }
    if (/\s/.test(char)) {
      if (started) {
        tokens.push(token)
        token = ''
        started = false
      }
      continue
    }
    token += char
    started = true
  }
  if (escaped) token += '\\'
  if (started) tokens.push(token)
  return tokens
}

export function parseCurl(input) {
  const tokens = tokenize(input)
  if (!tokens.length || tokens[0] !== 'curl') {
    throw new Error('Paste a command that starts with curl')
  }

  const headers = []
  let url = ''
  let method = ''
  let body = ''
  let user = ''

  const takeValue = (index) => {
    if (index + 1 >= tokens.length) throw new Error('cURL option is missing a value')
    return tokens[index + 1]
  }

  for (let index = 1; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token === '-H' || token === '--header') {
      headers.push(takeValue(index))
      index += 1
    } else if (token === '-X' || token === '--request') {
      method = takeValue(index).toUpperCase()
      index += 1
    } else if (
      token === '-d' ||
      token === '--data' ||
      token === '--data-raw' ||
      token === '--data-binary' ||
      token === '--data-urlencode'
    ) {
      body = takeValue(index)
      index += 1
    } else if (token === '-u' || token === '--user') {
      user = takeValue(index)
      index += 1
    } else if (token === '-b' || token === '--cookie') {
      headers.push(`cookie: ${takeValue(index)}`)
      index += 1
    } else if (token === '--url') {
      url = takeValue(index)
      index += 1
    } else if (token === '--compressed' || token === '--location' || token === '-L') {
      // Recognised but irrelevant to the HTTP request body.
    } else if (token.startsWith('-')) {
      // Unknown flags may still take a value in copied commands; do not treat
      // their value as a URL.
      const next = tokens[index + 1]
      if (next && !next.startsWith('-') && !/^https?:/i.test(next)) index += 1
    } else if (!url) {
      url = token
    }
  }

  if (!url) throw new Error('No URL found in the cURL command')
  if (!/^https?:\/\//i.test(url)) throw new Error('Only http and https URLs are supported')

  if (user) {
    headers.push(`authorization: Basic ${btoa(user)}`)
  }

  return {
    url,
    method: method || (body ? 'POST' : 'GET'),
    headers: headers.join('\n'),
    body,
  }
}

export function parseHeaderText(text) {
  const headers = {}
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const colon = trimmed.indexOf(':')
    if (colon <= 0) continue
    const name = trimmed.slice(0, colon).trim()
    const value = trimmed.slice(colon + 1).trim()
    if (!name) continue
    headers[name] = value
  }
  return headers
}

export function headersToText(headers) {
  if (!headers) return ''
  if (typeof headers === 'string') return headers
  return Object.entries(headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n')
}

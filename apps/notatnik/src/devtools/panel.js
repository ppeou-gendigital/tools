const MAX = 4
const requests = []
const selected = new Set()
let counter = 0
let filter = ''
let sending = false

const list = document.getElementById('list')
const filterInput = document.getElementById('filter')
const sendButton = document.getElementById('send')
const statusEl = document.getElementById('status')
const clearButton = document.getElementById('clear')

function fileName(url) {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).at(-1) || '')
    return name || new URL(url).hostname || 'response.txt'
  } catch {
    return 'response.txt'
  }
}

function headersFor(entry) {
  const lines = []
  for (const header of entry.request?.headers ?? []) {
    lines.push(`${header.name}: ${header.value}`)
  }
  const cookies = (entry.request?.cookies ?? []).map((cookie) => `${cookie.name}=${cookie.value}`)
  if (cookies.length && !lines.some((line) => /^cookie:/i.test(line))) {
    lines.push(`cookie: ${cookies.join('; ')}`)
  }
  return lines.join('\n')
}

function contentType(entry) {
  const header = (entry.response?.headers ?? []).find(
    (item) => item.name.toLowerCase() === 'content-type',
  )
  return header?.value ?? ''
}

function decodeContent(content, encoding) {
  if (content == null) return ''
  if (encoding !== 'base64') return content
  try {
    const bytes = Uint8Array.from(atob(content), (char) => char.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  } catch {
    return ''
  }
}

function getContent(entry) {
  return new Promise((resolve) => {
    let done = false
    const finish = (value) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => finish(''), 5000)
    entry.getContent((content, encoding) => finish(decodeContent(content, encoding)))
  })
}

function statusClass(status) {
  if (status >= 500) return 'bad'
  if (status >= 400) return 'warn'
  if (status >= 300) return 'warn'
  return 'ok'
}

function render() {
  const query = filter.trim().toLowerCase()
  const visible = requests.filter(
    (item) => !query || item.entry.request.url.toLowerCase().includes(query),
  )
  list.replaceChildren()
  if (!visible.length) {
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = requests.length ? 'No matching requests.' : 'Waiting for network requests…'
    list.append(empty)
  }
  for (const item of visible) {
    const row = document.createElement('label')
    row.className = 'request-row'
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.checked = selected.has(item.id)
    checkbox.disabled = !checkbox.checked && selected.size >= MAX
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) {
        if (selected.size >= MAX) {
          checkbox.checked = false
          return
        }
        selected.add(item.id)
      } else {
        selected.delete(item.id)
      }
      updateFooter()
      render()
    })
    const method = document.createElement('span')
    method.className = 'method'
    method.textContent = item.entry.request.method
    const status = document.createElement('span')
    status.className = `status ${statusClass(item.entry.response.status)}`
    status.textContent = String(item.entry.response.status || '—')
    const url = document.createElement('span')
    url.className = 'url'
    url.textContent = item.entry.request.url
    url.title = item.entry.request.url
    row.append(checkbox, method, status, url)
    list.append(row)
  }
  updateFooter()
}

function updateFooter() {
  sendButton.disabled = sending || selected.size < 2
  if (!sending) {
    statusEl.textContent = selected.size
      ? `${selected.size}/${MAX} selected`
      : 'Select at least two requests'
  }
}

async function send() {
  if (sending || selected.size < 2) return
  sending = true
  sendButton.disabled = true
  statusEl.textContent = 'Collecting response bodies…'
  const picked = requests.filter((item) => selected.has(item.id)).slice(0, MAX)
  try {
    const sources = []
    for (const item of picked) {
      const raw = await getContent(item.entry)
      const text = raw.slice(0, 2 * 1024 * 1024)
      const url = item.entry.request.url
      const type = contentType(item.entry)
      sources.push({
        kind: 'devtools',
        title: fileName(url),
        text,
        rawText: text,
        readOnly: true,
        originalReadOnly: true,
        url,
        fetchMode: 'browser',
        request: {
          method: item.entry.request.method,
          headers: headersFor(item.entry),
          body: item.entry.request.postData?.text ?? '',
        },
        meta: {
          status: item.entry.response.status,
          statusText: item.entry.response.statusText ?? '',
          contentType: type,
          finalUrl: url,
          fetchedAt: Date.now(),
          bytes: new TextEncoder().encode(text).length,
          fetchMode: 'devtools',
        },
      })
    }
    await chrome.runtime.sendMessage({ type: 'notatnik:devtools-compare', sources })
    statusEl.textContent = 'Sent to notatnik'
    setTimeout(() => {
      sending = false
      updateFooter()
    }, 1200)
  } catch (error) {
    statusEl.textContent = `Could not send: ${error.message}`
    sending = false
    updateFooter()
  }
}

chrome.devtools.network.onRequestFinished.addListener((entry) => {
  requests.unshift({ id: `${Date.now()}-${(counter += 1)}`, entry })
  if (requests.length > 300) requests.length = 300
  render()
})

filterInput.addEventListener('input', () => {
  filter = filterInput.value
  render()
})

clearButton.addEventListener('click', () => {
  requests.length = 0
  selected.clear()
  filterInput.value = ''
  filter = ''
  statusEl.textContent = ''
  render()
  updateFooter()
})

sendButton.addEventListener('click', () => void send())
updateFooter()

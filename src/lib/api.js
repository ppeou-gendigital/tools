export function createClient({ baseUrl, token }) {
  async function request(path, { method = 'GET', body, signal } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        // The server trusts an extension caller; this header is the signal when
        // Chrome drops Origin (it does when the extension has a host permission
        // for the URL, as this one does).
        'x-local-ops-client': 'extension',
        // A discovered connection has no token; the caller is trusted anyway.
        ...(token ? { 'x-token': token } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    })

    const text = await response.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = { error: text }
    }

    if (!response.ok) {
      const error = new Error(data?.error ?? `HTTP ${response.status}`)
      error.status = response.status
      error.details = data?.details
      throw error
    }

    return data
  }

  return {
    baseUrl,
    token,
    state: () => request('/api/state'),
    monitor: (section, { fresh = false } = {}) => {
      const path = section ? `/api/monitor/${section}` : '/api/monitor'
      return request(fresh ? `${path}?fresh=1` : path)
    },
    kill: (pids) => request('/api/processes/kill', { method: 'POST', body: { pids } }),
    projects: ({ fresh = false } = {}) =>
      request(fresh ? '/api/projects?fresh=1' : '/api/projects'),
    openProject: (projectId, openerId) =>
      request('/api/projects/open', { method: 'POST', body: { projectId, openerId } }),
    openLink: (url, app) =>
      request('/api/links/open', { method: 'POST', body: { url, app } }),
    projectsConfig: () => request('/api/projects/config'),
    saveProjectsConfig: (body) =>
      request('/api/projects/config', { method: 'PUT', body }),
    validateProjectsConfig: (body) =>
      request('/api/projects/config/validate', { method: 'POST', body }),
    resetProjectsConfig: () => request('/api/projects/config', { method: 'DELETE' }),
    pickProjectFolder: (body) =>
      request('/api/projects/pick-folder', { method: 'POST', body }),
    health: () => request('/api/health'),
    serviceOp: (id, op, body) => request(`/api/services/${id}/${op}`, { method: 'POST', body }),
    serviceLog: (id, lines = 120) => request(`/api/services/${id}/log?lines=${lines}`),
    launcherOp: (id, op) => request(`/api/launchers/${id}/${op}`, { method: 'POST' }),
    run: (actionId, values) => request(`/api/runs/${actionId}`, { method: 'POST', body: { values } }),
    job: (id) => request(`/api/jobs/${id}`),
    cancel: (id) => request(`/api/jobs/${id}/cancel`, { method: 'POST' }),
  }
}

// EventSource cannot send headers, and a token in the query string is one more
// place it can leak, so the stream is read as plain fetch frames instead.
export async function streamJob({ baseUrl, token, id, signal, onSnapshot, onLines, onStatus }) {
  const response = await fetch(`${baseUrl}/api/jobs/${id}/stream`, {
    headers: {
      'x-local-ops-client': 'extension',
      ...(token ? { 'x-token': token } : {}),
    },
    signal,
  })

  if (!response.ok || !response.body) throw new Error(`Stream failed (HTTP ${response.status})`)

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      boundary = buffer.indexOf('\n\n')

      const dataLine = frame.split('\n').find((line) => line.startsWith('data:'))
      if (!dataLine) continue

      let payload
      try {
        payload = JSON.parse(dataLine.slice(5).trim())
      } catch {
        continue
      }

      if (payload.type === 'lines') onLines?.(payload.lines ?? [])
      else if (payload.type === 'status') onStatus?.(payload)
      else if (Array.isArray(payload.lines)) onSnapshot?.(payload)
    }
  }
}

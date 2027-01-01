// Reading a live tab for comparison. The tab picker uses chrome.tabs to list
// pages; capture asks for the target origin and injects a small serializer.

import { originPattern } from '../lib/url.js'

export function tabsSupported() {
  return Boolean(globalThis.chrome?.tabs && globalThis.chrome?.scripting)
}

export async function listOpenTabs() {
  if (!tabsSupported()) return []
  const tabs = await chrome.tabs.query({})
  return tabs
    .filter((tab) => tab.id != null && /^https?:/i.test(tab.url ?? ''))
    .map((tab) => ({
      id: tab.id,
      title: tab.title || tab.url,
      url: tab.url,
      active: Boolean(tab.active),
      windowId: tab.windowId,
      favIconUrl: tab.favIconUrl ?? '',
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.title.localeCompare(b.title))
}

async function ensureOrigin(url) {
  const pattern = originPattern(url)
  if (!pattern || !chrome.permissions) return true
  try {
    const granted = await chrome.permissions.contains({ origins: [pattern] })
    if (granted) return true
    return await chrome.permissions.request({ origins: [pattern] })
  } catch {
    return false
  }
}

function domCapture() {
  return {
    text: document.documentElement.outerHTML,
    title: document.title,
    url: location.href,
    contentType: 'text/html',
    status: null,
    statusText: '',
  }
}

async function pageFetch(url) {
  const response = await fetch(url, { credentials: 'include' })
  const text = await response.text()
  return {
    text,
    title: document.title,
    url: location.href,
    finalUrl: response.url || url,
    contentType: response.headers.get('content-type') ?? '',
    status: response.status,
    statusText: response.statusText,
  }
}

export async function captureTab(tabId, kind = 'dom') {
  if (!tabsSupported()) throw new Error('Tab capture is not available in this browser')
  const tab = await chrome.tabs.get(Number(tabId))
  if (!tab?.url || !/^https?:/i.test(tab.url)) throw new Error('That tab is not a web page')
  const allowed = await ensureOrigin(tab.url)
  if (!allowed) throw new Error(`Access to ${new URL(tab.url).origin} was not granted`)

  const injection =
    kind === 'fetch'
      ? { target: { tabId: Number(tabId) }, func: pageFetch, args: [tab.url] }
      : { target: { tabId: Number(tabId) }, func: domCapture }

  let result
  try {
    const [entry] = await chrome.scripting.executeScript(injection)
    result = entry?.result
  } catch (error) {
    throw new Error(`Could not read that tab: ${error.message}`)
  }
  if (!result?.text && result?.text !== '') throw new Error('The tab returned no text')

  return {
    kind: 'tab',
    tabId: Number(tabId),
    tabExtract: kind,
    tabUrl: tab.url,
    title: result.title || tab.title || tab.url,
    text: result.text,
    meta: {
      status: result.status ?? null,
      statusText: result.statusText ?? '',
      contentType: result.contentType ?? (kind === 'dom' ? 'text/html' : ''),
      finalUrl: result.finalUrl ?? tab.url,
      fetchedAt: Date.now(),
      bytes: new Blob([result.text]).size,
      mode: kind === 'dom' ? 'rendered DOM' : 'page fetch',
    },
  }
}

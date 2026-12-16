const ALARM = 'ops-badge'

async function refreshBadge() {
  const stored = await chrome.storage.local.get('ops.connection')
  const connection = stored?.['ops.connection']

  if (!connection?.baseUrl || !connection?.token) {
    await chrome.action.setBadgeText({ text: '' })
    return
  }

  try {
    const response = await fetch(`${connection.baseUrl}/api/state`, {
      headers: { 'x-token': connection.token },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const state = await response.json()

    const services = state.services ?? []
    const stuck = services.some((service) => service.state === 'stuck')
    const notUp = services.filter((service) => service.state !== 'up').length

    await chrome.action.setBadgeText({ text: notUp === 0 ? '' : stuck ? '!' : String(notUp) })
    await chrome.action.setBadgeBackgroundColor({
      color: stuck ? '#ef4444' : notUp > 0 ? '#f59e0b' : '#22c55e',
    })
  } catch {
    // The server is down: that is itself worth showing, not hiding.
    await chrome.action.setBadgeText({ text: '?' })
    await chrome.action.setBadgeBackgroundColor({ color: '#71717a' })
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM, { periodInMinutes: 1 })
  refreshBadge()
})

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM, { periodInMinutes: 1 })
  refreshBadge()
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) refreshBadge()
})

import { ext } from './lib/webext.js'
import { registerDeviceWorker } from './devices/background.js'
import { registerMediaWorker } from './media/background.js'

// Device and media listeners must be registered synchronously, before the rest
// of the worker runs, so a cold worker still wakes for a popup message.
registerDeviceWorker()
registerMediaWorker()

const ALARM = 'ops-badge'

async function refreshBadge() {
  const stored = await ext.storage.local.get('ops.connection')
  const connection = stored?.['ops.connection']

  if (!connection?.baseUrl) {
    await ext.action.setBadgeText({ text: '' })
    return
  }

  try {
    const response = await fetch(`${connection.baseUrl}/api/state`, {
      headers: {
        'x-local-ops-client': 'extension',
        ...(connection.token ? { 'x-token': connection.token } : {}),
      },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const state = await response.json()

    const services = state.services ?? []
    const stuck = services.some((service) => service.state === 'stuck')
    const notUp = services.filter((service) => service.state !== 'up').length

    await ext.action.setBadgeText({
      text: notUp === 0 ? '' : stuck ? '!' : String(notUp),
    })
    await ext.action.setBadgeBackgroundColor({
      color: stuck ? '#ef4444' : notUp > 0 ? '#f59e0b' : '#22c55e',
    })
  } catch {
    // The server is down: that is itself worth showing, not hiding.
    await ext.action.setBadgeText({ text: '?' })
    await ext.action.setBadgeBackgroundColor({ color: '#71717a' })
  }
}

ext.runtime.onInstalled.addListener(() => {
  ext.alarms.create(ALARM, { periodInMinutes: 1 })
  refreshBadge()
})

ext.runtime.onStartup.addListener(() => {
  ext.alarms.create(ALARM, { periodInMinutes: 1 })
  refreshBadge()
})

ext.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) refreshBadge()
})

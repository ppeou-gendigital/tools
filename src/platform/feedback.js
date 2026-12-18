// Feedback after a right-click, without stealing focus: a short-lived badge on
// the toolbar action. The badge is cosmetic, so a rejected chrome.action call is
// swallowed instead of failing the save.

const SAVED = { text: '✓', color: '#2e7d32' }
const FAILED = { text: '!', color: '#c62828' }

const quiet = (result) => Promise.resolve(result).catch(() => {})

export function createBadgeFeedback({ action, delay = 1500, timers = globalThis }) {
  let timer = null

  async function show({ text, color }) {
    if (timer !== null) {
      timers.clearTimeout(timer)
      timer = null
    }
    await quiet(action.setBadgeBackgroundColor({ color }))
    await quiet(action.setBadgeText({ text }))
    timer = timers.setTimeout(() => {
      timer = null
      void quiet(action.setBadgeText({ text: '' }))
    }, delay)
  }

  return {
    saved: () => show(SAVED),
    failed: () => show(FAILED),
    async clear() {
      if (timer !== null) {
        timers.clearTimeout(timer)
        timer = null
      }
      await quiet(action.setBadgeText({ text: '' }))
    },
  }
}

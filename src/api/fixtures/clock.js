// A clock the test drives by hand. Nothing in a test sleeps: a step is a tick.

export function createTestClock(startIso = '2026-12-17T09:00:00.000Z') {
  let ms = Date.parse(startIso)
  if (Number.isNaN(ms)) throw new Error(`bad start time ${startIso}`)

  const clock = () => new Date(ms)
  clock.tick = (delta = 1000) => {
    ms += delta
    return new Date(ms)
  }
  clock.advanceDays = (days) => clock.tick(days * 86400000)
  clock.iso = () => new Date(ms).toISOString()
  clock.peek = () => ms
  return clock
}

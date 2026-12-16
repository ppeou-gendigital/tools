import { formatDuration } from './format.js'

// A launcher row is honest about one thing above all: whether the running
// process actually carries --disable-web-security. "Started" is not enough,
// because a cold start is the only moment a browser accepts new flags.
const BUSY = {
  launching: 'launching…',
  relaunching: 'relaunching…',
  quitting: 'quitting…',
}

export function launcherModel(launcher, now = Date.now()) {
  if (launcher?.busy) {
    return {
      tone: 'orange',
      busy: launcher.busy,
      status: BUSY[launcher.busy] ?? launcher.busy,
      state: { label: BUSY[launcher.busy] ?? launcher.busy, detail: null },
      primary: null,
      secondary: null,
      note: null,
    }
  }

  const up = launcher?.state === 'up'

  if (!up) {
    return {
      tone: 'gray',
      busy: null,
      status: 'not running',
      state: { label: 'off', detail: null },
      primary: { op: 'launch', label: 'Launch' },
      secondary: null,
      note: null,
    }
  }

  if (launcher.flagged) {
    const elapsed = launcher.since == null ? null : formatDuration(now - launcher.since)
    return {
      tone: 'green',
      busy: null,
      status: elapsed ? `running ${elapsed}` : 'running',
      state: { label: 'running', detail: elapsed },
      primary: { op: 'launch', label: 'Open' },
      secondary: { op: 'quit', label: 'Quit' },
      note: null,
    }
  }

  return {
    tone: 'yellow',
    busy: null,
    status: 'running without flags',
    state: { label: 'no flags', detail: null },
    primary: { op: 'relaunch', label: 'Relaunch' },
    secondary: { op: 'quit', label: 'Quit' },
    note: `Close and start it again so ${launcher.flag ?? 'the flag'} applies.`,
  }
}

import { IconBrandChrome, IconBrandOpera } from '@tabler/icons-react'
import { MetroTile } from '../MetroTile.jsx'
import { launcherModel } from '../../lib/launchers.js'

const ICONS = {
  'chrome-dev': IconBrandChrome,
  opera: IconBrandOpera,
}

// Model tone (Mantine color words) -> Metro fill. Unflagged is its own amber,
// because "running but the flag did not apply" is neither up nor down.
const TONE = {
  green: 'up',
  yellow: 'warn',
  gray: 'down',
  orange: 'starting',
}

// A browser is a single 1×1 tile: the brand mark and name identify it, the
// corner verb says what a tap does, and the light is the whole status line.
// The verbs that close windows (quit, relaunch) go through the group menu.
export function LauncherTile({ launcher, now, pending, onRun, onAsk, style }) {
  const model = launcherModel(pending ? { ...launcher, busy: pending } : launcher, now)
  const primary = model.primary
  const Icon = ICONS[launcher.id] ?? IconBrandChrome

  function activate() {
    if (!primary) return
    if (primary.op === 'relaunch') onAsk(launcher, 'relaunch')
    else onRun(launcher, primary.op)
  }

  return (
    <MetroTile
      size="small"
      className="launcher-tile"
      style={style}
      tone={TONE[model.tone] ?? 'down'}
      icon={<Icon size={26} stroke={1.7} />}
      name={launcher.label}
      verb={primary?.label}
      status={model.state}
      busy={Boolean(pending)}
      disabled={!primary}
      onClick={activate}
      ariaLabel={`${launcher.label}, ${model.status}. ${primary ? primary.label : 'Busy'}`}
      title={model.note ?? [model.status, launcher.flag].filter(Boolean).join(' · ')}
    />
  )
}

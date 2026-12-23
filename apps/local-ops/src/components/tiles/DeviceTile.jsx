import {
  IconDeviceDesktop,
  IconDeviceLaptop,
  IconDeviceMobile,
  IconDeviceTablet,
} from '@tabler/icons-react'
import { MetroTile } from '../MetroTile.jsx'

// The breakpoint picks both the icon and the class name the tooltip prints, so
// the mark still answers "which device is this?" when the face is icon-only.
function deviceClass(width) {
  if (width <= 500) return { name: 'Mobile', Icon: IconDeviceMobile }
  if (width <= 900) return { name: 'Tablet', Icon: IconDeviceTablet }
  if (width <= 1280) return { name: 'Laptop', Icon: IconDeviceLaptop }
  return { name: 'Desktop', Icon: IconDeviceDesktop }
}

// A size tile resizes the real browser window (Window mode), so its bounds
// include the browser chrome and the viewport is approximate.
export function DeviceTile({ preset, active, busy, onActivate, style }) {
  const dims = `${preset.width} × ${preset.height ?? 'auto'}`
  const { name: kind, Icon } = deviceClass(preset.width)

  return (
    <MetroTile
      size="xs"
      className="device-size-tile"
      style={style}
      tone={active ? 'up' : 'plain'}
      icon={<Icon size={22} stroke={1.6} />}
      name={String(preset.width)}
      verb={active ? 'RESET' : 'RESIZE'}
      busy={busy}
      disabled={busy}
      onClick={() => onActivate(preset)}
      ariaLabel={
        active
          ? `Reset the ${kind} window size (${dims})`
          : `Resize the window to a ${kind} viewport (${dims})`
      }
      title={
        active
          ? `${kind} · ${dims}\nlive. Click to reset the window.`
          : `${kind} · ${dims}\nresizes the window; approximate by browser chrome`
      }
    />
  )
}

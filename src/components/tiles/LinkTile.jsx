import {
  IconAntenna,
  IconDeviceTv,
  IconExternalLink,
  IconMovie,
} from '@tabler/icons-react'
import { MetroTile } from '../MetroTile.jsx'

// One icon per media server so the three xs marks read apart; anything added
// to MEDIA_LINKS later falls back to a generic door.
const ICONS = {
  plex: IconMovie,
  nextpvr: IconDeviceTv,
  hdhomerun: IconAntenna,
}

// A link tile is a door like the project tile, but the destination is a URL and
// the server opens it in the named app (`open -a Firefox`), not in the Chrome
// window the popup lives in.
export function LinkTile({ link, pending, onOpen, style }) {
  const Icon = ICONS[link.id] ?? IconExternalLink

  return (
    <MetroTile
      size="xs"
      style={style}
      icon={<Icon size={22} stroke={1.6} />}
      name={link.label}
      verb={pending ? 'OPENING' : 'OPEN'}
      busy={pending}
      disabled={pending}
      onClick={() => onOpen(link)}
      ariaLabel={`Open ${link.label} in ${link.app}`}
      title={`${link.label}\n${link.href}\nopens in ${link.app}`}
    />
  )
}

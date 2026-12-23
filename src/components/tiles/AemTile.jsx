import { IconExternalLink } from '@tabler/icons-react'
import { ICONS } from '../../lib/aem/icons.js'
import { openExternal } from '../../lib/extension.js'
import { MetroTile } from '../MetroTile.jsx'

// AEM Jump draws its destinations as icon buttons inside a group card: the
// group head names the set, and the tile is just the mark. The board keeps that
// shape — the icon is the whole face, the label, description and URL live in
// the tooltip and the accessible name. A destination the current URL cannot
// satisfy stays in place dimmed, so the group keeps the shape it has in AEM
// Jump.
export function AemTile({ link, style }) {
  const Icon = ICONS[link.icon] ?? IconExternalLink
  const unavailable = !link.href

  return (
    <MetroTile
      className="aem-tile"
      size="xs"
      style={style}
      icon={<Icon size={22} stroke={1.6} />}
      unavailable={unavailable}
      onClick={() => {
        if (link.href) openExternal(link.href)
      }}
      ariaLabel={
        unavailable
          ? `${link.label}, unavailable: ${link.disabledReason ?? 'not applicable here'}`
          : `Open ${link.label}`
      }
      title={
        unavailable
          ? `${link.label} · ${link.disabledReason ?? 'Not available for this URL'}`
          : [link.label, link.description, link.href].filter(Boolean).join('\n')
      }
    />
  )
}

import { IconRobot } from '@tabler/icons-react'
import { MetroTile } from '../MetroTile.jsx'

// A project tile is a door: one tap asks the server to open the folder in the
// chosen app. It knows nothing about that app — the descriptor carries the
// project id and the opener id the server will run. The dashboard draws it 2×2,
// and the popup pins the same footprint: at 80px a 1×1 could not hold the name
// and the opener without crowding.
export function ProjectTile({ project, pending, onOpen, style }) {
  const label = project.label ?? project.name ?? project.path
  const opener = project.openerLabel ?? project.opener
  const small = project.size === '1x1'

  return (
    <MetroTile
      size={small ? 'small' : 'medium'}
      style={style}
      icon={<IconRobot size={small ? 22 : 34} stroke={1.6} />}
      name={label}
      verb={pending ? 'OPENING' : 'OPEN'}
      detail={opener}
      busy={pending}
      disabled={pending}
      onClick={() => onOpen(project)}
      ariaLabel={`Open ${label} in ${opener}`}
      title={`${project.path} · opens in ${opener}`}
    />
  )
}

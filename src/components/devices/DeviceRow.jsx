import { ActionIcon, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { IconCheck, IconStar, IconStarFilled } from '@tabler/icons-react'

function formatPreset(preset) {
  const height = preset.height == null ? 'auto' : preset.height
  const dpr = preset.dpr && preset.dpr !== 1 ? ` · ${preset.dpr}×` : ''
  return `${preset.width} × ${height}${dpr}`
}

export function DeviceRow({
  preset,
  active,
  favorite,
  busy,
  onApply,
  onToggleFavorite,
}) {
  const dims = formatPreset(preset)
  const detail = preset.label === dims ? preset.label : `${preset.label} — ${dims}`

  return (
    <div className="device-cell">
      <UnstyledButton
        className={`device-row${active ? ' is-active' : ''}`}
        data-device-row
        data-active={active || undefined}
        disabled={busy}
        onClick={() => onApply(preset)}
        title={`${detail}${preset.estimated ? ' (estimated)' : ''}`}
      >
        <span className="device-row-main">
          <Text size="xs" fw={active ? 600 : 500} truncate>
            {preset.label}
          </Text>
          <Text
            size="10px"
            c="dimmed"
            lh={1.2}
            className="device-dims"
            style={{ whiteSpace: 'nowrap' }}
          >
            {formatPreset(preset)}
            {preset.estimated ? ' · est.' : ''}
          </Text>
        </span>

        {active ? (
          <IconCheck size={12} stroke={2.4} className="device-check" />
        ) : null}
      </UnstyledButton>

      <Tooltip
        label={favorite ? 'Unpin device' : 'Pin device'}
        openDelay={300}
        withArrow
      >
        <ActionIcon
          className="device-star"
          data-active={favorite || undefined}
          variant="subtle"
          color="gray"
          size={18}
          aria-label={favorite ? `Unpin ${preset.label}` : `Pin ${preset.label}`}
          onClick={(event) => {
            event.stopPropagation()
            onToggleFavorite(preset.id)
          }}
        >
          {favorite ? (
            <IconStarFilled size={10} />
          ) : (
            <IconStar size={10} stroke={1.8} />
          )}
        </ActionIcon>
      </Tooltip>
    </div>
  )
}

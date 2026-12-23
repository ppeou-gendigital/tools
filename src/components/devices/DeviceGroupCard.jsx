import {
  Badge,
  Box,
  Collapse,
  Paper,
  Text,
  UnstyledButton,
} from '@mantine/core'
import {
  IconChevronDown,
  IconDeviceDesktop,
  IconDeviceLaptop,
  IconDeviceMobile,
  IconDeviceTablet,
  IconDeviceTv,
} from '@tabler/icons-react'
import { DeviceRow } from './DeviceRow.jsx'

const GROUP_ICONS = {
  phone: IconDeviceMobile,
  tablet: IconDeviceTablet,
  laptop: IconDeviceLaptop,
  desktop: IconDeviceDesktop,
  monitor: IconDeviceTv,
}

// Local Ops already owns `.group-head` and `.group-title` for board fragments,
// so the device groups use the `device-group-*` prefix.
export function DeviceGroupCard({
  group,
  collapsed,
  onToggle,
  activePresetId,
  favorites,
  busyId,
  onApply,
  onToggleFavorite,
  headerExtra,
}) {
  const Icon = GROUP_ICONS[group.icon] ?? IconDeviceDesktop

  return (
    <Paper withBorder radius="md" className="group-card" p={0}>
      <div className="device-group-head">
        <UnstyledButton
          className="group-toggle"
          onClick={onToggle}
          aria-expanded={!collapsed}
        >
          <Icon size={14} stroke={1.7} className="group-icon" />
          <Text
            className="device-group-title"
            size="10px"
            fw={700}
            tt="uppercase"
            c="dimmed"
          >
            {group.label}
          </Text>
          {group.presets.length > 0 ? (
            <Badge size="xs" variant="light" color="gray" radius="sm">
              {group.presets.length}
            </Badge>
          ) : null}
          {headerExtra}
          <IconChevronDown
            size={14}
            className={`group-chevron${collapsed ? ' is-collapsed' : ''}`}
          />
        </UnstyledButton>
      </div>

      <Collapse expanded={!collapsed} transitionDuration={120}>
        <Box p={4} className="device-list">
          {group.presets.length === 0 ? (
            <Text size="xs" c="dimmed" ta="center" py={6}>
              {group.emptyLabel ?? 'Nothing here.'}
            </Text>
          ) : (
            group.presets.map((preset) => (
              <DeviceRow
                key={preset.id}
                preset={preset}
                active={preset.id === activePresetId}
                favorite={favorites.includes(preset.id)}
                busy={busyId === preset.id}
                onApply={onApply}
                onToggleFavorite={onToggleFavorite}
              />
            ))
          )}
        </Box>
      </Collapse>
    </Paper>
  )
}

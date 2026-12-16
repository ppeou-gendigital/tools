import { ActionIcon, Menu } from '@mantine/core'
import {
  IconCheck,
  IconDeviceDesktop,
  IconMoon,
  IconSun,
  IconSunrise,
} from '@tabler/icons-react'

export const THEMES = [
  { value: 'light', label: 'Light', Icon: IconSun },
  { value: 'dark', label: 'Dark', Icon: IconMoon },
  { value: 'system', label: 'System', Icon: IconDeviceDesktop },
  { value: 'sunrise', label: 'Sunrise/sunset', Icon: IconSunrise },
]

export function ThemeMenu({ colorScheme, onChange }) {
  const active = THEMES.find((entry) => entry.value === colorScheme) ?? THEMES[2]

  return (
    <Menu position="bottom-end" width={190} withinPortal shadow="md">
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" aria-label="Change theme">
          <active.Icon size={16} stroke={1.8} />
        </ActionIcon>
      </Menu.Target>

      <Menu.Dropdown>
        <Menu.Label>Theme</Menu.Label>
        {THEMES.map(({ value, label, Icon }) => (
          <Menu.Item
            key={value}
            leftSection={<Icon size={14} stroke={1.8} />}
            rightSection={colorScheme === value ? <IconCheck size={14} /> : null}
            onClick={() => onChange(value)}
          >
            {label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  )
}

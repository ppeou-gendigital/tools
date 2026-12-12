import { Drawer, Stack, Text } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'

/**
 * A non-modal floating card: no overlay, no focus trap, so the viewport
 * controls stay usable while the configuration is open. It hovers over the
 * stage instead of reserving space; the stage never resizes.
 */
export function ConfigPanel({ opened, onClose, sourceLine, status, summary, children }) {
  const wide = useMediaQuery('(min-width: 1100px)', true)

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size={wide ? 440 : '100%'}
      offset={wide ? 12 : 8}
      radius="lg"
      withOverlay={false}
      trapFocus={false}
      closeOnClickOutside={false}
      lockScroll={false}
      zIndex={300}
      padding="md"
      classNames={{ content: 'config-panel', body: 'config-panel-body', title: 'config-title' }}
      title={
        <div className="config-heading">
          <Text fw={700} size="sm" lh={1.2}>
            Layout configuration
          </Text>
          <Text size="xs" c="dimmed" truncate>
            {sourceLine}
          </Text>
          <span className="config-status">
            <span className="island-dot" data-tone={status.color} />
            <Text size="xs" c="dimmed">
              {status.text} · {summary}
            </Text>
          </span>
        </div>
      }
    >
      <Stack gap="sm">{children}</Stack>
    </Drawer>
  )
}

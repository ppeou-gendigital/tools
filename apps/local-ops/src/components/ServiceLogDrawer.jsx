import { useEffect, useRef, useState } from 'react'
import { Button, Drawer, Group, ScrollArea, Stack, Text } from '@mantine/core'
import { IconRefresh, IconSkull } from '@tabler/icons-react'

// Log drawer for the dashboard tile group. The tail is fetched on open only;
// the 2.5s state poll never reads the file.
export function ServiceLogDrawer({ opened, onClose, service, api, busy, onForce }) {
  const [lines, setLines] = useState(null)
  const [reload, setReload] = useState(0)
  const viewport = useRef(null)

  useEffect(() => {
    if (!opened || !api || !service) return undefined
    let alive = true
    setLines(null)
    api
      .serviceLog(service.id, 150)
      .then((data) => alive && setLines(data.lines ?? []))
      .catch(() => alive && setLines([]))
    return () => {
      alive = false
    }
  }, [opened, api, service?.id, reload])

  // error.log is read oldest-first, so the newest lines are at the bottom.
  useEffect(() => {
    const node = viewport.current
    if (lines === null || !node) return
    node.scrollTop = node.scrollHeight
  }, [lines])

  const down = service?.state === 'down'
  const stopped = busy === 'stop'

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size="lg"
      padding="md"
      title={`${service?.label ?? 'Service'} · error.log`}
    >
      <Stack gap="sm">
        <ScrollArea
          h="clamp(280px, calc(100vh - 230px), 620px)"
          type="auto"
          viewportRef={viewport}
        >
          <pre className="log">
            {lines === null
              ? 'loading…'
              : lines.length === 0
                ? 'error.log is empty or missing.'
                : lines.join('\n')}
          </pre>
        </ScrollArea>

        <Text size="10px" c="dimmed" className="mono" style={{ wordBreak: 'break-all' }}>
          {service?.errorLog ?? 'no error.log path configured'}
        </Text>

        <Group gap={6}>
          <Button
            variant="default"
            leftSection={<IconRefresh size={13} />}
            onClick={() => setReload((value) => value + 1)}
          >
            Refresh
          </Button>
          <Button
            color="red"
            variant="light"
            leftSection={<IconSkull size={13} />}
            disabled={down || stopped}
            onClick={onForce}
            ml="auto"
          >
            Force stop…
          </Button>
        </Group>
      </Stack>
    </Drawer>
  )
}

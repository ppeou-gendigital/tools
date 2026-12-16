import { useEffect, useRef } from 'react'
import { ActionIcon, Badge, Group, ScrollArea, Text, Tooltip } from '@mantine/core'
import { IconPlayerStop } from '@tabler/icons-react'
import { formatClock, formatDuration, jobMeta } from '../lib/format.js'

export function JobLog({ job, error, now, onCancel, hint = 'Run an action to see its output here.' }) {
  const viewportRef = useRef(null)
  const stickRef = useRef(true)
  const meta = jobMeta(job?.status)

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || !stickRef.current) return
    viewport.scrollTop = viewport.scrollHeight
  }, [job?.lines?.length])

  function handleScroll(event) {
    const viewport = event.currentTarget
    stickRef.current =
      viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 48
  }

  return (
    <div>
      <Group gap={8} wrap="nowrap" mb={4}>
        {job ? (
          <Badge variant="light" color={meta.color}>
            {meta.label}
          </Badge>
        ) : null}
        <Text size="xs" fw={600}>
          {job?.label ?? 'No run selected'}
        </Text>

        {job?.status === 'running' ? (
          <Text size="xs" c="dimmed">
            {formatDuration(now - job.startedAt)}
          </Text>
        ) : null}

        {job?.exitCode !== null && job?.exitCode !== undefined ? (
          <Text size="xs" c="dimmed">
            exit {job.exitCode}
          </Text>
        ) : null}

        {job?.status === 'running' && onCancel ? (
          <Tooltip label="Send SIGTERM to the process group">
            <ActionIcon
              variant="light"
              color="red"
              size="sm"
              onClick={() => onCancel(job.id)}
              aria-label="Cancel job"
              ml="auto"
            >
              <IconPlayerStop size={13} />
            </ActionIcon>
          </Tooltip>
        ) : null}
      </Group>

      {job?.argv?.length ? (
        <Text size="10px" c="dimmed" className="mono" mb={4} lineClamp={2}>
          {job.argv.join(' ')}
        </Text>
      ) : null}

      {error ? (
        <Text size="xs" c="red" mb={4}>
          {error.message}
        </Text>
      ) : null}

      <ScrollArea
        h={380}
        viewportRef={viewportRef}
        onScroll={handleScroll}
        type="auto"
        bg="var(--mantine-color-default-hover)"
        p="xs"
        style={{ borderRadius: 'var(--mantine-radius-sm)' }}
      >
        <pre className="log">
          {job?.lines?.length
            ? job.lines.map((line, index) => (
                <span key={`${index}-${line.slice(0, 12)}`} className="log-line">
                  {line}
                </span>
              ))
            : hint}
        </pre>
      </ScrollArea>

      {job?.endedAt ? (
        <Text size="10px" c="dimmed" mt={4}>
          started {formatClock(job.startedAt)} · finished {formatClock(job.endedAt)} ·{' '}
          {formatDuration(job.endedAt - job.startedAt)}
        </Text>
      ) : null}
    </div>
  )
}

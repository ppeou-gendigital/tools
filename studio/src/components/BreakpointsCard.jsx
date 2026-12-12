import { useEffect, useRef, useState } from 'react'
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Paper,
  Popover,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { IconInfoCircle, IconPlus, IconRotate } from '@tabler/icons-react'
import { BreakpointRow } from './BreakpointRow.jsx'

export function BreakpointsCard({
  rows,
  byRow,
  activeName,
  viewport,
  onRow,
  onAdd,
  onMove,
  onRemove,
  onReset,
}) {
  const [resetOpen, setResetOpen] = useState(false)
  const [expandedIndex, setExpandedIndex] = useState(null)
  const listRef = useRef(null)
  const countRef = useRef(rows.length)
  const pendingExpand = useRef(false)

  // Adding a row expands it and keeps it in view once the collapse animation
  // has opened. Other length changes (reset) must not steal focus or expand.
  useEffect(() => {
    if (rows.length > countRef.current && pendingExpand.current) {
      pendingExpand.current = false
      setExpandedIndex(rows.length - 1)
      const timer = window.setTimeout(() => {
        listRef.current?.lastElementChild?.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth',
        })
      }, 220)
      countRef.current = rows.length
      return () => window.clearTimeout(timer)
    }
    countRef.current = rows.length
  }, [rows.length])

  function addRow() {
    pendingExpand.current = true
    onAdd()
  }

  // Opening a row grows it downward; without this the new fields can land
  // under the sticky action bar and look missing. scroll-margin on .bp-item
  // keeps the row clear of the bar.
  function toggleRow(index) {
    if (expandedIndex === index) {
      setExpandedIndex(null)
      return
    }
    setExpandedIndex(index)
    window.setTimeout(() => {
      listRef.current?.children[index]?.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      })
    }, 200)
  }

  function removeRow(index) {
    setExpandedIndex((current) => {
      if (current == null) return current
      if (current === index) return null
      return current > index ? current - 1 : current
    })
    onRemove(index)
  }

  function moveRow(index, delta) {
    const target = index + delta
    setExpandedIndex((current) => {
      if (current === index) return target
      if (current === target) return index
      return current
    })
    onMove(index, delta)
  }

  function resetRows() {
    setExpandedIndex(null)
    onReset()
  }

  const issueTotal = rows.reduce((total, _, index) => {
    const rowIssues = byRow[index]
    if (!rowIssues) return total
    return total + Object.keys(rowIssues.fields ?? {}).length + (rowIssues.row ? 1 : 0)
  }, 0)

  return (
    <Paper withBorder radius="md" p="sm">
      <Group justify="space-between" align="center" gap="sm" mb="xs">
        <Group gap={4} align="center">
          <Title order={2} size="xs" tt="uppercase" c="dimmed" lts="0.04em">
            Breakpoints
          </Title>
          <Popover
            position="bottom-start"
            withArrow
            shadow="md"
            width={280}
            zIndex={400}
            trapFocus
            returnFocus
          >
            <Popover.Target>
              <ActionIcon
                size="xs"
                variant="subtle"
                color="gray"
                aria-label="Breakpoint field legend"
              >
                <IconInfoCircle size={13} />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown data-mantine-stop-propagation="true">
              <Stack gap={5}>
                <Text size="xs">
                  <b>C</b> content width · <b>M</b> side margin · <b>N</b> columns ·{' '}
                  <b>G</b> gutter
                </Text>
                <Text size="xs" c="dimmed">
                  F (frame) = C + 2M · Track = (C − (N − 1)G) / N
                </Text>
                <Text size="xs" c="dimmed">
                  C, M and G are px. The first row is the base; later rows apply
                  from their frame width.
                </Text>
              </Stack>
            </Popover.Dropdown>
          </Popover>
        </Group>

        <Group gap={6} wrap="nowrap">
          <Badge variant="light" color={activeName ? 'orange' : 'gray'} tt="none">
            preview {viewport}px
          </Badge>
          <Text size="xs" c="dimmed">
            {rows.length} {rows.length === 1 ? 'breakpoint' : 'breakpoints'}
          </Text>
          {issueTotal > 0 ? (
            <Badge variant="light" color="red" tt="none">
              {issueTotal} {issueTotal === 1 ? 'issue' : 'issues'}
            </Badge>
          ) : null}
        </Group>
      </Group>

      <div className="bp-list" ref={listRef}>
        {rows.map((row, index) => (
          <BreakpointRow
            key={index}
            row={row}
            index={index}
            count={rows.length}
            issues={byRow[index]}
            active={activeName != null && row.name === activeName}
            expanded={expandedIndex === index}
            onToggle={() => toggleRow(index)}
            onChange={(field, value) => onRow(index, field, value)}
            onMove={(delta) => moveRow(index, delta)}
            onRemove={() => removeRow(index)}
          />
        ))}
      </div>

      <Group gap="xs" className="bp-actions">
        <Button leftSection={<IconPlus size={14} />} onClick={addRow}>
          Add breakpoint
        </Button>
        <Popover
          opened={resetOpen}
          onChange={setResetOpen}
          position="top"
          withArrow
          shadow="md"
          zIndex={400}
          trapFocus
          returnFocus
        >
          <Popover.Target>
            <Button
              variant="default"
              leftSection={<IconRotate size={14} />}
              onClick={() => setResetOpen(true)}
            >
              Revert changes
            </Button>
          </Popover.Target>
          <Popover.Dropdown data-mantine-stop-propagation="true">
            <Stack gap="xs">
              <Text size="xs">Discard every edit and reload the original config?</Text>
              <Group justify="flex-end" gap={6}>
                <Button
                  variant="default"
                  data-mantine-stop-propagation="true"
                  onClick={() => setResetOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  color="red"
                  data-mantine-stop-propagation="true"
                  onClick={() => {
                    setResetOpen(false)
                    resetRows()
                  }}
                >
                  Discard
                </Button>
              </Group>
            </Stack>
          </Popover.Dropdown>
        </Popover>
      </Group>
    </Paper>
  )
}

import { useState } from 'react'
import {
  ActionIcon,
  Badge,
  Button,
  Drawer,
  Group,
  Table,
  Text,
  Tooltip,
  Title,
} from '@mantine/core'
import { IconArrowLeft, IconFileText } from '@tabler/icons-react'
import { JobLog } from '../components/JobLog.jsx'
import { formatClock, formatDuration, jobMeta } from '../lib/format.js'
import { useJob } from '../hooks/useOps.js'

// Job history is its own view, reached from the head. Starting a job happens on
// the board (the action tiles), so this page only lists and reads past runs.
export function JobsView({ jobs, client, onBack }) {
  const [selected, setSelected] = useState(null)
  const { job } = useJob(client, selected, { live: false })

  return (
    <>
      <Group justify="space-between" align="center" mb="sm">
        <Group gap={8} align="center">
          <Button
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={13} />}
            onClick={onBack}
          >
            Board
          </Button>
          <Title order={5}>Jobs</Title>
        </Group>
        <Text size="xs" c="dimmed">
          {jobs?.length
            ? `${jobs.length} recent ${jobs.length === 1 ? 'run' : 'runs'}`
            : ''}
        </Text>
      </Group>

      {!jobs?.length ? (
        <Text size="xs" c="dimmed" ta="center" py="xl">
          No runs yet. Open an action tile on the board to start one.
        </Text>
      ) : (
        <div className="table-scroll">
          <Table highlightOnHover verticalSpacing="xs" fz="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Action</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Started</Table.Th>
                <Table.Th>Duration</Table.Th>
                <Table.Th>Exit</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {jobs.map((entry) => {
                const meta = jobMeta(entry.status)
                return (
                  <Table.Tr
                    key={entry.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelected(entry.id)}
                  >
                    <Table.Td>
                      <Text size="xs" fw={500}>
                        {entry.label}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={meta.color}>
                        {meta.label}
                      </Badge>
                    </Table.Td>
                    <Table.Td className="mono">{formatClock(entry.startedAt)}</Table.Td>
                    <Table.Td className="mono">{formatDuration(entry.durationMs)}</Table.Td>
                    <Table.Td className="mono">{entry.exitCode ?? '—'}</Table.Td>
                    <Table.Td>
                      <Tooltip label="Open log">
                        <ActionIcon variant="subtle" color="gray" aria-label="Open log">
                          <IconFileText size={14} />
                        </ActionIcon>
                      </Tooltip>
                    </Table.Td>
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>
        </div>
      )}

      <Drawer
        opened={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={jobs?.find((entry) => entry.id === selected)?.label ?? 'Run'}
        position="right"
        size="lg"
        padding="md"
      >
        <JobLog job={job} now={Date.now()} hint="Loading…" />
      </Drawer>
    </>
  )
}

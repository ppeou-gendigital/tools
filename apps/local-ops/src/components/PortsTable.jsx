import { useState } from 'react'
import {
  ActionIcon,
  Badge,
  Group,
  Paper,
  SegmentedControl,
  Table,
  Text,
  TextInput,
  ThemeIcon,
  Tooltip,
} from '@mantine/core'
import {
  IconCheck,
  IconCopy,
  IconExternalLink,
  IconPlugConnected,
  IconRefresh,
  IconSearch,
  IconSkull,
} from '@tabler/icons-react'
import { filterPorts, portKey, portUrl } from '../lib/monitor.js'

export function PortsTable({
  ports = [],
  loading = false,
  age = '',
  serverPid = null,
  onRefresh,
  onKill,
}) {
  const [mode, setMode] = useState('dev')
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(null)

  const devCount = ports.filter((entry) => entry.dev).length
  const shown = filterPorts(ports, { mode, query })

  async function copy(entry) {
    const key = portKey(entry)
    try {
      await navigator.clipboard.writeText(`localhost:${entry.port}`)
      setCopied(key)
      setTimeout(() => setCopied((current) => (current === key ? null : current)), 1500)
    } catch {
      // Clipboard writes can be refused in a preview page; the row is still readable.
    }
  }

  return (
    <Paper withBorder radius="md" p="sm" className="ports-panel">
      <Group justify="space-between" align="center" gap="xs" mb="xs" wrap="wrap">
        <Group gap={8} align="center">
          <ThemeIcon variant="light" color="orange" size={24} radius="sm">
            <IconPlugConnected size={15} />
          </ThemeIcon>
          <Text size="sm" fw={600}>
            Listening ports
          </Text>
          <Badge size="xs" variant="light" color="gray">
            {mode === 'dev' ? `${devCount} dev` : `${ports.length} total`}
          </Badge>
          {age ? (
            <Text size="xs" c="dimmed" className="section-age">
              {age}
            </Text>
          ) : null}
        </Group>

        <Group gap={6} align="center" wrap="wrap">
          <SegmentedControl
            size="xs"
            value={mode}
            onChange={setMode}
            data={[
              { label: 'Dev', value: 'dev' },
              { label: 'All', value: 'all' },
            ]}
            aria-label="Port scope"
          />
          <TextInput
            className="ports-search"
            size="xs"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder="Port, process, project"
            leftSection={<IconSearch size={13} />}
            aria-label="Search listening ports"
          />
          <Tooltip label="Scan again">
            <ActionIcon
              variant="subtle"
              color="gray"
              onClick={onRefresh}
              loading={loading}
              aria-label="Scan ports again"
            >
              <IconRefresh size={15} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>

      {shown.length ? (
        <div className="ports-table-wrap">
          <Table
            highlightOnHover
            verticalSpacing="xs"
            fz="xs"
            className="ports-table"
            style={{ tableLayout: 'fixed' }}
          >
            <colgroup>
              <col style={{ width: 84 }} />
              <col />
              <col style={{ width: 100 }} />
            </colgroup>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Port</Table.Th>
                <Table.Th>Process</Table.Th>
                <Table.Th aria-label="Actions" />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {shown.map((entry) => {
                const key = portKey(entry)
                return (
                  <Table.Tr key={key}>
                    <Table.Td>
                      <Text size="xs" fw={600} className="mono ports-port">
                        {entry.port}
                      </Text>
                      <Text size="xs" c="dimmed" className="ports-port-bind">
                        {entry.bind}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" className="ports-process-name">
                        {entry.process || '—'}
                      </Text>
                      {entry.project ? (
                        <Tooltip label={entry.dir} multiline maw={420} disabled={!entry.dir}>
                          <Text size="xs" c="dimmed" className="ports-project ports-process-project">
                            {entry.project}
                          </Text>
                        </Tooltip>
                      ) : null}
                    </Table.Td>
                    <Table.Td>
                      <Group gap={2} justify="flex-end" wrap="nowrap">
                        {entry.pid !== serverPid ? (
                          <Tooltip label={`Kill ${entry.process || 'process'} (pid ${entry.pid})`}>
                            <ActionIcon
                              size="sm"
                              variant="light"
                              color="red"
                              aria-label={`Kill ${entry.process || 'process'} on port ${entry.port}`}
                              onClick={() =>
                                onKill?.({
                                  name: entry.process || 'process',
                                  pids: [entry.pid],
                                  command: entry.command,
                                })
                              }
                            >
                              <IconSkull size={14} />
                            </ActionIcon>
                          </Tooltip>
                        ) : null}
                        <Tooltip label={`Copy localhost:${entry.port}`}>
                          <ActionIcon
                            size="sm"
                            variant="subtle"
                            color="gray"
                            aria-label={`Copy localhost:${entry.port}`}
                            onClick={() => copy(entry)}
                          >
                            {copied === key ? <IconCheck size={14} /> : <IconCopy size={14} />}
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Open in browser">
                          <ActionIcon
                            component="a"
                            href={portUrl(entry.port)}
                            target="_blank"
                            rel="noreferrer"
                            size="sm"
                            variant="subtle"
                            color="gray"
                            aria-label={`Open port ${entry.port}`}
                          >
                            <IconExternalLink size={14} />
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>
        </div>
      ) : (
        <Text size="xs" c="dimmed" ta="center" py="lg">
          {loading && !ports.length
            ? 'Scanning listening ports…'
            : mode === 'dev' && ports.length
              ? 'No dev listeners match. Switch to All to see every port.'
              : 'No listening TCP ports match.'}
        </Text>
      )}

      <Text size="xs" c="dimmed" mt={6}>
        TCP listeners owned by you (lsof). Open uses http://localhost:PORT.
      </Text>
    </Paper>
  )
}

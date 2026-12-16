import { useEffect, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconCheck,
  IconCopy,
  IconDeviceFloppy,
  IconPlugConnected,
  IconTrash,
} from '@tabler/icons-react'
import { parseConnection, connectionLabel } from '../lib/connection.js'
import { StatusDot } from '../components/StatusDot.jsx'

// Settings is a small stack of board-styled tiles: square, unit-scaled, no
// hover or press, because these are forms rather than actions.
export function SettingsPanel({ connection, onSave, onForget, client, server }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [test, setTest] = useState(null)
  const [testing, setTesting] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setValue(connection ? `${connection.baseUrl}/?t=${connection.token}` : '')
    setTest(null)
  }, [connection])

  function save(event) {
    event.preventDefault()
    const parsed = parseConnection(value)
    if (!parsed) {
      setError('Paste the URL printed by the server, including ?t=…')
      return
    }
    setError('')
    onSave(parsed)
  }

  async function ping() {
    if (!client) return
    setTesting(true)
    const started = performance.now()
    try {
      await client.health()
      setTest({ ok: true, ms: Math.round(performance.now() - started) })
    } catch (err) {
      setTest({ ok: false, message: err.message })
    } finally {
      setTesting(false)
    }
  }

  async function copyLogs() {
    if (!server?.logDir) return
    try {
      await navigator.clipboard.writeText(server.logDir)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="settings-lane">
      <section className="settings-tile" aria-labelledby="settings-connection">
        <div className="settings-tile-head">
          <StatusDot color={connection ? (test?.ok === false ? 'red' : 'green') : 'gray'} />
          <h2 className="settings-tile-title" id="settings-connection">
            Connection
          </h2>
          <Badge variant="light" color={connection ? 'green' : 'gray'} ml="auto">
            {connection ? connectionLabel(connection) : 'not paired'}
          </Badge>
        </div>

        <Text size="10px" c="dimmed" className="settings-tile-note">
          Printed by `npm run server`; the token is the only credential.
        </Text>

        <form onSubmit={save} className="settings-tile-body">
          <TextInput
            label="Server URL"
            placeholder="http://127.0.0.1:7681/?t=…"
            leftSection={<IconPlugConnected size={13} />}
            value={value}
            error={error || undefined}
            className="settings-url"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setValue(event.currentTarget.value)
              if (error) setError('')
            }}
          />

          <Group gap={6} wrap="wrap">
            <Button
              type="submit"
              variant="filled"
              color="orange"
              size="compact-xs"
              aria-label="Save connection"
              leftSection={<IconDeviceFloppy size={12} />}
            >
              Save
            </Button>
            <Button
              type="button"
              variant="default"
              size="compact-xs"
              leftSection={<IconCheck size={12} />}
              loading={testing}
              disabled={!connection}
              onClick={ping}
            >
              Test
            </Button>
            <Tooltip label="Forget this server">
              <ActionIcon
                type="button"
                variant="subtle"
                color="red"
                aria-label="Forget this server"
                onClick={onForget}
              >
                <IconTrash size={13} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </form>

        {test ? (
          <Alert
            color={test.ok ? 'green' : 'red'}
            variant="light"
            p={6}
            icon={test.ok ? <IconCheck size={13} /> : <IconAlertTriangle size={13} />}
          >
            <Text size="10px">
              {test.ok ? `Reachable · ${test.ms} ms` : `Unreachable: ${test.message}`}
            </Text>
          </Alert>
        ) : null}
      </section>

      <section className="settings-tile" aria-labelledby="settings-about">
        <div className="settings-tile-head">
          <h2 className="settings-tile-title" id="settings-about">
            About
          </h2>
          <Badge variant="light" color="gray" ml="auto">
            {server?.version ? `v${server.version}` : '—'}
          </Badge>
        </div>

        <div className="settings-kv">
          <span className="settings-kv-label">Logs</span>
          <Group gap={4} wrap="nowrap" className="settings-kv-value">
            <Text size="10px" className="mono settings-path" title={server?.logDir ?? ''}>
              {server?.logDir ?? '—'}
            </Text>
            <Tooltip label={copied ? 'Copied' : 'Copy path'}>
              <ActionIcon
                size="xs"
                variant="subtle"
                color="gray"
                aria-label="Copy log folder"
                disabled={!server?.logDir}
                onClick={copyLogs}
              >
                {copied ? <IconCheck size={11} /> : <IconCopy size={11} />}
              </ActionIcon>
            </Tooltip>
          </Group>
        </div>

        <Text size="10px" c="dimmed" lh={1.45}>
          Commands run on this Mac with your user's permissions. Parameters are validated and
          passed as argv, never through a shell.
        </Text>
      </section>
    </div>
  )
}

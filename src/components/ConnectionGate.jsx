import { useEffect, useState } from 'react'
import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { IconPlugConnected, IconTerminal2 } from '@tabler/icons-react'
import { DEFAULT_BASE_URL, discoverServer, parseConnection } from '../lib/connection.js'

export function ConnectionGate({ onSave, notice }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [found, setFound] = useState('')
  const [looking, setLooking] = useState(false)

  // Unpaired and unconfigured: probe the port the server listens on. The ping
  // needs no token, so a fresh install connects without anyone typing it.
  useEffect(() => {
    let alive = true
    void discoverServer().then((baseUrl) => {
      if (alive && baseUrl) setFound(baseUrl)
    })
    return () => {
      alive = false
    }
  }, [])

  async function look() {
    setLooking(true)
    setError('')
    const baseUrl = await discoverServer()
    setLooking(false)
    setFound(baseUrl ?? '')
    if (!baseUrl) setError('No local-ops server answered on 127.0.0.1:23001.')
  }

  function submit(event) {
    event.preventDefault()
    const connection = parseConnection(value, found || DEFAULT_BASE_URL)
    if (!connection) {
      setError('Paste the whole URL, including ?t=…')
      return
    }
    setError('')
    onSave(connection)
  }

  return (
    <Stack gap="sm">
      {notice ? (
        <Alert color="red" variant="light" p={8}>
          <Text size="xs">{notice}</Text>
        </Alert>
      ) : null}

      {found ? (
        <Alert color="green" variant="light" p={8}>
          <Stack gap={6}>
            <Text size="xs">
              Found the server on {found}. Use it, or paste its token to pair with full access.
            </Text>
            <Group gap={6}>
              <Button
                size="compact-xs"
                variant="light"
                color="green"
                onClick={() => onSave({ baseUrl: found, token: '' })}
              >
                Use this server
              </Button>
              <Button
                size="compact-xs"
                variant="subtle"
                color="gray"
                onClick={() => window.open(found, '_blank', 'noopener')}
              >
                Open its page
              </Button>
            </Group>
          </Stack>
        </Alert>
      ) : null}

      <form onSubmit={submit}>
        <Stack gap={6}>
          <TextInput
            value={value}
            onChange={(event) => {
              setValue(event.currentTarget.value)
              if (error) setError('')
            }}
            placeholder={found ? `${found}/?t=… or just the token` : `${DEFAULT_BASE_URL}/?t=…`}
            label="Connection URL"
            leftSection={<IconPlugConnected size={14} />}
            error={error || undefined}
            autoFocus
          />
          <Group gap={6}>
            <Button type="submit" variant="light" color="orange">
              Save connection
            </Button>
            <Button
              variant="subtle"
              color="gray"
              leftSection={<IconTerminal2 size={13} />}
              onClick={() => window.open(found || DEFAULT_BASE_URL, '_blank')}
            >
              Open server page
            </Button>
            <Button variant="default" size="compact-xs" loading={looking} onClick={look}>
              Look for the server
            </Button>
          </Group>
        </Stack>
      </form>

      <Text size="xs" c="dimmed">
        Start the local service with <code>npm run server</code>; the extension finds it on this
        machine and the token stays in this browser's storage.
      </Text>
    </Stack>
  )
}

import { useState } from 'react'
import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { IconPlugConnected, IconTerminal2 } from '@tabler/icons-react'
import { DEFAULT_BASE_URL, parseConnection } from '../lib/connection.js'

export function ConnectionGate({ onSave, notice }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')

  function submit(event) {
    event.preventDefault()
    const connection = parseConnection(value)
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

      <form onSubmit={submit}>
        <Stack gap={6}>
          <TextInput
            value={value}
            onChange={(event) => {
              setValue(event.currentTarget.value)
              if (error) setError('')
            }}
            placeholder={`${DEFAULT_BASE_URL}/?t=…`}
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
              onClick={() => window.open(DEFAULT_BASE_URL, '_blank')}
            >
              Open server page
            </Button>
          </Group>
        </Stack>
      </form>

      <Text size="xs" c="dimmed">
        Start the local service with <code>npm run server</code>, then paste the URL it prints. The
        token stays in this browser's storage.
      </Text>
    </Stack>
  )
}

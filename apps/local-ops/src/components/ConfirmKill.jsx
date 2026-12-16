import { useEffect, useState } from 'react'
import { Alert, Button, Group, List, Modal, Text } from '@mantine/core'
import { IconAlertTriangle, IconSkull } from '@tabler/icons-react'

// One modal for both surfaces: a single pid from the ports table or a whole
// app bundle from the top lists. The server re-checks every pid; this dialog
// only explains what is about to happen.
export function ConfirmKill({ target, client, onClose, onSettled }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [failed, setFailed] = useState([])

  useEffect(() => {
    if (!target) return
    setBusy(false)
    setError(null)
    setFailed([])
  }, [target])

  const pids = target?.pids ?? []

  async function run() {
    if (!client || !pids.length) return
    setBusy(true)
    setError(null)
    setFailed([])

    try {
      const outcome = await client.kill(pids)
      // A helper that exited between the ps snapshot and the signal is already
      // what the click wanted; only real refusals keep the dialog open.
      const rejected = outcome.results.filter(
        (row) => !row.ok && row.error !== 'no such process',
      )
      onSettled?.()
      if (rejected.length === 0) onClose?.()
      else setFailed(rejected)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  function close() {
    if (!busy) onClose?.()
  }

  return (
    <Modal
      opened={Boolean(target)}
      onClose={close}
      title={target ? `Kill ${target.name}?` : 'Kill process'}
      centered
      size="md"
      closeOnClickOutside={!busy}
      closeOnEscape={!busy}
      withCloseButton={!busy}
    >
      {target ? (
        <>
          <Text size="sm">
            Sends <b>SIGTERM</b> to{' '}
            {pids.length === 1 ? (
              <>
                pid <span className="mono">{pids[0]}</span>
              </>
            ) : (
              `${pids.length} processes`
            )}
            . Anything still running after 2 seconds is sent <b>SIGKILL</b>.
          </Text>

          {target.command ? (
            <Text size="xs" c="dimmed" className="mono kill-command">
              {target.command}
            </Text>
          ) : null}

          {target.note ? (
            <Alert color="yellow" variant="light" mt="sm" icon={<IconAlertTriangle size={15} />}>
              <Text size="xs">{target.note}</Text>
            </Alert>
          ) : null}

          {failed.length ? (
            <Alert color="red" variant="light" mt="sm" icon={<IconAlertTriangle size={15} />} title="Some were left running">
              <List size="xs" spacing={2}>
                {failed.map((row) => (
                  <List.Item key={row.pid}>
                    <span className="mono">pid {row.pid}</span> {row.name}: {row.error}
                  </List.Item>
                ))}
              </List>
            </Alert>
          ) : null}

          {error ? (
            <Alert color="red" variant="light" mt="sm" icon={<IconAlertTriangle size={15} />}>
              <Text size="xs">{error.message}</Text>
            </Alert>
          ) : null}

          <Group justify="flex-end" gap="xs" mt="md">
            <Button variant="default" size="xs" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button
              color="red"
              size="xs"
              leftSection={<IconSkull size={14} />}
              loading={busy}
              onClick={run}
            >
              {failed.length ? 'Try again' : 'Kill'}
            </Button>
          </Group>
        </>
      ) : null}
    </Modal>
  )
}

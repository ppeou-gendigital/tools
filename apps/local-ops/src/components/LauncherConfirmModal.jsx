import { Button, Group, Modal, Text } from '@mantine/core'

// Quitting or relaunching a browser closes windows, so both entry points (the
// Actions rows and the Services tiles) go through this one confirmation.
export function LauncherConfirmModal({ confirm, onClose, onConfirm }) {
  const quit = confirm?.op === 'quit'
  return (
    <Modal
      opened={Boolean(confirm)}
      onClose={onClose}
      title={confirm ? `${quit ? 'Quit' : 'Relaunch'} ${confirm.launcher.label}?` : ''}
      centered
      size="sm"
    >
      <Text size="sm">
        {quit
          ? (confirm?.launcher.quitNote ?? 'Quit this browser?')
          : (confirm?.launcher?.relaunchNote ?? 'Restart this browser?')}
      </Text>
      <Group justify="flex-end" gap="xs" mt="md">
        <Button size="compact-sm" variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button size="compact-sm" color={quit ? 'red' : 'orange'} onClick={onConfirm}>
          {quit ? 'Quit' : 'Relaunch'}
        </Button>
      </Group>
    </Modal>
  )
}

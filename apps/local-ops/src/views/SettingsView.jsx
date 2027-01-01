import { Button, Group, Title } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { SettingsPanel } from '../components/SettingsPanel.jsx'
import { BoardTile } from '../components/settings/BoardTile.jsx'
import { ProjectsTile } from '../components/settings/ProjectsTile.jsx'

export function SettingsView({
  connection,
  onSave,
  onForget,
  client,
  server,
  onBack,
  onDirtyChange,
}) {
  return (
    <>
      <Group gap={8} align="center" mb="sm">
        <Button
          size="compact-sm"
          variant="subtle"
          color="gray"
          leftSection={<IconArrowLeft size={13} />}
          onClick={onBack}
        >
          Board
        </Button>
        <Title order={5}>Settings</Title>
      </Group>

      <div className="settings-lanes">
        <BoardTile />
        <SettingsPanel
          connection={connection}
          onSave={onSave}
          onForget={onForget}
          client={client}
          server={server}
        />
        <ProjectsTile client={client} onDirtyChange={onDirtyChange} />
      </div>
    </>
  )
}

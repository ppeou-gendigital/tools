import { NumberInput, Paper, SimpleGrid, TextInput, Title, Text, Group } from '@mantine/core'

export function SourceCard({ source, issues, onChange }) {
  return (
    <Paper withBorder radius="md" p="sm">
      <Group justify="space-between" align="baseline" gap="sm" mb="xs">
        <Title order={2} size="xs" tt="uppercase" c="dimmed" lts="0.04em">
          Source
        </Title>
        <Text size="xs" c="dimmed">
          recorded in the generated CSS
        </Text>
      </Group>

      <SimpleGrid cols={2} spacing="xs">
        <TextInput
          label="Title"
          value={source.title ?? ''}
          onChange={(event) => onChange('title', event.currentTarget.value)}
          autoComplete="off"
        />
        <NumberInput
          label="Version"
          value={source.version ?? ''}
          onChange={(value) => onChange('version', value === '' ? null : value)}
          min={0}
          step={1}
          allowDecimal={false}
          hideControls
          clampBehavior="none"
          error={issues['source.version']}
        />
      </SimpleGrid>

      <TextInput
        label="URL"
        mt="xs"
        value={source.url ?? ''}
        onChange={(event) => onChange('url', event.currentTarget.value)}
        spellCheck={false}
        autoComplete="off"
      />
    </Paper>
  )
}

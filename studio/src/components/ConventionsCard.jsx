import { Group, NumberInput, Paper, SimpleGrid, Switch, TextInput, Title } from '@mantine/core'

export function ConventionsCard({ state, issues, onChange, onNamespace, onOption }) {
  const namespaces = state.namespaces ?? {}
  const input = (key, label) => (
    <TextInput
      key={key}
      label={label}
      value={namespaces[key] ?? ''}
      onChange={(event) => onNamespace(key, event.currentTarget.value)}
      spellCheck={false}
      autoComplete="off"
      error={issues[`namespaces.${key}`]}
    />
  )

  return (
    <Paper withBorder radius="md" p="sm">
      <Group justify="space-between" align="baseline" gap="sm" mb="xs">
        <Title order={2} size="xs" tt="uppercase" c="dimmed" lts="0.04em">
          Conventions
        </Title>
      </Group>

      <SimpleGrid cols={2} spacing="xs">
        <TextInput
          label="Class prefix"
          value={state.prefix ?? ''}
          onChange={(event) => onChange('prefix', event.currentTarget.value)}
          spellCheck={false}
          autoComplete="off"
          error={issues.prefix}
        />
        {input('layout', 'Layout namespace')}
        {input('design', 'Design namespace')}
        {input('grid', 'Grid namespace')}
        {input('flex', 'Flex namespace')}
        <NumberInput
          label="Scrollbar px"
          value={state.scrollbar ?? ''}
          onChange={(value) => onChange('scrollbar', value)}
          min={0}
          max={40}
          step={1}
          allowDecimal={false}
          hideControls
          clampBehavior="none"
          error={issues.scrollbar}
        />
      </SimpleGrid>

      <Group gap="lg" mt="sm">
        <Switch
          label="Grid"
          checked={state.options.includeGrid !== false}
          onChange={(event) => onOption('includeGrid', event.currentTarget.checked)}
        />
        <Switch
          label="Flex"
          checked={state.options.includeFlex !== false}
          onChange={(event) => onOption('includeFlex', event.currentTarget.checked)}
        />
        <Switch
          label="scrollbar-gutter"
          checked={state.options.includeScrollbarGutter !== false}
          onChange={(event) => onOption('includeScrollbarGutter', event.currentTarget.checked)}
        />
      </Group>
    </Paper>
  )
}

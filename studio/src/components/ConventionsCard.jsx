import { Group, NumberInput, Paper, SimpleGrid, Switch, TextInput, Title } from '@mantine/core'

export function ConventionsCard({ state, issues, onChange, onOption }) {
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
        <TextInput
          label="Variable prefix"
          value={state.varPrefix ?? ''}
          onChange={(event) => onChange('varPrefix', event.currentTarget.value)}
          spellCheck={false}
          autoComplete="off"
          error={issues.varPrefix}
        />
        <TextInput
          label="Config prefix"
          value={state.configPrefix ?? ''}
          onChange={(event) => onChange('configPrefix', event.currentTarget.value)}
          spellCheck={false}
          autoComplete="off"
          error={issues.configPrefix}
        />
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

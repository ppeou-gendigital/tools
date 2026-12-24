import {
  Code,
  Group,
  NumberInput,
  Paper,
  SimpleGrid,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core'

export function ConventionsCard({ state, issues, onChange, onNamespace, onOption }) {
  const namespaces = state.namespaces ?? {}
  // `scrollbar` is the platform's classic scrollbar width: 15 on Windows and
  // Linux, 0 where scrollbars overlay. Nothing can be reserved for a 0px
  // scrollbar, so the gutter switch only means something above 0.
  const scrollbar = Math.round(Number(state.scrollbar) || 0)
  const hasScrollbar = scrollbar > 0
  const emitsGutter = hasScrollbar && state.options.includeScrollbarGutter !== false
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
          label="Scrollbar px (classic)"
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
          label="Reserve gutter"
          checked={emitsGutter}
          disabled={!hasScrollbar}
          onChange={(event) => onOption('includeScrollbarGutter', event.currentTarget.checked)}
        />
      </Group>

      <Text size="xs" c="dimmed" mt="sm">
        {emitsGutter ? (
          <>
            Generates <Code>html &#123; scrollbar-gutter: stable; &#125;</Code> — the preview
            frame reserves {scrollbar}px
          </>
        ) : hasScrollbar ? (
          <>
            No gutter rule — the preview frame is the full viewport, and on the generated page
            the space comes and goes with the scrollbar
          </>
        ) : (
          'Scrollbar 0: an overlay platform has nothing to reserve, so no gutter rule is generated'
        )}
      </Text>
    </Paper>
  )
}

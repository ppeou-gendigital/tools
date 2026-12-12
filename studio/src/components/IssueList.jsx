import { Code, Group, Paper, Stack, Text, Title } from '@mantine/core'

export function IssueList({ errors, warnings }) {
  const empty = errors.length === 0 && warnings.length === 0

  return (
    <Paper withBorder radius="md" p="sm">
      <Group justify="space-between" align="baseline" gap="sm" mb="xs">
        <Title order={2} size="xs" tt="uppercase" c="dimmed" lts="0.04em">
          Validation
        </Title>
        <Code>F = C + 2M</Code>
      </Group>

      {empty ? (
        <Text size="xs" c="dimmed">
          No issues.
        </Text>
      ) : (
        <Stack gap={4}>
          {errors.map((message) => (
            <Text key={message} className="issue issue-err">
              {message}
            </Text>
          ))}
          {warnings.map((message) => (
            <Text key={message} className="issue issue-warn">
              {message}
            </Text>
          ))}
        </Stack>
      )}
    </Paper>
  )
}

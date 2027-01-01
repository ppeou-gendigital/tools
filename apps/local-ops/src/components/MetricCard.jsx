import { Group, Paper, Progress, Text, ThemeIcon } from '@mantine/core'

export function MetricCard({ icon, label, value, meta, percent, color = 'orange', footer }) {
  const width = percent == null || !Number.isFinite(percent)
    ? null
    : Math.max(0, Math.min(100, percent))

  return (
    <Paper withBorder radius="md" p="sm" className="metric-card">
      <Group gap={6} wrap="nowrap" mb={4}>
        <ThemeIcon variant="light" color={color} size={22} radius="sm">
          {icon}
        </ThemeIcon>
        <Text size="xs" c="dimmed" fw={600} tt="uppercase" className="metric-label">
          {label}
        </Text>
      </Group>
      <Text className="metric-value">{value}</Text>
      {width == null ? (
        <div className="metric-bar-gap" />
      ) : (
        <Progress value={width} size={5} radius="xl" color={color} my={7} />
      )}
      <Text size="xs" c="dimmed" className="metric-meta" lineClamp={1}>
        {meta}
      </Text>
      {footer ? (
        <Text size="xs" c="dimmed" className="metric-meta" lineClamp={1}>
          {footer}
        </Text>
      ) : null}
    </Paper>
  )
}

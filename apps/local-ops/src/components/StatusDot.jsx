export function StatusDot({ color = 'gray', pulse = false }) {
  return (
    <span
      className={`dot${pulse ? ' pulse' : ''}`}
      style={{ '--dot': `var(--mantine-color-${color}-6)` }}
      aria-hidden="true"
    />
  )
}

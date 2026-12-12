import { useEffect, useId, useRef, useState } from 'react'
import {
  ActionIcon,
  Badge,
  Button,
  Collapse,
  Group,
  NumberInput,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronDown,
  IconTrash,
} from '@tabler/icons-react'
import { getCore } from '../core.js'

/**
 * Validation messages carry the JSON path; the field already shows the
 * location, so strip it before rendering.
 */
function shortMessage(value) {
  return typeof value === 'string' ? value.replace(/^breakpoints\[\d+\]\./, '') : value
}

export function BreakpointRow({
  row,
  index,
  count,
  issues,
  active,
  expanded,
  onChange,
  onMove,
  onRemove,
  onToggle,
}) {
  const CORE = getCore()
  const detailsId = useId()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const cancelRef = useRef(null)
  const deleteRef = useRef(null)
  const derived = CORE.deriveRow(row)
  const frame = derived ? `${CORE.fmt(derived.designWidth)}px` : '—'
  const role = index === 0 ? 'base' : derived ? `≥ ${frame}` : '—'
  const track = derived && Number.isFinite(derived.trackWidth) ? CORE.round1(derived.trackWidth) : null
  const trackOk = track != null && track > 0
  const trackLabel = trackOk ? `${track}px` : '—'
  const fields = issues?.fields ?? {}
  const issueCount = Object.keys(fields).length + (issues?.row ? 1 : 0)
  const invalid = issueCount > 0
  const name = row.name || `breakpoint ${index + 1}`
  const columns = row.columns == null || row.columns === '' ? '—' : row.columns
  const gutter = row.gutter == null || row.gutter === '' ? '—' : `${row.gutter}px`
  // The row gutter defaults to the column gutter, so only call it out when the
  // editor set it to something else; otherwise it is noise in the summary.
  const rowGutter =
    row.rowGutter == null || row.rowGutter === '' || String(row.rowGutter) === String(row.gutter)
      ? null
      : `${row.rowGutter}px`

  // Closing the row must also dismiss a pending delete confirmation so it
  // does not reappear the next time the row is opened.
  useEffect(() => {
    if (!expanded) setConfirmRemove(false)
  }, [expanded])

  // The inline confirmation replaces the trigger, so move focus to Cancel and
  // hand it back when the user backs out; otherwise focus falls to <body> and
  // the drawer's focus trap loses its place.
  useEffect(() => {
    if (confirmRemove) cancelRef.current?.focus({ preventScroll: true })
  }, [confirmRemove])

  function cancelRemove() {
    setConfirmRemove(false)
    window.requestAnimationFrame(() => deleteRef.current?.focus({ preventScroll: true }))
  }

  return (
    <div
      className="bp-item"
      data-active={active ? '' : undefined}
      data-invalid={invalid ? '' : undefined}
      data-expanded={expanded ? '' : undefined}
    >
      <div className="bp-summary">
        <button
          type="button"
          className="bp-toggle"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onToggle}
        >
          <span className="bp-toggle-main">
            <span
              className="bp-index"
              data-active={active ? '' : undefined}
              data-invalid={invalid ? '' : undefined}
              aria-hidden="true"
            >
              {index + 1}
            </span>
            <span className="bp-name">{name}</span>
            <span className="bp-label">{row.label || '—'}</span>
            <Badge component="span" variant="light" color="gray" tt="none" fw={600}>
              {role}
            </Badge>
            <IconChevronDown className="bp-chevron" size={16} aria-hidden="true" />
          </span>

          <span className="bp-toggle-meta">
            <span className="bp-metrics">
              <span>
                frame <b>{frame}</b>
              </span>
              <span className="bp-dot" aria-hidden="true">
                ·
              </span>
              <span>
                track{' '}
                <b className="bp-track" data-invalid={trackOk ? undefined : ''}>
                  {trackLabel}
                </b>
              </span>
            </span>
            {issueCount > 0 ? (
              <Badge component="span" variant="light" color="red" tt="none">
                {issueCount} {issueCount === 1 ? 'issue' : 'issues'}
              </Badge>
            ) : null}
            <span className="bp-grid-meta">
              {columns} columns · {gutter} gutter{rowGutter ? ` · ${rowGutter} row` : ''}
            </span>
          </span>
        </button>

        <div className="bp-item-actions">
          <Tooltip label="Move up">
            <ActionIcon
              aria-label="Move breakpoint up"
              color="gray"
              disabled={index === 0}
              onClick={() => onMove(-1)}
            >
              <IconArrowUp size={15} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Move down">
            <ActionIcon
              aria-label="Move breakpoint down"
              color="gray"
              disabled={index === count - 1}
              onClick={() => onMove(1)}
            >
              <IconArrowDown size={15} />
            </ActionIcon>
          </Tooltip>
        </div>
      </div>

      <Collapse expanded={expanded} transitionDuration={150} keepMounted={false}>
        <div className="bp-details" id={detailsId}>
          <Group grow gap={6} align="flex-start">
            <TextInput
              label="Name"
              value={row.name ?? ''}
              onChange={(event) => onChange('name', event.currentTarget.value)}
              spellCheck={false}
              autoComplete="off"
              error={shortMessage(fields.name)}
            />
            <TextInput
              label="Label"
              value={row.label ?? ''}
              onChange={(event) => onChange('label', event.currentTarget.value)}
              spellCheck={false}
              autoComplete="off"
              error={shortMessage(fields.label)}
            />
          </Group>

          <div className="bp-fields">
            <NumberInput
              label="C · Content width"
              suffix="px"
              value={row.contentWidth ?? ''}
              onChange={(value) => onChange('contentWidth', value)}
              min={1}
              allowDecimal
              hideControls
              clampBehavior="none"
              error={shortMessage(fields.contentWidth)}
            />
            <NumberInput
              label="M · Side margin"
              suffix="px"
              value={row.sideMargin ?? ''}
              onChange={(value) => onChange('sideMargin', value)}
              allowDecimal
              hideControls
              clampBehavior="none"
              error={shortMessage(fields.sideMargin)}
            />
            <div className="bp-derived">
              <span>frame</span>
              <b>{frame}</b>
            </div>

            <NumberInput
              label="N · Columns"
              value={row.columns ?? ''}
              onChange={(value) => onChange('columns', value)}
              allowDecimal={false}
              hideControls
              clampBehavior="none"
              error={shortMessage(fields.columns)}
            />
            <NumberInput
              label="G · Gutter"
              suffix="px"
              value={row.gutter ?? ''}
              onChange={(value) => onChange('gutter', value)}
              allowDecimal
              hideControls
              clampBehavior="none"
              error={shortMessage(fields.gutter)}
            />
            <NumberInput
              label="RG · Row gutter"
              suffix="px"
              placeholder={gutter === '—' ? 'same as gutter' : gutter}
              value={row.rowGutter ?? ''}
              onChange={(value) => onChange('rowGutter', value === '' ? undefined : value)}
              allowDecimal
              hideControls
              clampBehavior="none"
              error={shortMessage(fields.rowGutter)}
            />
            <div className="bp-derived" data-invalid={trackOk ? undefined : ''}>
              <span>track</span>
              <b>{trackLabel}</b>
            </div>
          </div>

          {issues?.row ? (
            <Text size="xs" c="red" mt={4} lh={1.35}>
              {shortMessage(issues.row)}
            </Text>
          ) : null}

          {confirmRemove ? (
            <div
              className="bp-confirm"
              role="group"
              aria-label={`Confirm removing ${name}`}
              data-mantine-stop-propagation="true"
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.preventDefault()
                cancelRemove()
              }}
            >
              <Text size="xs" className="bp-confirm-text">
                Remove <b>{name}</b>?
              </Text>
              <Group gap={6} wrap="nowrap" ml="auto">
                <Button
                  ref={cancelRef}
                  variant="default"
                  size="xs"
                  data-mantine-stop-propagation="true"
                  onClick={cancelRemove}
                >
                  Cancel
                </Button>
                <Button
                  color="red"
                  size="xs"
                  data-mantine-stop-propagation="true"
                  onClick={() => {
                    setConfirmRemove(false)
                    onRemove()
                  }}
                >
                  Remove
                </Button>
              </Group>
            </div>
          ) : (
            <Group justify="flex-end" mt={2}>
              <Button
                ref={deleteRef}
                variant="subtle"
                color="red"
                size="xs"
                leftSection={<IconTrash size={13} />}
                aria-label={`Delete breakpoint ${name}`}
                onClick={() => setConfirmRemove(true)}
              >
                Delete breakpoint
              </Button>
            </Group>
          )}
        </div>
      </Collapse>
    </div>
  )
}

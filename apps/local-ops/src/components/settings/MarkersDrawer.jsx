import { useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Drawer,
  Group,
  MultiSelect,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertCircle,
  IconDeviceFloppy,
  IconPlus,
  IconRestore,
  IconTrash,
} from '@tabler/icons-react'
import {
  APP_ICONS,
  COLORS,
  DETECT_KINDS,
  HANDLERS,
  MARKER_KINDS,
  STRENGTHS,
  argvToText,
  emptyMarker,
  emptyOpener,
  joinList,
  rowErrors,
  splitList,
  textToArgv,
  updateAt,
} from '../../lib/projectConfig.js'

function uniqueId(prefix, ids) {
  let n = 1
  while (ids.has(`${prefix}${n}`)) n += 1
  return `${prefix}${n}`
}

function ColorSelect({ value, onChange, error }) {
  return (
    <Select
      label="Color"
      size="xs"
      data={COLORS}
      value={value}
      error={error}
      allowDeselect={false}
      onChange={(next) => onChange(next ?? 'gray')}
      renderOption={({ option }) => (
        <Group gap={6}>
          <span
            className="settings-swatch"
            style={{ background: `var(--mantine-color-${option.value}-6)` }}
          />
          <span>{option.label}</span>
        </Group>
      )}
    />
  )
}

function RowActions({ inherited, custom, canReset, onReset, onRemove, removeLabel }) {
  return (
    <Group gap={2} wrap="nowrap" className="settings-row-actions">
      {custom ? (
        <Badge size="xs" variant="light" color="blue">
          custom
        </Badge>
      ) : inherited ? (
        <Badge size="xs" variant="light" color="gray">
          default
        </Badge>
      ) : (
        <Badge size="xs" variant="light" color="orange">
          override
        </Badge>
      )}
      {canReset ? (
        <Tooltip label="Reset to the shipped entry">
          <ActionIcon size="xs" variant="subtle" color="gray" aria-label="Reset entry" onClick={onReset}>
            <IconRestore size={12} />
          </ActionIcon>
        </Tooltip>
      ) : null}
      <Tooltip label={removeLabel}>
        <ActionIcon size="xs" variant="subtle" color="red" aria-label={removeLabel} onClick={onRemove}>
          <IconTrash size={12} />
        </ActionIcon>
      </Tooltip>
    </Group>
  )
}

export function MarkersDrawer({
  opened,
  onClose,
  form,
  patch,
  errors,
  defaults,
  saving,
  dirty,
  hasErrors,
  checking,
  onSave,
}) {
  const [tab, setTab] = useState('markers')

  if (!form) return null

  const defaultMarkerIds = new Set((defaults?.markers ?? []).map((entry) => entry.id))
  const defaultOpenerIds = new Set((defaults?.openers ?? []).map((entry) => entry.id))
  const markerIds = new Set(form.markers.map((entry) => entry.id))
  const openerIds = new Set(form.openers.map((entry) => entry.id))
  const missingMarkers = (defaults?.markers ?? []).filter((entry) => !markerIds.has(entry.id))
  const missingOpeners = (defaults?.openers ?? []).filter((entry) => !openerIds.has(entry.id))
  const problemCount = Object.keys(errors).length

  function updateMarker(index, value) {
    patch((current) => ({
      ...current,
      markers: updateAt(current.markers, index, { ...value, inherited: value.inherited === true }),
    }))
  }

  function updateDetect(index, value) {
    updateMarker(index, { detect: { ...form.openers[index].detect, ...value } })
  }

  function updateOpener(index, value) {
    patch((current) => ({
      ...current,
      openers: updateAt(current.openers, index, { ...value, inherited: value.inherited === true }),
    }))
  }

  function addMarker() {
    const id = uniqueId('custom-', new Set([...markerIds, ...defaultMarkerIds]))
    patch((current) => ({
      ...current,
      markers: [...current.markers, { ...emptyMarker(), id }],
    }))
  }

  function addOpener() {
    const id = uniqueId('custom-app-', new Set([...openerIds, ...defaultOpenerIds]))
    patch((current) => ({
      ...current,
      openers: [
        ...current.openers,
        { ...emptyOpener(), id, detect: { kind: 'binary', names: [], paths: [] } },
      ],
    }))
  }

  function restoreMarkers() {
    patch((current) => ({
      ...current,
      markers: [
        ...current.markers,
        ...missingMarkers.map((entry) => ({ ...structuredClone(entry), inherited: true })),
      ],
    }))
  }

  function restoreOpeners() {
    patch((current) => ({
      ...current,
      openers: [
        ...current.openers,
        ...missingOpeners.map((entry) => ({ ...structuredClone(entry), inherited: true })),
      ],
    }))
  }

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size={760}
      title="Markers & apps"
      padding="md"
      classNames={{ body: 'settings-drawer-body' }}
    >
      <Text size="xs" c="dimmed" mb="sm">
        Defaults still merge at scan time. Deleting a shipped entry writes a disabled stub, so a
        later update cannot bring it back unasked.
      </Text>

      {problemCount ? (
        <Alert
          color="red"
          variant="light"
          mb="sm"
          p={6}
          icon={<IconAlertCircle size={13} />}
        >
          <Text size="10px">
            {problemCount} problem{problemCount === 1 ? '' : 's'} — Save stays disabled until they
            are fixed.
          </Text>
        </Alert>
      ) : null}

      <Tabs value={tab} onChange={(value) => setTab(value ?? 'markers')}>
        <Tabs.List mb="sm">
          <Tabs.Tab value="markers">Markers · {form.markers.length}</Tabs.Tab>
          <Tabs.Tab value="apps">Apps · {form.openers.length}</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="markers">
          <Group justify="space-between" mb={6} wrap="wrap" gap={6}>
            <Text size="10px" c="dimmed">
              A folder holding one of these becomes a project. Strong markers start a row; weak
              ones only add context.
            </Text>
            <Group gap={4}>
              {missingMarkers.length ? (
                <Button
                  size="compact-xs"
                  variant="default"
                  leftSection={<IconRestore size={11} />}
                  onClick={restoreMarkers}
                >
                  Restore {missingMarkers.length}
                </Button>
              ) : null}
              <Button
                size="compact-xs"
                variant="light"
                color="orange"
                leftSection={<IconPlus size={11} />}
                onClick={addMarker}
              >
                Marker
              </Button>
            </Group>
          </Group>

          <div className="settings-entry-list">
            {form.markers.map((marker, index) => {
              const row = rowErrors(errors, 'markers', index)
              return (
                <Paper withBorder p="xs" key={`marker-${index}`} className="settings-entry">
                  <div className="settings-entry-head">
                    <TextInput
                      label="Id"
                      size="xs"
                      value={marker.id}
                      error={row.id}
                      spellCheck={false}
                      onChange={(event) => updateMarker(index, { id: event.currentTarget.value })}
                    />
                    <TextInput
                      label="Label"
                      size="xs"
                      value={marker.label}
                      error={row.label}
                      onChange={(event) => updateMarker(index, { label: event.currentTarget.value })}
                    />
                    <RowActions
                      inherited={Boolean(marker.inherited)}
                      custom={!defaultMarkerIds.has(marker.id)}
                      canReset={defaultMarkerIds.has(marker.id) && !marker.inherited}
                      onReset={() =>
                        updateMarker(index, {
                          ...structuredClone(
                            defaults.markers.find((entry) => entry.id === marker.id),
                          ),
                          inherited: true,
                        })
                      }
                      onRemove={() =>
                        patch((current) => ({
                          ...current,
                          markers: current.markers.filter((_, at) => at !== index),
                        }))
                      }
                      removeLabel={`Remove ${marker.label || marker.id || 'marker'}`}
                    />
                  </div>

                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={8} mt={6}>
                    <Select
                      label="Kind"
                      size="xs"
                      data={MARKER_KINDS}
                      value={marker.kind}
                      error={row.kind}
                      allowDeselect={false}
                      onChange={(value) => updateMarker(index, { kind: value ?? 'dir' })}
                    />
                    <Select
                      label="Strength"
                      size="xs"
                      data={STRENGTHS}
                      value={marker.strength ?? 'strong'}
                      error={row.strength}
                      allowDeselect={false}
                      onChange={(value) => updateMarker(index, { strength: value ?? 'strong' })}
                    />
                    <TextInput
                      label="Names"
                      description="Comma-separated; globs allowed"
                      size="xs"
                      value={joinList(marker.names)}
                      error={row.names}
                      spellCheck={false}
                      onChange={(event) =>
                        updateMarker(index, { names: splitList(event.currentTarget.value) })
                      }
                      className="settings-entry-wide"
                    />
                    <NumberInput
                      label="Weight"
                      size="xs"
                      value={marker.weight}
                      error={row.weight}
                      allowDecimal={false}
                      onChange={(value) =>
                        updateMarker(index, { weight: Number(value) || 0 })
                      }
                    />
                    <ColorSelect
                      value={marker.color ?? 'gray'}
                      error={row.color}
                      onChange={(value) => updateMarker(index, { color: value })}
                    />
                    <MultiSelect
                      label="Preferred apps"
                      description="Sorted first for projects with this marker"
                      size="xs"
                      searchable
                      hidePickedOptions
                      data={form.openers.map((entry) => ({
                        value: entry.id,
                        label: entry.label || entry.id,
                      }))}
                      value={marker.openers ?? []}
                      error={row.openers}
                      onChange={(value) => updateMarker(index, { openers: value })}
                      className="settings-entry-wide"
                    />
                  </SimpleGrid>
                </Paper>
              )
            })}
          </div>
        </Tabs.Panel>

        <Tabs.Panel value="apps">
          <Group justify="space-between" mb={6} wrap="wrap" gap={6}>
            <Text size="10px" c="dimmed">
              Detection decides where an app shows up. A spawn app runs its executable with the
              folder as an argument; {'{path}'} is replaced.
            </Text>
            <Group gap={4}>
              {missingOpeners.length ? (
                <Button
                  size="compact-xs"
                  variant="default"
                  leftSection={<IconRestore size={11} />}
                  onClick={restoreOpeners}
                >
                  Restore {missingOpeners.length}
                </Button>
              ) : null}
              <Button
                size="compact-xs"
                variant="light"
                color="orange"
                leftSection={<IconPlus size={11} />}
                onClick={addOpener}
              >
                App
              </Button>
            </Group>
          </Group>

          <div className="settings-entry-list">
            {form.openers.map((opener, index) => {
              const row = rowErrors(errors, 'openers', index)
              const handler = opener.handler ?? 'spawn'
              const detect = opener.detect ?? { kind: 'always' }
              return (
                <Paper withBorder p="xs" key={`opener-${index}`} className="settings-entry">
                  <div className="settings-entry-head">
                    <TextInput
                      label="Id"
                      size="xs"
                      value={opener.id}
                      error={row.id}
                      spellCheck={false}
                      onChange={(event) => updateOpener(index, { id: event.currentTarget.value })}
                    />
                    <TextInput
                      label="Label"
                      size="xs"
                      value={opener.label}
                      error={row.label}
                      onChange={(event) => updateOpener(index, { label: event.currentTarget.value })}
                    />
                    <RowActions
                      inherited={Boolean(opener.inherited)}
                      custom={!defaultOpenerIds.has(opener.id)}
                      canReset={defaultOpenerIds.has(opener.id) && !opener.inherited}
                      onReset={() =>
                        updateOpener(index, {
                          ...structuredClone(
                            defaults.openers.find((entry) => entry.id === opener.id),
                          ),
                          inherited: true,
                        })
                      }
                      onRemove={() =>
                        patch((current) => ({
                          ...current,
                          openers: current.openers.filter((_, at) => at !== index),
                        }))
                      }
                      removeLabel={`Remove ${opener.label || opener.id || 'app'}`}
                    />
                  </div>

                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={8} mt={6}>
                    <Select
                      label="Handler"
                      size="xs"
                      data={HANDLERS}
                      value={handler}
                      allowDeselect={false}
                      onChange={(value) => updateOpener(index, { handler: value ?? 'spawn' })}
                    />
                    <Select
                      label="Detect"
                      size="xs"
                      data={DETECT_KINDS}
                      value={detect.kind}
                      error={row['detect.kind']}
                      allowDeselect={false}
                      onChange={(value) =>
                        updateOpener(index, {
                          detect: { ...detect, kind: value ?? 'always' },
                        })
                      }
                    />
                    <Select
                      label="Icon"
                      size="xs"
                      data={APP_ICONS}
                      value={opener.icon ?? 'app'}
                      allowDeselect={false}
                      onChange={(value) => updateOpener(index, { icon: value ?? 'app' })}
                    />
                    <ColorSelect
                      value={opener.color ?? 'gray'}
                      onChange={(value) => updateOpener(index, { color: value })}
                    />
                    <NumberInput
                      label="Rank"
                      description="Lower sorts first"
                      size="xs"
                      value={opener.rank}
                      error={row.rank}
                      allowDecimal={false}
                      onChange={(value) => updateOpener(index, { rank: Number(value) || 0 })}
                    />

                    {detect.kind === 'binary' ? (
                      <>
                        <TextInput
                          label="Command names"
                          description="Comma-separated, looked up on PATH"
                          size="xs"
                          value={joinList(detect.names)}
                          error={row.detect}
                          spellCheck={false}
                          onChange={(event) =>
                            updateDetect(index, { names: splitList(event.currentTarget.value) })
                          }
                          className="settings-entry-wide"
                        />
                        <TextInput
                          label="Known paths"
                          description="Comma-separated absolute paths"
                          size="xs"
                          value={joinList(detect.paths)}
                          spellCheck={false}
                          onChange={(event) =>
                            updateDetect(index, { paths: splitList(event.currentTarget.value) })
                          }
                          className="settings-entry-wide"
                        />
                      </>
                    ) : null}

                    {detect.kind === 'bundle' ? (
                      <TextInput
                        label="Bundle path"
                        size="xs"
                        value={detect.path ?? ''}
                        error={row['detect.path']}
                        spellCheck={false}
                        onChange={(event) => updateDetect(index, { path: event.currentTarget.value })}
                        className="settings-entry-wide"
                      />
                    ) : null}

                    {handler === 'spawn' ? (
                      <>
                        <TextInput
                          label="Executable"
                          size="xs"
                          value={opener.bin ?? ''}
                          error={row.bin}
                          spellCheck={false}
                          onChange={(event) => updateOpener(index, { bin: event.currentTarget.value })}
                          className="settings-entry-wide"
                        />
                        <Textarea
                          label="Arguments"
                          description="One per line; {path} is the project folder"
                          size="xs"
                          autosize
                          minRows={2}
                          maxRows={4}
                          value={argvToText(opener.args)}
                          error={row.args}
                          spellCheck={false}
                          onChange={(event) =>
                            updateOpener(index, { args: textToArgv(event.currentTarget.value) })
                          }
                          className="settings-entry-wide"
                        />
                      </>
                    ) : null}
                  </SimpleGrid>

                  {detect.kind === 'openchamber' ? (
                    <Text size="9.5px" c="dimmed" mt={4}>
                      Uses the desktop server's port; no launch command is stored.
                    </Text>
                  ) : null}
                </Paper>
              )
            })}
          </div>
        </Tabs.Panel>
      </Tabs>

      <Group justify="space-between" mt="md" className="settings-drawer-footer" gap={8}>
        <Text size="10px" c={hasErrors ? 'red' : dirty ? 'orange.7' : 'dimmed'}>
          {hasErrors
            ? 'Fix the problems above to save'
            : checking
              ? 'Checking…'
              : dirty
                ? 'Unsaved changes'
                : 'In sync'}
        </Text>
        <Group gap={6}>
          <Button size="compact-sm" variant="default" onClick={onClose}>
            Close
          </Button>
          <Button
            size="compact-sm"
            color="orange"
            leftSection={<IconDeviceFloppy size={13} />}
            loading={saving}
            disabled={!dirty || hasErrors || checking}
            onClick={onSave}
          >
            Save all
          </Button>
        </Group>
      </Group>
    </Drawer>
  )
}

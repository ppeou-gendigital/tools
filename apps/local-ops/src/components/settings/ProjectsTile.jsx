import { useEffect, useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  NumberInput,
  Pill,
  SegmentedControl,
  Skeleton,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconAlertCircle,
  IconBraces,
  IconCheck,
  IconDeviceFloppy,
  IconFolder,
  IconFolderSearch,
  IconListDetails,
  IconPlus,
  IconRefresh,
  IconRestore,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import { useProjectsConfig } from '../../hooks/useProjectsConfig.js'
import {
  addFolder,
  displayFolder,
  errorIndex,
  pathKey,
  removeAt,
  summarizeConfig,
} from '../../lib/projectConfig.js'
import { MarkersDrawer } from './MarkersDrawer.jsx'
import { JsonDrawer } from './JsonDrawer.jsx'

function FolderRows({ list, kind, errors, missing, onRemove }) {
  if (!list.length) {
    return (
      <Text size="10px" c="dimmed">
        {kind === 'roots' ? 'No roots yet; add one below.' : 'No one-off folders.'}
      </Text>
    )
  }

  return (
    <div className="settings-list">
      {list.map((entry, index) => {
        const absent = missing.has(pathKey(entry.path))
        return (
          <div className="settings-folder" key={`${kind}-${entry.path}-${index}`}>
            <IconFolder size={12} className="settings-folder-icon" />
            <div className="settings-folder-main">
              <Text size="11px" fw={600} className="settings-folder-label">
                {displayFolder(entry)}
              </Text>
              <Text
                size="9.5px"
                c="dimmed"
                className="mono settings-folder-path"
                title={entry.path}
              >
                {entry.path}
              </Text>
            </div>
            {absent ? (
              <Tooltip label="Folder not found — saved anyway">
                <IconAlertTriangle
                  size={12}
                  color="var(--mantine-color-yellow-6)"
                  aria-label="Folder not found"
                />
              </Tooltip>
            ) : null}
            {errors[`${kind}[${index}].path`] ? (
              <Tooltip label={errors[`${kind}[${index}].path`]}>
                <IconAlertCircle size={12} color="var(--mantine-color-red-6)" />
              </Tooltip>
            ) : null}
            <ActionIcon
              size="xs"
              variant="subtle"
              color="gray"
              aria-label={`Remove ${entry.path}`}
              onClick={() => onRemove(kind, index)}
            >
              <IconX size={11} />
            </ActionIcon>
          </div>
        )
      })}
    </div>
  )
}

export function ProjectsTile({ client, onDirtyChange }) {
  const config = useProjectsConfig(client)
  const {
    view,
    form,
    loading,
    error,
    saving,
    dirty,
    checking,
    errors,
    hasErrors,
    warnings,
    conflict,
    notice,
    pickError,
    picking,
    patch,
    revert,
    reload,
    saveForm,
    reset,
    pickFolder,
  } = config

  const [target, setTarget] = useState('roots')
  const [path, setPath] = useState('')
  const [addError, setAddError] = useState('')
  const [ignore, setIgnore] = useState('')
  const [ignoreError, setIgnoreError] = useState('')
  const [drawer, setDrawer] = useState(null)

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  useEffect(
    () => () => {
      onDirtyChange?.(false)
    },
    [onDirtyChange],
  )

  const warningIndex = useMemo(() => errorIndex(warnings), [warnings])
  const missing = useMemo(() => {
    const next = new Set()
    for (const [field, message] of Object.entries(warningIndex)) {
      const match = field.match(/^(roots|includes)\[(\d+)\]\.path$/)
      if (match && /not found/i.test(message)) {
        const entry = form?.[match[1]]?.[Number(match[2])]
        if (entry) next.add(pathKey(entry.path))
      }
    }
    for (const entry of [...(form?.roots ?? []), ...(form?.includes ?? [])]) {
      if (entry.exists === false) next.add(pathKey(entry.path))
    }
    return next
  }, [warningIndex, form])

  function updateList(kind, updater) {
    patch((current) => ({ ...current, [kind]: updater(current[kind]) }))
  }

  function removeFolder(kind, index) {
    updateList(kind, (list) => removeAt(list, index))
    setAddError('')
  }

  function commitPath(value) {
    if (!form) return false
    const result = addFolder(form[target], value)
    if (result.error) {
      setAddError(result.error)
      return false
    }
    patch((current) => ({ ...current, [target]: result.list }))
    setPath('')
    setAddError('')
    return true
  }

  async function choose() {
    setAddError('')
    const chosen = await pickFolder(path || undefined)
    if (!chosen) return
    commitPath(chosen)
  }

  function addIgnore(event) {
    event.preventDefault()
    if (!form) return
    const value = ignore.trim()
    if (!value) return
    if (/[/\\]/.test(value)) {
      setIgnoreError('Use a folder name, not a path')
      return
    }
    if (form.ignores.some((entry) => entry.toLowerCase() === value.toLowerCase())) {
      setIgnoreError('Already ignored')
      return
    }
    patch((current) => ({ ...current, ignores: [...current.ignores, value] }))
    setIgnore('')
    setIgnoreError('')
  }

  function removeIgnore(index) {
    updateList('ignores', (list) => list.filter((_, at) => at !== index))
  }

  function resetConfig() {
    const ok = window.confirm(
      'Remove projects.json and go back to the shipped defaults? A .bak copy is kept.',
    )
    if (ok) reset()
  }

  const counts = `${form?.markers?.length ?? 0} markers · ${form?.openers?.length ?? 0} apps`
  const saveDisabled = !dirty || hasErrors || checking || saving

  return (
    <div className="settings-lane">
      <section className="settings-tile settings-projects" aria-labelledby="settings-projects">
        <div className="settings-tile-head">
          <h2 className="settings-tile-title" id="settings-projects">
            Projects
          </h2>
          {view ? (
            <Badge variant="light" color={view.exists ? 'orange' : 'gray'} ml="auto">
              {view.exists ? 'projects.json' : 'defaults'}
            </Badge>
          ) : null}
        </div>

        {loading && !form ? (
          <>
            <Skeleton height={16} />
            <Skeleton height={60} />
            <Skeleton height={16} />
          </>
        ) : error ? (
          <Alert color="red" variant="light" icon={<IconAlertTriangle size={14} />}>
            <Text size="10px">{error.message}</Text>
            {error.status === 401 ? (
              <Text size="10px" mt={4}>
                The stored token no longer matches; update the Connection tile.
              </Text>
            ) : null}
            <Button
              size="compact-xs"
              variant="subtle"
              color="red"
              mt={6}
              leftSection={<IconRefresh size={11} />}
              onClick={reload}
            >
              Retry
            </Button>
          </Alert>
        ) : form ? (
          <>
            <Text size="10px" c="dimmed" className="settings-tile-note">
              {summarizeConfig(view)} · saved to{' '}
              <span className="mono">{view?.label ?? 'projects.json'}</span>
            </Text>

            {conflict?.source === 'form' ? (
              <Alert
                color="yellow"
                variant="light"
                icon={<IconAlertTriangle size={13} />}
                title="The file changed on disk"
              >
                <Text size="10px">{conflict.message}</Text>
                <Group gap={4} mt={6}>
                  <Button size="compact-xs" variant="default" onClick={reload}>
                    Reload
                  </Button>
                  <Button
                    size="compact-xs"
                    color="red"
                    onClick={() => saveForm({ force: true })}
                  >
                    Overwrite
                  </Button>
                </Group>
              </Alert>
            ) : null}

            {notice ? (
              <Alert
                color={notice.tone === 'error' ? 'red' : 'green'}
                variant="light"
                p={5}
                icon={
                  notice.tone === 'error' ? (
                    <IconAlertTriangle size={12} />
                  ) : (
                    <IconCheck size={12} />
                  )
                }
                withCloseButton
                onClose={() => config.setNotice(null)}
                classNames={{ closeButton: 'settings-alert-close' }}
              >
                <Text size="10px">{notice.message}</Text>
              </Alert>
            ) : null}

            <div className="settings-section">
              <div className="settings-section-head">
                <span className="settings-section-title">
                  Scan roots <span className="settings-count">{form.roots.length}</span>
                </span>
              </div>
              <FolderRows
                list={form.roots}
                kind="roots"
                errors={errors}
                missing={missing}
                onRemove={removeFolder}
              />
            </div>

            <div className="settings-section">
              <div className="settings-section-head">
                <span className="settings-section-title">
                  One-off folders <span className="settings-count">{form.includes.length}</span>
                </span>
              </div>
              <FolderRows
                list={form.includes}
                kind="includes"
                errors={errors}
                missing={missing}
                onRemove={removeFolder}
              />
            </div>

            <div className="settings-add">
              <TextInput
                size="xs"
                value={path}
                placeholder={target === 'roots' ? '~/codes/another' : '/path/to/one/project'}
                aria-label="Folder path to add"
                error={addError || undefined}
                onChange={(event) => {
                  setPath(event.currentTarget.value)
                  if (addError) setAddError('')
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    commitPath(path)
                  }
                }}
              />
              <Group gap={4} wrap="wrap" align="center">
                <SegmentedControl
                  size="xs"
                  value={target}
                  onChange={setTarget}
                  data={[
                    { value: 'roots', label: 'Root' },
                    { value: 'includes', label: 'Include' },
                  ]}
                  className="settings-target"
                />
                <Button
                  size="compact-xs"
                  variant="default"
                  leftSection={<IconFolderSearch size={11} />}
                  loading={picking}
                  onClick={choose}
                >
                  Choose…
                </Button>
                <Button
                  size="compact-xs"
                  variant="light"
                  color="orange"
                  leftSection={<IconPlus size={11} />}
                  onClick={() => commitPath(path)}
                >
                  Add
                </Button>
              </Group>
              {pickError ? (
                <Text size="9.5px" c="red">
                  {pickError}
                </Text>
              ) : null}
              <Text size="9.5px" c="dimmed">
                Roots are scanned {form.depth} levels deep; an include is one exact project folder.
              </Text>
            </div>

            <Group gap={6} align="center" wrap="nowrap" mt={2}>
              <Text size="9.5px" fw={700} tt="uppercase" c="dimmed">
                Depth
              </Text>
              <NumberInput
                size="xs"
                min={1}
                max={5}
                clampBehavior="strict"
                allowDecimal={false}
                value={form.depth}
                error={errors.depth ?? undefined}
                onChange={(value) =>
                  patch((current) => ({
                    ...current,
                    depth: typeof value === 'number' ? value : Number(value) || 1,
                  }))
                }
                className="settings-depth"
              />
              <Text size="9.5px" c="dimmed">
                levels under each root
              </Text>
            </Group>

            <div className="settings-section">
              <div className="settings-section-head">
                <span className="settings-section-title">
                  Ignore <span className="settings-count">{form.ignores.length}</span>
                </span>
                <Text size="9.5px" c="dimmed" ml="auto">
                  folder names, any depth
                </Text>
              </div>
              <div className="settings-chips">
                {form.ignores.map((entry, index) => (
                  <Pill
                    key={`${entry}-${index}`}
                    withRemoveButton
                    onRemove={() => removeIgnore(index)}
                    size="xs"
                  >
                    {entry}
                  </Pill>
                ))}
              </div>
              <TextInput
                size="xs"
                value={ignore}
                placeholder="Add a folder name"
                aria-label="Ignore a folder name"
                error={ignoreError || errors.ignores || undefined}
                onChange={(event) => {
                  setIgnore(event.currentTarget.value)
                  if (ignoreError) setIgnoreError('')
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') addIgnore(event)
                }}
                leftSection={
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="gray"
                    aria-label="Add ignore"
                    onClick={addIgnore}
                  >
                    <IconPlus size={10} />
                  </ActionIcon>
                }
              />
            </div>

            <div className="settings-rule-links">
              <Button
                size="compact-xs"
                variant="default"
                leftSection={<IconListDetails size={11} />}
                onClick={() => setDrawer('markers')}
              >
                Markers &amp; apps
              </Button>
              <Button
                size="compact-xs"
                variant="default"
                leftSection={<IconBraces size={11} />}
                onClick={() => setDrawer('json')}
              >
                JSON
              </Button>
              <Text size="9.5px" c="dimmed" className="settings-rule-count">
                {counts}
              </Text>
            </div>

            {Object.keys(errors).length ? (
              <Alert color="red" variant="light" p={6} icon={<IconAlertCircle size={12} />}>
                <Text size="10px" fw={600}>
                  {Object.keys(errors).length} problem{Object.keys(errors).length === 1 ? '' : 's'}
                </Text>
                {Object.values(errors)
                  .slice(0, 4)
                  .map((message, index) => (
                    <Text size="9.5px" key={`${message}-${index}`}>
                      {message}
                    </Text>
                  ))}
                {Object.keys(errors).length > 4 ? (
                  <Text size="9.5px" c="dimmed">
                    and {Object.keys(errors).length - 4} more
                  </Text>
                ) : null}
              </Alert>
            ) : checking ? (
              <Text size="9.5px" c="dimmed">
                Checking…
              </Text>
            ) : warnings.length ? (
              <Text size="9.5px" c="yellow.7" title={warnings.map((entry) => entry.message).join('\n')}>
                {warnings.length} warning{warnings.length === 1 ? '' : 's'} ·{' '}
                {warnings[0].message}
              </Text>
            ) : null}

            <Group gap={5} wrap="wrap" className="settings-save-row">
              <Button
                size="compact-xs"
                variant="filled"
                color="orange"
                leftSection={<IconDeviceFloppy size={11} />}
                loading={saving}
                disabled={saveDisabled}
                aria-label="Save projects config"
                onClick={() => saveForm()}
              >
                Save
              </Button>
              <Button
                size="compact-xs"
                variant="default"
                leftSection={<IconRestore size={11} />}
                disabled={!dirty || saving}
                aria-label="Revert projects changes"
                onClick={revert}
              >
                Revert
              </Button>
              <Tooltip label="Delete projects.json and use the shipped defaults">
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  color="red"
                  aria-label="Reset projects config"
                  disabled={saving || !view?.exists}
                  onClick={resetConfig}
                >
                  <IconTrash size={12} />
                </ActionIcon>
              </Tooltip>
              <Text size="9.5px" c={dirty ? 'orange.7' : 'dimmed'} ml="auto">
                {dirty ? 'Unsaved changes' : 'In sync'}
              </Text>
            </Group>
          </>
        ) : null}
      </section>

      <MarkersDrawer
        opened={drawer === 'markers'}
        onClose={() => setDrawer(null)}
        form={form}
        patch={patch}
        errors={errors}
        defaults={view?.defaults}
        saving={saving}
        dirty={dirty}
        hasErrors={hasErrors}
        checking={checking}
        onSave={() => saveForm()}
      />

      <JsonDrawer
        opened={drawer === 'json'}
        onClose={() => setDrawer(null)}
        view={view}
        form={form}
        config={config}
      />
    </div>
  )
}

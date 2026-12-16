import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Drawer,
  Group,
  Tabs,
  Text,
  Textarea,
} from '@mantine/core'
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheck,
  IconDeviceFloppy,
  IconRefresh,
  IconShieldLock,
} from '@tabler/icons-react'
import { effectiveJson } from '../../lib/projectConfig.js'

export function JsonDrawer({ opened, onClose, view, form, config }) {
  const [tab, setTab] = useState('file')
  const [text, setText] = useState('')
  const [check, setCheck] = useState(null)
  const [checking, setChecking] = useState(false)

  const savedText = view?.text ?? ''

  useEffect(() => {
    if (!opened) return
    setText(savedText)
    setCheck(null)
    // Re-sync only when the drawer opens, so an edit made while it is closed
    // in another editor is still shown with its hash conflict.
  }, [opened]) // eslint-disable-line react-hooks/exhaustive-deps

  const parseError = useMemo(() => {
    try {
      JSON.parse(text.trim() ? text : '{}')
      return ''
    } catch (error) {
      return error.message
    }
  }, [text])

  const dirty = text !== savedText
  const effective = useMemo(() => (form ? effectiveJson(form) : ''), [form])

  function payload() {
    return text.trim() ? text : '{}'
  }

  async function runCheck() {
    setChecking(true)
    const result = await config.checkText(payload())
    setCheck(result)
    setChecking(false)
  }

  async function save(force = false) {
    const next = await config.saveText(payload(), { force })
    if (next) {
      setText(next.text ?? '')
      setCheck({ errors: [], warnings: [] })
      return
    }
    // A 400 carries field errors; show them here instead of leaving the tile
    // notice hidden behind the drawer. A 409 already has its own alert.
    if (!config.conflict) await runCheck()
  }

  async function reloadDisk() {
    const next = await config.reload()
    setText(next?.text ?? '')
    setCheck(null)
  }

  const errors = check?.errors ?? []
  const warnings = check?.warnings ?? []

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size={760}
      title="projects.json"
      padding="md"
      classNames={{ body: 'settings-drawer-body' }}
    >
      <Alert
        color="blue"
        variant="light"
        mb="sm"
        p={6}
        icon={<IconShieldLock size={13} />}
      >
        <Text size="10px">
          This file holds overrides only; the shipped markers and apps still merge on top. The
          Effective tab shows what the scanner actually uses.
        </Text>
      </Alert>

      <Group justify="space-between" align="center" mb={6} gap={8} wrap="wrap">
        <Text size="10px" c="dimmed" className="mono settings-json-path">
          {view?.label ?? 'projects.json'}
          {view?.exists ? '' : ' · does not exist yet'}
        </Text>
        <Text size="10px" c={dirty ? 'orange.7' : 'dimmed'}>
          {dirty ? 'Unsaved edits' : view?.exists ? 'In sync with disk' : 'Empty defaults'}
        </Text>
      </Group>

      {config.conflict?.source === 'text' ? (
        <Alert
          color="yellow"
          variant="light"
          mb="sm"
          p={6}
          icon={<IconAlertTriangle size={13} />}
          title="The file changed on disk"
        >
          <Text size="10px">{config.conflict.message}</Text>
          <Group gap={4} mt={6}>
            <Button
              size="compact-xs"
              variant="default"
              leftSection={<IconRefresh size={11} />}
              onClick={reloadDisk}
            >
              Reload disk
            </Button>
            <Button size="compact-xs" color="red" onClick={() => save(true)}>
              Overwrite
            </Button>
          </Group>
        </Alert>
      ) : null}

      <Tabs value={tab} onChange={(value) => setTab(value ?? 'file')}>
        <Tabs.List mb="sm">
          <Tabs.Tab value="file">File</Tabs.Tab>
          <Tabs.Tab value="effective">Effective</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="file">
          <Textarea
            value={text}
            onChange={(event) => {
              setText(event.currentTarget.value)
              if (check) setCheck(null)
            }}
            autosize
            minRows={18}
            maxRows={30}
            spellCheck={false}
            classNames={{ input: 'settings-json-input' }}
            placeholder={'{\n  "depth": 3\n}'}
            error={parseError || undefined}
            aria-label="projects.json contents"
          />

          {errors.length ? (
            <Alert
              color="red"
              variant="light"
              mt="sm"
              p={6}
              icon={<IconAlertCircle size={13} />}
            >
              {errors.slice(0, 6).map((entry, index) => (
                <Text size="10px" key={`${entry.field}-${index}`}>
                  <span className="mono">{entry.field}</span>: {entry.message}
                </Text>
              ))}
              {errors.length > 6 ? (
                <Text size="10px" c="dimmed">
                  and {errors.length - 6} more
                </Text>
              ) : null}
            </Alert>
          ) : null}

          {warnings.length ? (
            <Alert
              color="yellow"
              variant="light"
              mt="sm"
              p={6}
              icon={<IconAlertTriangle size={12} />}
            >
              {warnings.slice(0, 4).map((entry, index) => (
                <Text size="10px" key={`${entry.field}-${index}`}>
                  {entry.message}
                </Text>
              ))}
            </Alert>
          ) : null}

          {check && !errors.length && !warnings.length ? (
            <Alert
              color="green"
              variant="light"
              mt="sm"
              p={6}
              icon={<IconCheck size={13} />}
            >
              <Text size="10px">Valid — ready to save.</Text>
            </Alert>
          ) : null}
        </Tabs.Panel>

        <Tabs.Panel value="effective">
          <Text size="10px" c="dimmed" mb={6}>
            Defaults merged with the current draft. Read-only; edit the File tab to change it.
          </Text>
          <pre className="settings-json-view">{effective}</pre>
        </Tabs.Panel>
      </Tabs>

      <Group justify="space-between" mt="md" className="settings-drawer-footer" gap={8} wrap="wrap">
        <Text size="10px" c="dimmed">
          Checked by the server before writing; the previous file is kept as .bak.
        </Text>
        <Group gap={6}>
          <Button
            size="compact-sm"
            variant="default"
            leftSection={<IconCheck size={13} />}
            loading={checking}
            onClick={runCheck}
          >
            Check
          </Button>
          <Button
            size="compact-sm"
            color="orange"
            leftSection={<IconDeviceFloppy size={13} />}
            loading={config.saving}
            disabled={Boolean(parseError) || errors.length > 0}
            onClick={() => save(false)}
          >
            Save
          </Button>
          <Button size="compact-sm" variant="subtle" color="gray" onClick={onClose}>
            Close
          </Button>
        </Group>
      </Group>
    </Drawer>
  )
}

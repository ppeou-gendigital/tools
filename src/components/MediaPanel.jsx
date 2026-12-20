import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Group,
  SegmentedControl,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconRefresh,
  IconSearch,
  IconX,
} from '@tabler/icons-react'
import { sendMediaMessage } from '../lib/media/client.js'
import { MediaDetail } from './MediaDetail.jsx'
import { MediaRow } from './MediaRow.jsx'

const KIND_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'image', label: 'Images' },
  { value: 'video', label: 'Videos' },
  { value: 'audio', label: 'Audio' },
  { value: 'background', label: 'BG' },
]

export function MediaPanel() {
  const tabId = useMemo(() => {
    try {
      return chrome.devtools.inspectedWindow.tabId
    } catch {
      return null
    }
  }, [])

  const [frames, setFrames] = useState([])
  const [reachable, setReachable] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('all')
  const [brokenOnly, setBrokenOnly] = useState(false)
  const [lazyOnly, setLazyOnly] = useState(false)
  const [backgrounds, setBackgrounds] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [copied, setCopied] = useState('')

  const copyTimer = useRef(0)

  const refresh = useCallback(async () => {
    if (tabId == null) {
      setError('Open DevTools on a page tab to list its media.')
      return
    }

    setLoading(true)
    const response = await sendMediaMessage({
      type: 'media:list',
      tabId,
      includeBackgrounds: backgrounds,
    })
    setLoading(false)

    if (!response?.ok) {
      setError(response?.error ?? 'Could not read media from the page.')
      setFrames([])
      setReachable(!response?.unreachable)
      return
    }

    setError('')
    setReachable(response.reachable !== false)
    setFrames(Array.isArray(response.frames) ? response.frames : [])
  }, [tabId, backgrounds])

  useEffect(() => {
    refresh()

    const network = chrome.devtools?.network
    const onNavigated = () => refresh()
    network?.onNavigated?.addListener?.(onNavigated)
    return () => network?.onNavigated?.removeListener?.(onNavigated)
  }, [refresh])

  useEffect(() => () => clearTimeout(copyTimer.current), [])

  const items = useMemo(
    () =>
      frames.flatMap((frame) =>
        (frame.items ?? []).map((item) => ({
          ...item,
          frameId: frame.frameId,
          frameUrl: frame.frameUrl,
        })),
      ),
    [frames],
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return items.filter((item) => {
      if (kind === 'image' && item.kind !== 'image' && item.kind !== 'svg') {
        return false
      }
      if (kind !== 'all' && kind !== 'image' && item.kind !== kind) return false
      if (brokenOnly && !(item.flags?.broken || item.flags?.pending)) return false
      if (
        lazyOnly &&
        !(item.loading === 'lazy' || item.flags?.pending || item.flags?.placeholder)
      ) {
        return false
      }
      if (!query) return true
      return [
        item.url,
        item.damPath,
        item.alt,
        item.fileName,
        item.label,
        item.assetName,
      ]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(query))
    })
  }, [items, kind, brokenOnly, lazyOnly, search])

  const selected = useMemo(
    () => filtered.find((item) => item.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  )

  const reveal = useCallback(
    async (item) => {
      if (!item) return
      setSelectedId(item.id)
      const response = await sendMediaMessage({
        type: 'media:reveal',
        tabId,
        id: item.id,
      })
      if (!response?.ok) {
        setError('Could not reveal that element. Refresh and try again.')
      }
    },
    [tabId],
  )

  const open = useCallback(async (url) => {
    if (!url) return
    const response = await sendMediaMessage({ type: 'media:open', url })
    if (!response?.ok) {
      setError(response?.error ?? 'Could not open the media.')
    }
  }, [])

  const copy = useCallback(async (value, key) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
      clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(''), 1200)
    } catch {
      setError('The clipboard is unavailable in this context.')
    }
  }, [])

  function onListKeyDown(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    if (filtered.length === 0) return
    event.preventDefault()
    const index = filtered.findIndex((item) => item.id === selected?.id)
    const offset = event.key === 'ArrowDown' ? 1 : -1
    const next = filtered[(index + offset + filtered.length) % filtered.length]
    if (next) setSelectedId(next.id)
  }

  return (
    <div className="panel">
      <header className="panel-toolbar">
        <Group justify="space-between" gap={8} wrap="nowrap">
          <Group gap={6} wrap="nowrap">
            <Text size="sm" fw={700}>
              Media
            </Text>
            <Badge size="xs" variant="light">
              {items.length}
            </Badge>
            {frames.length > 1 ? (
              <Badge size="xs" variant="light" color="gray">
                {frames.length} frames
              </Badge>
            ) : null}
          </Group>

          <Tooltip label="Refresh from the page">
            <ActionIcon
              loading={loading}
              onClick={refresh}
              aria-label="Refresh media"
            >
              <IconRefresh size={15} />
            </ActionIcon>
          </Tooltip>
        </Group>

        <div className="panel-filters">
          <TextInput
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Filter by URL, alt or DAM path…"
            leftSection={<IconSearch size={13} />}
            rightSectionPointerEvents={search ? 'all' : 'none'}
            rightSection={
              search ? (
                <ActionIcon
                  size="xs"
                  color="gray"
                  onClick={() => setSearch('')}
                  aria-label="Clear filter"
                >
                  <IconX size={11} />
                </ActionIcon>
              ) : null
            }
            style={{ flex: '1 1 200px', minWidth: 160 }}
          />

          <SegmentedControl
            size="xs"
            value={kind}
            onChange={setKind}
            data={KIND_FILTERS}
          />

          <Switch
            size="xs"
            label="Broken"
            checked={brokenOnly}
            onChange={(event) => setBrokenOnly(event.currentTarget.checked)}
          />
          <Switch
            size="xs"
            label="Lazy"
            checked={lazyOnly}
            onChange={(event) => setLazyOnly(event.currentTarget.checked)}
          />
          <Switch
            size="xs"
            label="Backgrounds"
            checked={backgrounds}
            onChange={(event) => setBackgrounds(event.currentTarget.checked)}
          />
        </div>

        {error ? (
          <Alert color="red" variant="light" py={5} icon={<IconAlertTriangle size={13} />}>
            <Text size="xs">{error}</Text>
          </Alert>
        ) : null}

        {!reachable && !loading ? (
          <Alert color="yellow" variant="light" py={5}>
            <Text size="xs">
              AEM Jump cannot read this page. Open DevTools on an http(s) page;
              for local files enable “Allow access to file URLs” on
              chrome://extensions.
            </Text>
          </Alert>
        ) : null}
      </header>

      <div className="panel-body">
        <div className="media-list" onKeyDown={onListKeyDown} tabIndex={0}>
          {loading && items.length === 0 ? (
            <Text size="xs" c="dimmed" ta="center" py="md">
              Reading the page…
            </Text>
          ) : null}

          {!loading && filtered.length === 0 ? (
            <Text size="xs" c="dimmed" ta="center" py="md">
              {items.length === 0
                ? 'No images, videos or backgrounds found on this page.'
                : 'No media matches the current filters.'}
            </Text>
          ) : null}

          {filtered.map((item) => (
            <MediaRow
              key={item.id}
              item={item}
              selected={selected?.id === item.id}
              onSelect={(next) => setSelectedId(next.id)}
              onReveal={reveal}
            />
          ))}
        </div>

        <div className="media-detail">
          <MediaDetail
            item={selected}
            onReveal={reveal}
            onOpen={open}
            onCopy={copy}
            copied={copied}
          />
        </div>
      </div>
    </div>
  )
}

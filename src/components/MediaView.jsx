import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Group,
  SegmentedControl,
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
import { MediaRow } from './MediaRow.jsx'

const KIND_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'image', label: 'Images' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'background', label: 'BG' },
]

const POLL_MS = 4000
const HIGHLIGHT_DELAY = 80

function flatten(frames) {
  return frames.flatMap((frame) =>
    (frame.items ?? []).map((item) => ({
      ...item,
      frameId: frame.frameId,
      frameUrl: frame.frameUrl,
    })),
  )
}

export function MediaView({ tabId }) {
  const [items, setItems] = useState([])
  const [reachable, setReachable] = useState(true)
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('all')
  const [activeId, setActiveId] = useState(null)

  const highlightTimer = useRef(0)
  const highlightedId = useRef(null)

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (tabId == null) {
        setLoading(false)
        setError('Open the popup on a page tab to scan its media.')
        return
      }

      if (!silent) setLoading(true)
      const response = await sendMediaMessage({
        type: 'media:list',
        tabId,
        includeBackgrounds: true,
      })
      if (!silent) setLoading(false)

      if (!response?.ok) {
        setError(response?.error ?? 'Could not read media from the page.')
        setItems([])
        setReachable(!response?.unreachable)
        return
      }

      setError('')
      setReachable(response.reachable !== false)
      setReason(response.error ?? '')
      setItems(flatten(response.frames ?? []))
    },
    [tabId],
  )

  useEffect(() => {
    load()
    const timer = window.setInterval(() => load({ silent: true }), POLL_MS)
    return () => window.clearInterval(timer)
  }, [load])

  // Drop the page pointer when the popup closes or the view changes.
  useEffect(
    () => () => {
      window.clearTimeout(highlightTimer.current)
      sendMediaMessage({ type: 'media:highlight', tabId, on: false })
    },
    [tabId],
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return items.filter((item) => {
      if (kind === 'image' && item.kind !== 'image' && item.kind !== 'svg') {
        return false
      }
      if (kind !== 'all' && kind !== 'image' && item.kind !== kind) return false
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
  }, [items, kind, search])

  function highlight(item) {
    if (item.id === highlightedId.current) return
    highlightedId.current = item.id
    setActiveId(item.id)
    window.clearTimeout(highlightTimer.current)
    highlightTimer.current = window.setTimeout(() => {
      sendMediaMessage({
        type: 'media:highlight',
        tabId,
        id: item.id,
        on: true,
      })
    }, HIGHLIGHT_DELAY)
  }

  function clearHighlight() {
    window.clearTimeout(highlightTimer.current)
    if (highlightedId.current == null) return
    highlightedId.current = null
    setActiveId(null)
    sendMediaMessage({ type: 'media:highlight', tabId, on: false })
  }

  function reveal(item) {
    sendMediaMessage({ type: 'media:reveal', tabId, id: item.id })
  }

  return (
    <div className="media-view">
      <Box px="md" pt={10} pb={6}>
        <Group justify="space-between" gap={6} wrap="nowrap">
          <Group gap={6} wrap="nowrap">
            <Text size="sm" fw={700}>
              Media
            </Text>
            <Badge size="xs" variant="light">
              {items.length}
            </Badge>
          </Group>
          <Tooltip label="Scan the page again" openDelay={200}>
            <ActionIcon
              loading={loading}
              onClick={() => load()}
              aria-label="Refresh media"
            >
              <IconRefresh size={15} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Box>

      <Box px="md" pb={6}>
        <TextInput
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
          placeholder="Filter media…"
          leftSection={<IconSearch size={13} />}
          rightSectionPointerEvents={search ? 'all' : 'none'}
          rightSection={
            search ? (
              <ActionIcon
                size="xs"
                color="gray"
                onClick={() => setSearch('')}
                aria-label="Clear media filter"
              >
                <IconX size={11} />
              </ActionIcon>
            ) : null
          }
        />

        <Box mt={6}>
          <SegmentedControl
            fullWidth
            size="xs"
            value={kind}
            onChange={setKind}
            data={KIND_FILTERS}
          />
        </Box>
      </Box>

      {error ? (
        <Box px="md" pb={6}>
          <Alert
            color="red"
            variant="light"
            py={5}
            icon={<IconAlertTriangle size={13} />}
          >
            <Text size="xs">{error}</Text>
          </Alert>
        </Box>
      ) : null}

      {!reachable && !loading ? (
        <Box px="md" pb={6}>
          <Alert color="yellow" variant="light" py={5}>
            <Text size="xs" fw={600}>
              AEM Jump cannot read this page.
            </Text>
            {reason ? (
              <Text size="10px" mt={3} style={{ wordBreak: 'break-word' }}>
                {reason}
              </Text>
            ) : null}
            <Text size="10px" mt={3} lh={1.35}>
              Reload the page after reloading the extension; for{' '}
              <code>file://</code> pages turn on “Allow access to file URLs”,
              and set Site access to “On all sites”.
            </Text>
          </Alert>
        </Box>
      ) : null}

      <Box className="media-list" onPointerLeave={clearHighlight}>
        {loading && items.length === 0 ? (
          <Text size="xs" c="dimmed" ta="center" py="md">
            Scanning the page…
          </Text>
        ) : null}

        {!loading && filtered.length === 0 ? (
          <Text size="xs" c="dimmed" ta="center" py="md">
            {items.length === 0
              ? 'No images, videos or backgrounds on this page.'
              : 'No media matches the current filter.'}
          </Text>
        ) : null}

        {filtered.map((item) => (
          <div
            key={item.id}
            onPointerEnter={() => highlight(item)}
            onFocus={() => highlight(item)}
          >
            <MediaRow
              item={item}
              selected={activeId === item.id}
              onSelect={reveal}
              onReveal={reveal}
            />
          </div>
        ))}
      </Box>

      <Box px="md" py={5}>
        <Text size="10px" c="dimmed" lh={1.3}>
          Hover a row to point at it on the page. Click to scroll to it.
        </Text>
      </Box>
    </div>
  )
}

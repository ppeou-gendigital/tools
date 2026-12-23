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
import { sendMediaMessage } from '../../lib/media/client.js'
import { MediaPreview } from './MediaPreview.jsx'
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
  const [hoverId, setHoverId] = useState(null)
  const [pinnedId, setPinnedId] = useState(null)

  const highlightTimer = useRef(0)
  const highlightedId = useRef(null)
  const pinnedRef = useRef(null)
  const autoPinned = useRef(false)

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

      const next = flatten(response.frames ?? [])
      setItems(next)

      // Fill the preview pane on the first scan so it never sits empty next to
      // a populated list; after that the reader's pin wins.
      if (!autoPinned.current && next.length > 0) {
        autoPinned.current = true
        if (pinnedRef.current == null) {
          pinnedRef.current = next[0].id
          setPinnedId(next[0].id)
        }
      }
    },
    [tabId],
  )

  useEffect(() => {
    load()
    const timer = window.setInterval(() => load({ silent: true }), POLL_MS)
    return () => window.clearInterval(timer)
  }, [load])

  // Drop the page pointer when the popup closes or the view changes. The
  // scanner outlives the popup now that it is injected on demand, so a pagehide
  // is a second chance to clear it.
  useEffect(() => {
    const clear = () => {
      window.clearTimeout(highlightTimer.current)
      sendMediaMessage({ type: 'media:highlight', tabId, on: false })
    }
    window.addEventListener('pagehide', clear)
    return () => {
      window.removeEventListener('pagehide', clear)
      clear()
    }
  }, [tabId])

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

  const paneItem = useMemo(() => {
    const id = hoverId ?? pinnedId
    if (!id) return null
    return items.find((item) => item.id === id) ?? null
  }, [items, hoverId, pinnedId])

  function sendHighlight(item, on) {
    return sendMediaMessage({
      type: 'media:highlight',
      tabId,
      id: item?.id,
      on,
      // The popup carries its own preview pane, and a card drawn on the page
      // usually lands behind the popup. Keep the pointer box only.
      card: false,
    })
  }

  function highlight(item) {
    if (item.id === highlightedId.current) return
    highlightedId.current = item.id
    setHoverId(item.id)
    window.clearTimeout(highlightTimer.current)
    highlightTimer.current = window.setTimeout(() => {
      sendHighlight(item, true)
    }, HIGHLIGHT_DELAY)
  }

  function reveal(item) {
    pinnedRef.current = item.id
    setPinnedId(item.id)
    sendMediaMessage({ type: 'media:reveal', tabId, id: item.id })
  }

  function open(url) {
    if (!url) return
    sendMediaMessage({ type: 'media:open', url })
  }

  return (
    <div className="media-view">
      <div className="media-main">
        <Box pb={6}>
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

        <Box pb={6}>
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
          <Box pb={6}>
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
          <Box pb={6}>
            <Alert color="yellow" variant="light" py={5}>
              <Text size="xs" fw={600}>
                Local Ops cannot read this page.
              </Text>
              {reason ? (
                <Text size="10px" mt={3} style={{ wordBreak: 'break-word' }}>
                  {reason}
                </Text>
              ) : null}
              <Text size="10px" mt={3} lh={1.35}>
                Restricted pages (browser settings, the Web Store, the PDF
                viewer) cannot be scanned. For <code>file://</code> pages, allow
                file URL access for the extension.
              </Text>
            </Alert>
          </Box>
        ) : null}

        {/* Leaving the list keeps the last hovered row in the pane and on the
            page: the reader needs to reach the pane's buttons without the
            preview reverting mid-click. */}
        <Box className="media-list">
          {loading && items.length === 0 ? (
            <Text size="xs" c="dimmed" ta="center" py="md">
              Scanning the page…
            </Text>
          ) : null}

          {!loading && filtered.length === 0 ? (
            <Text size="xs" c="dimmed" ta="center" py="md">
              {items.length === 0
                ? 'No images, video, audio or backgrounds on this page.'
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
                selected={pinnedId === item.id}
                onSelect={reveal}
                onReveal={reveal}
                onOpen={open}
              />
            </div>
          ))}
        </Box>

        <Box py={5}>
          <Text size="10px" c="dimmed" lh={1.3}>
            Hover a row to point at it on the page. Click to pin it and scroll
            the page to it.
          </Text>
        </Box>
      </div>

      <MediaPreview item={paneItem} onOpen={open} />
    </div>
  )
}

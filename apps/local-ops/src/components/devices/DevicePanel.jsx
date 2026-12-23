import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Group,
  NumberInput,
  Paper,
  SegmentedControl,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconPlus,
  IconRefresh,
  IconRestore,
  IconRotate,
  IconSearch,
  IconX,
} from '@tabler/icons-react'
import { useChromeStorage } from '../../hooks/useChromeStorage.js'
import { useDeviceCatalog } from '../../hooks/useDeviceCatalog.js'
import { sendDeviceMessage } from '../../lib/devices/client.js'
import { filterCatalog, makeCustomPreset } from '../../lib/devices/schema.js'
import { DeviceGroupCard } from './DeviceGroupCard.jsx'

const MODE_HINTS = {
  auto: 'Exact on phones; larger sizes resize the window.',
  emulate: 'Exact viewport; Chrome shows a debugging banner.',
  window: 'Resizes the browser window; approximate.',
}

// Firefox and Safari ship no debugging protocol, so only a real window resize
// can reach a preset there.
const WINDOW_ONLY_HINT =
  'This browser resizes the window; exact emulation needs Chromium.'

function formatPreset(preset) {
  if (!preset) return ''
  const height = preset.height == null ? 'auto' : preset.height
  const dpr = preset.dpr && preset.dpr !== 1 ? ` · ${preset.dpr}×` : ''
  return `${preset.width} × ${height}${dpr}`
}

export function DevicePanel({ tabId }) {
  const { catalog, loading, error: catalogError, warnings, reload } =
    useDeviceCatalog()

  const [mode, setMode] = useChromeStorage('ops.deviceMode', 'auto')
  const [mobileUA, setMobileUA] = useChromeStorage('ops.deviceMobileUA', false)
  const [favorites, setFavorites] = useChromeStorage('ops.deviceFavorites', [])
  const [customSizes, setCustomSizes] = useChromeStorage(
    'ops.deviceCustomSizes',
    [],
  )
  const [collapsedOverrides, setCollapsedOverrides] = useChromeStorage(
    'ops.deviceCollapsed',
    {},
  )

  const [search, setSearch] = useState('')
  const [active, setActive] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [orientation, setOrientation] = useState('portrait')
  const [platformOs, setPlatformOs] = useState(null)
  const [emulation, setEmulation] = useState(true)
  const [serviceDown, setServiceDown] = useState(false)
  const [customWidth, setCustomWidth] = useState(390)
  const [customHeight, setCustomHeight] = useState(844)
  const searchRef = useRef(null)

  const deviceMode = ['auto', 'emulate', 'window'].includes(mode)
    ? mode
    : 'auto'
  const favoriteIds = Array.isArray(favorites) ? favorites : []
  const customList = Array.isArray(customSizes) ? customSizes : []
  // Group expand state is remembered across popup opens.
  const overrides =
    collapsedOverrides && typeof collapsedOverrides === 'object'
      ? collapsedOverrides
      : {}

  const loadState = useCallback(async () => {
    if (tabId == null) return
    const response = await sendDeviceMessage({ type: 'device:state', tabId })
    if (!response?.ok) {
      if (response?.unreachable) setServiceDown(true)
      return
    }
    setServiceDown(false)
    setActive(response.state)
    if (response.state?.orientation) setOrientation(response.state.orientation)
  }, [tabId])

  useEffect(() => {
    let alive = true
    loadState()
    sendDeviceMessage({ type: 'device:platform' }).then((response) => {
      if (!alive) return
      if (response?.ok) {
        setServiceDown(false)
        setPlatformOs(response.os)
        if (typeof response.emulation === 'boolean') {
          setEmulation(response.emulation)
        }
      } else if (response?.unreachable) {
        setServiceDown(true)
      }
    })
    return () => {
      alive = false
    }
  }, [loadState])

  // Without the debugging protocol the stored mode may still be 'auto' from a
  // Chromium session; pin it to the one mode that works here.
  useEffect(() => {
    if (emulation) return
    if (deviceMode !== 'window') setMode('window')
  }, [emulation, deviceMode, setMode])

  // `/` focuses the filter, Esc clears it, matching the board's keyboard feel.
  useEffect(() => {
    function onKeyDown(event) {
      const target = event.target
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (event.key === 'Escape' && target === searchRef.current) {
        setSearch('')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const apply = useCallback(
    async (preset, nextOrientation = orientation) => {
      if (tabId == null) {
        setError('Open the popup on a page before applying a device size.')
        return
      }

      setBusyId(preset.id)
      setError('')

      const response = await sendDeviceMessage({
        type: 'device:apply',
        tabId,
        preset,
        mode: deviceMode,
        orientation: nextOrientation,
        applyMobileUA: mobileUA,
        reload: Boolean(mobileUA),
        platform: platformOs,
        availWidth: window.screen.availWidth,
        availHeight: window.screen.availHeight,
      })

      setBusyId(null)
      if (!response?.ok) {
        if (response?.unreachable) setServiceDown(true)
        setError(response?.error ?? 'Could not apply the device size.')
        return
      }
      setServiceDown(false)
      setActive(response.state)
      setOrientation(response.state?.orientation ?? nextOrientation)
    },
    [tabId, deviceMode, mobileUA, platformOs, orientation],
  )

  const reset = useCallback(async () => {
    if (tabId == null) return
    setBusyId('reset')
    const response = await sendDeviceMessage({ type: 'device:reset', tabId })
    setBusyId(null)
    if (!response?.ok) {
      if (response?.unreachable) setServiceDown(true)
      setError(response?.error ?? 'Could not reset the page.')
      return
    }
    setServiceDown(false)
    setActive(null)
    setOrientation('portrait')
  }, [tabId])

  const allGroups = useMemo(() => {
    const groups = []
    if (customList.length > 0) {
      groups.push({
        id: 'custom',
        label: 'Custom sizes',
        icon: 'desktop',
        collapsed: false,
        presets: customList,
      })
    }
    groups.push(...(catalog?.groups ?? []))
    return groups
  }, [catalog, customList])

  const allPresets = useMemo(
    () => allGroups.flatMap((group) => group.presets),
    [allGroups],
  )

  const pinned = useMemo(
    () =>
      favoriteIds
        .map((id) => allPresets.find((preset) => preset.id === id))
        .filter(Boolean),
    [favoriteIds, allPresets],
  )

  const filtered = useMemo(
    () => filterCatalog(allGroups, search),
    [allGroups, search],
  )

  const isSearching = Boolean(search.trim())

  const activePreset = active
    ? allPresets.find((preset) => preset.id === active.presetId) ?? null
    : null
  // Resolution presets are labelled "1024 × 768"; do not print that twice.
  const activeDims = activePreset ? formatPreset(activePreset) : ''
  const showDims =
    Boolean(activePreset) &&
    activeDims !== active.label &&
    !activeDims.startsWith(`${active.label} ·`)

  function isCollapsed(group) {
    if (isSearching) return false
    return overrides[group.id] ?? group.collapsed
  }

  function toggleGroup(id) {
    const current =
      overrides[id] ?? allGroups.find((group) => group.id === id)?.collapsed
    setCollapsedOverrides((previous) => ({
      ...(previous && typeof previous === 'object' ? previous : {}),
      [id]: !current,
    }))
  }

  function toggleFavorite(id) {
    setFavorites((previous) => {
      const list = Array.isArray(previous) ? previous : []
      return list.includes(id)
        ? list.filter((entry) => entry !== id)
        : [...list, id]
    })
  }

  function rotate() {
    if (!active) {
      setError('Apply a device first, then rotate it.')
      return
    }
    const preset =
      allPresets.find((entry) => entry.id === active.presetId) ?? activePreset
    if (!preset) return
    const next = active.orientation === 'landscape' ? 'portrait' : 'landscape'
    if (next === 'landscape' && preset.height == null) {
      setError('This size has no height, so it cannot rotate.')
      return
    }
    apply(preset, next)
  }

  function addCustom() {
    try {
      const preset = makeCustomPreset({
        width: Number(customWidth),
        height: Number(customHeight),
        dpr: 2,
        mobile: Number(customWidth) <= 500,
      })
      setCustomSizes((previous) => {
        const list = Array.isArray(previous) ? previous : []
        return [
          preset,
          ...list.filter(
            (entry) =>
              entry.width !== preset.width || entry.height !== preset.height,
          ),
        ].slice(0, 12)
      })
      apply(preset)
    } catch (err) {
      setError(err.message)
    }
  }

  const pinnedGroup =
    pinned.length > 0 && !isSearching
      ? {
          id: 'pinned',
          label: 'Pinned',
          icon: 'desktop',
          collapsed: false,
          presets: pinned,
        }
      : null

  return (
    <div className="devices-view">
      <section className="devices-main">
        <div className="devices-controls">
          <SegmentedControl
            fullWidth
            size="xs"
            value={deviceMode}
            onChange={setMode}
            data={[
              { value: 'auto', label: 'Auto', disabled: !emulation },
              { value: 'emulate', label: 'Emulate', disabled: !emulation },
              { value: 'window', label: 'Window' },
            ]}
          />
          <Group justify="space-between" gap={8} wrap="nowrap" mt={6}>
            <Text size="10px" c="dimmed" lh={1.25}>
              {emulation ? MODE_HINTS[deviceMode] : WINDOW_ONLY_HINT}
            </Text>
            <Tooltip
              label="Send a mobile user agent with mobile presets, then reload the page."
              openDelay={300}
              multiline
              w={220}
            >
              <Switch
                size="xs"
                label="Mobile UA"
                labelPosition="left"
                checked={Boolean(mobileUA)}
                disabled={!emulation}
                onChange={(event) => setMobileUA(event.currentTarget.checked)}
                styles={{ label: { fontSize: 10 } }}
              />
            </Tooltip>
          </Group>
          <TextInput
            ref={searchRef}
            mt={8}
            size="xs"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Filter devices…  ( / )"
            leftSection={<IconSearch size={14} />}
            rightSectionPointerEvents={search ? 'all' : 'none'}
            rightSection={
              search ? (
                <ActionIcon
                  size="xs"
                  color="gray"
                  onClick={() => setSearch('')}
                  aria-label="Clear device filter"
                >
                  <IconX size={12} />
                </ActionIcon>
              ) : null
            }
          />
        </div>

        <div className="devices-groups">
          {serviceDown ? (
            <Alert
              color="red"
              variant="light"
              mb={8}
              py={6}
              icon={<IconAlertTriangle size={14} />}
            >
              <Text size="xs">
                The device background worker is not running. Reload the Local
                Ops extension, then open the popup again.
              </Text>
              <Button
                size="compact-xs"
                variant="light"
                color="red"
                mt={6}
                onClick={() => {
                  setError('')
                  reload()
                  loadState()
                }}
              >
                Retry
              </Button>
            </Alert>
          ) : null}

          {error ? (
            <Alert color="red" variant="light" mb={8} py={6}>
              <Text size="xs">{error}</Text>
            </Alert>
          ) : null}

          {catalogError ? (
            <Alert color="red" variant="light" mb={8} py={6}>
              <Text size="xs">{catalogError}</Text>
            </Alert>
          ) : null}

          {warnings.length > 0 && !catalogError ? (
            <Alert color="yellow" variant="light" mb={8} py={6}>
              <Text size="xs">
                {warnings.length} entr{warnings.length === 1 ? 'y' : 'ies'}{' '}
                skipped in devices.json: {warnings[0]}
              </Text>
            </Alert>
          ) : null}

          {tabId == null ? (
            <Alert color="gray" variant="light" mb={8} py={6}>
              <Text size="xs">
                Open the popup from the toolbar on a page to apply a size.
              </Text>
            </Alert>
          ) : null}

          {loading ? (
            <Text size="xs" c="dimmed" ta="center" py="md">
              Loading devices…
            </Text>
          ) : null}

          {!loading && allGroups.length > 0 ? (
            <Box className="devices-groups-list">
              {pinnedGroup ? (
                <Box className="pinned-group">
                  <DeviceGroupCard
                    group={pinnedGroup}
                    collapsed={false}
                    onToggle={() => {}}
                    activePresetId={active?.presetId}
                    favorites={favoriteIds}
                    busyId={busyId}
                    onApply={apply}
                    onToggleFavorite={toggleFavorite}
                  />
                </Box>
              ) : null}

              {filtered.map((group) => (
                <DeviceGroupCard
                  key={group.id}
                  group={group}
                  collapsed={isCollapsed(group)}
                  onToggle={() => toggleGroup(group.id)}
                  activePresetId={active?.presetId}
                  favorites={favoriteIds}
                  busyId={busyId}
                  onApply={apply}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </Box>
          ) : null}

          {!loading && filtered.length === 0 && allGroups.length > 0 ? (
            <Text size="xs" c="dimmed" ta="center" py="md">
              No devices match “{search}”.
            </Text>
          ) : null}
        </div>
      </section>

      <aside className="devices-side">
        <Paper withBorder radius="md" className="device-active" p={10}>
          <Group justify="space-between" gap={6} wrap="nowrap" mb={4}>
            <Text size="xs" fw={700} tt="uppercase" c="dimmed">
              Current size
            </Text>
            {active ? (
              <Badge size="xs" variant="light" color="green" radius="sm">
                live
              </Badge>
            ) : null}
          </Group>

          {active ? (
            <>
              <Text size="sm" fw={600} truncate>
                {active.label}
              </Text>
              <Text size="10px" c="dimmed" mb={8}>
                {showDims ? `${activeDims} · ` : ''}
                {active.mode === 'window'
                  ? 'Window resize · approximate'
                  : 'Emulated viewport · exact'}
                {active.orientation === 'landscape' ? ' · landscape' : ''}
              </Text>
              <Group gap={6} grow>
                <Button
                  size="compact-xs"
                  variant="light"
                  color="gray"
                  leftSection={<IconRotate size={12} />}
                  onClick={rotate}
                >
                  Rotate
                </Button>
                <Button
                  size="compact-xs"
                  variant="light"
                  color="gray"
                  leftSection={<IconRestore size={12} />}
                  loading={busyId === 'reset'}
                  onClick={reset}
                >
                  Reset
                </Button>
              </Group>
            </>
          ) : (
            <Text size="xs" c="dimmed">
              No size applied. Pick a device to resize this tab.
            </Text>
          )}
        </Paper>

        <Paper withBorder radius="md" className="group-card" p={10}>
          <Text size="10px" fw={700} tt="uppercase" c="dimmed" mb={6}>
            Custom size
          </Text>
          <Group gap={6} wrap="nowrap" align="flex-end">
            <NumberInput
              size="xs"
              label="Width"
              hideControls
              min={200}
              max={8000}
              value={customWidth}
              onChange={setCustomWidth}
              style={{ flex: 1 }}
              styles={{ label: { fontSize: 10 } }}
            />
            <NumberInput
              size="xs"
              label="Height"
              hideControls
              min={200}
              max={8000}
              value={customHeight}
              onChange={setCustomHeight}
              style={{ flex: 1 }}
              styles={{ label: { fontSize: 10 } }}
            />
          </Group>
          <Button
            mt={8}
            fullWidth
            size="compact-xs"
            variant="light"
            color="orange"
            leftSection={<IconPlus size={12} />}
            onClick={addCustom}
            disabled={tabId == null}
          >
            Apply custom size
          </Button>
          <Text size="10px" c="dimmed" mt={6}>
            Saved to your custom sizes.
          </Text>
        </Paper>

        <div className="devices-side-foot">
          <Group justify="space-between" gap={6} wrap="nowrap">
            <Text size="10px" c="dimmed">
              {pinned.length} pinned · {customList.length} custom
            </Text>
            <Tooltip label="Reload devices.json" openDelay={300}>
              <ActionIcon
                variant="subtle"
                color="gray"
                size="sm"
                onClick={reload}
                aria-label="Reload devices.json"
              >
                <IconRefresh size={14} />
              </ActionIcon>
            </Tooltip>
          </Group>
          <Text size="10px" c="dimmed" mt={4}>
            Catalog lives in the extension's devices.json. Edit it, then reload
            here — no rebuild needed.
          </Text>
        </div>
      </aside>
    </div>
  )
}

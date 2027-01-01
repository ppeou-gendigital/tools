import { useCallback, useEffect, useMemo, useState } from 'react'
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
  IconArrowLeft,
  IconPlus,
  IconRefresh,
  IconRestore,
  IconRotate,
  IconSearch,
  IconX,
} from '@tabler/icons-react'
import { useChromeStorage } from '../hooks/useChromeStorage.js'
import { useDeviceCatalog } from '../hooks/useDeviceCatalog.js'
import { sendDeviceMessage } from '../lib/devices/client.js'
import { filterCatalog, makeCustomPreset } from '../lib/devices/schema.js'
import { DeviceGroupCard } from './DeviceGroupCard.jsx'

const MODE_HINTS = {
  auto: 'Exact on phones; larger sizes resize the window.',
  emulate: 'Exact viewport; shows a debug banner.',
  window: 'Resizes the window; approximate.',
}

export function DevicePanel({ tabId, onBack }) {
  const { catalog, loading, error: catalogError, warnings, reload } =
    useDeviceCatalog()

  const [mode, setMode] = useChromeStorage('aemJump.deviceMode', 'auto')
  const [mobileUA, setMobileUA] = useChromeStorage(
    'aemJump.deviceMobileUA',
    false,
  )
  const [favorites, setFavorites] = useChromeStorage(
    'aemJump.deviceFavorites',
    [],
  )
  const [customSizes, setCustomSizes] = useChromeStorage(
    'aemJump.deviceCustomSizes',
    [],
  )

  const [search, setSearch] = useState('')
  const [collapsedOverrides, setCollapsedOverrides] = useChromeStorage(
    'aemJump.deviceCollapsed',
    {},
  )
  const [active, setActive] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [orientation, setOrientation] = useState('portrait')
  const [platformOs, setPlatformOs] = useState(null)
  const [serviceDown, setServiceDown] = useState(false)
  const [customWidth, setCustomWidth] = useState(390)
  const [customHeight, setCustomHeight] = useState(844)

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
      } else if (response?.unreachable) {
        setServiceDown(true)
      }
    })
    return () => {
      alive = false
    }
  }, [loadState])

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
    const preset = allPresets.find((entry) => entry.id === active.presetId)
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
      ? { id: 'pinned', label: 'Pinned', icon: 'desktop', collapsed: false, presets: pinned }
      : null

  return (
    <>
      <div className="toolbar">
        <Box px="md" pt={10} pb={6}>
          <Group gap={4} wrap="nowrap" justify="space-between">
            <Group gap={2} wrap="nowrap">
              <Tooltip label="Back to links" openDelay={300}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="md"
                  onClick={onBack}
                  aria-label="Back to links"
                >
                  <IconArrowLeft size={16} />
                </ActionIcon>
              </Tooltip>
              <Text size="sm" fw={700}>
                Device sizes
              </Text>
              {active ? (
                <Badge size="xs" variant="light" color="green" radius="sm">
                  live
                </Badge>
              ) : null}
            </Group>

            <Group gap={2} wrap="nowrap">
              <Tooltip label="Rotate" openDelay={300}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="md"
                  disabled={!active}
                  onClick={rotate}
                  aria-label="Rotate device"
                >
                  <IconRotate size={16} />
                </ActionIcon>
              </Tooltip>
              <Tooltip label="Reload devices.json" openDelay={300}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="md"
                  onClick={reload}
                  aria-label="Reload devices.json"
                >
                  <IconRefresh size={16} />
                </ActionIcon>
              </Tooltip>
            </Group>
          </Group>
        </Box>

        <Box px="md" pb={6}>
          <SegmentedControl
            fullWidth
            size="xs"
            value={deviceMode}
            onChange={setMode}
            data={[
              { value: 'auto', label: 'Auto' },
              { value: 'emulate', label: 'Emulate' },
              { value: 'window', label: 'Window' },
            ]}
          />
          <Group justify="space-between" gap={6} wrap="nowrap" mt={5}>
            <Text size="10px" c="dimmed" lh={1.25} style={{ flex: 1, minWidth: 0 }}>
              {MODE_HINTS[deviceMode]}
            </Text>
            <Tooltip
              label="Send a mobile user agent with mobile presets, then reload the page."
              openDelay={300}
              multiline
              w={220}
            >
              <span className="footer-switch">
                <Switch
                  size="xs"
                  label="Mobile UA"
                  labelPosition="left"
                  checked={Boolean(mobileUA)}
                  onChange={(event) =>
                    setMobileUA(event.currentTarget.checked)
                  }
                  styles={{ label: { fontSize: 10 } }}
                />
              </span>
            </Tooltip>
          </Group>
        </Box>

        <Box px="md" pb={8}>
          <TextInput
            size="xs"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Filter devices…"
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
        </Box>
      </div>

      <Box px="md" pb={8} className="groups-wrap">
        {serviceDown ? (
          <Alert color="red" variant="light" mb={8} py={6}>
            <Text size="xs">
              The device service worker is not running. Reload AEM Jump on
              chrome://extensions, then open the popup again.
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
              {warnings.length} entr{warnings.length === 1 ? 'y' : 'ies'} skipped
              in devices.json: {warnings[0]}
            </Text>
          </Alert>
        ) : null}

        {!tabId ? (
          <Alert color="gray" variant="light" mb={8} py={6}>
            <Text size="xs">
              Open the popup from the toolbar on a page to apply a size.
            </Text>
          </Alert>
        ) : null}

        {active ? (
          <Paper withBorder radius="md" className="device-active" p={6} mb={10}>
            <Group gap={6} wrap="nowrap" justify="space-between">
              <Box style={{ minWidth: 0 }}>
                <Text size="xs" fw={600} truncate>
                  {active.label}
                </Text>
                <Text size="10px" c="dimmed">
                  {active.mode === 'window'
                    ? 'Window resize · approximate'
                    : 'Emulated viewport · exact'}
                  {active.orientation === 'landscape' ? ' · landscape' : ''}
                </Text>
              </Box>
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
          </Paper>
        ) : null}

        {loading ? (
          <Text size="xs" c="dimmed" ta="center" py="md">
            Loading devices…
          </Text>
        ) : null}

        {!loading && allGroups.length > 0 ? (
          <Box className="groups">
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

        <Paper withBorder radius="md" className="group-card custom-card" mt={10}>
          <div className="group-head">
            <Text size="10px" fw={700} tt="uppercase" c="dimmed" px={4}>
              Custom size
            </Text>
          </div>
          <Box p={6}>
            <Group gap={4} wrap="nowrap" align="flex-end">
              <NumberInput
                size="xs"
                label="Width"
                hideControls
                min={200}
                max={8000}
                value={customWidth}
                onChange={setCustomWidth}
                style={{ width: 72 }}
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
                style={{ width: 72 }}
                styles={{ label: { fontSize: 10 } }}
              />
              <Button
                size="compact-xs"
                variant="light"
                color="orange"
                leftSection={<IconPlus size={12} />}
                onClick={addCustom}
                disabled={tabId == null}
              >
                Apply
              </Button>
            </Group>
            <Text size="10px" c="dimmed" mt={4}>
              Saved to your custom sizes. Height is optional in devices.json.
            </Text>
          </Box>
        </Paper>
      </Box>
    </>
  )
}

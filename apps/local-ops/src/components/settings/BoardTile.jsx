import { useEffect, useState } from 'react'
import { SegmentedControl, Slider, Text } from '@mantine/core'
import { useChromeStorage } from '../../hooks/useChromeStorage.js'
import {
  BOARD_PREFS,
  BOARD_PREFS_KEY,
  MAX_UNIT,
  MIN_UNIT,
  measureBoard,
} from '../../lib/board.js'
import { readGeometry } from '../../lib/boardGeometry.js'

const LANE_GAP = [
  { label: 'Auto', value: 'auto' },
  { label: '0.5×', value: '0.5' },
  { label: '1×', value: '1' },
  { label: '1.5×', value: '1.5' },
]

// How this window draws the board. The lanes, groups and tiles themselves come
// from server/layout.json; nothing here changes what the board shows.
export function BoardTile() {
  const [prefs, setPrefs] = useChromeStorage(BOARD_PREFS_KEY, BOARD_PREFS)
  const [size, setSize] = useState(() =>
    typeof window === 'undefined'
      ? { width: 1440, height: 900 }
      : { width: window.innerWidth, height: window.innerHeight },
  )

  useEffect(() => {
    function onResize() {
      setSize({ width: window.innerWidth, height: window.innerHeight })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // The board records what it actually measured; while it is open on another
  // view that record is what the readout reports. Without it (first load,
  // straight into Settings) fall back to this window's numbers.
  const measured = readGeometry()
  const estimate = measureBoard({
    viewportWidth: size.width,
    viewportHeight: size.height,
    panWidth: size.width - 36,
    panHeight: size.height - 72,
    unitMode: prefs.unitMode,
    unit: prefs.unit,
    laneGap: prefs.laneGap,
    laneHeads: true,
  })
  const geom = measured ?? estimate

  function save(patch) {
    setPrefs((previous) => ({ ...previous, ...patch }))
  }

  const unitBadge = prefs.unitMode === 'auto' ? `auto · ${geom.u}px` : `${geom.u}px`
  // Measured columns come from the board itself; the estimate counts what this
  // window would fit, which is the closest honest number before it is opened.
  const measuredColumns = typeof geom.visible === 'number' ? geom.visible : null
  const visible = measuredColumns ?? geom.estimate

  return (
    <div className="settings-lane">
      <section className="settings-tile" aria-labelledby="settings-board">
        <div className="settings-tile-head">
          <h2 className="settings-tile-title" id="settings-board">
            Board
          </h2>
          <span className="settings-board-badge">{unitBadge}</span>
        </div>

        <Text size="10px" c="dimmed" className="settings-tile-note">
          Lanes, groups and tiles come from <span className="mono">server/layout.json</span>. These
          settings only change how the board is drawn.
        </Text>

        <div className="settings-board-field">
          <Text size="10px" fw={600}>
            Unit
          </Text>
          <SegmentedControl
            size="xs"
            fullWidth
            data={[
              { label: 'Auto', value: 'auto' },
              { label: 'Manual', value: 'manual' },
            ]}
            value={prefs.unitMode}
            onChange={(value) => save({ unitMode: value })}
          />
          <Slider
            size="xs"
            min={MIN_UNIT}
            max={MAX_UNIT}
            step={4}
            marks={[
              { value: MIN_UNIT, label: String(MIN_UNIT) },
              { value: 80, label: '80' },
              { value: MAX_UNIT, label: String(MAX_UNIT) },
            ]}
            disabled={prefs.unitMode !== 'manual'}
            value={prefs.unit}
            onChange={(value) => save({ unit: value, unitMode: 'manual' })}
            label={(value) => `${value}px`}
            mb={18}
          />
        </div>

        <div className="settings-board-field">
          <Text size="10px" fw={600}>
            Lane gap
          </Text>
          <SegmentedControl
            size="xs"
            fullWidth
            data={LANE_GAP}
            value={String(prefs.laneGap)}
            onChange={(value) => save({ laneGap: value })}
          />
        </div>

        <div className="settings-board-field">
          <Text size="10px" fw={600}>
            Group head
          </Text>
          <SegmentedControl
            size="xs"
            fullWidth
            data={[
              { label: 'Full', value: 'full' },
              { label: 'Quiet', value: 'quiet' },
            ]}
            value={prefs.heads}
            onChange={(value) => save({ heads: value })}
          />
        </div>

        <dl className="settings-board-kv">
          <dt>unit</dt>
          <dd>{geom.u}px</dd>
          <dt>tile gap</dt>
          <dd>{geom.gap}px</dd>
          <dt>lane gap</dt>
          <dd>{geom.laneGap}px</dd>
          <dt>rows</dt>
          <dd>{geom.maxRows}</dd>
          <dt>columns</dt>
          <dd>
            {geom.target.toFixed(1)} · {visible.toFixed(2)}
            <span className="settings-board-kv-note">
              {measuredColumns === null ? 'estimated' : 'measured'}
            </span>
          </dd>
        </dl>
      </section>
    </div>
  )
}

import { NumberInput, Slider } from '@mantine/core'
import { IconChevronDown, IconChevronUp } from '@tabler/icons-react'
import { VIEWPORT_MAX, VIEWPORT_MIN } from '../usePreview.js'

/**
 * The bottom capsule: preview-only controls, styled like a dynamic island. It is
 * docked to the bottom edge and grows upward, so the top of the frame is never
 * covered; expanding it only rests on the demo filler.
 */
export function PreviewIsland({
  view,
  viewport,
  setWidth,
  presets,
  thresholds,
  active,
  metrics,
  visible,
  valid,
  status,
  errors,
  expanded,
  onToggle,
  onOpenConfig,
}) {
  const label = active?.label ?? '—'
  const name = active?.name ?? ''
  // Measured inside the frame once it has laid out; the config is only the
  // fallback for the very first paint.
  const scrollbar = metrics ? metrics.scrollbar : Math.max(0, Math.round(Number(view?.scrollbar) || 0))

  return (
    <div className="island-wrap">
      <section
        className="island"
        data-expanded={expanded ? 'true' : 'false'}
        aria-label="Preview controls"
      >
        {expanded ? (
          <>
            <div className="island-row">
              <div className="island-bp">
                <span className="island-dot" data-tone={status.color} title={status.text} />
                <span className="island-bp-label">{label}</span>
                <span className="island-bp-name">{name}</span>
              </div>

              <Slider
                className="island-slider"
                classNames={{ track: 'island-track', bar: 'island-bar', thumb: 'island-thumb' }}
                min={VIEWPORT_MIN}
                max={VIEWPORT_MAX}
                value={viewport}
                onChange={setWidth}
                label={null}
                aria-label="Viewport width"
              />

              <NumberInput
                className="island-number"
                classNames={{ input: 'island-number-input' }}
                value={viewport}
                onChange={setWidth}
                min={VIEWPORT_MIN}
                max={VIEWPORT_MAX}
                step={1}
                allowDecimal={false}
                clampBehavior="none"
                hideControls
                variant="unstyled"
                aria-label="Viewport width in pixels"
              />
              <span className="island-unit">px</span>

              <button
                type="button"
                className="island-icon"
                aria-label="Collapse preview controls"
                aria-expanded="true"
                onClick={onToggle}
              >
                <IconChevronDown size={16} />
              </button>
            </div>

            <div className="island-row island-row-secondary">
              <div className="island-presets">
                {presets.map((width) => (
                  <button
                    key={width}
                    type="button"
                    className="island-preset"
                    data-active={width === viewport ? '' : undefined}
                    data-threshold={thresholds.has(width) ? '' : undefined}
                    onClick={() => setWidth(width)}
                  >
                    {width}
                  </button>
                ))}
              </div>

              <div className="island-meta">
                {valid ? (
                  <span
                    className="island-readout"
                    title={
                      metrics
                        ? `Measured in the frame — viewport ${metrics.viewport}, scrollbar ${metrics.scrollbar}, visible ${metrics.visible}`
                        : 'Measured inside the preview frame'
                    }
                  >
                    scrollbar {scrollbar} · visible {visible}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="island-held"
                    onClick={onOpenConfig}
                    title="Showing the last valid configuration"
                  >
                    {errors} error{errors === 1 ? '' : 's'} · preview held
                  </button>
                )}
                <button
                  type="button"
                  className="island-status"
                  onClick={onOpenConfig}
                  title="Open layout configuration"
                >
                  <span className="island-dot" data-tone={status.color} />
                  {status.text}
                </button>
              </div>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="island-row island-collapsed"
            aria-label="Expand preview controls"
            aria-expanded="false"
            onClick={onToggle}
          >
            <span className="island-dot" data-tone={status.color} title={status.text} />
            <span className="island-brand">Layout studio</span>
            <span className="island-sep" aria-hidden="true" />
            <span className="island-bp-label">{label}</span>
            <span className="island-bp-name">{name}</span>
            <span className="island-width">{viewport}px</span>
            <span className="island-icon" aria-hidden="true">
              <IconChevronUp size={16} />
            </span>
          </button>
        )}
      </section>
    </div>
  )
}

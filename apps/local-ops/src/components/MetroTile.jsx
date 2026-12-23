// Plain button + CSS, deliberately not Mantine Paper/Button: the flat fill,
// square corner, and single hover step are the whole point of the tile look.
//
// One anatomy for every footprint: icon (identity), name, verb (what a tap
// does), status (light + word + figure), content (data), progress. The size
// decides which fields print; CSS owns that, so a tile can be re-fitted by the
// packer without changing its model.
export function MetroTile({
  size = 'small',
  tone = 'plain',
  op,
  icon,
  name,
  verb,
  status,
  detail,
  content,
  confirming = false,
  busy = false,
  disabled = false,
  // Unavailable is not disabled: the tile still takes focus and announces why
  // it cannot act, so a lane of dead destinations never becomes a hole in the
  // tab order. Native `disabled` is reserved for a tile that is busy or locked.
  unavailable = false,
  className = '',
  style,
  onClick,
  ariaLabel,
  title,
}) {
  return (
    <button
      type="button"
      className={['metro-tile', className].filter(Boolean).join(' ')}
      style={style}
      data-size={size}
      data-tone={tone}
      data-op={op}
      data-status={status ? 'true' : undefined}
      data-confirm={confirming ? 'true' : undefined}
      data-busy={busy ? 'true' : undefined}
      data-unavailable={unavailable ? 'true' : undefined}
      aria-disabled={unavailable ? 'true' : undefined}
      disabled={disabled}
      onClick={(event) => {
        if (unavailable) {
          event.preventDefault()
          return
        }
        onClick?.(event)
      }}
      aria-label={ariaLabel}
      title={title}
    >
      {icon ? <span className="metro-icon">{icon}</span> : null}
      {verb ? <span className="metro-verb">{verb}</span> : null}
      {content ? <span className="metro-content">{content}</span> : null}
      <span className="metro-brand">
        {name ? <span className="metro-name">{name}</span> : null}
        {status ? (
          <span className="metro-status">
            <i className="metro-led" aria-hidden="true" />
            <span className="metro-state">{status.label}</span>
            {status.detail ? (
              <>
                <span className="metro-sep" aria-hidden="true">
                  ·
                </span>
                <span className="metro-detail">{status.detail}</span>
              </>
            ) : null}
          </span>
        ) : detail ? (
          <span className="metro-detail">{detail}</span>
        ) : null}
      </span>
      {tone === 'starting' ? (
        <span className="metro-progress" aria-hidden="true">
          <i />
        </span>
      ) : null}
    </button>
  )
}

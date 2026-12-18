// The bulk bar: what a selection mode needs and nothing more. It floats over
// the board's bottom edge, where the pan thumb lives, so it stays narrow.

export function SelectionBar({ count, total, onAll, onClear, onTag, onDone }) {
  return (
    <div className="select-bar" role="region" aria-label="Selected links">
      <span className="select-count" aria-live="polite">
        {count === 0 ? 'Pick the links to tag' : `${count} selected`}
      </span>
      {count < total && (
        <button type="button" className="row-action" onClick={onAll}>
          Select all
        </button>
      )}
      {count > 0 && (
        <button type="button" className="row-action" onClick={onClear}>
          Clear
        </button>
      )}
      <button type="button" className="btn btn-primary" disabled={count === 0} onClick={onTag}>
        Tag…
      </button>
      <button type="button" className="row-action" onClick={onDone}>
        Done
      </button>
    </div>
  )
}

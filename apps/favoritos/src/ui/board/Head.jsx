// The page head: brand, title and counts, the types filter, the state chip and
// the two actions. Collapse order is the doc's, applied in board.css.

import { Icon } from './icons.jsx'

const stateWord = (state) =>
  state === 'stuck' ? 'storage unavailable' : state === 'up' ? 'ready' : 'empty'

export function Head({
  counts,
  revision,
  state,
  types,
  filter,
  onFilter,
  onRefresh,
  onTheme,
  theme,
  refreshing = false,
}) {
  const links = counts.links
  const tags = counts.tags

  return (
    <header className="page-head">
      <div className="brand" aria-hidden="true">
        <Icon name="bookmark" />
      </div>
      <div className="titles">
        <h1 className="title">Favoritos</h1>
        <p className="subtitle">
          {links} {links === 1 ? 'link' : 'links'} · {tags} {tags === 1 ? 'tag' : 'tags'}
        </p>
      </div>

      {types.length > 0 && (
        <label className="types">
          <span className="sr-only">Filter by type</span>
          <select value={filter} onChange={(event) => onFilter(event.target.value)}>
            <option value="all">All types</option>
            {types.map((type) => (
              <option key={type.key} value={type.key}>
                {type.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="host">
        <span className="dot" data-state={state} aria-hidden="true" />
        <span className="sr-only">{stateWord(state)}. </span>
        <span>
          local · rev {revision}
        </span>
      </div>

      <div className="actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh the board"
          title="Refresh"
        >
          <Icon name="refresh" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onTheme}
          aria-label={`Switch to the ${theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to the ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
      </div>
    </header>
  )
}

import { useMemo, useReducer, useState } from 'react'
import { Tooltip } from '@mantine/core'
import { IconAdjustmentsHorizontal, IconX } from '@tabler/icons-react'
import { getCore, readConfig } from './core.js'
import { mapIssues, nextBreakpointName, prepare, reducer, sourceLine } from './state.js'
import { usePreview } from './usePreview.js'
import { SourceCard } from './components/SourceCard.jsx'
import { ConventionsCard } from './components/ConventionsCard.jsx'
import { BreakpointsCard } from './components/BreakpointsCard.jsx'
import { IssueList } from './components/IssueList.jsx'
import { PreviewIsland } from './components/PreviewIsland.jsx'
import { PreviewPane } from './components/PreviewPane.jsx'
import { ConfigPanel } from './components/ConfigPanel.jsx'

export function App() {
  const CORE = getCore()
  const example = useMemo(() => prepare(readConfig()), [])
  const [state, dispatch] = useReducer(reducer, example)
  const [configOpen, setConfigOpen] = useState(false)
  const [islandExpanded, setIslandExpanded] = useState(true)

  const result = useMemo(() => CORE.normalizeConfig(state), [CORE, state])
  const cfg = result.config
  const { byRow, global } = useMemo(() => mapIssues(result.errors), [result.errors])
  const warningCount = result.warnings.length
  const preview = usePreview(cfg)

  const status = cfg
    ? {
        color: warningCount ? 'yellow' : 'teal',
        text: warningCount
          ? `valid · ${warningCount} warning${warningCount === 1 ? '' : 's'}`
          : 'valid',
      }
    : {
        color: 'red',
        text: `${result.errors.length} error${result.errors.length === 1 ? '' : 's'}`,
      }

  const summary = cfg
    ? `${cfg.breakpoints.length} breakpoint${cfg.breakpoints.length === 1 ? '' : 's'} · ` +
      `${cfg.breakpoints.length - 1} media ${cfg.breakpoints.length - 1 === 1 ? 'query' : 'queries'}`
    : 'preview held'

  function addRow() {
    const rows = state.breakpoints
    const last = rows[rows.length - 1]
    const name = nextBreakpointName(rows)
    dispatch({
      type: 'add',
      row: last
        ? {
            name,
            label: name.toUpperCase(),
            contentWidth: Number(last.contentWidth) + 80,
            sideMargin: last.sideMargin,
            columns: last.columns,
            gutter: last.gutter,
          }
        : { name, label: name.toUpperCase(), contentWidth: 343, sideMargin: 16, columns: 2, gutter: 12 },
    })
  }

  return (
    <div className="app">
      <PreviewIsland
        {...preview}
        status={status}
        errors={result.errors.length}
        expanded={islandExpanded}
        onToggle={() => setIslandExpanded((value) => !value)}
        onOpenConfig={() => setConfigOpen(true)}
      />

      <PreviewPane {...preview} />

      <ConfigPanel
        opened={configOpen}
        onClose={() => setConfigOpen(false)}
        sourceLine={sourceLine(state.source)}
        status={status}
        summary={summary}
      >
        <SourceCard
          source={state.source}
          issues={global}
          onChange={(field, value) => dispatch({ type: 'source', field, value })}
        />
        <ConventionsCard
          state={state}
          issues={global}
          onChange={(field, value) => dispatch({ type: 'convention', field, value })}
          onNamespace={(field, value) => dispatch({ type: 'namespace', field, value })}
          onOption={(field, value) => dispatch({ type: 'option', field, value })}
        />
        <BreakpointsCard
          rows={state.breakpoints}
          byRow={byRow}
          activeName={preview.activeName}
          viewport={preview.viewport}
          onRow={(index, field, value) => dispatch({ type: 'row', index, field, value })}
          onAdd={addRow}
          onMove={(index, delta) => dispatch({ type: 'move', index, delta })}
          onRemove={(index) => dispatch({ type: 'remove', index })}
          onReset={() => dispatch({ type: 'reset', config: example })}
        />
        <IssueList errors={result.errors} warnings={result.warnings} />
      </ConfigPanel>

      <Tooltip
        label={configOpen ? 'Close layout configuration' : 'Layout configuration'}
        position="left"
        openDelay={300}
        withArrow
      >
        <button
          type="button"
          className="config-fab"
          data-open={configOpen ? '' : undefined}
          aria-label={configOpen ? 'Close layout configuration' : 'Open layout configuration'}
          aria-expanded={configOpen}
          onClick={() => setConfigOpen((value) => !value)}
        >
          {configOpen ? <IconX size={22} /> : <IconAdjustmentsHorizontal size={22} />}
          {result.errors.length > 0 ? (
            <span className="fab-count">{result.errors.length}</span>
          ) : warningCount > 0 ? (
            <span className="fab-dot" data-tone="yellow" />
          ) : null}
        </button>
      </Tooltip>
    </div>
  )
}

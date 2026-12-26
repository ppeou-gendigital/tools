import { useEffect, useMemo, useRef, useState } from 'react'
import { EditorState } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  drawSelection,
  highlightSpecialChars,
  keymap,
  lineNumbers,
} from '@codemirror/view'
import { defaultKeymap } from '@codemirror/commands'
import {
  IconArrowsDiff,
  IconChevronDown,
  IconChevronUp,
  IconExternalLink,
  IconRefresh,
  IconX,
} from '@tabler/icons-react'
import { diffWordsWithSpace } from 'diff'
import { buildMultiDiff } from '../../../lib/multidiff.js'
import { editorThemeExtensions } from '../editor/theme.js'
import { languageConf } from '../editor/setup.js'
import { loadLanguage } from '../editor/languages.js'
import { sourcePath, sourceTooltip } from '../../../lib/compareLabels.js'

const multiPaneTheme = EditorView.theme({
  '.cm-content': { padding: '4px 0 18px' },
  '.cm-line': { padding: '0 10px 0 4px' },
  '.cm-gutters': { minWidth: '34px' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 6px 0 8px' },
  '.cm-scroller': { overflowX: 'scroll' },
  '&.cm-focused': { outline: 'none' },
})

function lineStarts(display) {
  const starts = []
  let offset = 0
  for (const line of display.lines) {
    starts.push(offset)
    offset += line.length + 1
  }
  return starts
}

function mergeRanges(ranges) {
  const sorted = [...ranges].sort((a, b) => a.from - b.from || a.to - b.to)
  const merged = []
  for (const range of sorted) {
    const previous = merged.at(-1)
    if (previous && range.from <= previous.to) previous.to = Math.max(previous.to, range.to)
    else merged.push({ ...range })
  }
  return merged
}

function buildWordMarks(result) {
  const marks = result.panes.map(() => [])
  if (result.rows.length > 2500) return marks
  result.rows.forEach((row, lineIndex) => {
    if (!row.changed) return
    const reference = row.cells[result.referenceIndex]
    if (!reference || reference.missing || !reference.text) return
    row.cells.forEach((cell, paneIndex) => {
      if (paneIndex === result.referenceIndex || !cell || cell.missing) return
      if (!cell.text || cell.text === reference.text) return
      if (cell.text.length > 5000 || reference.text.length > 5000) return
      const parts = diffWordsWithSpace(reference.text, cell.text)
      let a = 0
      let b = 0
      for (const part of parts) {
        if (part.added) {
          marks[paneIndex].push({ line: lineIndex, from: b, to: b + part.value.length })
          b += part.value.length
        } else if (part.removed) {
          marks[result.referenceIndex].push({ line: lineIndex, from: a, to: a + part.value.length })
          a += part.value.length
        } else {
          a += part.value.length
          b += part.value.length
        }
      }
    })
  })
  return marks.map((paneMarks) => {
    const byLine = new Map()
    for (const mark of paneMarks) {
      if (mark.from === mark.to) continue
      const entry = byLine.get(mark.line) ?? []
      entry.push({ from: mark.from, to: mark.to })
      byLine.set(mark.line, entry)
    }
    return byLine
  })
}

function paneState(display, wordMarks) {
  const starts = lineStarts(display)
  const ranges = []
  for (let index = 0; index < display.lines.length; index += 1) {
    if (display.changed[index]) {
      const classes = display.missing[index]
        ? 'cm-multi-changed cm-multi-missing'
        : 'cm-multi-changed'
      ranges.push({ from: starts[index], decoration: Decoration.line({ class: classes }) })
    }
  }
  for (const [line, intervals] of wordMarks ?? []) {
    const start = starts[line]
    if (start == null) continue
    for (const interval of mergeRanges(intervals)) {
      ranges.push({
        from: start + interval.from,
        decoration: Decoration.mark({ class: 'cm-multi-word' }),
        to: start + interval.to,
      })
    }
  }
  ranges.sort((a, b) => a.from - b.from)
  return EditorState.create({
    doc: display.text,
    extensions: [
      lineNumbers({
        formatNumber: (lineNumber) => {
          const original = display.numbers[lineNumber - 1]
          return original ? String(original) : ''
        },
      }),
      highlightSpecialChars(),
      drawSelection(),
      EditorState.readOnly.of(true),
      EditorView.editable.of(false),
      EditorView.contentAttributes.of({ spellcheck: 'false' }),
      ...editorThemeExtensions,
      multiPaneTheme,
      languageConf.of([]),
      EditorView.decorations.of(
        Decoration.set(
          ranges.map((range) => range.decoration.range(range.from, range.to)),
          true,
        ),
      ),
      keymap.of(defaultKeymap),
    ],
  })
}

export function MultiCompareView({ spec, onClose, onOpenSource, onToggleFormat, onRefresh }) {
  const [referenceIndex, setReferenceIndex] = useState(spec.referenceIndex ?? 0)
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false)
  const [ignoreCase, setIgnoreCase] = useState(false)
  const [chunkIndex, setChunkIndex] = useState(-1)
  const hostRefs = useRef([])
  const viewsRef = useRef([])
  const result = useMemo(
    () =>
      buildMultiDiff({
        sources: spec.sources,
        referenceIndex,
        ignoreWhitespace,
        ignoreCase,
      }),
    [spec.sources, referenceIndex, ignoreWhitespace, ignoreCase],
  )
  const wordMarks = useMemo(() => buildWordMarks(result), [result])

  useEffect(() => {
    setChunkIndex(-1)
  }, [result])

  useEffect(() => {
    const hosts = hostRefs.current.slice(0, spec.sources.length)
    const views = []
    let cancelled = false

    hosts.forEach((host, index) => {
      if (!host) return
      host.replaceChildren()
      const display = result.panes[index]
      const view = new EditorView({
        parent: host,
        state: paneState(display, wordMarks[index]),
      })
      views.push(view)
      void loadLanguage(spec.sources[index].title, spec.sources[index].language?.id).then(
        (support) => {
          if (cancelled || view !== views[index]) return
          view.dispatch({ effects: languageConf.reconfigure(support ?? []) })
        },
      )
    })
    viewsRef.current = views
    views.forEach((view) => view.requestMeasure())

    const scrollers = views.map((view) => view.scrollDOM)
    let syncing = false
    const listeners = scrollers.map((scroller) => {
      const onScroll = () => {
        if (syncing) return
        syncing = true
        const top = scroller.scrollTop
        for (const other of scrollers) {
          if (other === scroller) continue
          const max = Math.max(0, other.scrollHeight - other.clientHeight)
          other.scrollTop = Math.min(top, max)
        }
        requestAnimationFrame(() => {
          syncing = false
        })
      }
      scroller.addEventListener('scroll', onScroll, { passive: true })
      return { scroller, onScroll }
    })

    return () => {
      cancelled = true
      for (const listener of listeners) {
        listener.scroller.removeEventListener('scroll', listener.onScroll)
      }
      for (const view of views) view.destroy()
      viewsRef.current = []
    }
  }, [result, spec.sources, wordMarks])

  const jump = (direction) => {
    if (!result.chunks.length) return
    const next =
      chunkIndex < 0
        ? direction > 0
          ? 0
          : result.chunks.length - 1
        : (chunkIndex + direction + result.chunks.length) % result.chunks.length
    setChunkIndex(next)
    const row = result.chunks[next].start
    for (const view of viewsRef.current) {
      const displayLine = Math.min(row + 1, view.state.doc.lines)
      const line = view.state.doc.line(displayLine)
      view.dispatch({
        effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      })
    }
  }

  return (
    <section className="multi-compare">
      <header className="compare-toolbar multi-toolbar">
        <span className="compare-badge">
          <IconArrowsDiff size={15} /> Compare
        </span>
        <span className="compare-count">
          {result.chunks.length} change group{result.chunks.length === 1 ? '' : 's'}
          {chunkIndex >= 0 ? ` · ${chunkIndex + 1}/${result.chunks.length}` : ''}
        </span>
        <button
          className="icon-btn"
          title="Previous change"
          aria-label="Previous change"
          disabled={!result.chunks.length}
          onClick={() => jump(-1)}
        >
          <IconChevronUp size={16} />
        </button>
        <button
          className="icon-btn"
          title="Next change"
          aria-label="Next change"
          disabled={!result.chunks.length}
          onClick={() => jump(1)}
        >
          <IconChevronDown size={16} />
        </button>
        <span className="compare-sep" />
        <label className="multi-reference">
          <span>Reference</span>
          <select
            name="compare-reference"
            value={referenceIndex}
            onChange={(event) => setReferenceIndex(Number(event.target.value))}
          >
            {spec.sources.map((source, index) => (
              <option value={index} key={`${source.title}-${index}`}>
                {sourcePath(source) === source.title
                  ? `${index + 1}. ${source.title}`
                  : `${index + 1}. ${source.title} — ${sourcePath(source)}`}
              </option>
            ))}
          </select>
        </label>
        <button
          className={`toggle ${ignoreWhitespace ? 'on' : ''}`}
          onClick={() => setIgnoreWhitespace((value) => !value)}
        >
          Whitespace
        </button>
        <button
          className={`toggle ${ignoreCase ? 'on' : ''}`}
          onClick={() => setIgnoreCase((value) => !value)}
        >
          Case
        </button>
        {spec.canFormat ? (
          <button
            className={`toggle ${spec.formatted ? 'on' : ''}`}
            title="Compare formatted copies"
            onClick={() => onToggleFormat(spec.id)}
          >
            Formatted
          </button>
        ) : null}
        <span className="compare-spacer" />
        {onRefresh ? (
          <button
            className="icon-btn"
            title="Refresh URL and tab sources"
            aria-label="Refresh sources"
            onClick={() => onRefresh(spec.id)}
          >
            <IconRefresh size={15} />
          </button>
        ) : null}
        <span className="multi-readonly">read-only</span>
        <button className="icon-btn" onClick={onClose} title="Close compare" aria-label="Close compare">
          <IconX size={16} />
        </button>
      </header>

      <div className="multi-panes" style={{ '--multi-count': spec.sources.length }}>
        {spec.sources.map((source, index) => (
          <div
            className={`multi-pane ${index === referenceIndex ? 'is-reference' : ''}`}
            key={`${source.title}-${index}`}
          >
            <header className="multi-pane-head">
              <span className="multi-pane-index">{index + 1}</span>
              <span className="multi-pane-title" title={sourceTooltip(source, index)}>
                <span className="multi-pane-title-main">{source.title}</span>
                {sourcePath(source) !== source.title ? (
                  <span className="multi-pane-path">{sourcePath(source)}</span>
                ) : null}
              </span>
              {source.meta?.error ? (
                <span className="multi-meta error" title={source.meta.error}>
                  error
                </span>
              ) : source.meta?.status ? (
                <span
                  className={`multi-meta ${source.meta.status >= 400 ? 'warn' : ''}`}
                  title={`${source.meta.status} ${source.meta.statusText || ''} · ${source.meta.contentType || 'text'} · ${source.meta.fetchMode || 'browser'}`}
                >
                  {source.meta.status}
                </span>
              ) : source.kind === 'tab' || source.kind === 'devtools' ? (
                <span className="multi-meta" title={source.meta?.contentType || ''}>
                  {source.kind === 'tab' ? 'tab' : 'net'}
                </span>
              ) : null}
              {index === referenceIndex ? <span className="pill">reference</span> : null}
              <button
                className="link-btn multi-open"
                title={source.docId ? 'Open this tab' : 'Open this source as a file'}
                onClick={() => onOpenSource(source)}
              >
                <IconExternalLink size={12} />
                {source.docId ? 'Open tab' : 'Open as file'}
              </button>
            </header>
            <div
              className="multi-pane-editor"
              ref={(element) => {
                if (element) hostRefs.current[index] = element
              }}
            />
          </div>
        ))}
      </div>
    </section>
  )
}

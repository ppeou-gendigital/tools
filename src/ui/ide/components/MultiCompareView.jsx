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
  IconX,
} from '@tabler/icons-react'
import { buildMultiDiff } from '../../../lib/multidiff.js'
import { editorThemeExtensions } from '../editor/theme.js'
import { languageConf } from '../editor/setup.js'
import { loadLanguage } from '../editor/languages.js'

const multiPaneTheme = EditorView.theme({
  '.cm-content': { padding: '4px 0 18px' },
  '.cm-line': { padding: '0 10px 0 4px' },
  '.cm-gutters': { minWidth: '34px' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 6px 0 8px' },
  '.cm-scroller': { overflowX: 'scroll' },
  '&.cm-focused': { outline: 'none' },
})

function lineDecorations(display) {
  const ranges = []
  let offset = 0
  for (let index = 0; index < display.lines.length; index += 1) {
    if (display.changed[index]) {
      const classes = display.missing[index]
        ? 'cm-multi-changed cm-multi-missing'
        : 'cm-multi-changed'
      ranges.push(Decoration.line({ class: classes }).range(offset))
    }
    offset += display.lines[index].length + 1
  }
  return Decoration.set(ranges, true)
}

function paneState(display) {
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
      EditorView.decorations.of(lineDecorations(display)),
      keymap.of(defaultKeymap),
    ],
  })
}

export function MultiCompareView({ spec, onClose, onOpenSource }) {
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
        state: paneState(display),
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
  }, [result, spec.sources])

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
                {index + 1}. {source.title}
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
        <span className="compare-spacer" />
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
              <span className="multi-pane-title" title={source.title}>
                {source.title}
              </span>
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

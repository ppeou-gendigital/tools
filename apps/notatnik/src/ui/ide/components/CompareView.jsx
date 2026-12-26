import { useEffect, useRef, useState } from 'react'
import { MergeView, goToNextChunk, goToPreviousChunk } from '@codemirror/merge'
import {
  IconArrowLeft,
  IconArrowRight,
  IconArrowsDiff,
  IconChevronDown,
  IconChevronUp,
  IconDeviceFloppy,
  IconX,
} from '@tabler/icons-react'
import { makeExtensions, languageConf } from '../editor/setup.js'
import { loadLanguage } from '../editor/languages.js'
import { createDiffOverride } from '../../../lib/diffmap.js'

export function CompareView({ spec, prefs, onClose, onApply, onOpenAsDoc, onSaveDoc }) {
  const hostRef = useRef(null)
  const mergeRef = useRef(null)
  const liveRef = useRef({ a: spec.left.text, b: spec.right.text })
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false)
  const [ignoreCase, setIgnoreCase] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    liveRef.current = { a: spec.left.text, b: spec.right.text }
  }, [spec])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined

    const touch = () => setVersion((value) => value + 1)
    const stateA = {
      doc: liveRef.current.a,
      extensions: makeExtensions({
        prefs,
        readOnly: spec.left.readOnly,
        onUpdate: ({ text }) => {
          if (text != null) liveRef.current.a = text
          touch()
        },
      }),
    }
    const stateB = {
      doc: liveRef.current.b,
      extensions: makeExtensions({
        prefs,
        readOnly: spec.right.readOnly,
        onUpdate: ({ text }) => {
          if (text != null) liveRef.current.b = text
          touch()
        },
      }),
    }

    const diffConfig = { scanLimit: 2000, timeout: 1500 }
    if (ignoreWhitespace || ignoreCase) {
      diffConfig.override = createDiffOverride({ ignoreWhitespace, ignoreCase })
    }

    const merge = new MergeView({
      a: stateA,
      b: stateB,
      parent: host,
      highlightChanges: true,
      gutter: true,
      revertControls: 'a-to-b',
      collapseUnchanged: { margin: 3, minSize: 6 },
      diffConfig,
    })
    mergeRef.current = merge

    void loadLanguage(spec.left.title).then((support) => {
      if (mergeRef.current === merge) merge.a.dispatch({ effects: languageConf.reconfigure(support ?? []) })
    })
    void loadLanguage(spec.right.title).then((support) => {
      if (mergeRef.current === merge) merge.b.dispatch({ effects: languageConf.reconfigure(support ?? []) })
    })

    setVersion((value) => value + 1)
    return () => {
      merge.destroy()
      mergeRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, ignoreWhitespace, ignoreCase])

  const chunks = mergeRef.current?.chunks?.length ?? 0

  const takeLeft = () => {
    const merge = mergeRef.current
    if (!merge) return
    const text = merge.a.state.doc.toString()
    merge.b.dispatch({ changes: { from: 0, to: merge.b.state.doc.length, insert: text } })
    liveRef.current.b = text
  }

  const takeRight = () => {
    const merge = mergeRef.current
    if (!merge) return
    const text = merge.b.state.doc.toString()
    merge.a.dispatch({ changes: { from: 0, to: merge.a.state.doc.length, insert: text } })
    liveRef.current.a = text
  }

  const applyToFiles = () => {
    const merge = mergeRef.current
    if (!merge) return
    if (spec.left.docId) onApply?.(spec.left.docId, merge.a.state.doc.toString())
    if (spec.right.docId) onApply?.(spec.right.docId, merge.b.state.doc.toString())
  }

  return (
    <section className="compare-view">
      <header className="compare-toolbar">
        <span className="compare-badge">
          <IconArrowsDiff size={15} /> Compare
        </span>
        <span className="compare-count">{chunks} changed chunk{chunks === 1 ? '' : 's'}</span>
        <button
          className="icon-btn"
          title="Previous change"
          aria-label="Previous change"
          onClick={() => mergeRef.current && goToPreviousChunk(mergeRef.current.b)}
        >
          <IconChevronUp size={16} />
        </button>
        <button
          className="icon-btn"
          title="Next change"
          aria-label="Next change"
          onClick={() => mergeRef.current && goToNextChunk(mergeRef.current.b)}
        >
          <IconChevronDown size={16} />
        </button>
        <span className="compare-sep" />
        <button
          className={`toggle ${ignoreWhitespace ? 'on' : ''}`}
          title="Ignore whitespace"
          onClick={() => setIgnoreWhitespace((value) => !value)}
        >
          Whitespace
        </button>
        <button
          className={`toggle ${ignoreCase ? 'on' : ''}`}
          title="Ignore case"
          onClick={() => setIgnoreCase((value) => !value)}
        >
          Case
        </button>
        <span className="compare-sep" />
        <button className="btn small" onClick={takeLeft} title="Use the left side on the right">
          <IconArrowRight size={14} /> Take left
        </button>
        <button className="btn small" onClick={takeRight} title="Use the right side on the left">
          <IconArrowLeft size={14} /> Take right
        </button>
        <span className="compare-spacer" />
        {spec.left.docId || spec.right.docId ? (
          <button className="btn small primary" onClick={applyToFiles} title="Write both panes into their editor buffers">
            <IconDeviceFloppy size={14} /> Apply to buffers
          </button>
        ) : null}
        <button className="btn small" onClick={() => onOpenAsDoc?.(spec.right.title, liveRef.current.b)}>
          Open right as file
        </button>
        <button className="icon-btn" onClick={onClose} title="Close compare" aria-label="Close compare">
          <IconX size={16} />
        </button>
      </header>

      <div className="compare-labels">
        <div className="compare-label" title={spec.left.title}>
          {spec.left.title}
          {spec.left.readOnly ? <span className="pill">read-only</span> : null}
          {spec.left.docId && onSaveDoc ? (
            <button className="link-btn" onClick={() => onSaveDoc(spec.left.docId)}>
              Save
            </button>
          ) : null}
        </div>
        <div className="compare-label" title={spec.right.title}>
          {spec.right.title}
          {spec.right.readOnly ? <span className="pill">read-only</span> : null}
          {spec.right.docId && onSaveDoc ? (
            <button className="link-btn" onClick={() => onSaveDoc(spec.right.docId)}>
              Save
            </button>
          ) : null}
        </div>
      </div>

      <div className="compare-host" ref={hostRef} data-version={version} />
    </section>
  )
}

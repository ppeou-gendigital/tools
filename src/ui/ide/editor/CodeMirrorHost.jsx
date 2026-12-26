import { useEffect, useRef } from 'react'
import { EditorView } from '@codemirror/view'
import {
  createState,
  cursorInfo,
  languageConf,
  reconfigureForPrefs,
  reconfigureReadOnly,
} from './setup.js'
import { loadLanguage } from './languages.js'

// One CodeMirror view for the whole app. Each document keeps its EditorState in
// a cache, so switching tabs preserves undo history, cursor and folds.
export function CodeMirrorHost({ doc, prefs, onUpdate, onSave, onFormat, onReady }) {
  const hostRef = useRef(null)
  const viewRef = useRef(null)
  const cacheRef = useRef(new Map())
  const currentIdRef = useRef(null)
  const langTokenRef = useRef(0)
  const prefsRef = useRef(prefs)
  const callbacksRef = useRef({ onUpdate, onSave, onFormat })

  prefsRef.current = prefs
  callbacksRef.current = { onUpdate, onSave, onFormat }

  function buildState(target) {
    return createState({
      doc: target,
      prefs: prefsRef.current,
      readOnly: target.readOnly,
      onUpdate: (payload) => callbacksRef.current.onUpdate?.(payload),
      onSave: () => callbacksRef.current.onSave?.(),
      onFormat: () => callbacksRef.current.onFormat?.(),
    })
  }

  async function applyLanguage(view, name, languageId) {
    const token = (langTokenRef.current += 1)
    const support = await loadLanguage(name, languageId)
    if (token !== langTokenRef.current || viewRef.current !== view) return
    view.dispatch({ effects: languageConf.reconfigure(support ?? []) })
  }

  useEffect(() => {
    const view = new EditorView({ parent: hostRef.current })
    viewRef.current = view
    onReady?.(view)
    return () => {
      if (currentIdRef.current) cacheRef.current.set(currentIdRef.current, view.state)
      view.destroy()
      viewRef.current = null
      onReady?.(null)
    }
    // The view itself is created once; doc and prefs are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const currentId = currentIdRef.current

    if (currentId !== doc.id) {
      if (currentId) cacheRef.current.set(currentId, view.state)
      currentIdRef.current = doc.id
      const cached = cacheRef.current.get(doc.id)
      const state =
        cached && cached.doc.toString() === doc.text ? cached : buildState(doc)
      view.setState(state)
      callbacksRef.current.onUpdate?.({ cursor: cursorInfo(state), changed: false })
    } else if (view.state.doc.toString() !== doc.text) {
      // The buffer changed outside the editor: format, compare apply, revert.
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: doc.text },
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, doc.text])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    void applyLanguage(view, doc.name, doc.language?.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, doc.name, doc.language?.id])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    reconfigureForPrefs(view, prefs)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.wordWrap, prefs.tabSize, prefs.insertSpaces])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    reconfigureReadOnly(view, doc.readOnly)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.readOnly, doc.id])

  return <div className="cm-host" ref={hostRef} />
}

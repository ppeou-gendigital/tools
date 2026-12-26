// The editor's extension stack. Everything variable (language, wrapping, tab
// size, read-only) is a compartment so switching docs or settings never
// destroys undo history.

import { Compartment, EditorState, Prec } from '@codemirror/state'
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor,
  highlightActiveLine,
  placeholder,
} from '@codemirror/view'
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  toggleComment,
} from '@codemirror/commands'
import {
  searchKeymap,
  highlightSelectionMatches,
  openSearchPanel,
  gotoLine,
  selectNextOccurrence,
} from '@codemirror/search'
import {
  foldGutter,
  foldKeymap,
  indentOnInput,
  bracketMatching,
  indentUnit,
} from '@codemirror/language'
import {
  autocompletion,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
} from '@codemirror/autocomplete'
import { editorThemeExtensions } from './theme.js'
import { findEmptyPairAt } from '../../../lib/brackets.js'

export const languageConf = new Compartment()
export const wrapConf = new Compartment()
export const tabConf = new Compartment()
export const readOnlyConf = new Compartment()

function emptyPairClick() {
  return EditorView.domEventHandlers({
    click(event, view) {
      if (
        event.button !== 0 ||
        event.detail !== 1 ||
        event.shiftKey ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return false
      }
      const selection = view.state.selection.main
      if (!selection.empty) return false
      const position = view.posAtCoords({ x: event.clientX, y: event.clientY })
      if (position == null) return false
      const from = Math.max(0, position - 2)
      const text = view.state.doc.sliceString(from, Math.min(view.state.doc.length, position + 2))
      const pair = findEmptyPairAt(text, position - from)
      if (!pair) return false
      const openPosition = from + pair.from
      const afterClose = from + pair.to + 1
      const start = view.coordsAtPos(openPosition)
      const end = view.coordsAtPos(afterClose)
      if (!start || !end) return false
      // Only steal clicks that actually land on the two glyphs, not the margin
      // before or after the pair.
      if (event.clientX < start.left || event.clientX >= end.left) return false
      // Run after CodeMirror's own click handling so the caret really lands
      // between the delimiters.
      view.dispatch({ selection: { anchor: openPosition + 1 } })
      view.focus()
      return true
    },
  })
}

function wordCompletion(context) {
  const word = context.matchBefore(/[\w$]{2,}/)
  if (!word || (!context.explicit && word.from === word.to)) return null
  const text = context.state.doc.sliceString(0, Math.min(context.state.doc.length, 200_000))
  const words = new Set()
  for (const match of text.matchAll(/[A-Za-z_$][\w$]{2,}/g)) {
    if (match[0] !== word.text) words.add(match[0])
    if (words.size > 400) break
  }
  if (!words.size) return null
  return {
    from: word.from,
    options: [...words].map((label) => ({ label, type: 'text' })),
    validFor: /^[\w$]*$/,
  }
}

function tabExtensions(prefs) {
  const size = Math.max(1, Number(prefs.tabSize) || 2)
  return [
    EditorState.tabSize.of(size),
    indentUnit.of(prefs.insertSpaces === false ? '\t' : ' '.repeat(size)),
  ]
}

function readOnlyExtensions(readOnly) {
  if (!readOnly) return []
  return [EditorState.readOnly.of(true), EditorView.editable.of(false)]
}

export function makeExtensions({ prefs, readOnly = false, onUpdate, onSave, onFormat }) {
  const shortcuts = [
    {
      key: 'Mod-s',
      preventDefault: true,
      run: () => {
        onSave?.()
        return true
      },
    },
    {
      key: 'Shift-Alt-f',
      preventDefault: true,
      run: () => {
        onFormat?.()
        return true
      },
    },
    {
      key: 'Mod-/',
      preventDefault: true,
      run: toggleComment,
    },
    {
      key: 'Mod-d',
      preventDefault: true,
      run: selectNextOccurrence,
    },
    {
      key: 'Mod-g',
      preventDefault: true,
      run: gotoLine,
    },
    {
      key: 'Mod-f',
      preventDefault: true,
      run: openSearchPanel,
    },
  ]

  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    foldGutter(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    emptyPairClick(),
    autocompletion({ activateOnTyping: true, override: [wordCompletion] }),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    EditorView.contentAttributes.of({
      spellcheck: 'false',
      autocapitalize: 'off',
      autocomplete: 'off',
      'data-gramm': 'false',
    }),
    placeholder('Start typing, or open a file…'),
    ...editorThemeExtensions,
    languageConf.of([]),
    wrapConf.of(prefs.wordWrap ? EditorView.lineWrapping : []),
    tabConf.of(tabExtensions(prefs)),
    readOnlyConf.of(readOnlyExtensions(readOnly)),
    Prec.highest(keymap.of(shortcuts)),
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...searchKeymap,
      ...historyKeymap,
      ...foldKeymap,
      ...completionKeymap,
      indentWithTab,
    ]),
    EditorView.updateListener.of((update) => {
      if (!onUpdate) return
      if (update.docChanged) {
        onUpdate({ text: update.state.doc.toString(), cursor: cursorInfo(update.state), changed: true })
      } else if (update.selectionSet) {
        onUpdate({ cursor: cursorInfo(update.state), changed: false })
      }
    }),
  ]
}

export function createState({ doc, prefs, readOnly, onUpdate, onSave, onFormat }) {
  return EditorState.create({
    doc: doc.text,
    extensions: makeExtensions({ prefs, readOnly, onUpdate, onSave, onFormat }),
  })
}

export function cursorInfo(state) {
  const range = state.selection.main
  const line = state.doc.lineAt(range.head)
  const selectionLength = state.selection.ranges.reduce((total, item) => total + (item.to - item.from), 0)
  return {
    line: line.number,
    column: range.head - line.from + 1,
    lines: state.doc.lines,
    selectionLength,
    selectedLines:
      selectionLength === 0 ? 0 : state.doc.lineAt(range.to).number - line.number + 1,
  }
}

export function reconfigureForPrefs(view, prefs) {
  view.dispatch({
    effects: [
      wrapConf.reconfigure(prefs.wordWrap ? EditorView.lineWrapping : []),
      tabConf.reconfigure(tabExtensions(prefs)),
    ],
  })
}

export function reconfigureReadOnly(view, readOnly) {
  view.dispatch({ effects: readOnlyConf.reconfigure(readOnlyExtensions(readOnly)) })
}

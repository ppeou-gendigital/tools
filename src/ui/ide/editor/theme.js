// One editor theme that reads the page's CSS variables, so switching the app
// theme never requires reconfiguring CodeMirror.

import { EditorView } from '@codemirror/view'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'

export const notatnikTheme = EditorView.theme({
  '&': {
    color: 'var(--ed-ink)',
    backgroundColor: 'var(--ed-bg)',
    height: '100%',
    fontSize: 'var(--ed-font-size, 13px)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--font-mono)',
    lineHeight: 'var(--ed-line-height, 1.55)',
    overflow: 'auto',
  },
  '.cm-content': { caretColor: 'var(--accent)', padding: '8px 0 40vh' },
  '.cm-line': { padding: '0 12px 0 4px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
    { backgroundColor: 'var(--ed-selection)' },
  '.cm-selectionMatch': { backgroundColor: 'var(--ed-selection-match)' },
  '.cm-gutters': {
    backgroundColor: 'var(--ed-gutter-bg)',
    color: 'var(--ed-gutter-ink)',
    borderRight: '1px solid var(--ed-border)',
    minWidth: '46px',
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 14px' },
  '.cm-activeLine': { backgroundColor: 'var(--ed-active-line)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--ed-active-gutter)', color: 'var(--ed-ink)' },
  '.cm-foldGutter .cm-gutterElement': { color: 'var(--ed-gutter-ink)', padding: '0 4px' },
  '.cm-foldPlaceholder': {
    backgroundColor: 'var(--field)',
    border: '1px solid var(--field-border)',
    color: 'var(--page-dim)',
    borderRadius: '3px',
    padding: '0 6px',
    margin: '0 2px',
  },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--ed-bracket-bg)',
    outline: '1px solid var(--ed-bracket)',
  },
  '.cm-nonmatchingBracket': { color: 'var(--danger)' },
  '.cm-searchMatch': {
    backgroundColor: 'var(--ed-search)',
    outline: '1px solid var(--ed-search-border)',
  },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--ed-search-active)' },
  '.cm-panels': {
    backgroundColor: 'var(--panel)',
    color: 'var(--page-ink)',
    borderTop: '1px solid var(--panel-border)',
    fontFamily: 'var(--font-sans)',
  },
  '.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--panel-border)' },
  '.cm-panel.cm-search': { padding: '8px 12px', fontSize: '12px' },
  '.cm-panel.cm-search input, .cm-panel.cm-search button, .cm-panel.cm-search select': {
    fontFamily: 'var(--font-sans)',
    fontSize: '12px',
  },
  '.cm-textfield': {
    backgroundColor: 'var(--field)',
    color: 'var(--page-ink)',
    border: '1px solid var(--field-border)',
    borderRadius: '4px',
    padding: '4px 7px',
    outline: 'none',
  },
  '.cm-textfield:focus': { borderColor: 'var(--accent)' },
  '.cm-button': {
    backgroundImage: 'none',
    backgroundColor: 'var(--field)',
    color: 'var(--page-ink)',
    border: '1px solid var(--field-border)',
    borderRadius: '4px',
    padding: '4px 9px',
    cursor: 'pointer',
  },
  '.cm-button:hover': { backgroundColor: 'var(--field-border)' },
  '.cm-panel.cm-search label': { color: 'var(--page-dim)', fontSize: '11px' },
  '.cm-tooltip': {
    backgroundColor: 'var(--panel)',
    border: '1px solid var(--panel-border)',
    borderRadius: '6px',
    color: 'var(--page-ink)',
  },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: 'var(--accent)',
    color: 'var(--accent-ink)',
  },
  '.cm-tooltip-autocomplete > ul > li': { fontFamily: 'var(--font-mono)', fontSize: '12px' },
  '.cm-completionDetail': { color: 'var(--page-dim)', fontStyle: 'normal' },
  '.cm-annotation': { color: 'var(--page-dim)' },
  '.cm-gutterElement': { fontSize: '11px' },
  '.cm-searchMatch .cm-selectionBackground': { backgroundColor: 'transparent' },
})

export const notatnikHighlight = HighlightStyle.define([
  { tag: t.comment, color: 'var(--syn-comment)', fontStyle: 'italic' },
  { tag: [t.keyword, t.moduleKeyword, t.controlKeyword, t.operatorKeyword], color: 'var(--syn-keyword)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--syn-string)' },
  { tag: [t.number, t.integer, t.float], color: 'var(--syn-number)' },
  { tag: [t.bool, t.null, t.atom], color: 'var(--syn-atom)' },
  { tag: [t.variableName, t.propertyName], color: 'var(--syn-variable)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--syn-function)' },
  { tag: [t.definition(t.variableName), t.definition(t.propertyName)], color: 'var(--syn-definition)' },
  { tag: [t.typeName, t.className, t.namespace], color: 'var(--syn-type)' },
  { tag: [t.tagName], color: 'var(--syn-keyword)' },
  { tag: [t.attributeName], color: 'var(--syn-attribute)' },
  { tag: [t.attributeValue], color: 'var(--syn-string)' },
  { tag: [t.operator, t.punctuation, t.separator], color: 'var(--syn-punctuation)' },
  { tag: [t.bracket], color: 'var(--syn-punctuation)' },
  { tag: [t.meta, t.processingInstruction], color: 'var(--syn-meta)' },
  { tag: [t.link, t.url], color: 'var(--syn-link)', textDecoration: 'underline' },
  { tag: [t.heading], color: 'var(--syn-heading)', fontWeight: '600' },
  { tag: [t.emphasis], fontStyle: 'italic' },
  { tag: [t.strong], fontWeight: '700' },
  { tag: [t.strikethrough], textDecoration: 'line-through' },
  { tag: [t.invalid], color: 'var(--danger)' },
  { tag: [t.escape], color: 'var(--syn-number)' },
])

export const editorThemeExtensions = [notatnikTheme, syntaxHighlighting(notatnikHighlight)]

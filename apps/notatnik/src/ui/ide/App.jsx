import { useEffect, useMemo, useRef, useState } from 'react'
import { useIde } from './useIde.js'
import { TitleBar } from './components/TitleBar.jsx'
import { TabBar } from './components/TabBar.jsx'
import { docPathLabel, docPathTooltip } from '../../lib/docPath.js'
import { Sidebar } from './components/Sidebar.jsx'
import { StatusBar } from './components/StatusBar.jsx'
import { EditorArea, Welcome } from './components/EditorArea.jsx'
import { CompareView } from './components/CompareView.jsx'
import { MultiCompareView } from './components/MultiCompareView.jsx'
import { UrlDiffView } from './components/UrlDiffView.jsx'
import { CommandPalette } from './components/CommandPalette.jsx'
import { SettingsDialog } from './components/SettingsDialog.jsx'
import { ComparePicker } from './components/ComparePicker.jsx'
import { LanguageDialog } from './components/LanguageDialog.jsx'
import { Modal, PromptDialog, ConfirmDialog, OpenUrlDialog } from './components/Dialog.jsx'
import { JobStrip, Toast } from './components/Toast.jsx'
import { getHandleByPath } from '../../platform/fsa.js'
import { basename, normalizePath } from '../../lib/paths.js'
import { formatBytes } from '../../lib/encoding.js'
import { FORMAT_LANGUAGE_CHOICES } from '../../lib/languages.js'
import { nextTheme } from '../../lib/theme.js'

const MINIFY_LABELS = {
  js: 'JavaScript',
  css: 'CSS',
  json: 'JSON',
  html: 'HTML',
  xml: 'XML',
  svg: 'SVG',
}

const VERSION =
  globalThis.chrome?.runtime?.getManifest?.()?.version ??
  (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0')

const SHORTCUTS = [
  ['⌘S', 'Save'],
  ['⌘⇧S', 'Save as'],
  ['⌘O', 'Open file'],
  ['⌘⇧O', 'Open folder'],
  ['⌘P', 'Go to file'],
  ['⌘⇧P', 'Command palette'],
  ['⌘F', 'Find / replace'],
  ['⌘G', 'Go to line'],
  ['⌘⇧F', 'Find in files'],
  ['⇧⌥F', 'Format document'],
  ['⌘⌥D', 'Compare files'],
  ['⌘⌥K', 'Compare URLs'],
  ['⌥W', 'Close tab'],
  ['⌥1…9', 'Switch tab'],
  ['⌥N', 'New file'],
  ['⌥Z', 'Toggle word wrap'],
  ['⌘,', 'Settings'],
]

function ShortcutTable() {
  return (
    <table className="shortcut-table">
      <tbody>
        {SHORTCUTS.map(([keys, label]) => (
          <tr key={keys}>
            <td>
              <kbd>{keys}</kbd>
            </td>
            <td>{label}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function App() {
  const ide = useIde()
  const { actions, activeDoc } = ide
  const dirtyDoc = ide.docs.find((doc) => doc.id === ide.dialog?.docId) ?? null
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

  const activeDocPath = activeDoc ? docPathLabel(activeDoc, ide.workspaces) : ''
  const activeDocPathTitle = activeDoc
    ? docPathTooltip(activeDoc, ide.workspaces, {
        dirty: activeDoc.text !== activeDoc.savedText,
      })
    : ''

  useEffect(() => {
    document.title = activeDoc
      ? `${activeDocPath}${activeDoc.text !== activeDoc.savedText ? ' •' : ''} — notatnik`
      : 'notatnik'
  }, [activeDoc, activeDocPath])

  async function openWorkspacePath(path) {
    const workspace = ide.activeWorkspace
    if (!workspace?.handle) return
    const relative = path.startsWith('/') ? normalizePath(path) : path
    try {
      const handle = await getHandleByPath(workspace.handle, relative)
      if (!handle) {
        actions.toast(`${path} was not found`, 'warning')
        return
      }
      await actions.openHandle(handle, { workspace, path: relative, name: basename(relative) })
    } catch (error) {
      actions.toastError(error)
    }
  }

  const paletteCommands = useMemo(() => {
    const extra = [
      { id: 'select-compare', label: 'Select active file for compare', run: () => {
        if (!activeDoc) return
        actions.setPendingCompareId(activeDoc.id)
        actions.toast(`Selected ${activeDoc.name} for compare`, 'info')
      } },
      { id: 'compare-selected', label: 'Compare selected file with active', run: actions.compareWithSelected },
      { id: 'compare-formatted', label: 'Compare active buffer with formatted', run: () => void actions.formatDoc({ compare: true }) },
      { id: 'compare-url', label: 'Compare active buffer with a URL…', run: () => actions.setDialog({ type: 'url', task: 'compare' }) },
      { id: 'save-copy', label: 'Save a copy (download)', run: () => void actions.saveCopy() },
      { id: 'close-all', label: 'Close all files', run: actions.closeAll },
      { id: 'revert', label: 'Revert file to disk', run: () => void actions.revertDoc() },
      ...Object.entries(MINIFY_LABELS).map(([kind, label]) => ({
        id: `minify-${kind}`,
        label: `Minify ${label}`,
        run: () => actions.setDialog({ type: 'minify', kind }),
      })),
      { id: 'shortcuts', label: 'Keyboard shortcuts', run: () => actions.setDialog({ type: 'shortcuts' }) },
      { id: 'about', label: 'About notatnik', run: () => actions.setDialog({ type: 'about' }) },
    ]
    return [...ide.commands, ...extra]
  }, [ide.commands, actions, activeDoc])

  const menus = [
    {
      id: 'file',
      label: 'File',
      items: [
        { label: 'New file', shortcut: '⌥N', run: actions.newDoc },
        { label: 'Open file…', shortcut: '⌘O', run: actions.openFiles },
        { label: 'Open folder…', shortcut: '⌘⇧O', run: actions.openFolder },
        { label: 'Open URL…', run: () => actions.setDialog({ type: 'url', task: 'open' }) },
        { separator: true },
        { label: 'Save', shortcut: '⌘S', disabled: !activeDoc, run: () => void actions.saveDoc() },
        { label: 'Save as…', shortcut: '⌘⇧S', disabled: !activeDoc, run: () => void actions.saveDoc(activeDoc.id, { saveAs: true }) },
        { label: 'Save a copy', disabled: !activeDoc, run: () => void actions.saveCopy() },
        { label: 'Save all', run: actions.saveAll },
        { separator: true },
        { label: 'Revert to disk', disabled: !activeDoc, run: () => void actions.revertDoc() },
        { label: 'Close tab', shortcut: '⌥W', disabled: !activeDoc, run: () => actions.closeDoc() },
        { label: 'Close all', run: actions.closeAll },
        { separator: true },
        {
          label: 'Find in files',
          shortcut: '⌘⇧F',
          run: () => {
            actions.setFindOpen(true)
            actions.setSidebarOpen(true)
          },
        },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        { label: 'Undo', shortcut: '⌘Z', disabled: !activeDoc, run: actions.doUndo },
        { label: 'Redo', shortcut: '⌘⇧Z', disabled: !activeDoc, run: actions.doRedo },
        { separator: true },
        { label: 'Cut', shortcut: '⌘X', disabled: !activeDoc, run: actions.doCut },
        { label: 'Copy', shortcut: '⌘C', disabled: !activeDoc, run: actions.doCopy },
        { label: 'Paste', shortcut: '⌘V', disabled: !activeDoc, run: actions.doPaste },
        { label: 'Select all', shortcut: '⌘A', disabled: !activeDoc, run: actions.doSelectAll },
        { separator: true },
        { label: 'Find / replace', shortcut: '⌘F', disabled: !activeDoc, run: actions.doFind },
        { label: 'Go to line', shortcut: '⌘G', disabled: !activeDoc, run: actions.doGotoLine },
      ],
    },
    {
      id: 'selection',
      label: 'Selection',
      items: [
        { label: 'Sort lines ascending', run: () => actions.applyTransform('sort-asc') },
        { label: 'Sort lines descending', run: () => actions.applyTransform('sort-desc') },
        { label: 'Sort lines (numeric)', run: () => actions.applyTransform('sort-asc-numeric') },
        { label: 'Unique lines', run: () => actions.applyTransform('unique') },
        { separator: true },
        { label: 'Trim trailing whitespace', run: () => actions.applyTransform('trim-trailing') },
        { label: 'Remove blank lines', run: () => actions.applyTransform('remove-blank') },
        { label: 'Reverse lines', run: () => actions.applyTransform('reverse') },
        { label: 'Join lines', run: () => actions.applyTransform('join') },
        { label: 'Add line numbers', run: () => actions.applyTransform('add-lines') },
        { label: 'Remove line numbers', run: () => actions.applyTransform('remove-lines') },
        { separator: true },
        { label: 'Tabs → spaces', run: () => actions.applyTransform('tabs-to-spaces') },
        { label: 'Spaces → tabs', run: () => actions.applyTransform('spaces-to-tabs') },
        { separator: true },
        { label: 'UPPER CASE', run: () => actions.applyTransform('case-upper') },
        { label: 'lower case', run: () => actions.applyTransform('case-lower') },
        { label: 'Title Case', run: () => actions.applyTransform('case-title') },
        { label: 'snake_case', run: () => actions.applyTransform('case-snake') },
        { label: 'kebab-case', run: () => actions.applyTransform('case-kebab') },
        { label: 'camelCase', run: () => actions.applyTransform('case-camel') },
        { label: 'PascalCase', run: () => actions.applyTransform('case-pascal') },
        { separator: true },
        { label: 'JSON pretty print', run: () => actions.applyTransform('json-pretty') },
        { label: 'JSON sort keys', run: () => actions.applyTransform('json-sort') },
        { label: 'JSON minify', run: () => actions.applyTransform('json-minify') },
        { label: 'JSON escape', run: () => actions.applyTransform('json-escape') },
        { label: 'JSON unescape', run: () => actions.applyTransform('json-unescape') },
        { separator: true },
        { label: 'Base64 encode', run: () => actions.applyTransform('base64-encode') },
        { label: 'Base64 decode', run: () => actions.applyTransform('base64-decode') },
        { label: 'URL encode', run: () => actions.applyTransform('url-encode') },
        { label: 'URL decode', run: () => actions.applyTransform('url-decode') },
        { label: 'Duplicate lines', run: () => actions.applyTransform('duplicate') },
      ],
    },
    {
      id: 'view',
      label: 'View',
      items: [
        { label: 'Toggle sidebar', checked: ide.sidebarOpen, run: () => actions.setSidebarOpen(!ide.sidebarOpen) },
        {
          label: 'Markdown preview',
          checked: ide.previewOpen,
          disabled: activeDoc?.language?.id !== 'markdown',
          run: actions.togglePreview,
        },
        { label: 'Word wrap', checked: ide.prefs.wordWrap, run: () => actions.updatePrefs({ wordWrap: !ide.prefs.wordWrap }) },
        { separator: true },
        {
          label: 'Welcome page',
          shortcut: '⌥H',
          checked: ide.welcomeOpen,
          run: actions.showWelcome,
        },
        {
          label: `Theme: ${ide.prefs.theme}`,
          run: () => actions.updatePrefs({ theme: nextTheme(ide.prefs.theme) }),
        },
        { label: 'Settings…', shortcut: '⌘,', run: () => actions.setSettingsOpen(true) },
      ],
    },
    {
      id: 'tools',
      label: 'Tools',
      items: [
        { label: 'Format document', shortcut: '⇧⌥F', disabled: !activeDoc, run: () => void actions.formatDoc() },
        {
          label: 'Format as… (choose language)',
          disabled: !activeDoc,
          run: () => actions.openFormatLanguageDialog(),
        },
        {
          label: 'Compare with formatted',
          disabled: !activeDoc,
          run: () => void actions.formatDoc({ compare: true }),
        },
        { separator: true },
        ...Object.entries(MINIFY_LABELS).map(([kind, label]) => ({
          label: `Minify ${label}`,
          disabled: !activeDoc,
          run: () => actions.setDialog({ type: 'minify', kind }),
        })),
        { separator: true },
        { label: 'Document statistics', disabled: !activeDoc, run: actions.showStats },
        { label: 'Copy SHA-256 of file/selection', disabled: !activeDoc, run: actions.copyHash },
      ],
    },
    {
      id: 'compare',
      label: 'Compare',
      items: [
        { label: 'Compare open files…', run: actions.openComparePicker },
        {
          label: 'Compare URLs…',
          shortcut: '⌘⌥K',
          run: () => actions.openUrlCompare(),
        },
        { label: 'Compare with clipboard', disabled: !activeDoc, run: actions.compareWithClipboard },
        {
          label: 'Compare with URL…',
          disabled: !activeDoc,
          run: () => actions.setDialog({ type: 'url', task: 'compare' }),
        },
        { separator: true },
        {
          label: 'Select current file for compare',
          disabled: !activeDoc,
          run: () => {
            actions.setPendingCompareId(activeDoc.id)
            actions.toast(`Selected ${activeDoc.name} for compare`, 'info')
          },
        },
        {
          label: 'Compare with selected',
          disabled: !ide.pendingCompareId,
          run: actions.compareWithSelected,
        },
      ],
    },
    {
      id: 'help',
      label: 'Help',
      items: [
        { label: 'Keyboard shortcuts', run: () => actions.setDialog({ type: 'shortcuts' }) },
        { label: 'About notatnik', run: () => actions.setDialog({ type: 'about' }) },
      ],
    },
  ]

  if (!ide.ready) {
    return (
      <div className="boot-screen">
        <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width={48} height={48} />
        <span className="spinner" />
        <p>Opening notatnik…</p>
      </div>
    )
  }

  return (
    <div
      className="ide-shell"
      data-sidebar={ide.sidebarOpen ? 'open' : 'closed'}
      onDragEnter={(event) => {
        if (![...(event.dataTransfer?.types ?? [])].includes('Files')) return
        event.preventDefault()
        dragDepth.current += 1
        setDragging(true)
      }}
      onDragOver={(event) => {
        if ([...(event.dataTransfer?.types ?? [])].includes('Files')) event.preventDefault()
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (!dragDepth.current) setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        dragDepth.current = 0
        setDragging(false)
        void actions.openDroppedItems(event.dataTransfer)
      }}
    >
      {dragging ? <div className="drop-overlay">Drop files or a folder to open</div> : null}
      <TitleBar
        menus={menus}
        theme={ide.prefs.theme}
        onCycleTheme={() => actions.updatePrefs({ theme: nextTheme(ide.prefs.theme) })}
        onOpenPalette={() => actions.openPalette('commands')}
        onOpenWelcome={actions.showWelcome}
        onSettings={() => actions.setSettingsOpen(true)}
        sidebarOpen={ide.sidebarOpen}
        onToggleSidebar={() => actions.setSidebarOpen(!ide.sidebarOpen)}
        fileName={ide.welcomeOpen || ide.activeComparisonId ? null : activeDoc?.name}
        filePath={ide.welcomeOpen || ide.activeComparisonId ? null : activeDocPath}
        dirty={
          !ide.welcomeOpen && !ide.activeComparisonId && activeDoc
            ? activeDoc.text !== activeDoc.savedText
            : false
        }
      />
      <TabBar
        docs={ide.docs}
        workspaces={ide.workspaces}
        activeId={ide.activeComparisonId ? null : ide.activeId}
        comparisons={ide.comparisons}
        activeComparisonId={ide.activeComparisonId}
        onSelect={actions.setActiveId}
        onClose={actions.closeDoc}
        onNew={actions.newDoc}
        onSelectComparison={actions.activateComparison}
        onCloseComparison={actions.closeComparison}
      />

      <div className="workspace">
        {ide.sidebarOpen ? (
          <Sidebar
            width={ide.sidebarWidth}
            onWidthChange={actions.setSidebarWidth}
            workspaces={ide.workspaces}
            activeWorkspaceId={ide.activeWorkspaceId}
            onSelectWorkspace={actions.selectWorkspace}
            onOpenFolder={actions.openFolder}
            onReconnect={actions.reconnectWorkspace}
            onCloseWorkspace={actions.closeWorkspace}
            prefs={ide.prefs}
            refreshToken={ide.refreshToken}
            onRefresh={() => actions.setRefreshToken((value) => value + 1)}
            onOpenFile={(workspace, entry) =>
              void actions.openHandle(entry.handle, {
                workspace,
                path: entry.path,
                name: entry.name,
              })
            }
            onNewFile={actions.newFileIn}
            onNewFolder={actions.newFolderIn}
            onRename={(entry) => actions.renameEntry(ide.activeWorkspace, entry)}
            onDelete={(entry) => actions.deleteEntry(ide.activeWorkspace, entry)}
            docs={ide.docs}
            activeId={ide.activeId}
            onSelectDoc={actions.setActiveId}
            onCloseDoc={actions.closeDoc}
            recents={ide.recents}
            onOpenRecent={actions.openRecent}
            findOpen={ide.findOpen}
            onToggleFind={() => {
              actions.setFindOpen(!ide.findOpen)
              actions.setSidebarOpen(true)
            }}
            onOpenMatch={actions.openMatch}
          />
        ) : null}

        <main className="main-area">
          {ide.comparisons.map((session) => {
            const active = session.id === ide.activeComparisonId
            return (
              <div
                className="compare-slot"
                key={session.id}
                style={{ display: active ? 'flex' : 'none' }}
              >
                {session.kind === 'urls' ? (
                  <UrlDiffView
                    spec={session}
                    onChange={(patch) => actions.updateUrlComparison(session.id, patch)}
                    onClose={() => actions.closeComparison(session.id)}
                  />
                ) : session.sources ? (
                  <MultiCompareView
                    spec={session}
                    onClose={() => actions.closeComparison(session.id)}
                    onOpenSource={actions.openCompareSource}
                    onToggleFormat={actions.toggleComparisonFormat}
                    onRefresh={actions.refreshComparisonSources}
                  />
                ) : (
                  <CompareView
                    spec={session}
                    prefs={ide.prefs}
                    onClose={() => actions.closeComparison(session.id)}
                    onApply={actions.applyCompareText}
                    onOpenAsDoc={actions.openCompareAsDoc}
                    onSaveDoc={(id) => void actions.saveDoc(id)}
                    onToggleFormat={actions.toggleComparisonFormat}
                    onRefresh={actions.refreshComparisonSources}
                    onChange={(side, text) =>
                      actions.updateComparisonEdit(session.id, side, text)
                    }
                  />
                )}
              </div>
            )
          })}

          {activeDoc ? (
            <div
              className="editor-wrap"
              style={{ display: ide.activeComparisonId || ide.welcomeOpen ? 'none' : undefined }}
            >
              <EditorArea
                doc={activeDoc}
                prefs={ide.prefs}
                onUpdate={actions.handleEditorUpdate}
                onSave={() => void actions.saveDoc()}
                onFormat={() => void actions.formatDoc()}
                onReady={actions.setEditorView}
                previewOpen={ide.previewOpen}
                onTogglePreview={actions.togglePreview}
                workspace={ide.activeWorkspace}
                onOpenPath={openWorkspacePath}
                compare={Boolean(ide.compare)}
                splitPercent={ide.splitPercent}
                onSplitChange={actions.setSplitPercent}
                onCompare={actions.openComparePicker}
              />
            </div>
          ) : null}

          {(ide.welcomeOpen || !activeDoc) && !ide.activeComparisonId ? (
            <Welcome
              activeDoc={activeDoc}
              onReturn={actions.hideWelcome}
              onNew={actions.newDoc}
              onOpenFile={actions.openFiles}
              onOpenFolder={actions.openFolder}
              onOpenUrl={() => actions.setDialog({ type: 'url', task: 'open' })}
              onCompare={actions.openComparePicker}
              onCompareUrls={() => actions.openUrlCompare()}
              recents={ide.recents}
              onOpenRecent={actions.openRecent}
            />
          ) : null}
        </main>
      </div>

      <StatusBar
        doc={activeDoc}
        path={activeDocPath}
        pathTitle={activeDocPathTitle}
        cursor={ide.cursor}
        prefs={ide.prefs}
        home={ide.welcomeOpen}
        openCount={ide.docs.length}
        saving={activeDoc ? ide.savingIds?.has(activeDoc.id) : false}
        onPrefsChange={actions.updatePrefs}
        onEncodingChange={(value) => activeDoc && actions.changeEncoding(activeDoc.id, value)}
        onEolChange={(eol) => activeDoc && actions.changeEol(activeDoc.id, eol)}
        onLanguageChange={(languageId) => activeDoc && actions.setDocLanguage(activeDoc.id, languageId)}
        onSave={() => void actions.saveDoc()}
      />

      <JobStrip job={ide.job} />
      <Toast toast={ide.toastState} onDismiss={() => actions.setToastState(null)} />

      {ide.palette ? (
        <CommandPalette
          mode={ide.palette.mode}
          items={ide.palette.items}
          loading={ide.palette.loading}
          onClose={() => actions.setPalette(null)}
          onPick={(item) => {
            actions.setPalette(null)
            item.run?.()
          }}
        />
      ) : null}

      {ide.settingsOpen ? (
        <SettingsDialog
          prefs={ide.prefs}
          onSave={(next) => actions.setPrefs(next)}
          onClose={() => actions.setSettingsOpen(false)}
        />
      ) : null}

      {ide.dialog?.type === 'prompt' ? (
        <PromptDialog
          title={ide.dialog.title}
          label={ide.dialog.label}
          initialValue={ide.dialog.initialValue}
          placeholder={ide.dialog.placeholder}
          confirmLabel={ide.dialog.confirmLabel}
          multiline={ide.dialog.multiline}
          hint={ide.dialog.hint}
          onCancel={() => actions.setDialog(null)}
          onSubmit={(value) => {
            const submit = ide.dialog.onSubmit
            actions.setDialog(null)
            void submit?.(value)
          }}
        />
      ) : null}

      {ide.dialog?.type === 'url' ? (
        <OpenUrlDialog
          task={ide.dialog.task}
          onCancel={() => actions.setDialog(null)}
          onSubmit={(value) => {
            const task = ide.dialog.task
            actions.setDialog(null)
            void actions.openUrl(value, { compare: task === 'compare' })
          }}
        />
      ) : null}

      {ide.dialog?.type === 'compare-picker' ? (
        <ComparePicker
          docs={ide.docs}
          workspaces={ide.workspaces}
          files={ide.dialog.files ?? []}
          tabs={ide.dialog.tabs ?? []}
          initialSources={ide.dialog.initialSources}
          initialLeft={
            ide.pendingCompareId
              ? { selection: `doc:${ide.pendingCompareId}`, url: '' }
              : undefined
          }
          initialRight={activeDoc ? { selection: `doc:${activeDoc.id}`, url: '' } : undefined}
          onCancel={() => actions.setDialog(null)}
          onCompare={actions.compareFromPicker}
        />
      ) : null}

      {ide.dialog?.type === 'format-language' && activeDoc ? (
        <LanguageDialog
          docName={activeDoc.name}
          options={FORMAT_LANGUAGE_CHOICES}
          initialLanguageId={activeDoc.language?.id}
          onCancel={() => actions.setDialog(null)}
          onSet={(choice) => {
            actions.setDocLanguage(activeDoc.id, choice.id)
            actions.setDialog(null)
            actions.toast(`Language set to ${choice.label}`, 'info')
          }}
          onFormat={(choice) => {
            const compare = Boolean(ide.dialog.compare)
            actions.setDialog(null)
            void actions.formatDocAs(choice.id, { compare })
          }}
        />
      ) : null}

      {ide.dialog?.type === 'confirm' ? (
        <ConfirmDialog
          title={ide.dialog.title}
          message={ide.dialog.message}
          confirmLabel={ide.dialog.confirmLabel}
          tone={ide.dialog.tone}
          onCancel={() => actions.setDialog(null)}
          onConfirm={() => void ide.dialog.onConfirm?.()}
        />
      ) : null}

      {ide.dialog?.type === 'close-dirty' && dirtyDoc ? (
        <Modal
          title="Save changes?"
          onClose={() => actions.setDialog(null)}
          width={520}
          footer={
            <>
              <button className="btn ghost" onClick={() => actions.setDialog(null)}>
                Cancel
              </button>
              <button
                className="btn ghost danger-text"
                onClick={() => {
                  actions.forceCloseDoc(dirtyDoc.id)
                  actions.setDialog(null)
                }}
              >
                Don’t save
              </button>
              <button
                className="btn primary"
                onClick={async () => {
                  const saved = await actions.saveDoc(dirtyDoc.id)
                  if (saved) {
                    actions.setDialog(null)
                    actions.closeDoc(dirtyDoc.id)
                  }
                }}
              >
                Save
              </button>
            </>
          }
        >
          <p className="dialog-message">
            <strong>{dirtyDoc.name}</strong> has unsaved changes.
          </p>
        </Modal>
      ) : null}

      {ide.dialog?.type === 'conflict' && dirtyDoc ? (
        <Modal
          title="File changed on disk"
          onClose={() => actions.setDialog(null)}
          width={540}
          footer={
            <>
              <button className="btn ghost" onClick={() => actions.setDialog(null)}>
                Cancel
              </button>
              <button
                className="btn"
                onClick={() => {
                  actions.setDialog(null)
                  void actions.revertDoc(dirtyDoc.id)
                }}
              >
                Reload from disk
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  actions.setDialog(null)
                  void actions.forceSave(dirtyDoc.id)
                }}
              >
                Overwrite
              </button>
            </>
          }
        >
          <p className="dialog-message">
            <strong>{dirtyDoc.name}</strong> was modified outside notatnik. Overwriting will replace those changes.
          </p>
        </Modal>
      ) : null}

      {ide.dialog?.type === 'external' && dirtyDoc ? (
        <Modal
          title="Reload from disk?"
          onClose={() => actions.setDialog(null)}
          width={540}
          footer={
            <>
              <button className="btn ghost" onClick={() => actions.setDialog(null)}>
                Keep my changes
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  actions.setDialog(null)
                  void actions.revertDoc(dirtyDoc.id)
                }}
              >
                Reload
              </button>
            </>
          }
        >
          <p className="dialog-message">
            <strong>{dirtyDoc.name}</strong> changed on disk. Reload and discard the buffer, or keep editing.
          </p>
        </Modal>
      ) : null}

      {ide.dialog?.type === 'minify' ? (
        <ConfirmDialog
          title={`Minify ${MINIFY_LABELS[ide.dialog.kind]}?`}
          message={`${activeDoc?.name ?? 'The buffer'} · ${formatBytes(
            new Blob([activeDoc?.text ?? '']).size,
          )}. The buffer is rewritten and can be undone.`}
          confirmLabel="Minify"
          onCancel={() => actions.setDialog(null)}
          onConfirm={() => {
            const kind = ide.dialog.kind
            actions.setDialog(null)
            void actions.minifyDoc(kind)
          }}
        />
      ) : null}

      {ide.dialog?.type === 'stats' ? (
        <Modal
          title={`Statistics · ${ide.dialog.name}`}
          onClose={() => actions.setDialog(null)}
          width={420}
          footer={
            <button className="btn primary" onClick={() => actions.setDialog(null)}>
              Close
            </button>
          }
        >
          <table className="stats-table">
            <tbody>
              <tr>
                <th>Lines</th>
                <td>{ide.dialog.stats.lines.toLocaleString()}</td>
              </tr>
              <tr>
                <th>Words</th>
                <td>{ide.dialog.stats.words.toLocaleString()}</td>
              </tr>
              <tr>
                <th>Characters</th>
                <td>{ide.dialog.stats.chars.toLocaleString()}</td>
              </tr>
              <tr>
                <th>UTF-8 bytes</th>
                <td>{ide.dialog.stats.bytes.toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
        </Modal>
      ) : null}

      {ide.dialog?.type === 'shortcuts' ? (
        <Modal
          title="Keyboard shortcuts"
          onClose={() => actions.setDialog(null)}
          width={560}
          footer={
            <button className="btn primary" onClick={() => actions.setDialog(null)}>
              Close
            </button>
          }
        >
          <ShortcutTable />
          <p className="form-hint">
            Chrome reserves some shortcuts (⌘W, ⌘T, ⌘N, ⌃Tab). notatnik uses alternatives that a tab can capture.
          </p>
        </Modal>
      ) : null}

      {ide.dialog?.type === 'about' ? (
        <Modal
          title="notatnik"
          onClose={() => actions.setDialog(null)}
          width={480}
          footer={
            <button className="btn primary" onClick={() => actions.setDialog(null)}>
              Close
            </button>
          }
        >
          <p className="dialog-message">
            A local-first text IDE in a tab. Files are read and written through the File System Access API,
            buffers live in IndexedDB, and remote documents need per-origin permission.
          </p>
          <p className="form-hint">
            Version {VERSION} · CodeMirror 6 · Prettier, Terser, csso and SVGO run in a Web Worker.
          </p>
        </Modal>
      ) : null}
    </div>
  )
}

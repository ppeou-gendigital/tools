// Session rules: when a document needs saving, and how document records are
// trimmed for IndexedDB (handles live in their own store, keyed by handleKey).

export function isDirty(doc) {
  return doc?.text !== doc?.savedText
}

export function saveLabel(doc) {
  if (doc?.readOnly) return 'Read-only'
  if (!isDirty(doc)) return 'Saved'
  return doc?.source?.kind === 'disk' ? 'Unsaved changes' : 'Not saved to disk'
}

export function serializableDoc(doc) {
  return {
    id: doc.id,
    name: doc.name,
    path: doc.path ?? '',
    source: doc.source ?? { kind: 'untitled' },
    text: doc.text,
    savedText: doc.savedText,
    eol: doc.eol ?? 'lf',
    encoding: doc.encoding ?? 'utf-8',
    bom: Boolean(doc.bom),
    language: doc.language ?? null,
    lastModified: doc.lastModified ?? null,
    readOnly: Boolean(doc.readOnly),
    openedAt: doc.openedAt ?? Date.now(),
  }
}

export function externalChange(doc, file) {
  if (!file || !doc?.lastModified) return null
  if (file.lastModified === doc.lastModified) return null
  return {
    changed: true,
    newer: file.lastModified > doc.lastModified,
    size: file.size,
  }
}

export function sessionSnapshot({ docs, activeId, workspaces, activeWorkspaceId, comparisons = [], activeComparisonId = null }) {
  return {
    docIds: docs.map((doc) => doc.id),
    activeId,
    workspaceIds: workspaces.map((workspace) => workspace.id),
    activeWorkspaceId,
    comparisonIds: comparisons.map((entry) => entry.id),
    activeComparisonId,
    savedAt: Date.now(),
  }
}

export function sessionFromDocs(snapshot) {
  return Array.isArray(snapshot?.docs) ? snapshot.docs : []
}

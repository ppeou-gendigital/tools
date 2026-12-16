// The server sends every project with its openers already ranked (fit-first,
// then by the opener's fallback rank). These helpers only apply what the client
// knows on top of that: which apps are installed, and which app this project
// was last opened with.

export const PROJECT_APPS_KEY = 'ops.projectApps'

// Apps that say "open the folder" but are not a working default: a row click
// should not start remembering Finder as the editor for every project.
const NOT_A_DEFAULT = new Set(['finder', 'terminal'])

export function rankForProject(project, openers) {
  const available = openers.filter((opener) => opener.available)
  const byId = new Map(available.map((opener) => [opener.id, opener]))
  const ranked = []

  for (const id of project?.openers ?? []) {
    const opener = byId.get(id)
    if (opener) {
      ranked.push(opener)
      byId.delete(id)
    }
  }

  // A config edit can add an app that the cached ranking never saw; keep it.
  for (const opener of available) {
    if (byId.has(opener.id)) ranked.push(opener)
  }

  return ranked
}

export function openerFor(project, openers, lastUsed) {
  const ranked = rankForProject(project, openers)
  if (!ranked.length) return null
  if (lastUsed) {
    const remembered = ranked.find((opener) => opener.id === lastUsed)
    if (remembered) return remembered
  }
  return ranked[0]
}

export function shouldRemember(openerId) {
  return Boolean(openerId) && !NOT_A_DEFAULT.has(openerId)
}

export function filterProjects(projects, { query = '', root = 'all' } = {}) {
  const needle = query.trim().toLowerCase()
  return projects.filter((project) => {
    if (root === 'included') {
      if (!project.included) return false
    } else if (root !== 'all' && project.rootId !== root) {
      return false
    }
    if (!needle) return true

    return [project.name, project.relPath, project.path, project.git?.branch]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle))
  })
}

export function rootOptions(view) {
  const options = [{ value: 'all', label: 'All roots' }]
  for (const root of view?.roots ?? []) {
    if (!root.exists) continue
    options.push({ value: root.path, label: root.label })
  }
  if ((view?.projects ?? []).some((project) => project.included)) {
    options.push({ value: 'included', label: 'Included' })
  }
  return options
}

export function markerLookup(view) {
  return new Map((view?.markers ?? []).map((marker) => [marker.id, marker]))
}

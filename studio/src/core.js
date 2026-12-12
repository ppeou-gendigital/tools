// The generated page inlines layout-core.mjs as a classic script before this
// bundle runs, so the formulas always come from the file the CLI uses. Nothing
// here is bundled from the core: one copy, one source of truth.
export function getCore() {
  const core = window.LayoutCore
  if (!core) {
    throw new Error('layout-core.mjs was not inlined before the studio bundle')
  }
  return core
}

export function readConfig() {
  const element = document.getElementById('studio-config')
  if (!element) throw new Error('studio config is missing')
  return JSON.parse(element.textContent)
}

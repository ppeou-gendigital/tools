// Dev-only: the generated studio page inlines layout-core.mjs and the config
// as separate classic scripts. Vite dev serves them as modules instead, so the
// app boots from the same two globals in both environments.
import * as core from '../../layout-grid-helpers/scripts/layout-core.mjs'
import example from '../../layout-grid-helpers/templates/breakpoints.example.json'

window.LayoutCore = core.LayoutCore

const config = document.createElement('script')
config.type = 'application/json'
config.id = 'studio-config'
config.textContent = JSON.stringify(example)
document.body.appendChild(config)

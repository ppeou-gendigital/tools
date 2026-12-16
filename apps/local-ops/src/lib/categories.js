// The dashboard has no tabs: every service, launcher and action is a widget with
// a `category` declared on the server. The head's type filter simply hides the
// widgets that do not match. These helpers are the whole filter, kept out of the
// component so the edge cases (stale saved types, no selection, empty result)
// can be tested without a browser.

const FALLBACK = 'Other'

function categoryOf(entry) {
  return entry?.category ?? FALLBACK
}

// A saved selection can outlive the categories it names (a widget renamed, a
// category removed), so drop anything the server no longer offers.
export function normalizeSelection(saved, categories) {
  if (!Array.isArray(saved)) return []
  const known = new Set(categories ?? [])
  return saved.filter((value) => typeof value === 'string' && known.has(value))
}

export function matchesCategory(entry, selected) {
  if (!selected?.length) return true
  return selected.includes(categoryOf(entry))
}

// Every widget is filtered independently: a lane (like Browsers) can keep one
// tile and drop another if their categories differ. Lanes with no surviving
// widgets disappear, and the rest re-pack left without changing tile size.
export function filterWidgets(state, selected) {
  const services = (state?.services ?? []).filter((entry) => matchesCategory(entry, selected))
  const launchers = (state?.launchers ?? []).filter((entry) => matchesCategory(entry, selected))
  const actions = (state?.actions ?? []).filter((entry) => matchesCategory(entry, selected))
  const total =
    (state?.services?.length ?? 0) +
    (state?.launchers?.length ?? 0) +
    (state?.actions?.length ?? 0)

  return {
    services,
    launchers,
    actions,
    total,
    shown: services.length + launchers.length + actions.length,
    empty: Boolean(selected?.length) && services.length + launchers.length + actions.length === 0,
  }
}

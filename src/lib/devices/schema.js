const PLATFORMS = new Set([
  'ios',
  'ipados',
  'android',
  'windows',
  'mac',
  'none',
])

export const GROUP_ICONS = new Set([
  'phone',
  'tablet',
  'laptop',
  'desktop',
  'monitor',
])

export function slug(value) {
  return String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function positiveInt(value) {
  return Number.isInteger(value) && value > 0 ? value : null
}

function normalizeDefaults(raw) {
  const defaults = raw && typeof raw === 'object' ? raw : {}
  return {
    mobile: typeof defaults.mobile === 'boolean' ? defaults.mobile : false,
    dpr:
      typeof defaults.dpr === 'number' && defaults.dpr > 0 ? defaults.dpr : 1,
    platform: PLATFORMS.has(defaults.platform) ? defaults.platform : 'none',
  }
}

/**
 * Normalizes an editable devices.json into a predictable catalog. Invalid
 * entries are dropped and reported instead of breaking the whole popup.
 */
export function normalizeCatalog(raw) {
  const errors = []

  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.groups)) {
    return {
      version: 1,
      groups: [],
      errors: ['devices.json must contain a "groups" array.'],
    }
  }

  const groups = []
  const groupIds = new Set()
  const presetIds = new Set()

  raw.groups.forEach((rawGroup, groupIndex) => {
    if (!rawGroup || typeof rawGroup !== 'object') {
      errors.push(`Group ${groupIndex + 1} is not an object.`)
      return
    }

    const label =
      typeof rawGroup.label === 'string' ? rawGroup.label.trim() : ''
    if (!label) {
      errors.push(`Group ${groupIndex + 1} is missing a label.`)
      return
    }

    let id =
      typeof rawGroup.id === 'string' && rawGroup.id.trim()
        ? rawGroup.id.trim()
        : slug(label)
    if (!id) id = `group-${groupIndex + 1}`
    if (groupIds.has(id)) {
      errors.push(`Duplicate group id "${id}"; skipped.`)
      return
    }
    groupIds.add(id)

    const defaults = normalizeDefaults(rawGroup.defaults)
    const icon =
      typeof rawGroup.icon === 'string' && GROUP_ICONS.has(rawGroup.icon)
        ? rawGroup.icon
        : 'desktop'
    const presets = []
    const rawPresets = Array.isArray(rawGroup.presets) ? rawGroup.presets : []

    if (rawPresets.length === 0) {
      errors.push(`Group "${label}" has no presets.`)
    }

    rawPresets.forEach((rawPreset, presetIndex) => {
      if (!rawPreset || typeof rawPreset !== 'object') {
        errors.push(`Group "${label}" entry ${presetIndex + 1} is not an object.`)
        return
      }

      const presetLabel =
        typeof rawPreset.label === 'string' ? rawPreset.label.trim() : ''
      if (!presetLabel) {
        errors.push(`Group "${label}" entry ${presetIndex + 1} has no label.`)
        return
      }

      const width = positiveInt(rawPreset.width)
      if (!width) {
        errors.push(`"${presetLabel}" has an invalid width.`)
        return
      }

      let height = null
      if (rawPreset.height != null) {
        height = positiveInt(rawPreset.height)
        if (!height) {
          errors.push(`"${presetLabel}" has an invalid height.`)
          return
        }
      }

      let presetId =
        typeof rawPreset.id === 'string' && rawPreset.id.trim()
          ? rawPreset.id.trim()
          : slug(presetLabel)
      if (!presetId) presetId = `preset-${presetIndex + 1}`
      if (presetIds.has(presetId)) {
        const nextId = `${presetId}-${presetIndex + 1}`
        errors.push(`Duplicate preset id "${presetId}"; renamed to "${nextId}".`)
        presetId = nextId
      }
      presetIds.add(presetId)

      const dpr =
        typeof rawPreset.dpr === 'number' && rawPreset.dpr > 0
          ? rawPreset.dpr
          : defaults.dpr
      const mobile =
        typeof rawPreset.mobile === 'boolean'
          ? rawPreset.mobile
          : defaults.mobile
      const platform = PLATFORMS.has(rawPreset.platform)
        ? rawPreset.platform
        : defaults.platform
      const aliases = Array.isArray(rawPreset.aliases)
        ? rawPreset.aliases
            .filter((alias) => typeof alias === 'string' && alias.trim())
            .map((alias) => alias.trim())
        : []

      presets.push({
        id: presetId,
        label: presetLabel,
        width,
        height,
        dpr,
        mobile,
        platform,
        aliases,
        hidden: rawPreset.hidden === true,
        estimated: rawPreset.estimated === true,
        custom: rawPreset.custom === true,
        groupId: id,
      })
    })

    if (presets.length === 0) return

    groups.push({
      id,
      label,
      description:
        typeof rawGroup.description === 'string' ? rawGroup.description : '',
      icon,
      collapsed: rawGroup.collapsed !== false,
      defaults,
      presets,
    })
  })

  return {
    version: Number.isFinite(raw.version) ? raw.version : 1,
    groups,
    errors,
  }
}

export function allPresets(catalog) {
  return (catalog?.groups ?? []).flatMap((group) =>
    group.presets.filter((preset) => !preset.hidden),
  )
}

export function findPreset(catalog, id) {
  if (!id) return null
  return (
    allPresets(catalog).find((preset) => preset.id === id) ?? null
  )
}

export function filterCatalog(groups, query) {
  const q = String(query ?? '').trim().toLowerCase()

  if (!q) {
    return groups.map((group) => ({
      ...group,
      presets: group.presets.filter((preset) => !preset.hidden),
      matched: group.presets.filter((preset) => !preset.hidden).length,
    }))
  }

  return groups
    .map((group) => {
      const groupHit =
        group.label.toLowerCase().includes(q) || group.id.includes(q)
      const presets = group.presets.filter((preset) => {
        if (preset.hidden) return false
        if (groupHit) return true
        if (preset.label.toLowerCase().includes(q)) return true
        if (
          preset.aliases.some((alias) => alias.toLowerCase().includes(q))
        ) {
          return true
        }
        const dimensions = `${preset.width} ${preset.height ?? ''} ${
          preset.width
        }x${preset.height ?? ''} ${preset.width}×${preset.height ?? ''}`
        return dimensions.toLowerCase().includes(q)
      })
      return { ...group, presets, matched: presets.length }
    })
    .filter((group) => group.matched > 0)
}

export function formatDimensions(preset) {
  if (!preset) return ''
  return `${preset.width} × ${preset.height ?? 'auto'}`
}

export function makeCustomPreset({ width, height, dpr, mobile }) {
  const safeWidth = positiveInt(width)
  if (!safeWidth) {
    throw new Error('Width must be a whole number greater than 0.')
  }
  const safeHeight = height == null || height === '' ? null : positiveInt(height)
  if (height != null && height !== '' && !safeHeight) {
    throw new Error('Height must be a whole number greater than 0.')
  }
  const safeDpr =
    typeof dpr === 'number' && dpr > 0 ? Math.min(dpr, 6) : 1

  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: `Custom ${safeWidth} × ${safeHeight ?? 'auto'}`,
    width: safeWidth,
    height: safeHeight,
    dpr: safeDpr,
    mobile: Boolean(mobile),
    platform: 'none',
    aliases: ['custom'],
    estimated: false,
    custom: true,
    groupId: 'custom',
  }
}

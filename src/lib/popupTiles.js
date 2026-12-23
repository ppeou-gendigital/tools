// The popup's pinned set for this first pass. The Settings picker will edit a
// stored list against the same catalog, so ids stay stable and descriptive.

// The folder the board opens in Paseo. The shape matches the server's project
// tile descriptor, so the same ProjectTile draws it here and on the dashboard.
// The popup keeps the dashboard's 2×2 footprint: at 80px the name and opener
// need the room a 1×1 cannot give them.
export const PASEO_PROJECT = {
  id: 'prj_4Io3Lb2HIL3K4ixrbOfHBl',
  path: '/Users/piseth.peou/codes/nc-ew/nc-ew-active',
  label: 'nc-ew-active',
  opener: 'paseo',
  openerLabel: 'Paseo',
  category: 'Projects',
  size: '2x2',
}

// The breakpoint group in devices.json. The popup board reads the same group
// the tester catalog does, so the two entry points never drift.
export const DEVICE_GROUP_ID = 'device-sizes'

// The media group's tiles are not server state: each one hands its URL to the
// server, which opens it in Firefox (`open -a Firefox`). The pages play better
// there than in the Chrome window the popup lives in.
export const MEDIA_GROUP_ID = 'media-links'
export const MEDIA_LINKS = [
  { id: 'plex', label: 'Plex', href: 'http://10.10.1.21:32400', app: 'Firefox' },
  { id: 'nextpvr', label: 'NextPVR', href: 'http://10.10.1.21:8866/', app: 'Firefox' },
  { id: 'hdhomerun', label: 'HDHomeRun', href: 'http://10.10.1.246/', app: 'Firefox' },
]

// The popup's second lane: closed groups of one-tap utilities under the quick
// actions. The breakpoint widths keep the first group, then the media links.
// xs keeps each group to one row of marks: the head names the set, and the
// width, description or URL lives in the tooltip and the accessible name.
export function toolLane(presets, label = 'Device sizes', links = MEDIA_LINKS) {
  const sizes = (presets ?? [])
    .filter((preset) => preset && !preset.hidden)
    .map((preset) => ({
      ref: preset.id,
      kind: 'device',
      id: preset.id,
      size: 'xs',
    }))

  const sizesGroup =
    sizes.length === 0
      ? null
      : {
          kind: 'group',
          id: DEVICE_GROUP_ID,
          name: label || 'Device sizes',
          tiles: sizes,
        }

  const linksGroup =
    links.length === 0
      ? null
      : {
          kind: 'group',
          id: MEDIA_GROUP_ID,
          name: 'Media',
          tiles: links.map((link) => ({
            ref: `link:${link.id}`,
            kind: 'link',
            id: link.id,
            size: 'xs',
          })),
        }

  const items = [sizesGroup, linksGroup].filter(Boolean)
  if (items.length === 0) return null

  return { id: 'tools', name: null, items }
}

// Order is part of the layout: the packer places tiles in this order, so the
// 2×2 project leads and takes the top-left corner, leaving the 1×1s to fill the
// top row and the cell below it — a two-row block with one empty corner rather
// than a three-row hole.
export const QUICK_TILES = [
  {
    id: 'project:nc-ew-active',
    kind: 'project',
    project: PASEO_PROJECT,
  },
  {
    id: 'service:aem-author:restart',
    kind: 'service',
    serviceId: 'aem-author',
    verb: 'restart',
    label: 'Restart AEM',
  },
  {
    id: 'launcher:chrome-dev',
    kind: 'launcher',
    launcherId: 'chrome-dev',
  },
  {
    id: 'launcher:opera',
    kind: 'launcher',
    launcherId: 'opera',
  },
]

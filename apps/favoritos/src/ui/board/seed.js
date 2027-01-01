// Dev-only seed so the board can be looked at under Vite before the extension
// is loaded. It goes through the real API, so the shapes it writes are the ones
// the app produces, not a parallel fixture format.

export async function seed(api) {
  const types = [
    { key: 'work', name: 'Work', icon: 'briefcase', color_token: 'orange', sort_order: 10 },
    { key: 'read', name: 'Reading', icon: 'book', color_token: 'blue', sort_order: 20 },
    { key: 'tools', name: 'Tools', icon: 'tool', color_token: 'teal', sort_order: 30 },
  ]
  for (const type of types) await api.types.create(type)

  const tags = [
    ['work', 'jira'],
    ['work', 'confluence'],
    ['read', 'llm-papers'],
    ['read', 'css'],
    ['tools', 'design'],
    ['tools', 'ops'],
  ]
  for (const [type_key, label] of tags) await api.tags.create({ type_key, label })

  const links = [
    {
      url: 'https://arxiv.org/abs/1706.03762',
      title: 'Attention is all you need',
      description: 'The transformer paper. Read the encoder stack again before the next sync.',
      tag_keys: ['read:llm-papers'],
    },
    {
      url: 'https://every-layout.dev/layouts/stack/',
      title: 'Every Layout · The Stack',
      description: 'One primitive that replaces most margin hacks. Own the space, not the element.',
      tag_keys: ['read:css'],
    },
    {
      url: 'https://css-tricks.com/snippets/css/complete-guide-grid/',
      title: 'A complete guide to grid',
      tag_keys: ['read:css'],
    },
    {
      url: 'https://jira.corp.nortonlifelock.com/secure/Dashboard.jspa',
      title: 'Platform board',
      description: 'Capacity and the current sprint for the platform team.',
      tag_keys: ['work:jira'],
    },
    {
      url: 'https://confluence.corp.nortonlifelock.com/display/PLAT/Q1+plan',
      title: 'Q1 capacity plan',
      tag_keys: ['work:confluence', 'work:jira'],
    },
    {
      url: 'https://www.figma.com/files/team/1',
      title: 'Favoritos · Metro boards',
      description: 'The board file. Geometry lives in docs/metro.md, not in the mock.',
      tag_keys: ['tools:design'],
    },
    {
      url: 'https://grafana.example.com/d/abc/latency',
      title: 'Latency · platform',
      tag_keys: ['tools:ops'],
    },
    {
      url: 'https://coolors.co/palettes/trending',
      title: 'Coolors',
      tag_keys: ['tools:design'],
    },
    {
      url: 'https://developer.chrome.com/docs/extensions/reference/api/tabs',
      title: 'chrome.tabs',
      tag_keys: ['tools:ops', 'read:css'],
    },
    {
      url: 'https://example.com/saved-in-a-hurry',
      title: '',
    },
  ]

  for (const link of links) await api.bookmarks.save(link)
}

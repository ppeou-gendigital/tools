// The dataset the scenario walks through. Types are created through the API
// rather than seeded, so type creation is covered by the same run.

export const TYPES = [
  { key: 'place', name: 'Place', icon: 'map-pin', color_token: 'blue', sort_order: 10 },
  { key: 'people', name: 'People', icon: 'users', color_token: 'purple', sort_order: 20 },
  { key: 'project', name: 'Project', icon: 'folders', color_token: 'orange', sort_order: 30 },
  { key: 'sector', name: 'Sector', icon: 'building', color_token: 'teal', sort_order: 40 },
  { key: 'technology', name: 'Technology', icon: 'cpu', color_token: 'green', sort_order: 50 },
  { key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 60 },
]

export const TAGS = [
  { type_key: 'place', label: 'austin' },
  { type_key: 'people', label: 'mom' },
  { type_key: 'project', label: 'favoritos' },
  { type_key: 'technology', label: 'ai' },
  { type_key: 'technology', label: 'frontend' },
  { type_key: 'it', label: 'llm' },
]

export const LINKS = {
  untagged: {
    url: 'https://example.com/untagged',
    title: 'Untagged link',
    description: null,
    tag_keys: [],
  },
  parks: {
    url: 'https://austin.example/parks',
    title: 'Austin parks',
    description: 'Trail map',
    tag_keys: ['place:austin'],
  },
  guide: {
    url: 'https://llm.example/guide',
    title: 'LLM guide',
    description: 'Prompting notes',
    tag_keys: ['technology:ai', 'it:llm', 'project:favoritos'],
  },
  guideTracking: {
    url: 'https://llm.example/guide?utm_source=news&utm_medium=email',
    title: 'LLM guide (newsletter link)',
    description: null,
    tag_keys: ['technology:ai'],
  },
  css: {
    url: 'https://frontend.example/css',
    title: 'CSS reference',
    description: null,
    tag_keys: ['technology:frontend'],
  },
  paper: {
    url: 'https://ai.example/paper',
    title: 'Attention paper',
    description: null,
    tag_keys: ['technology:ai'],
  },
  temp: {
    url: 'https://example.com/temp',
    title: 'Temporary',
    description: null,
    tag_keys: ['project:favoritos'],
  },
}

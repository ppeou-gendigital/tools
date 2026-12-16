import { useEffect, useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Divider,
  Group,
  Menu,
  Paper,
  Popover,
  Select,
  Skeleton,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconAppWindow,
  IconArrowLeft,
  IconBraces,
  IconBrandApple,
  IconBrandVscode,
  IconCheck,
  IconCircleCheck,
  IconCopy,
  IconDots,
  IconFolder,
  IconFolderCode,
  IconFolderOpen,
  IconGitBranch,
  IconLayoutDashboard,
  IconListDetails,
  IconPointer,
  IconRefresh,
  IconRobot,
  IconSearch,
  IconTerminal2,
} from '@tabler/icons-react'
import { useChromeStorage } from '../hooks/useChromeStorage.js'
import { useProjects } from '../hooks/useProjects.js'
import { useTicker } from '../hooks/useOps.js'
import { formatAgo } from '../lib/format.js'
import {
  PROJECT_APPS_KEY,
  filterProjects,
  markerLookup,
  openerFor,
  rankForProject,
  rootOptions,
  shouldRemember,
} from '../lib/projects.js'

const APP_ICONS = {
  vscode: IconBrandVscode,
  cursor: IconPointer,
  vscodium: IconBrandVscode,
  braces: IconBraces,
  robot: IconRobot,
  dashboard: IconLayoutDashboard,
  terminal: IconTerminal2,
  folder: IconFolder,
  apple: IconBrandApple,
  app: IconAppWindow,
}

function AppIcon({ name, size = 15 }) {
  const Component = APP_ICONS[name] ?? IconAppWindow
  return <Component size={size} />
}

export function ProjectsView({ client, onBack }) {
  const { data: view, loading, error, refresh } = useProjects(client)
  const [apps, setApps] = useChromeStorage(PROJECT_APPS_KEY, {})
  const [query, setQuery] = useState('')
  const [root, setRoot] = useState('all')
  const [opening, setOpening] = useState(null)
  const [opened, setOpened] = useState(null)
  const [notice, setNotice] = useState(null)
  const [flash, setFlash] = useState(null)
  const now = useTicker(30_000)

  const projects = view?.projects ?? []
  const openers = view?.openers ?? []
  const markers = useMemo(() => markerLookup(view), [view])
  const roots = useMemo(() => rootOptions(view), [view])
  const shown = useMemo(() => filterProjects(projects, { query, root }), [projects, query, root])
  const installed = openers.filter((opener) => opener.available)
  const unavailable = openers.filter((opener) => !opener.available)
  const strongMarkers = (view?.markers ?? []).filter((marker) => marker.strength !== 'weak')
  const weakMarkers = (view?.markers ?? []).filter((marker) => marker.strength === 'weak')

  useEffect(() => {
    if (!view) return
    if (!roots.some((option) => option.value === root)) setRoot('all')
  }, [view, roots, root])

  function flashOnce(message, tone = 'success') {
    setFlash({ message, tone })
    window.setTimeout(() => setFlash((current) => (current?.message === message ? null : current)), 2400)
  }

  async function openIn(project, openerId) {
    if (!client || !openerId || opening) return
    setOpening({ projectId: project.id, openerId })
    setNotice(null)

    try {
      await client.openProject(project.id, openerId)
      if (shouldRemember(openerId)) {
        setApps((previous) => ({ ...previous, [project.path]: openerId }))
      }
      setOpened({ projectId: project.id, openerId })
      window.setTimeout(() => {
        setOpened((current) =>
          current?.projectId === project.id && current?.openerId === openerId ? null : current,
        )
      }, 1600)
    } catch (openError) {
      setNotice(`${project.name}: ${openError.message}`)
    } finally {
      setOpening(null)
    }
  }

  async function copyPath(project) {
    try {
      await navigator.clipboard.writeText(project.path)
      flashOnce('Path copied')
    } catch {
      flashOnce('Clipboard refused this path', 'error')
    }
  }

  const rootLabels = view?.roots?.filter((entry) => entry.exists).map((entry) => entry.label) ?? []
  const emptyRootText = rootLabels.length ? rootLabels.join(', ') : 'the configured roots'

  return (
    <>
      <Group justify="space-between" align="center" gap="xs" mb="sm" wrap="wrap">
        <Group gap={8} align="center">
          <Button
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={13} />}
            onClick={onBack}
          >
            Board
          </Button>
          <Title order={5}>Projects</Title>
          {view ? (
            <Badge size="xs" variant="light" color="orange">
              {projects.length}
            </Badge>
          ) : null}
        </Group>

        <Group gap={8} align="center" wrap="wrap">
          <TextInput
            className="projects-search"
            size="xs"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder="Name, path, branch"
            leftSection={<IconSearch size={13} />}
            aria-label="Search projects"
          />
          <Select
            className="projects-root"
            size="xs"
            value={root}
            onChange={(value) => setRoot(value ?? 'all')}
            data={roots}
            allowDeselect={false}
            aria-label="Filter by scan root"
            comboboxProps={{ withinPortal: true }}
          />
          <Button
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconRefresh size={13} />}
            onClick={refresh}
            loading={loading}
          >
            Refresh
          </Button>
        </Group>
      </Group>

      <Group justify="space-between" align="center" gap="xs" mb={6} wrap="wrap">
        <Text size="xs" c="dimmed">
          {view
            ? `${shown.length} of ${projects.length} ${
                projects.length === 1 ? 'project' : 'projects'
              } · ${installed.length} apps`
            : loading
              ? 'Scanning folders…'
              : ''}
        </Text>
        <Group gap={10} align="center">
          {flash ? (
            <Group gap={4} align="center">
              <IconCircleCheck
                size={13}
                color={flash.tone === 'error' ? 'var(--mantine-color-red-6)' : 'var(--mantine-color-green-6)'}
              />
              <Text size="xs" c={flash.tone === 'error' ? 'red' : 'dimmed'}>
                {flash.message}
              </Text>
            </Group>
          ) : null}
          {view?.at ? (
            <Text size="xs" c="dimmed">
              scanned {formatAgo(view.at, now)}
            </Text>
          ) : null}
        </Group>
      </Group>

      {error ? (
        <Alert
          color="red"
          variant="light"
          mb="sm"
          icon={<IconAlertTriangle size={15} />}
          title={error.status === 401 ? 'Token rejected' : 'Projects unavailable'}
        >
          <Text size="xs">
            {error.status === 401
              ? 'The stored token no longer matches. Paste the current URL in Settings.'
              : error.message}
          </Text>
        </Alert>
      ) : null}

      {notice ? (
        <Alert color="red" variant="light" mb="sm" p={8} withCloseButton onClose={() => setNotice(null)}>
          <Text size="xs">{notice}</Text>
        </Alert>
      ) : null}

      {view?.errors?.length ? (
        <Alert color="yellow" variant="light" mb="sm" icon={<IconAlertTriangle size={15} />} title="Scan warnings">
          {view.errors.slice(0, 4).map((entry) => (
            <Text size="xs" key={`${entry.path}-${entry.message}`} className="mono">
              {entry.path}: {entry.message}
            </Text>
          ))}
          {view.errors.length > 4 ? (
            <Text size="xs" c="dimmed">
              and {view.errors.length - 4} more
            </Text>
          ) : null}
        </Alert>
      ) : null}

      {loading && !view ? (
        <div className="project-list">
          {[0, 1, 2, 3, 4].map((key) => (
            <Skeleton key={key} height={72} radius="md" />
          ))}
        </div>
      ) : !projects.length ? (
        <Paper withBorder radius="md" p="xl">
          <Group justify="center" gap={8}>
            <ThemeIcon variant="light" color="gray" size={30} radius="md">
              <IconFolderOpen size={17} />
            </ThemeIcon>
            <Text size="sm" fw={500}>
              No projects under {emptyRootText}
            </Text>
          </Group>
          <Text size="xs" c="dimmed" ta="center" mt={8}>
            A folder becomes a project when it holds a marker — `.git`, `package.json`, `pom.xml`,
            `.idea`, `.vscode`, and others. Add roots and markers in {view?.configLabel ?? 'the project config'}.
          </Text>
        </Paper>
      ) : shown.length === 0 ? (
        <Text size="xs" c="dimmed" ta="center" py="xl">
          No project matches {query ? `“${query}”` : 'this root'}.
        </Text>
      ) : (
        <div className="project-list">
          {shown.map((project) => {
            const ranked = rankForProject(project, openers)
            const fallback = openerFor(project, openers, apps[project.path])
            const busy = opening?.projectId === project.id
            const top = markers.get(project.markers[0])

            return (
              <Paper
                key={project.id}
                withBorder
                radius="md"
                p="xs"
                className="project-row"
                onClick={() => fallback && openIn(project, fallback.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    if (fallback) openIn(project, fallback.id)
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`Open ${project.name} in ${fallback?.label ?? 'an app'}`}
              >
                <div className="project-row-inner">
                  <ThemeIcon
                    variant="light"
                    color={top?.color ?? 'gray'}
                    size={34}
                    radius="sm"
                    className="project-mark"
                  >
                    <IconFolderCode size={17} />
                  </ThemeIcon>

                  <div className="project-main">
                    <Group gap={6} wrap="nowrap" className="project-title">
                      <Text size="sm" fw={600} className="project-name">
                        {project.name}
                      </Text>
                      {project.git?.branch ? (
                        <Badge
                          size="xs"
                          variant="light"
                          color="gray"
                          tt="none"
                          leftSection={<IconGitBranch size={10} />}
                          className="project-branch"
                          title={project.git.branch}
                        >
                          {project.git.branch}
                        </Badge>
                      ) : null}
                      {project.git?.dirty ? (
                        <Tooltip label="Uncommitted changes">
                          <span
                            className="dot"
                            style={{ '--dot': 'var(--mantine-color-orange-5)' }}
                            aria-label="Uncommitted changes"
                          />
                        </Tooltip>
                      ) : null}
                      {project.included ? (
                        <Badge size="xs" variant="outline" color="gray">
                          included
                        </Badge>
                      ) : null}
                    </Group>

                    <Text size="xs" c="dimmed" className="project-sub" title={project.path}>
                      {project.relPath === '.' ? project.path : project.relPath}
                    </Text>

                    <Group gap={4} mt={4} className="project-markers">
                      {project.markers.map((id) => {
                        const marker = markers.get(id)
                        if (!marker) return null
                        return (
                          <Badge key={id} size="xs" variant="light" color={marker.color}>
                            {marker.label}
                          </Badge>
                        )
                      })}
                      {project.modifiedAt ? (
                        <Text size="xs" c="dimmed" ml={4}>
                          {formatAgo(project.modifiedAt, now)}
                        </Text>
                      ) : null}
                    </Group>
                  </div>

                  <Group
                    gap={2}
                    wrap="wrap"
                    justify="flex-end"
                    className="project-apps"
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    {ranked.map((opener) => (
                      <Tooltip key={opener.id} label={`${opener.label} — ${opener.command}`} withArrow>
                        <ActionIcon
                          size="md"
                          variant="light"
                          color={opener.color}
                          aria-label={`Open ${project.name} in ${opener.label}`}
                          loading={busy && opening?.openerId === opener.id}
                          disabled={busy}
                          onClick={() => openIn(project, opener.id)}
                        >
                          {opened?.projectId === project.id && opened?.openerId === opener.id ? (
                            <IconCheck size={15} />
                          ) : (
                            <AppIcon name={opener.icon} />
                          )}
                        </ActionIcon>
                      </Tooltip>
                    ))}

                    <Menu withinPortal position="bottom-end" shadow="md" width={250}>
                      <Menu.Target>
                        <ActionIcon size="md" variant="subtle" color="gray" aria-label={`More actions for ${project.name}`}>
                          <IconDots size={16} />
                        </ActionIcon>
                      </Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Item leftSection={<IconCopy size={14} />} onClick={() => copyPath(project)}>
                          Copy path
                        </Menu.Item>
                        {openers.some((opener) => opener.id === 'finder' && opener.available) ? (
                          <Menu.Item leftSection={<IconFolderOpen size={14} />} onClick={() => openIn(project, 'finder')}>
                            Reveal in Finder
                          </Menu.Item>
                        ) : null}
                        {unavailable.length ? <Menu.Label>Unavailable</Menu.Label> : null}
                        {unavailable.map((opener) => (
                          <Menu.Item
                            key={opener.id}
                            disabled
                            leftSection={<AppIcon name={opener.icon} size={14} />}
                          >
                            <Text size="xs" span display="block">
                              {opener.label}
                            </Text>
                            {opener.reason ? (
                              <Text size="10px" c="dimmed" span display="block">
                                {opener.reason}
                              </Text>
                            ) : null}
                          </Menu.Item>
                        ))}
                      </Menu.Dropdown>
                    </Menu>
                  </Group>
                </div>
              </Paper>
            )
          })}
        </div>
      )}

      <Group justify="space-between" align="center" mt="sm" gap={8} wrap="wrap">
        <Text size="xs" c="dimmed">
          {view
            ? `${view.depth} levels deep · markers and apps: ${
                view.configLabel ?? view.configPath
              }${view.source === 'defaults' ? ' (defaults)' : ''}`
            : ''}
          {view?.truncated ? ' · scan truncated' : ''}
        </Text>

        {view ? (
          <Popover
            width={340}
            position="top-end"
            shadow="md"
            withinPortal
            radius="md"
          >
            <Popover.Target>
              <Button
                size="compact-xs"
                variant="subtle"
                color="gray"
                leftSection={<IconListDetails size={12} />}
              >
                Markers
              </Button>
            </Popover.Target>
            <Popover.Dropdown p="xs" className="markers-popover">
              <Text size="xs" fw={600} mb={6}>
                Starts a project
              </Text>
              <div className="marker-list">
                {strongMarkers.map((marker) => (
                  <Group key={marker.id} gap={6} wrap="nowrap" align="center">
                    <Badge size="xs" variant="light" color={marker.color} className="marker-name">
                      {marker.label}
                    </Badge>
                    <Text size="10px" c="dimmed" className="mono marker-files">
                      {(marker.names ?? []).join(', ')}
                    </Text>
                  </Group>
                ))}
              </div>

              {weakMarkers.length ? (
                <>
                  <Divider my={8} />
                  <Text size="xs" fw={600} mb={6}>
                    Context only
                  </Text>
                  <Group gap={4}>
                    {weakMarkers.map((marker) => (
                      <Badge key={marker.id} size="xs" variant="outline" color="gray">
                        {marker.label}
                      </Badge>
                    ))}
                  </Group>
                </>
              ) : null}

              <Divider my={8} />
              <Text size="10px" c="dimmed">
                A folder is a project when it holds one of the files above. The walk stops there, so
                Maven modules and node_modules never become rows of their own.
              </Text>
            </Popover.Dropdown>
          </Popover>
        ) : null}
      </Group>
    </>
  )
}

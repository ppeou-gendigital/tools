import { useEffect, useRef, useState } from 'react'
import {
  IconDeviceDesktop,
  IconLayoutSidebar,
  IconMoon,
  IconPalette,
  IconSettings,
  IconSun,
  IconSunrise,
} from '@tabler/icons-react'

function MenuBar({ menus }) {
  const [open, setOpen] = useState(null)
  const rootRef = useRef(null)

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(null)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(null)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <nav className="menubar" ref={rootRef}>
      {menus.map((menu) => (
        <div className="menu-root" key={menu.id}>
          <button
            className={`menu-trigger ${open === menu.id ? 'open' : ''}`}
            onClick={() => setOpen(open === menu.id ? null : menu.id)}
            onMouseEnter={() => open && setOpen(menu.id)}
          >
            {menu.label}
          </button>
          {open === menu.id ? (
            <div className="menu-pop" role="menu">
              {menu.items.map((item, index) =>
                item.separator ? (
                  <div className="menu-sep" key={`sep-${index}`} />
                ) : (
                  <button
                    key={`${item.label}-${index}`}
                    className="menu-item"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      setOpen(null)
                      item.run?.()
                    }}
                  >
                    <span className="menu-check">{item.checked ? '•' : ''}</span>
                    <span className="menu-label">{item.label}</span>
                    {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
                  </button>
                ),
              )}
            </div>
          ) : null}
        </div>
      ))}
    </nav>
  )
}

const THEME_ICONS = { light: IconSun, dark: IconMoon, system: IconDeviceDesktop, sunrise: IconSunrise }

export function TitleBar({
  menus,
  theme,
  onCycleTheme,
  onOpenPalette,
  onOpenWelcome,
  onSettings,
  sidebarOpen,
  onToggleSidebar,
  fileName,
  filePath,
  dirty = false,
}) {
  const ThemeIcon = THEME_ICONS[theme] ?? IconSunrise
  return (
    <header className="titlebar">
      <button
        type="button"
        className="brand"
        onClick={onOpenWelcome}
        title="Welcome page"
        aria-label="Open welcome page"
      >
        <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width={20} height={20} />
        <span className="brand-name">notatnik</span>
        {fileName ? (
          <span className="brand-doc" title={filePath || fileName}>
            {filePath || fileName}
          </span>
        ) : null}
        {dirty ? <span className="brand-dirty" title="Unsaved changes" aria-label="Unsaved changes" /> : null}
      </button>
      <MenuBar menus={menus} />
      <div className="titlebar-actions">
        <button
          className="icon-btn"
          title="Command palette (⌘⇧P)"
          aria-label="Command palette"
          onClick={onOpenPalette}
        >
          <IconPalette size={17} />
        </button>
        <button
          className={`icon-btn ${sidebarOpen ? 'active' : ''}`}
          title="Toggle sidebar"
          aria-label="Toggle sidebar"
          onClick={onToggleSidebar}
        >
          <IconLayoutSidebar size={17} />
        </button>
        <button className="icon-btn" title={`Theme: ${theme}`} aria-label="Cycle theme" onClick={onCycleTheme}>
          <ThemeIcon size={17} />
        </button>
        <button className="icon-btn" title="Settings (⌘,)" aria-label="Settings" onClick={onSettings}>
          <IconSettings size={17} />
        </button>
      </div>
    </header>
  )
}

import { useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { DISABLED_TITLE, MAIN_ROUTES, SETTINGS_ROUTE } from '../routes.js'

const SETTINGS_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="m9 3-.6 2.4-2 .9-2.2-.7-2 3.4 1.7 1.8v2.4l-1.7 1.8 2 3.4 2.2-.7 2 .9L9 21h4l.6-2.4 2-.9 2.2.7 2-3.4-1.7-1.8v-2.4L19.8 9l-2-3.4-2.2.7-2-.9L13 3Z" />
    <circle cx="11" cy="12" r="3" />
  </svg>
)

// A page without a UI yet: shown in place, but not a link.
function DisabledLink({ className, label, children }) {
  return (
    <span
      className={`navigation-link is-disabled${className ? ` ${className}` : ''}`}
      aria-disabled="true"
      aria-label={label ? `${label} (${DISABLED_TITLE})` : undefined}
      title={DISABLED_TITLE}
    >
      {children}
    </span>
  )
}

function TopNavigation() {
  const { pathname } = useLocation()
  const [openMenuPath, setOpenMenuPath] = useState(null)
  const menuButtonRef = useRef(null)
  const isMenuOpen = openMenuPath === pathname

  function handleCloseMenu() {
    setOpenMenuPath(null)
  }

  function handleToggleMenu() {
    setOpenMenuPath(isMenuOpen ? null : pathname)
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && isMenuOpen) {
      handleCloseMenu()
      menuButtonRef.current?.focus()
    }
  }

  return (
    <header className="app-header" onKeyDown={handleKeyDown}>
      <div className="header-content page-container">
        <Link className="app-brand" to="/games" onClick={handleCloseMenu}>
          <span className="brand-icon" aria-hidden="true">
            🏈
          </span>
          <span className="brand-text">
            <span className="brand-title">GameSense</span>
            <span className="brand-subtitle">CFB Predictions</span>
          </span>
        </Link>

        <button
          ref={menuButtonRef}
          className="menu-toggle"
          type="button"
          aria-expanded={isMenuOpen}
          aria-controls="primary-navigation"
          onClick={handleToggleMenu}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d={
                isMenuOpen ? 'm6 6 12 12M6 18 18 6' : 'M4 6h16M4 12h16M4 18h16'
              }
            />
          </svg>
          <span>{isMenuOpen ? 'Close' : 'Menu'}</span>
        </button>

        <nav
          id="primary-navigation"
          className={`primary-navigation${isMenuOpen ? ' is-open' : ''}`}
          aria-label="Main navigation"
        >
          <ul className="navigation-list">
            {MAIN_ROUTES.map(({ path, title, enabled }) => (
              <li key={path}>
                {enabled ? (
                  <NavLink
                    className="navigation-link"
                    to={path}
                    onClick={handleCloseMenu}
                  >
                    {title}
                  </NavLink>
                ) : (
                  <DisabledLink>{title}</DisabledLink>
                )}
              </li>
            ))}
            <li className="settings-item">
              {SETTINGS_ROUTE.enabled ? (
                <NavLink
                  className="navigation-link settings-link"
                  to={SETTINGS_ROUTE.path}
                  aria-label={SETTINGS_ROUTE.title}
                  onClick={handleCloseMenu}
                >
                  {SETTINGS_ICON}
                  <span className="settings-label">{SETTINGS_ROUTE.title}</span>
                </NavLink>
              ) : (
                <DisabledLink
                  className="settings-link"
                  label={SETTINGS_ROUTE.title}
                >
                  {SETTINGS_ICON}
                  <span className="settings-label">{SETTINGS_ROUTE.title}</span>
                </DisabledLink>
              )}
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}

export default TopNavigation

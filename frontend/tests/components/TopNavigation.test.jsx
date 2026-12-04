import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import TopNavigation from '../../src/components/TopNavigation'
import { MAIN_ROUTES, SETTINGS_ROUTE } from '../../src/routes'

function render(path = '/games') {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <TopNavigation />
    </MemoryRouter>,
  )
}

it('links only to pages that have a UI', () => {
  const html = render()
  for (const { path, enabled } of MAIN_ROUTES) {
    expect(html.includes(`href="${path}"`)).toBe(enabled)
  }
  expect(html).not.toContain(`href="${SETTINGS_ROUTE.path}"`)
})

it('shows disabled pages as coming soon', () => {
  const html = render()
  for (const { title } of MAIN_ROUTES.filter(({ enabled }) => !enabled)) {
    expect(html).toContain(
      `<span class="navigation-link is-disabled" aria-disabled="true" title="Coming soon">${title}</span>`,
    )
  }
  expect(html).toContain('aria-label="Settings (Coming soon)"')
})

it('keeps Games, Custom Predictor, and Game History enabled', () => {
  expect(
    MAIN_ROUTES.filter(({ enabled }) => enabled).map(({ path }) => path),
  ).toEqual(['/games', '/predictions', '/game-history'])
})

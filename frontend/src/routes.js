// Navigation entries. Pages without a UI yet are disabled: they stay visible in
// the navigation as "Coming soon", have no route, and their URLs redirect to Games.
export const MAIN_ROUTES = [
  { path: '/games', title: 'Games', enabled: true },
  { path: '/teams', title: 'Teams', enabled: false },
  { path: '/predictions', title: 'Custom Predictor', enabled: true },
  { path: '/game-history', title: 'Game History', enabled: true },
  { path: '/standings', title: 'Standings', enabled: false },
]

export const SETTINGS_ROUTE = {
  path: '/settings',
  title: 'Settings',
  enabled: false,
}

export const DISABLED_TITLE = 'Coming soon'

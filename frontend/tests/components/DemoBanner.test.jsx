import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'

import DemoBanner from '../../src/components/DemoBanner.jsx'

function render(mode) {
  const client = new QueryClient()
  if (mode) client.setQueryData(['mode'], mode)
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <DemoBanner />
    </QueryClientProvider>,
  )
}

it('shows a banner in demo mode', () => {
  expect(render({ demo: true })).toContain('Demo mode')
})

it('shows nothing for live data or while the mode is unknown', () => {
  expect(render({ demo: false })).toBe('')
  expect(render(null)).toBe('')
})

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import VenueToggle from '../../src/components/VenueToggle.jsx'

const OPTIONS = [
  { value: 'home', label: 'Michigan home' },
  { value: 'neutral', label: 'Neutral site' },
]

describe('VenueToggle', () => {
  it('renders every option and checks only the selected one', () => {
    const html = renderToStaticMarkup(
      <VenueToggle
        label="Venue / home field"
        options={OPTIONS}
        value="neutral"
        onChange={() => {}}
      />,
    )
    expect(html).toContain('Venue / home field')
    expect(html).toContain('Michigan home')
    expect(html).toContain('Neutral site')
    expect(html.match(/checked=""/g)).toHaveLength(1)
    expect(html).toContain('checked="" value="neutral"')
    expect(html).not.toContain('checked="" value="home"')
  })
})

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import TeamLogo from '../../src/components/TeamLogo.jsx'
import TeamSelect from '../../src/components/TeamSelect.jsx'
import { MOCK_TEAMS } from '../../src/mock/teamsMock.js'

function render(props) {
  return renderToStaticMarkup(
    <TeamSelect
      label="Away team"
      side="away"
      teams={MOCK_TEAMS}
      value=""
      onChange={() => {}}
      {...props}
    />,
  )
}

describe('TeamSelect', () => {
  it('shows the label and a placeholder when nothing is selected', () => {
    const html = render()
    expect(html).toContain('Away team')
    expect(html).toContain('Select a team')
    expect(html).toContain('team-select-away')
  })

  it('shows the selected team with conference, record and rank', () => {
    const html = render({ value: MOCK_TEAMS[0].id })
    expect(html).toContain('Oklahoma')
    expect(html).toContain('Southeastern Conference · 7-2')
    expect(html).toContain('#12')
    expect(html).not.toContain('Select a team')
  })

  it('omits rank and record when a team has none', () => {
    const tulsa = MOCK_TEAMS.find((t) => t.shortName === 'Tulsa')
    const html = render({ value: tulsa.id })
    expect(html).toContain('American Athletic Conference')
    expect(html).not.toContain('team-info-rank')
  })
})

describe('TeamLogo', () => {
  it('renders the image when a logo url exists', () => {
    const html = renderToStaticMarkup(
      <TeamLogo
        team={{ shortName: 'Oklahoma', logoUrl: 'https://x.test/a.png' }}
      />,
    )
    expect(html).toContain('<img')
    expect(html).toContain('https://x.test/a.png')
  })

  it('renders initials when there is no logo', () => {
    const html = renderToStaticMarkup(<TeamLogo team={MOCK_TEAMS[2]} />)
    expect(html).not.toContain('<img')
    expect(html).toContain('OS')
  })
})

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import ConsensusPrediction from '../../src/components/ConsensusPrediction.jsx'
import {
  MOCK_AGGREGATE,
  MOCK_AGGREGATE_B_FAVORED,
  MOCK_MATCHUP,
  MOCK_TEAM_A,
  MOCK_TEAM_B,
} from '../../src/mock/predictionMethodsMock.js'

const READY = {
  teamA: MOCK_TEAM_A,
  teamB: MOCK_TEAM_B,
  matchup: MOCK_MATCHUP,
  aggregate: MOCK_AGGREGATE,
  modelCount: 8,
  status: 'ready',
}

function render(props) {
  return renderToStaticMarkup(<ConsensusPrediction {...READY} {...props} />)
}

describe('ConsensusPrediction', () => {
  it('shows Team A as the favorite with a bar that adds up to 100%', () => {
    const html = render()

    expect(html).toContain('2. Your prediction')
    expect(html).toContain('Michigan vs Oklahoma · 2025 season · Neutral site')
    expect(html).toContain('All 8 models compared')
    expect(html).toContain('consensus-pct">54%')
    expect(html).toContain('consensus-team">Michigan')
    expect(html).toContain('favored to win')
    expect(html).toContain('Weighted average of all prediction models.')
    expect(html).toContain('Michigan 54%')
    expect(html).toContain('Oklahoma 46%')
    expect(html).toContain('width:54%')
    expect(html).toContain('width:46%')
    expect(html).toContain('Win probability · not a measure of model accuracy')
  })

  it('shows Team B as the favorite when Team B is favored', () => {
    const html = render({ aggregate: MOCK_AGGREGATE_B_FAVORED })

    expect(html).toContain('consensus-pct">58%')
    expect(html).toContain('consensus-team">Oklahoma')
    expect(html).toContain('Michigan 42%')
    expect(html).toContain('Oklahoma 58%')
  })

  it('uses team colors, and a neutral color when a team has none', () => {
    expect(render()).toContain('background-color:#ffcb05')

    const noColor = render({
      teamA: { id: MOCK_TEAM_A.id, name: 'Michigan' },
      teamB: { id: MOCK_TEAM_B.id, name: 'Oklahoma' },
    })
    expect(noColor).not.toContain('background-color')
  })

  it('shows loading, error and empty states instead of the result', () => {
    expect(render({ status: 'loading' })).toContain('Generating predictions')
    expect(render({ status: 'error' })).toContain('could not be generated')
    expect(render({ status: 'empty' })).toContain('will appear here')
    for (const status of ['loading', 'error', 'empty']) {
      expect(render({ status })).not.toContain('win-bar')
    }
  })

  it('shows the empty state when there is no team yet', () => {
    const html = render({
      teamA: undefined,
      teamB: undefined,
      aggregate: undefined,
      status: 'ready',
    })

    expect(html).toContain('will appear here')
  })
})

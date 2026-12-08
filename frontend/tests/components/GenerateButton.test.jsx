import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import GenerateButton from '../../src/components/GenerateButton.jsx'

const render = (props) =>
  renderToStaticMarkup(<GenerateButton onClick={() => {}} {...props} />)

describe('GenerateButton', () => {
  it('is enabled for a valid matchup', () => {
    const html = render({ disabled: false })
    expect(html).toContain('Generate predictions')
    expect(html).not.toContain('disabled=""')
  })

  it('is disabled until the matchup is valid', () => {
    expect(render({ disabled: true })).toContain('disabled=""')
  })

  it('shows a loading, disabled state while a request is pending', () => {
    const html = render({ disabled: false, pending: true })
    expect(html).toContain('Generating…')
    expect(html).toContain('disabled=""')
    expect(html).toContain('aria-busy="true"')
  })
})

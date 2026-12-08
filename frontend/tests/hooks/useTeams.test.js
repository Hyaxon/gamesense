import { expect, it } from 'vitest'
import { waitForTeams } from '../../src/hooks/useTeams'

const query = (data) => ({ state: { data } })

it('keeps checking while the server has no teams yet', () => {
  expect(waitForTeams(query([]))).toBe(5000)
})

it('stops once teams arrive, or when there is no response yet', () => {
  expect(waitForTeams(query([{ id: 't1' }]))).toBe(false)
  expect(waitForTeams(query(undefined))).toBe(false)
})

import { describe, expect, it } from 'vitest'

import { MOCK_TEAMS } from '../../src/mock/teamsMock.js'
import {
  findTeamById,
  formatRank,
  formatRecord,
  getMatchupError,
  getTeamInitials,
  isSameTeam,
  nextEnabledIndex,
  sortTeamsByName,
} from '../../src/utils/teamSelection.js'

describe('teamSelection', () => {
  it('formats records and ranks, and hides missing ones', () => {
    expect(formatRecord({ wins: 7, losses: 2 })).toBe('7-2')
    expect(formatRecord({ wins: 7, losses: 2, ties: 1 })).toBe('7-2-1')
    expect(formatRecord(undefined)).toBe('')
    expect(formatRecord({ wins: 7 })).toBe('')
    expect(formatRank(6)).toBe('#6')
    expect(formatRank(undefined)).toBe('')
    expect(formatRank(0)).toBe('')
  })

  it('builds placeholder initials', () => {
    expect(getTeamInitials({ shortName: 'Ohio State' })).toBe('OS')
    expect(getTeamInitials({ name: 'Tulsa' })).toBe('TU')
    expect(getTeamInitials(null)).toBe('?')
  })

  it('rejects the same team on both sides', () => {
    const id = MOCK_TEAMS[0].id
    expect(isSameTeam(id, id)).toBe(true)
    expect(isSameTeam('', '')).toBe(false)
    expect(getMatchupError(id, id)).not.toBe('')
    expect(getMatchupError(id, MOCK_TEAMS[1].id)).toBe('')
    expect(getMatchupError('', id)).toBe('')
  })

  it('finds teams by id', () => {
    expect(findTeamById(MOCK_TEAMS, MOCK_TEAMS[1].id)).toBe(MOCK_TEAMS[1])
    expect(findTeamById(MOCK_TEAMS, 'nope')).toBeNull()
  })

  it('skips the disabled team when moving through options', () => {
    const teams = MOCK_TEAMS.slice(0, 3)
    expect(nextEnabledIndex(teams, teams[1].id, 0, 1)).toBe(2)
    expect(nextEnabledIndex(teams, teams[2].id, 0, -1)).toBe(1)
    expect(nextEnabledIndex(teams, '', -1, 1)).toBe(0)
    expect(nextEnabledIndex([teams[0]], teams[0].id, -1, 1)).toBe(-1)
  })
})

describe('sortTeamsByName', () => {
  it('sorts a copy by display name', () => {
    const teams = [
      { id: '2', name: 'Texas Longhorns', shortName: 'Texas' },
      { id: '1', name: 'Alabama Crimson Tide', shortName: 'Alabama' },
    ]
    expect(sortTeamsByName(teams).map((t) => t.id)).toEqual(['1', '2'])
    expect(teams[0].id).toBe('2')
    expect(sortTeamsByName(undefined)).toEqual([])
  })
})

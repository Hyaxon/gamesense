// Pure helpers for the Custom Predictor team selection. No React in here.

/** "7-2" (or "7-2-1" with ties). Returns '' when there is no usable record. */
export function formatRecord(record) {
  if (
    !record ||
    !Number.isInteger(record.wins) ||
    !Number.isInteger(record.losses)
  ) {
    return ''
  }
  const base = `${record.wins}-${record.losses}`
  return record.ties > 0 ? `${base}-${record.ties}` : base
}

/** "#6" for a positive whole-number rank, otherwise ''. */
export function formatRank(rank) {
  return Number.isInteger(rank) && rank > 0 ? `#${rank}` : ''
}

/** Short name if there is one, else the full name. */
export function getTeamDisplayName(team) {
  return team?.shortName || team?.name || ''
}

/** A sorted copy of the teams by display name, so cached API responses keep their order. */
export function sortTeamsByName(teams) {
  return [...(teams ?? [])].sort((a, b) =>
    getTeamDisplayName(a).localeCompare(getTeamDisplayName(b)),
  )
}

/** Up to two letters for the placeholder logo. */
export function getTeamInitials(team) {
  const words = getTeamDisplayName(team).trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

export function findTeamById(teams, id) {
  return teams.find((team) => team.id === id) ?? null
}

/** True when both ids are set and equal. */
export function isSameTeam(idA, idB) {
  return Boolean(idA) && Boolean(idB) && idA === idB
}

/** Returns an error message for an invalid matchup, or '' when it is fine. */
export function getMatchupError(awayTeamId, homeTeamId) {
  return isSameTeam(awayTeamId, homeTeamId)
    ? 'A team cannot play itself. Pick two different teams.'
    : ''
}

/** Next enabled option index in a direction (1 or -1), wrapping. -1 if none are enabled. */
export function nextEnabledIndex(teams, disabledId, from, step) {
  const count = teams.length
  for (let i = 1; i <= count; i += 1) {
    const index = (((from + step * i) % count) + count) % count
    if (!isSameTeam(teams[index].id, disabledId)) return index
  }
  return -1
}

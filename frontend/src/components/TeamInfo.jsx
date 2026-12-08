import TeamLogo from './TeamLogo'
import { formatRank, formatRecord } from '../utils/teamSelection'
import './TeamSelect.css'

/** Logo, name, conference, and rank/record (when provided) for one team. */
export default function TeamInfo({ team }) {
  const rank = formatRank(team.rank)
  const record = formatRecord(team.record)

  return (
    <span className="team-info">
      <TeamLogo team={team} />
      <span className="team-info-text">
        <span className="team-info-name">{team.shortName || team.name}</span>
        <span className="team-info-meta">
          {[team.conference, record].filter(Boolean).join(' · ')}
        </span>
      </span>
      {rank && <span className="team-info-rank">{rank}</span>}
    </span>
  )
}

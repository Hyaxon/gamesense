import { useState } from 'react'
import { getTeamInitials } from '../utils/teamSelection'
import './TeamSelect.css'

/** Team logo, or an initials placeholder when there is no logo or it fails to load. */
export default function TeamLogo({ team }) {
  const [failedUrl, setFailedUrl] = useState(null)
  const showImage = team?.logoUrl && failedUrl !== team.logoUrl

  if (!showImage) {
    return (
      <span className="team-logo team-logo-placeholder" aria-hidden="true">
        {getTeamInitials(team)}
      </span>
    )
  }

  return (
    <img
      className="team-logo"
      src={team.logoUrl}
      alt=""
      onError={() => setFailedUrl(team.logoUrl)}
    />
  )
}

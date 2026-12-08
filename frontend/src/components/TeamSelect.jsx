import { useId, useState } from 'react'
import TeamInfo from './TeamInfo'
import {
  findTeamById,
  isSameTeam,
  nextEnabledIndex,
} from '../utils/teamSelection'
import './TeamSelect.css'

/** Reusable team picker. Knows nothing about predictions.
 * - label: visible field label (e.g. "Away team").
 * - side: 'home' | 'away', only used for styling.
 * - teams: array shaped like the Team contract (plus optional rank / record).
 * - value: selected team id, or '' for none.
 * - onChange: called with the new team id.
 * - disabledTeamId: team that cannot be picked here (the other side of the matchup). */
export default function TeamSelect({
  label,
  side,
  teams,
  value,
  onChange,
  disabledTeamId = '',
  placeholder = 'Select a team',
}) {
  const baseId = useId()
  const listId = `${baseId}-list`
  const labelId = `${baseId}-label`
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const selected = findTeamById(teams, value)
  const optionId = (index) => `${baseId}-option-${index}`

  const openList = () => {
    const selectedIndex = teams.findIndex((team) => team.id === value)
    setActiveIndex(
      selectedIndex >= 0
        ? selectedIndex
        : nextEnabledIndex(teams, disabledTeamId, -1, 1),
    )
    setOpen(true)
  }

  const choose = (team) => {
    if (isSameTeam(team.id, disabledTeamId)) return
    onChange(team.id)
    setOpen(false)
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openList()
        return
      }
      setActiveIndex(
        nextEnabledIndex(
          teams,
          disabledTeamId,
          activeIndex,
          event.key === 'ArrowDown' ? 1 : -1,
        ),
      )
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) {
        openList()
      } else if (activeIndex >= 0) {
        choose(teams[activeIndex])
      }
    }
  }

  return (
    <div
      className={`team-select team-select-${side}`}
      onBlur={() => setOpen(false)}
    >
      <span className="team-select-label" id={labelId}>
        {label}
      </span>
      <button
        type="button"
        role="combobox"
        className="team-select-trigger"
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={
          open && activeIndex >= 0 ? optionId(activeIndex) : undefined
        }
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleKeyDown}
      >
        {selected ? (
          <TeamInfo team={selected} />
        ) : (
          <span className="team-select-placeholder">{placeholder}</span>
        )}
        <span className="team-select-chevron" aria-hidden="true">
          ⌄
        </span>
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          className="team-select-list"
          // Keeps focus on the trigger so clicking an option does not blur and close first.
          onMouseDown={(event) => event.preventDefault()}
        >
          {teams.map((team, index) => {
            const disabled = isSameTeam(team.id, disabledTeamId)
            return (
              <li
                key={team.id}
                id={optionId(index)}
                role="option"
                aria-selected={team.id === value}
                aria-disabled={disabled}
                className={[
                  'team-select-option',
                  index === activeIndex ? 'is-active' : '',
                  disabled ? 'is-disabled' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => choose(team)}
                onMouseEnter={() => !disabled && setActiveIndex(index)}
              >
                <TeamInfo team={team} />
                {disabled && (
                  <span className="team-select-taken">Already selected</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

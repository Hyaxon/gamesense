import { useId } from 'react'
import './VenueToggle.css'

/** Segmented radio group for choosing the venue. Knows nothing about predictions.
 * - options: [{ value, label }].
 * - value: the selected option's value.
 * - onChange: called with the new value. */
export default function VenueToggle({ label, options, value, onChange }) {
  const name = useId()

  return (
    <fieldset className="venue-toggle">
      <legend className="field-label">{label}</legend>
      <div className="venue-toggle-options">
        {options.map((option) => (
          <label key={option.value} className="venue-toggle-option">
            <input
              type="radio"
              className="visually-hidden"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

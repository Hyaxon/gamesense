import './GenerateButton.css'

/** "Generate predictions" action. Knows nothing about predictions.
 * - disabled: true until the matchup is valid.
 * - pending: true while a request is in progress; shows a loading label and blocks clicks.
 * - onClick: called when the user generates predictions. */
export default function GenerateButton({ disabled, pending = false, onClick }) {
  return (
    <button
      type="button"
      className="generate-button"
      disabled={disabled || pending}
      aria-busy={pending}
      onClick={onClick}
    >
      {pending ? (
        'Generating…'
      ) : (
        <>
          Generate predictions <span aria-hidden="true">→</span>
        </>
      )}
    </button>
  )
}

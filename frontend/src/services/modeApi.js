/** Asks the backend whether it is running on demo data: { demo: boolean }. */
export async function getMode({ signal } = {}) {
  const response = await fetch('/api/mode', { signal })

  if (!response.ok) {
    throw new Error(`Unable to load app mode (${response.status})`)
  }

  return response.json()
}

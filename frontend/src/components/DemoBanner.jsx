import { useQuery } from '@tanstack/react-query'
import { getMode } from '../services/modeApi'

/** Banner shown on every page while the backend runs on fixed demo data. */
export default function DemoBanner() {
  const { data } = useQuery({
    queryKey: ['mode'],
    queryFn: ({ signal }) => getMode({ signal }),
    staleTime: Infinity, // The mode only changes when the backend restarts.
  })

  if (!data?.demo) return null

  return (
    <div className="demo-banner" role="status">
      Demo mode: you are viewing fixed sample data, not live games.
    </div>
  )
}

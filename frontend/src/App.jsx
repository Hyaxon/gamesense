import { Navigate, Route, Routes } from 'react-router'
import MainLayout from './components/MainLayout.jsx'
import GamesPage from './pages/GamesPage.jsx'
import GameHistoryPage from './pages/GameHistoryPage.jsx'
import PredictorPage from './pages/PredictorPage.jsx'
import { MAIN_ROUTES } from './routes.js'

// Page for each enabled route. Disabled routes have no page.
const PAGES = {
  '/games': <GamesPage />,
  '/game-history': <GameHistoryPage />,
  '/predictions': <PredictorPage />,
}

function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<Navigate to="/games" replace />} />
        {MAIN_ROUTES.filter(({ enabled }) => enabled).map(({ path }) => (
          <Route key={path} path={path} element={PAGES[path]} />
        ))}
        {/* Disabled pages, Settings, and unknown URLs return to Games. */}
        <Route path="*" element={<Navigate to="/games" replace />} />
      </Route>
    </Routes>
  )
}

export default App

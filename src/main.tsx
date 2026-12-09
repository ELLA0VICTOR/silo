import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import '@fontsource-variable/geom/wght.css'
import '@fontsource/geist-mono/400.css'
import '@fontsource/geist-mono/500.css'
import './index.css'
import Landing from './pages/Landing.tsx'
// The app pulls in viem and the contract ABIs; load it only when /app is opened so the landing page stays light.
const AppPage = lazy(() => import('./pages/AppPage.tsx'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app" element={<Suspense fallback={<div className="min-h-screen bg-ink" />}><AppPage /></Suspense>} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)

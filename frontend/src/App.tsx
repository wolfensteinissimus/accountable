import type { CSSProperties } from 'react'
import { Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { Rail } from './components/Rail'
import { TopBar } from './components/TopBar'
import { Dashboard } from './pages/Dashboard'
import { Pipeline } from './pages/Pipeline'
import { Deals } from './pages/Deals'
import { DealPage } from './pages/DealPage'
import { Contacts } from './pages/Contacts'
import { ContactPage } from './pages/ContactPage'
import { Organizations } from './pages/Organizations'
import { OrganizationPage } from './pages/OrganizationPage'
import { NotFound } from './pages/NotFound'

// Sonner's own color variables, set from the toast tokens so toasts follow the mode (§5.4).
const TOAST_COLORS = {
  '--normal-bg': 'var(--toast-bg)',
  '--normal-text': 'var(--toast-text)',
  '--normal-border': 'var(--toast-border)',
} as CSSProperties

export function App() {
  return (
    <div className="app">
      <Rail />
      <main className="main">
        <TopBar />
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/pipeline" element={<Pipeline />} />
          <Route path="/deals" element={<Deals />} />
          <Route path="/deals/:id" element={<DealPage />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/contacts/:id" element={<ContactPage />} />
          <Route path="/organizations" element={<Organizations />} />
          <Route path="/organizations/:id" element={<OrganizationPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Toaster
        position="bottom-center"
        style={TOAST_COLORS}
        toastOptions={{ style: { fontFamily: 'var(--font-sans)' } }}
      />
    </div>
  )
}

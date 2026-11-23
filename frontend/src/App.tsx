import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { api } from './api/client'
import ProjectList from './projects/ProjectList'
import ProjectPage from './room/ProjectPage'
import SettingsPage from './settings/SettingsPage'
import { ConfirmHost } from './ui/confirm'
import './App.css'

function HealthDot() {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let cancelled = false
    const check = () =>
      api
        .get<{ ok: boolean }>('/api/health')
        .then((h) => !cancelled && setOk(h.ok === true))
        .catch(() => !cancelled && setOk(false))
    check()
    const timer = setInterval(check, 5000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])
  return (
    <span
      className="health-dot"
      data-testid="health-dot"
      title={ok ? 'Backend connected' : 'Backend unreachable'}
      style={{ background: ok ? '#22c55e' : '#ef4444' }}
    />
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <header className="app-header">
        <strong>Room Builder</strong>
        <nav>
          <Link to="/">Projects</Link>
          <Link to="/settings">Settings</Link>
        </nav>
        <HealthDot />
      </header>
      <main>
        <Routes>
          <Route path="/" element={<ProjectList />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/project/:id" element={<ProjectPage />} />
        </Routes>
      </main>
      <ConfirmHost />
    </BrowserRouter>
  )
}

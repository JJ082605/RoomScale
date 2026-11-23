# Review package: base-t5 -> head-t5 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files frontend/package.json and frontend/package.json differ
Files frontend/pnpm-lock.yaml and frontend/pnpm-lock.yaml differ
Files frontend/src/App.css and frontend/src/App.css differ
Files frontend/src/App.tsx and frontend/src/App.tsx differ
Only in frontend/src/api: types.ts
Only in frontend/src/pages: SettingsPage.tsx
Only in frontend/src: settings

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t5/frontend/package.json head-t5/frontend/package.json
--- base-t5/frontend/package.json	2026-11-22 20:09:47
+++ head-t5/frontend/package.json	2026-11-22 20:14:15
@@ -14,20 +14,23 @@
     "@react-three/drei": "^10.7.9",
     "@react-three/fiber": "^9.8.2",
     "react": "^19.3.1",
     "react-dom": "^19.3.1",
     "react-router-dom": "^7.18.6",
     "three": "^0.187.0",
     "zustand": "^5.1.0"
   },
   "devDependencies": {
     "@playwright/test": "^1.65.1",
+    "@testing-library/dom": "^10.4.2",
+    "@testing-library/react": "^16.3.3",
+    "@testing-library/user-event": "^14.6.13",
     "@types/node": "^24.19.2",
     "@types/react": "^19.3.0",
     "@types/react-dom": "^19.3.0",
     "@types/three": "^0.187.0",
     "@vitejs/plugin-react": "^6.1.2",
     "jsdom": "^31.0.1",
     "oxlint": "^1.90.0",
     "typescript": "~7.0.2",
     "vite": "^8.3.6",
     "vitest": "^5.1.1"
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t5/frontend/src/App.css head-t5/frontend/src/App.css
--- base-t5/frontend/src/App.css	2026-11-22 20:10:00
+++ head-t5/frontend/src/App.css	2026-11-22 20:14:43
@@ -12,10 +12,21 @@
 }
 .health-dot {
   width: 12px;
   height: 12px;
   border-radius: 50%;
   display: inline-block;
 }
 main {
   padding: 1rem;
 }
+.settings-page section { margin-bottom: 2rem; }
+.provider-list { list-style: none; padding: 0; }
+.provider-list > li { padding: 0.5rem 0; border-bottom: 1px solid #8884; }
+.provider-form { display: grid; gap: 0.5rem; max-width: 28rem; }
+.provider-form label { display: grid; gap: 0.2rem; }
+.provider-form label.inline { display: flex; gap: 0.4rem; align-items: center; }
+.form-actions { display: flex; gap: 0.5rem; margin: 0.3rem 0; }
+.form-error { color: #dc2626; }
+.form-warning { color: #b45309; }
+.badge { margin-left: 0.5rem; padding: 0 0.4rem; border-radius: 4px; background: #22c55e33; font-size: 0.8em; }
+button[aria-pressed='true'] { font-weight: bold; outline: 2px solid currentColor; }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t5/frontend/src/App.tsx head-t5/frontend/src/App.tsx
--- base-t5/frontend/src/App.tsx	2026-11-22 20:10:25
+++ head-t5/frontend/src/App.tsx	2026-11-22 20:14:50
@@ -1,16 +1,16 @@
 import { useEffect, useState } from 'react'
 import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
 import { api } from './api/client'
 import ProjectList from './pages/ProjectList'
 import ProjectPage from './pages/ProjectPage'
-import SettingsPage from './pages/SettingsPage'
+import SettingsPage from './settings/SettingsPage'
 import './App.css'
 
 function HealthDot() {
   const [ok, setOk] = useState(false)
   useEffect(() => {
     let cancelled = false
     const check = () =>
       api
         .get<{ ok: boolean }>('/api/health')
         .then((h) => !cancelled && setOk(h.ok === true))
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t5/frontend/src/api/types.ts head-t5/frontend/src/api/types.ts
--- base-t5/frontend/src/api/types.ts	1969-12-31 19:00:00
+++ head-t5/frontend/src/api/types.ts	2026-11-22 20:14:22
@@ -0,0 +1,55 @@
+export type Units = 'cm' | 'in'
+
+export interface AppSettings {
+  units: Units
+}
+
+export type ProviderType =
+  | 'ollama'
+  | 'openai'
+  | 'anthropic'
+  | 'google'
+  | 'openrouter'
+  | 'openai_compatible'
+
+export const PROVIDER_TYPES: ProviderType[] = [
+  'ollama',
+  'openai',
+  'anthropic',
+  'google',
+  'openrouter',
+  'openai_compatible',
+]
+
+export const DEFAULT_BASE_URLS: Record<ProviderType, string | null> = {
+  ollama: 'http://localhost:11434',
+  openai: 'https://api.openai.com/v1',
+  anthropic: 'https://api.anthropic.com',
+  google: 'https://generativelanguage.googleapis.com/v1beta/openai',
+  openrouter: 'https://openrouter.ai/api/v1',
+  openai_compatible: null,
+}
+
+export interface ProviderProfile {
+  id: string
+  name: string
+  type: ProviderType
+  base_url: string
+  has_api_key: boolean
+}
+
+export interface ModelInfo {
+  id: string
+  vision: boolean | null
+}
+
+export interface TestResult {
+  ok: boolean
+  models: ModelInfo[]
+  error: string | null
+}
+
+export interface ProfileResult {
+  profile: ProviderProfile
+  warning: string | null
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t5/frontend/src/pages/SettingsPage.tsx head-t5/frontend/src/pages/SettingsPage.tsx
--- base-t5/frontend/src/pages/SettingsPage.tsx	2026-11-22 20:10:00
+++ head-t5/frontend/src/pages/SettingsPage.tsx	1969-12-31 19:00:00
@@ -1,3 +0,0 @@
-export default function SettingsPage() {
-  return <h1>Settings</h1>
-}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t5/frontend/src/settings/ProviderForm.test.tsx head-t5/frontend/src/settings/ProviderForm.test.tsx
--- base-t5/frontend/src/settings/ProviderForm.test.tsx	1969-12-31 19:00:00
+++ head-t5/frontend/src/settings/ProviderForm.test.tsx	2026-11-22 20:14:50
@@ -0,0 +1,34 @@
+import { cleanup, render, screen } from '@testing-library/react'
+import userEvent from '@testing-library/user-event'
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import ProviderForm from './ProviderForm'
+
+function setup() {
+  render(<ProviderForm onSaved={vi.fn()} onCancel={vi.fn()} />)
+  return userEvent.setup()
+}
+
+afterEach(cleanup)
+
+describe('ProviderForm', () => {
+  it('prefills base url when type changes', async () => {
+    const user = setup()
+    await user.selectOptions(screen.getByLabelText('Type'), 'openrouter')
+    expect(screen.getByLabelText('Base URL')).toHaveProperty('value', 'https://openrouter.ai/api/v1')
+  })
+
+  it('requires base url for openai_compatible', async () => {
+    const user = setup()
+    await user.type(screen.getByLabelText('Name'), 'Local')
+    await user.selectOptions(screen.getByLabelText('Type'), 'openai_compatible')
+    await user.click(screen.getByRole('button', { name: 'Save' }))
+    expect(screen.getByText('Base URL is required')).toBeTruthy()
+  })
+
+  it('hides key field for ollama by default', async () => {
+    const user = setup()
+    expect(screen.queryByLabelText('API key')).toBeNull()
+    await user.click(screen.getByLabelText('Uses a key'))
+    expect(screen.getByLabelText('API key')).toBeTruthy()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t5/frontend/src/settings/ProviderForm.tsx head-t5/frontend/src/settings/ProviderForm.tsx
--- base-t5/frontend/src/settings/ProviderForm.tsx	1969-12-31 19:00:00
+++ head-t5/frontend/src/settings/ProviderForm.tsx	2026-11-22 20:14:43
@@ -0,0 +1,123 @@
+import { useState } from 'react'
+import { api, ApiError } from '../api/client'
+import {
+  DEFAULT_BASE_URLS,
+  PROVIDER_TYPES,
+  type ProfileResult,
+  type ProviderProfile,
+  type ProviderType,
+} from '../api/types'
+
+interface Props {
+  initial?: ProviderProfile
+  onSaved: (result: ProfileResult) => void
+  onCancel: () => void
+}
+
+export default function ProviderForm({ initial, onSaved, onCancel }: Props) {
+  const editing = initial !== undefined
+  const [name, setName] = useState(initial?.name ?? '')
+  const [type, setType] = useState<ProviderType>(initial?.type ?? 'ollama')
+  const [baseUrl, setBaseUrl] = useState(initial?.base_url ?? DEFAULT_BASE_URLS.ollama ?? '')
+  const [usesKey, setUsesKey] = useState(initial?.has_api_key ?? false)
+  const [apiKey, setApiKey] = useState('')
+  const [error, setError] = useState<string | null>(null)
+  const [busy, setBusy] = useState(false)
+
+  const showKey = type !== 'ollama' || usesKey
+
+  function changeType(next: ProviderType) {
+    setType(next)
+    setBaseUrl(DEFAULT_BASE_URLS[next] ?? '')
+  }
+
+  async function submit(e: React.FormEvent) {
+    e.preventDefault()
+    if (!name.trim()) return setError('Name is required')
+    if (!baseUrl.trim()) return setError('Base URL is required')
+    setError(null)
+    setBusy(true)
+    try {
+      let result: ProfileResult
+      if (editing) {
+        const body: { name: string; base_url: string; api_key?: string } = {
+          name: name.trim(),
+          base_url: baseUrl.trim(),
+        }
+        if (!showKey) body.api_key = '' // key no longer used: remove it
+        else if (apiKey) body.api_key = apiKey // blank = keep saved key
+        result = await api.put<ProfileResult>(`/api/providers/${initial.id}`, body)
+      } else {
+        result = await api.post<ProfileResult>('/api/providers', {
+          name: name.trim(),
+          type,
+          base_url: baseUrl.trim(),
+          api_key: showKey && apiKey ? apiKey : null,
+        })
+      }
+      onSaved(result)
+    } catch (err) {
+      setError(err instanceof ApiError ? err.detail : 'Could not save the provider')
+    } finally {
+      setBusy(false)
+    }
+  }
+
+  return (
+    <form className="provider-form" onSubmit={submit} noValidate>
+      <label>
+        Name
+        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
+      </label>
+      <label>
+        Type
+        <select
+          value={type}
+          disabled={editing}
+          onChange={(e) => changeType(e.target.value as ProviderType)}
+        >
+          {PROVIDER_TYPES.map((t) => (
+            <option key={t} value={t}>
+              {t}
+            </option>
+          ))}
+        </select>
+      </label>
+      <label>
+        Base URL
+        <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
+      </label>
+      {type === 'ollama' && (
+        <label className="inline">
+          <input type="checkbox" checked={usesKey} onChange={(e) => setUsesKey(e.target.checked)} />
+          Uses a key
+        </label>
+      )}
+      {showKey && (
+        <label>
+          API key
+          <input
+            type="password"
+            autoComplete="off"
+            value={apiKey}
+            placeholder={initial?.has_api_key ? 'Saved (leave blank to keep)' : ''}
+            onChange={(e) => setApiKey(e.target.value)}
+          />
+        </label>
+      )}
+      {error && (
+        <p className="form-error" role="alert">
+          {error}
+        </p>
+      )}
+      <div className="form-actions">
+        <button type="submit" disabled={busy}>
+          Save
+        </button>
+        <button type="button" onClick={onCancel}>
+          Cancel
+        </button>
+      </div>
+    </form>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t5/frontend/src/settings/SettingsPage.tsx head-t5/frontend/src/settings/SettingsPage.tsx
--- base-t5/frontend/src/settings/SettingsPage.tsx	1969-12-31 19:00:00
+++ head-t5/frontend/src/settings/SettingsPage.tsx	2026-11-22 20:15:01
@@ -0,0 +1,142 @@
+import { useCallback, useEffect, useState } from 'react'
+import { api, ApiError } from '../api/client'
+import type { AppSettings, ProfileResult, ProviderProfile, TestResult, Units } from '../api/types'
+import ProviderForm from './ProviderForm'
+
+const message = (err: unknown) => (err instanceof ApiError ? err.detail : 'Request failed')
+
+export default function SettingsPage() {
+  const [units, setUnits] = useState<Units | null>(null)
+  const [profiles, setProfiles] = useState<ProviderProfile[]>([])
+  const [editing, setEditing] = useState<ProviderProfile | 'new' | null>(null)
+  const [warning, setWarning] = useState<string | null>(null)
+  const [error, setError] = useState<string | null>(null)
+  const [results, setResults] = useState<Record<string, TestResult | 'testing'>>({})
+
+  const load = useCallback(async () => {
+    try {
+      const [s, p] = await Promise.all([
+        api.get<AppSettings>('/api/settings'),
+        api.get<ProviderProfile[]>('/api/providers'),
+      ])
+      setUnits(s.units)
+      setProfiles(p)
+    } catch (err) {
+      setError(message(err))
+    }
+  }, [])
+
+  useEffect(() => {
+    void load()
+  }, [load])
+
+  async function chooseUnits(next: Units) {
+    try {
+      const s = await api.put<AppSettings>('/api/settings', { units: next })
+      setUnits(s.units)
+    } catch (err) {
+      setError(message(err))
+    }
+  }
+
+  async function remove(p: ProviderProfile) {
+    if (!window.confirm(`Delete provider "${p.name}"?`)) return
+    try {
+      await api.del(`/api/providers/${p.id}`)
+      await load()
+    } catch (err) {
+      setError(message(err))
+    }
+  }
+
+  async function test(p: ProviderProfile) {
+    setResults((r) => ({ ...r, [p.id]: 'testing' }))
+    try {
+      const res = await api.post<TestResult>(`/api/providers/${p.id}/test`, {})
+      setResults((r) => ({ ...r, [p.id]: res }))
+    } catch (err) {
+      setResults((r) => ({ ...r, [p.id]: { ok: false, models: [], error: message(err) } }))
+    }
+  }
+
+  function saved(result: ProfileResult) {
+    setWarning(result.warning)
+    setEditing(null)
+    void load()
+  }
+
+  return (
+    <div className="settings-page">
+      <h1>Settings</h1>
+      {error && (
+        <p className="form-error" role="alert">
+          {error}
+        </p>
+      )}
+
+      <section>
+        <h2>Units</h2>
+        <div role="group" aria-label="Units">
+          {(['cm', 'in'] as const).map((u) => (
+            <button key={u} aria-pressed={units === u} onClick={() => chooseUnits(u)}>
+              {u}
+            </button>
+          ))}
+        </div>
+      </section>
+
+      <section>
+        <h2>AI providers</h2>
+        {warning && <p className="form-warning">{warning}</p>}
+        <ul className="provider-list">
+          {profiles.map((p) => {
+            const res = results[p.id]
+            return (
+              <li key={p.id}>
+                <div>
+                  <strong>{p.name}</strong> <span>{p.type}</span> <code>{p.base_url}</code>
+                  {p.has_api_key && <span className="badge">key saved</span>}
+                </div>
+                <div className="form-actions">
+                  <button onClick={() => setEditing(p)}>Edit</button>
+                  <button onClick={() => remove(p)}>Delete</button>
+                  <button onClick={() => test(p)} disabled={res === 'testing'}>
+                    Test
+                  </button>
+                </div>
+                {res === 'testing' && <p>Testing…</p>}
+                {res && res !== 'testing' && !res.ok && <p className="form-error">{res.error}</p>}
+                {res && res !== 'testing' && res.ok && (
+                  <ul className="model-list">
+                    {res.models.length === 0 && <li>No models found</li>}
+                    {res.models.map((m) => (
+                      <li key={m.id}>
+                        {m.id}
+                        {m.vision === true && (
+                          <span role="img" aria-label="vision">
+                            {' '}
+                            👁
+                          </span>
+                        )}
+                      </li>
+                    ))}
+                  </ul>
+                )}
+              </li>
+            )
+          })}
+        </ul>
+        {editing ? (
+          <ProviderForm
+            key={editing === 'new' ? 'new' : editing.id}
+            initial={editing === 'new' ? undefined : editing}
+            onSaved={saved}
+            onCancel={() => setEditing(null)}
+          />
+        ) : (
+          <button onClick={() => setEditing('new')}>Add provider</button>
+        )}
+      </section>
+    </div>
+  )
+}

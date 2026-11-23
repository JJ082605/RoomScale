import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { AppSettings, ProfileResult, ProviderProfile, TestResult, Units } from '../api/types'
import ProviderForm from './ProviderForm'
import { confirmAction } from '../ui/confirm'

const message = (err: unknown) => (err instanceof ApiError ? err.detail : 'Request failed')

export default function SettingsPage() {
  const [units, setUnits] = useState<Units | null>(null)
  const [profiles, setProfiles] = useState<ProviderProfile[]>([])
  const [editing, setEditing] = useState<ProviderProfile | 'new' | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<Record<string, TestResult | 'testing'>>({})

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([
        api.get<AppSettings>('/api/settings'),
        api.get<ProviderProfile[]>('/api/providers'),
      ])
      setUnits(s.units)
      setProfiles(p)
    } catch (err) {
      setError(message(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function chooseUnits(next: Units) {
    try {
      const s = await api.put<AppSettings>('/api/settings', { units: next })
      setUnits(s.units)
    } catch (err) {
      setError(message(err))
    }
  }

  async function remove(p: ProviderProfile) {
    if (!(await confirmAction(`Delete provider "${p.name}"?`, 'Delete'))) return
    try {
      await api.del(`/api/providers/${p.id}`)
      await load()
    } catch (err) {
      setError(message(err))
    }
  }

  async function test(p: ProviderProfile) {
    setResults((r) => ({ ...r, [p.id]: 'testing' }))
    try {
      const res = await api.post<TestResult>(`/api/providers/${p.id}/test`, {})
      setResults((r) => ({ ...r, [p.id]: res }))
    } catch (err) {
      setResults((r) => ({ ...r, [p.id]: { ok: false, models: [], error: message(err) } }))
    }
  }

  function saved(result: ProfileResult) {
    setWarning(result.warning)
    setEditing(null)
    void load()
  }

  return (
    <div className="settings-page">
      <h1>Settings</h1>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section>
        <h2>Units</h2>
        <div role="group" aria-label="Units">
          {(['cm', 'in'] as const).map((u) => (
            <button key={u} aria-pressed={units === u} onClick={() => chooseUnits(u)}>
              {u}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>AI providers</h2>
        {warning && <p className="form-warning">{warning}</p>}
        <ul className="provider-list">
          {profiles.map((p) => {
            const res = results[p.id]
            return (
              <li key={p.id}>
                <div>
                  <strong>{p.name}</strong> <span>{p.type}</span> <code>{p.base_url}</code>
                  {p.has_api_key && <span className="badge">key saved</span>}
                </div>
                <div className="form-actions">
                  <button onClick={() => setEditing(p)}>Edit</button>
                  <button onClick={() => remove(p)}>Delete</button>
                  <button onClick={() => test(p)} disabled={res === 'testing'}>
                    Test
                  </button>
                </div>
                {res === 'testing' && <p>Testing…</p>}
                {res && res !== 'testing' && !res.ok && <p className="form-error">{res.error}</p>}
                {res && res !== 'testing' && res.ok && (
                  <ul className="model-list">
                    {res.models.length === 0 && <li>No models found</li>}
                    {res.models.map((m) => (
                      <li key={m.id}>
                        {m.id}
                        {m.vision === true && (
                          <span role="img" aria-label="vision">
                            {' '}
                            👁
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
        {editing ? (
          <ProviderForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={editing === 'new' ? undefined : editing}
            onSaved={saved}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <button onClick={() => setEditing('new')}>Add provider</button>
        )}
      </section>
    </div>
  )
}

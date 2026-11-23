import { useState } from 'react'
import { api, ApiError } from '../api/client'
import {
  DEFAULT_BASE_URLS,
  PROVIDER_TYPES,
  type ProfileResult,
  type ProviderProfile,
  type ProviderType,
} from '../api/types'

interface Props {
  initial?: ProviderProfile
  onSaved: (result: ProfileResult) => void
  onCancel: () => void
}

export default function ProviderForm({ initial, onSaved, onCancel }: Props) {
  const editing = initial !== undefined
  const [name, setName] = useState(initial?.name ?? '')
  const [type, setType] = useState<ProviderType>(initial?.type ?? 'ollama')
  const [baseUrl, setBaseUrl] = useState(initial?.base_url ?? DEFAULT_BASE_URLS.ollama ?? '')
  const [usesKey, setUsesKey] = useState(initial?.has_api_key ?? false)
  const [apiKey, setApiKey] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const showKey = type !== 'ollama' || usesKey

  function changeType(next: ProviderType) {
    setType(next)
    setBaseUrl(DEFAULT_BASE_URLS[next] ?? '')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Name is required')
    if (!baseUrl.trim()) return setError('Base URL is required')
    setError(null)
    setBusy(true)
    try {
      let result: ProfileResult
      if (editing) {
        const body: { name: string; base_url: string; api_key?: string } = {
          name: name.trim(),
          base_url: baseUrl.trim(),
        }
        if (!showKey) body.api_key = '' // key no longer used: remove it
        else if (apiKey) body.api_key = apiKey // blank = keep saved key
        result = await api.put<ProfileResult>(`/api/providers/${initial.id}`, body)
      } else {
        result = await api.post<ProfileResult>('/api/providers', {
          name: name.trim(),
          type,
          base_url: baseUrl.trim(),
          api_key: showKey && apiKey ? apiKey : null,
        })
      }
      onSaved(result)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Could not save the provider')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="provider-form" onSubmit={submit} noValidate>
      <label>
        Name
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Type
        <select
          value={type}
          disabled={editing}
          onChange={(e) => changeType(e.target.value as ProviderType)}
        >
          {PROVIDER_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label>
        Base URL
        <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
      </label>
      {type === 'ollama' && (
        <label className="inline">
          <input type="checkbox" checked={usesKey} onChange={(e) => setUsesKey(e.target.checked)} />
          Uses a key
        </label>
      )}
      {showKey && (
        <label>
          API key
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            placeholder={initial?.has_api_key ? 'Saved (leave blank to keep)' : ''}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </label>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" disabled={busy}>
          Save
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

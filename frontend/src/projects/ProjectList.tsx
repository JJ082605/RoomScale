import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import type { Project, ProjectSummary } from '../api/types'
import { confirmAction } from '../ui/confirm'

const message = (e: unknown) => (e instanceof ApiError ? e.detail : String(e))

export default function ProjectList() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [nameErr, setNameErr] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      setProjects(await api.get<ProjectSummary[]>('/api/projects'))
      setError(null)
    } catch (e) {
      setError(message(e))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function create(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setNameErr('Enter a name for the project.')
      return
    }
    try {
      const p = await api.post<Project>('/api/projects', { name: trimmed })
      navigate(`/project/${p.id}`)
    } catch (err) {
      setNameErr(message(err))
    }
  }

  function cancelCreate() {
    setCreating(false)
    setName('')
    setNameErr(null)
  }

  async function remove(p: ProjectSummary) {
    if (!(await confirmAction(`Delete project "${p.name || p.id}"? This cannot be undone.`, 'Delete'))) return
    try {
      await api.del(`/api/projects/${p.id}`)
      await refresh()
    } catch (e) {
      setError(message(e))
    }
  }

  return (
    <section>
      <h1>Projects</h1>
      {creating ? (
        <form onSubmit={(e) => void create(e)} className="new-project">
          <label>
            Project name{' '}
            <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setNameErr(null) }} />
          </label>{' '}
          <button type="submit">Create</button>{' '}
          <button type="button" onClick={cancelCreate}>Cancel</button>
          {nameErr && <p role="alert">{nameErr}</p>}
        </form>
      ) : (
        <button onClick={() => setCreating(true)}>New project</button>
      )}
      {error && <p role="alert">{error}</p>}
      {projects?.length === 0 && <p>No projects yet.</p>}
      <ul>
        {projects?.map((p) => (
          <li key={p.id}>
            {p.error ? (
              <span>
                {p.name || p.id} <em role="alert">can't be opened: {p.error}</em>
              </span>
            ) : (
              <Link to={`/project/${p.id}`}>{p.name}</Link>
            )}{' '}
            {p.updated_at && !p.error && <small>{new Date(p.updated_at).toLocaleString()}</small>}{' '}
            <button onClick={() => void remove(p)} aria-label={`Delete ${p.name || p.id}`}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

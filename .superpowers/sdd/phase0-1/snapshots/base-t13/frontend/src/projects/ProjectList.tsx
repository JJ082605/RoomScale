import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import type { Project, ProjectSummary } from '../api/types'

const message = (e: unknown) => (e instanceof ApiError ? e.detail : String(e))

export default function ProjectList() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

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

  async function create() {
    const name = window.prompt('Project name')?.trim()
    if (!name) return
    try {
      const p = await api.post<Project>('/api/projects', { name })
      navigate(`/project/${p.id}`)
    } catch (e) {
      setError(message(e))
    }
  }

  async function remove(p: ProjectSummary) {
    if (!window.confirm(`Delete project "${p.name}"? This cannot be undone.`)) return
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
      <button onClick={() => void create()}>New project</button>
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

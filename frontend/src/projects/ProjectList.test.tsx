import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), del: vi.fn() }))
vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))

import ProjectList from './ProjectList'
import { ConfirmHost } from '../ui/confirm'

const mount = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <ConfirmHost />
      <Routes>
        <Route path="/" element={<ProjectList />} />
        <Route path="/project/:id" element={<p>opened project</p>} />
      </Routes>
    </MemoryRouter>,
  )

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks() })

describe('ProjectList', () => {
  it('creates a project without relying on window.prompt', async () => {
    // Embedded browsers (e.g. VS Code's) block native dialogs: prompt returns null.
    vi.spyOn(window, 'prompt').mockReturnValue(null)
    h.get.mockResolvedValue([])
    h.post.mockResolvedValue({ id: 'abc' })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'New project' }))
    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: '  Bedroom ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await screen.findByText('opened project')
    expect(h.post).toHaveBeenCalledWith('/api/projects', { name: 'Bedroom' })
    expect(window.prompt).not.toHaveBeenCalled()
  })

  it('submits with Enter and rejects an empty name', async () => {
    h.get.mockResolvedValue([])
    h.post.mockResolvedValue({ id: 'abc' })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'New project' }))
    const input = screen.getByLabelText('Project name')
    fireEvent.submit(input.closest('form')!)
    expect(await screen.findByText('Enter a name for the project.')).toBeTruthy()
    expect(h.post).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: 'Office' } })
    fireEvent.submit(input.closest('form')!)
    await screen.findByText('opened project')
  })

  it('deletes only after the in-app confirmation, without window.confirm', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    h.get.mockResolvedValue([{ id: 'p1', name: 'Kitchen', updated_at: null, error: null }])
    h.del.mockResolvedValue(undefined)
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Kitchen' }))
    expect(h.del).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(h.del).toHaveBeenCalledWith('/api/projects/p1'))
    expect(window.confirm).not.toHaveBeenCalled()
  })
})

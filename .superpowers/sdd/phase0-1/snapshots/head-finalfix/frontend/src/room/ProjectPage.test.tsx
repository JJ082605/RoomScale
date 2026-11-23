import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Project, Room } from '../api/types'
import { rectangleRoom } from './geometry'

const h = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), del: vi.fn() }))
vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))
// The real view needs WebGL; the page test only checks that it is placed.
vi.mock('./Room3D', () => ({ default: () => <div>3D view</div> }))

import ProjectPage from './ProjectPage'
import { useRoomStore } from './store'

const room = rectangleRoom(4000, 3000)
const project: Project = { schema_version: 1, id: 'p1', name: 'Test room', room, created_at: 'x', updated_at: 'x' }

function wire(gap = 32) {
  h.get.mockImplementation(async (p: string) => (p === '/api/settings' ? { units: 'cm' } : project))
  h.put.mockImplementation(async (_p: string, b: { room: Room }) => ({ ...project, room: b.room }))
  h.post.mockImplementation(async (p: string, b: { room: Room }) => {
    if (p.endsWith('/validate')) return { room: b.room, issues: [], walls: [] }
    if (p.endsWith('/reconcile')) return { room: b.room, gap_mm: gap, residuals: [] }
    return { keepout: [], keeplow: [] }
  })
}
const mount = () =>
  render(
    <MemoryRouter initialEntries={['/project/p1']}>
      <Routes><Route path="/project/:id" element={<ProjectPage />} /></Routes>
    </MemoryRouter>,
  )

afterEach(() => { cleanup(); useRoomStore.getState().reset(); vi.clearAllMocks() })

describe('ProjectPage', () => {
  it('renders the plan, shows the closure banner, and resets on unmount', async () => {
    wire()
    const { unmount } = mount()
    await screen.findByTestId('plan-editor')
    await screen.findByText(/don't meet by 3\.2 cm/)
    expect(screen.getByText('3D view')).toBeTruthy()
    unmount()
    expect(useRoomStore.getState().project).toBeNull()
  })

  it('shows the red banner when autosave is blocked', async () => {
    wire()
    mount()
    await screen.findByTestId('plan-editor')
    useRoomStore.setState({ blockedReason: 'Saved by a newer version' })
    await screen.findByText(/Autosave stopped: Saved by a newer version/)
  })

  it('shows a load error', async () => {
    h.get.mockRejectedValue(new ApiError(404, 'Project not found'))
    mount()
    await screen.findByText(/Could not open this project/)
  })

  it('typing a wall length writes wall_measurements on the sketch', async () => {
    wire()
    mount()
    await screen.findByTestId('plan-editor')
    useRoomStore.getState().select({ kind: 'wall', id: 'w4' })
    const input = (await screen.findByLabelText(/Length \(tape measure\)/)) as HTMLInputElement
    fireEvent.change(input, { target: { value: '303.2' } })
    fireEvent.blur(input)
    await waitFor(() => expect(useRoomStore.getState().project!.room.wall_measurements).toEqual({ w4: 3032 }))
  })
})

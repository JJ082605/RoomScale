import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Project } from '../../api/types'
import { rectangleRoom } from '../geometry'
import { useRoomStore } from '../store'
import CeilingPanel from './CeilingPanel'
import OpeningsPanel from './OpeningsPanel'

const project = (): Project => ({
  schema_version: 1, id: 'p1', name: 'P', created_at: 'x', updated_at: 'x', room: rectangleRoom(4000, 3000),
})
afterEach(() => { cleanup(); useRoomStore.getState().reset() })

describe('OpeningsPanel', () => {
  it('does not throw when the selected wall is missing from exact', () => {
    const exact = { ...rectangleRoom(4000, 3000) }
    exact.walls = exact.walls.filter((w) => w.id !== 'w1')
    useRoomStore.setState({ project: project(), exact, unit: 'cm', selected: { kind: 'wall', id: 'w1' } })
    expect(() => render(<OpeningsPanel />)).not.toThrow()
    expect(screen.getByText('Add door')).toBeTruthy()
  })

  it('adds door centered on selected wall', () => {
    useRoomStore.setState({ project: project(), exact: null, unit: 'cm', selected: { kind: 'wall', id: 'w1' } })
    render(<OpeningsPanel />)
    fireEvent.click(screen.getByText('Add door'))
    const doors = useRoomStore.getState().project!.room.doors
    expect(doors).toHaveLength(1)
    expect(doors[0].width).toBe(800)
    expect(doors[0].offset).toBe(1600)
  })

  it('rejects offset that pushes door past wall end', () => {
    const p = project()
    p.room.doors = [{ id: 'd1', wall_id: 'w1', offset: 1600, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
    render(<OpeningsPanel />)
    const input = screen.getByLabelText(/Offset/)
    fireEvent.change(input, { target: { value: '350' } })
    fireEvent.blur(input)
    expect(screen.getByText(/past the end of the wall/)).toBeTruthy()
    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(1600)
  })
})

describe('OpeningsPanel fixes', () => {
  const withDoor = () => {
    const p = project()
    p.room.doors = [{ id: 'd1', wall_id: 'w1', offset: 1600, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
    p.room.windows = [{ id: 'win1', wall_id: 'w1', offset: 100, width: 1000, sill_height: 900, height: 1200 }]
    return p
  }
  it('labels hinge start as Right (seen from inside)', () => {
    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
    render(<OpeningsPanel />)
    fireEvent.click(screen.getByText(/Hinge: Right \(seen from inside\)/))
    expect(useRoomStore.getState().project!.room.doors[0].hinge).toBe('end')
    expect(screen.getByText(/Hinge: Left \(seen from inside\)/)).toBeTruthy()
  })
  it('rejects negative offset and negative sill height', () => {
    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
    render(<OpeningsPanel />)
    const off = screen.getByLabelText(/Offset/)
    fireEvent.change(off, { target: { value: '-5' } })
    fireEvent.blur(off)
    expect(screen.getByText(/Can't read/)).toBeTruthy()
    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(1600)
    cleanup()
    useRoomStore.setState({ selected: { kind: 'window', id: 'win1' } })
    render(<OpeningsPanel />)
    const sill = screen.getByLabelText(/Sill height/)
    fireEvent.change(sill, { target: { value: '-5' } })
    fireEvent.blur(sill)
    expect(screen.getByText(/Can't read/)).toBeTruthy()
    expect(useRoomStore.getState().project!.room.windows[0].sill_height).toBe(900)
  })
  it('offset 0 commits', () => {
    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
    render(<OpeningsPanel />)
    const off = screen.getByLabelText(/Offset/)
    fireEvent.change(off, { target: { value: '0' } })
    fireEvent.blur(off)
    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(0)
  })
  it('does not add a door to a wall shorter than the door', () => {
    const p = project()
    p.room.walls[1] = { ...p.room.walls[1], start: { x: 4000, y: 0 } }
    p.room.walls[2] = { ...p.room.walls[2], start: { x: 4000, y: 500 } }
    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'wall', id: 'w2' } })
    render(<OpeningsPanel />)
    fireEvent.click(screen.getByText('Add door'))
    expect(useRoomStore.getState().project!.room.doors).toHaveLength(0)
    expect(screen.getByText(/too short/)).toBeTruthy()
  })
})

describe('CeilingPanel', () => {
  it('rise over depth converts to angle', () => {
    const p = project()
    p.room.slopes = [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 }]
    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'slope', id: 's1' } })
    render(<CeilingPanel onBeamTool={() => {}} />)
    fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '1000' } })
    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '1000' } })
    expect(screen.getByTestId('rise-angle').textContent).toBe('45.0')
  })
  it('typed angle text is not applied to another slope; invalid helper angle disables the button', () => {
    const p = project()
    p.room.slopes = [
      { id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 },
      { id: 's2', wall_id: 'w3', knee_height: 1000, angle_deg: 20 },
    ]
    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'slope', id: 's1' } })
    render(<CeilingPanel onBeamTool={() => {}} />)
    fireEvent.change(screen.getByLabelText(/Angle \(degrees\)/), { target: { value: '45' } })
    act(() => useRoomStore.getState().select({ kind: 'slope', id: 's2' }))
    fireEvent.blur(screen.getByLabelText(/Angle \(degrees\)/))
    const slopes = useRoomStore.getState().project!.room.slopes
    expect(slopes.map((s) => s.angle_deg)).toEqual([30, 20])
    fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '10000' } })
    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '0.1' } })
    expect((screen.getByText('Use this angle') as HTMLButtonElement).disabled).toBe(true)
  })
})

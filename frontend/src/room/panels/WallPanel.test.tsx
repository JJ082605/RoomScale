import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Project } from '../../api/types'
import { rectangleRoom } from '../geometry'
import { useRoomStore } from '../store'
import WallPanel from './WallPanel'

const base = rectangleRoom(4000, 3000)
const project = (measure: Record<string, number>): Project => ({
  schema_version: 1, id: 'p1', name: 'P', created_at: 'x', updated_at: 'x',
  room: { ...base, wall_measurements: measure },
})

function setup(unit: 'cm' | 'in', measure: Record<string, number>) {
  const setRoom = vi.fn()
  useRoomStore.setState({ project: project(measure), exact: null, unit, selected: { kind: 'wall', id: 'w1' }, setRoom })
  render(<WallPanel />)
  return { setRoom, input: screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement }
}

afterEach(() => { cleanup(); useRoomStore.getState().reset() })

describe('WallPanel', () => {
  it('does not throw when the selected wall is missing from exact', () => {
    const setRoom = vi.fn()
    const exact = { ...base, walls: base.walls.filter((w) => w.id !== 'w1') }
    useRoomStore.setState({ project: project({}), exact, unit: 'cm', selected: { kind: 'wall', id: 'w1' }, setRoom })
    expect(() => render(<WallPanel />)).not.toThrow()
    expect((screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement).value).toMatch(/400/)
  })

  it('focus + blur without typing does not commit (no measurement created)', () => {
    const { setRoom, input } = setup('cm', {})
    fireEvent.focus(input)
    fireEvent.blur(input)
    expect(setRoom).not.toHaveBeenCalled()
  })

  it('in inches, focus + blur on a 3032 measurement leaves 3032', () => {
    const { setRoom, input } = setup('in', { w1: 3032 })
    fireEvent.focus(input)
    fireEvent.blur(input)
    expect(setRoom).not.toHaveBeenCalled()
    expect(useRoomStore.getState().project!.room.wall_measurements.w1).toBe(3032)
  })

  it('typing a different length commits it; typing the stored value does not', () => {
    const { setRoom, input } = setup('cm', { w1: 4000 })
    fireEvent.change(input, { target: { value: '400' } })
    fireEvent.blur(input)
    expect(setRoom).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '401.5' } })
    fireEvent.blur(input)
    expect(setRoom).toHaveBeenCalledTimes(1)
    expect(setRoom.mock.calls[0][0].wall_measurements).toEqual({ w1: 4015 })
  })

  it('typing the drawn length on an unmeasured wall records it', () => {
    const { setRoom, input } = setup('cm', {})
    fireEvent.change(input, { target: { value: '400' } })
    fireEvent.blur(input)
    expect(setRoom).toHaveBeenCalledTimes(1)
    expect(setRoom.mock.calls[0][0].wall_measurements).toEqual({ w1: 4000 })
  })

  it('shows the updated drawn length after the geometry changes', () => {
    const { input } = setup('cm', {})
    expect(input.value).toBe('400.0 cm')
    const p = project({})
    p.room = { ...p.room, walls: p.room.walls.map((w, i) => (i === 1 ? { ...w, start: { x: 4500, y: 0 } } : w)) }
    act(() => useRoomStore.setState({ project: p }))
    expect((screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement).value).toBe('450.0 cm')
  })
})

import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
})

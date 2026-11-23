import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import type { Project } from '../api/types'
import { rectangleRoom } from './geometry'
import PlanEditor from './PlanEditor'
import { useRoomStore } from './store'

const base = rectangleRoom(4000, 3000)
const room = {
  ...base,
  doors: [{ id: 'd1', wall_id: 'w1', offset: 1500, width: 900, height: 2000, hinge: 'start' as const, swing: 'in' as const }],
}
const project: Project = { schema_version: 1, id: 'p1', name: 'P', room, created_at: 'x', updated_at: 'x' }

function setup() {
  const setRoom = vi.fn()
  useRoomStore.setState({ project, exact: null, selected: null, unit: 'cm', setRoom })
  const r = render(<PlanEditor tool="select" onToolChange={() => {}} diagPicked={[]} onCornerPicked={() => {}} />)
  return { setRoom, ...r }
}

afterEach(() => { cleanup(); useRoomStore.getState().reset() })

// jsdom has no layout: the editor fits to 800x600, so wall w1 (y=0) lies on screen y=540, x from 80 to 720.
describe('PlanEditor double click', () => {
  it('double-clicking a wall inserts a corner', () => {
    const { setRoom, getByTestId } = setup()
    fireEvent.doubleClick(getByTestId('plan-editor'), { clientX: 600, clientY: 540 })
    expect(setRoom).toHaveBeenCalledTimes(1)
    expect(setRoom.mock.calls[0][0].walls).toHaveLength(5)
  })

  it('double-clicking a door does not split the wall', () => {
    const { setRoom, getByTestId } = setup()
    fireEvent.doubleClick(getByTestId('door-d1'), { clientX: 400, clientY: 540 })
    expect(setRoom).not.toHaveBeenCalled()
  })
})

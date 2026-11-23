import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import ClosureBanner from './ClosureBanner'
import type { Residual } from '../api/types'

const noop = () => {}
const wallIds = ['w1', 'w2', 'w3', 'w4']
const props = { wallIds, onChooseAbsorb: noop, onAddDiagonal: noop }
const res = (ref_id: string, delta: number): Residual => ({
  ref_id, kind: 'wall', measured: 4000, actual: 4000 + delta, delta,
})

describe('ClosureBanner', () => {
  afterEach(cleanup)

  it('hidden when gap below 0.5mm', () => {
    const { container } = render(<ClosureBanner {...props} gapMm={0.4} residuals={[]} unit="cm" />)
    expect(container.innerHTML).toBe('')
  })

  it('shows gap formatted in cm', () => {
    render(<ClosureBanner {...props} gapMm={32} residuals={[]} unit="cm" />)
    expect(screen.getByText(/don't meet by 3\.2 cm/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Choose which wall absorbs it' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add a diagonal measurement' })).toBeTruthy()
  })

  it('shows gap in inches when unit is in', () => {
    render(<ClosureBanner {...props} gapMm={32} residuals={[]} unit="in" />)
    expect(screen.getByText(/don't meet by 1¼″/)).toBeTruthy()
  })

  it('lists residuals at or above 5mm only', () => {
    render(
      <ClosureBanner {...props} gapMm={32} unit="cm"
        residuals={[res('w1', 4.9), res('w2', -5), res('w3', 12)]} />,
    )
    expect(screen.queryByText(/Wall 1:/)).toBeNull()
    expect(screen.getByText('Wall 2: tape 400.0 cm, drawing 399.5 cm')).toBeTruthy()
    expect(screen.getByText(/Wall 3: tape 400\.0 cm, drawing 401\.2 cm/)).toBeTruthy()
  })

  it('shows the absorbed state when a closure wall is chosen', () => {
    render(
      <ClosureBanner {...props} gapMm={32} unit="cm" closureWallId="w2"
        residuals={[{ ref_id: 'w2', kind: 'wall', measured: 3000, actual: 3032, delta: 32 }]} />,
    )
    expect(screen.getByText('Wall 2 absorbs the 3.2 cm gap (tape 300.0 cm, drawing 303.2 cm).')).toBeTruthy()
    expect(screen.queryByText(/don't meet/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Choose a different wall' })).toBeTruthy()
    // the residual list is unchanged
    expect(screen.getByText('Wall 2: tape 300.0 cm, drawing 303.2 cm')).toBeTruthy()
  })

  it('0.5 mm boundary: hidden just below, shown at 0.5', () => {
    const a = render(<ClosureBanner {...props} gapMm={0.49} residuals={[]} unit="cm" closureWallId="w2" />)
    expect(a.container.innerHTML).toBe('')
    a.unmount()
    const b = render(<ClosureBanner {...props} gapMm={0.5} residuals={[]} unit="cm" closureWallId="w2" />)
    expect(b.container.innerHTML).not.toBe('')
  })
})

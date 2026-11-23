import type { Residual, Units } from '../api/types'
import { formatLength } from './units'

interface Props {
  gapMm: number
  residuals: Residual[]
  unit: Units
  /** Wall ids in array order; used to number walls for the user. */
  wallIds: string[]
  onChooseAbsorb: () => void
  onAddDiagonal: () => void
}

export default function ClosureBanner({ gapMm, residuals, unit, wallIds, onChooseAbsorb, onAddDiagonal }: Props) {
  if (gapMm < 0.5) return null
  const big = residuals.filter((r) => Math.abs(r.delta) >= 5)
  const label = (r: Residual) => {
    if (r.kind === 'diagonal') return 'Diagonal'
    const i = wallIds.indexOf(r.ref_id)
    return i >= 0 ? `Wall ${i + 1}` : `Wall ${r.ref_id}`
  }
  return (
    <div className="closure-banner" role="status">
      <p>The walls don't meet by {formatLength(gapMm, unit)}.</p>
      <div className="form-actions">
        <button onClick={onChooseAbsorb}>Choose which wall absorbs it</button>
        <button onClick={onAddDiagonal}>Add a diagonal measurement</button>
      </div>
      {big.length > 0 && (
        <ul>
          {big.map((r) => (
            <li key={r.ref_id}>
              {label(r)}: tape {formatLength(r.measured, unit)}, drawing {formatLength(r.actual, unit)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

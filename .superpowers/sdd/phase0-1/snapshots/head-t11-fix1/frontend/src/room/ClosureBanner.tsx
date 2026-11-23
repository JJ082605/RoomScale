import type { Residual, Units } from '../api/types'
import { formatLength } from './units'

interface Props {
  gapMm: number
  residuals: Residual[]
  unit: Units
  /** Wall ids in array order; used to number walls for the user. */
  wallIds: string[]
  /** Set when the user explicitly chose the absorbing wall. */
  closureWallId?: string | null
  onChooseAbsorb: () => void
  onAddDiagonal: () => void
}

export default function ClosureBanner({ gapMm, residuals, unit, wallIds, closureWallId = null, onChooseAbsorb, onAddDiagonal }: Props) {
  if (gapMm < 0.5) return null
  const big = residuals.filter((r) => Math.abs(r.delta) >= 5)
  const label = (r: Residual) => {
    if (r.kind === 'diagonal') return 'Diagonal'
    const i = wallIds.indexOf(r.ref_id)
    return i >= 0 ? `Wall ${i + 1}` : `Wall ${r.ref_id}`
  }
  const absorbIdx = closureWallId ? wallIds.indexOf(closureWallId) : -1
  const absorbRes = closureWallId ? residuals.find((r) => r.ref_id === closureWallId && r.kind === 'wall') : undefined
  return (
    <div className="closure-banner" role="status">
      {absorbIdx >= 0 ? (
        <p>
          Wall {absorbIdx + 1} absorbs the {formatLength(gapMm, unit)} gap
          {absorbRes ? ` (tape ${formatLength(absorbRes.measured, unit)}, drawing ${formatLength(absorbRes.actual, unit)})` : ''}.
        </p>
      ) : (
        <p>The walls don't meet by {formatLength(gapMm, unit)}.</p>
      )}
      <div className="form-actions">
        <button onClick={onChooseAbsorb}>{absorbIdx >= 0 ? 'Choose a different wall' : 'Choose which wall absorbs it'}</button>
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

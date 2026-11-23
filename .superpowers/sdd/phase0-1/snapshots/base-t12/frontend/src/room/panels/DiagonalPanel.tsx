import { useState } from 'react'
import { useRoomStore } from '../store'
import { addDiagonal } from '../roomEdit'
import { formatLength, LengthParseError, parseLength } from '../units'

interface Props {
  active: boolean
  picked: string[]
  message?: string | null
  onStart: () => void
  onDone: () => void
}

export default function DiagonalPanel({ active, picked, message = null, onStart, onDone }: Props) {
  const project = useRoomStore((s) => s.project)
  const residuals = useRoomStore((s) => s.residuals)
  const unit = useRoomStore((s) => s.unit)
  const setRoom = useRoomStore((s) => s.setRoom)
  const [text, setText] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const sketch = project?.room
  if (!sketch) return null
  const num = (id: string) => sketch.walls.findIndex((w) => w.id === id) + 1

  const submit = () => {
    try {
      const mm = parseLength(text, unit)
      setRoom(addDiagonal(sketch, picked[0], picked[1], mm))
      setText('')
      setErr(null)
      onDone()
    } catch (e) {
      setErr(e instanceof LengthParseError ? e.message : String(e))
    }
  }

  return (
    <section className="diagonal-panel">
      <h3>Diagonals</h3>
      {sketch.diagonals.length === 0 && !active && <p>No diagonal measurements.</p>}
      <ul>
        {sketch.diagonals.map((d) => {
          const r = residuals.find((x) => x.ref_id === d.id)
          return (
            <li key={d.id}>
              Corner {num(d.a)} to corner {num(d.b)}: {formatLength(d.length, unit)}
              {r && Math.abs(r.delta) >= 0.5 && <> (drawing {formatLength(r.actual, unit)})</>}{' '}
              <button onClick={() => setRoom({ ...sketch, diagonals: sketch.diagonals.filter((x) => x.id !== d.id) })}>
                Delete
              </button>
            </li>
          )
        })}
      </ul>
      {!active && <button onClick={onStart}>Add diagonal</button>}
      {active && picked.length < 2 && <p>Click two corners ({picked.length}/2).</p>}
      {active && picked.length === 2 && (
        <div className="form-actions">
          <span>Corner {num(picked[0])} to corner {num(picked[1])}</span>
          <input aria-label="Diagonal length" placeholder="Length" value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit() }} />
          <button onClick={submit}>Add</button>
        </div>
      )}
      {active && <button onClick={onDone}>Cancel</button>}
      {message && <p className="form-error">{message}</p>}
      {err && <p className="form-error">{err}</p>}
    </section>
  )
}

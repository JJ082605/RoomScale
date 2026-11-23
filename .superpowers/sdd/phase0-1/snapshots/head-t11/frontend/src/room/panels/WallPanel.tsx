import { useEffect, useState } from 'react'
import { wallLength } from '../geometry'
import { useRoomStore } from '../store'
import { formatLength, LengthParseError, parseLength } from '../units'

export default function WallPanel() {
  const project = useRoomStore((s) => s.project)
  const exact = useRoomStore((s) => s.exact)
  const selected = useRoomStore((s) => s.selected)
  const unit = useRoomStore((s) => s.unit)
  const setRoom = useRoomStore((s) => s.setRoom)
  const sketch = project?.room ?? null
  const room = exact ?? sketch
  const id = selected?.kind === 'wall' ? selected.id : null
  const wall = id && sketch ? sketch.walls.find((w) => w.id === id) : undefined

  const [len, setLen] = useState('')
  const [thick, setThick] = useState('')
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    setErr(null)
    if (!id || !room || !wall) return
    const measured = sketch!.wall_measurements[id]
    setLen(formatLength(measured ?? wallLength(room, id), unit))
    setThick(formatLength(wall.thickness, unit))
  }, [id, unit, wall?.thickness, sketch?.wall_measurements[id ?? '']]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!sketch || !room || !id || !wall) return null
  const n = sketch.walls.findIndex((w) => w.id === id) + 1
  const measured = sketch.wall_measurements[id] !== undefined

  const commitLen = () => {
    try {
      const mm = parseLength(len, unit)
      setErr(null)
      setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } })
    } catch (e) {
      setErr(e instanceof LengthParseError ? e.message : String(e))
    }
  }
  const commitThick = () => {
    try {
      const mm = parseLength(thick, unit)
      setErr(null)
      setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) })
    } catch (e) {
      setErr(e instanceof LengthParseError ? e.message : String(e))
    }
  }
  const clear = () => {
    const { [id]: _gone, ...rest } = sketch.wall_measurements
    setRoom({ ...sketch, wall_measurements: rest })
  }
  const enter = (fn: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter') fn() }

  return (
    <section className="wall-panel">
      <h3>Wall {n}</h3>
      <label>Length (tape measure)
        <input value={len} onChange={(e) => setLen(e.target.value)} onBlur={commitLen} onKeyDown={enter(commitLen)} />
      </label>
      <label>Thickness
        <input value={thick} onChange={(e) => setThick(e.target.value)} onBlur={commitThick} onKeyDown={enter(commitThick)} />
      </label>
      {err && <p className="form-error">{err}</p>}
      <div className="form-actions">
        <button onClick={() => setRoom({ ...sketch, closure_wall_id: id })} disabled={sketch.closure_wall_id === id}>
          {sketch.closure_wall_id === id ? 'This wall absorbs the gap' : 'Use this wall to absorb the gap'}
        </button>
        <button onClick={clear} disabled={!measured}>Clear measurement</button>
      </div>
    </section>
  )
}

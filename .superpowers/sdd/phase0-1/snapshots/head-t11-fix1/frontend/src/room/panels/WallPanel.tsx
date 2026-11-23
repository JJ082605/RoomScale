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

  // null = the user is not editing; the field then always shows the current stored/drawn value
  const [lenText, setLenText] = useState<string | null>(null)
  const [thickText, setThickText] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    setLenText(null)
    setThickText(null)
    setErr(null)
  }, [id, unit])

  if (!sketch || !room || !id || !wall) return null
  const n = sketch.walls.findIndex((w) => w.id === id) + 1
  const stored = sketch.wall_measurements[id]
  const measured = stored !== undefined
  const shownLen = formatLength(stored ?? wallLength(room, id), unit)
  const shownThick = formatLength(wall.thickness, unit)

  const fail = (e: unknown) => setErr(e instanceof LengthParseError ? e.message : String(e))

  const commitLen = () => {
    if (lenText === null) return
    if (lenText === shownLen) return setLenText(null) // untouched text: never re-round a stored value
    try {
      const mm = parseLength(lenText, unit)
      setErr(null)
      setLenText(null)
      if (mm !== stored) setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } })
    } catch (e) {
      fail(e)
    }
  }
  const commitThick = () => {
    if (thickText === null) return
    if (thickText === shownThick) return setThickText(null)
    try {
      const mm = parseLength(thickText, unit)
      setErr(null)
      setThickText(null)
      if (mm !== wall.thickness) {
        setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) })
      }
    } catch (e) {
      fail(e)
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
        <input value={lenText ?? shownLen} onChange={(e) => setLenText(e.target.value)} onBlur={commitLen} onKeyDown={enter(commitLen)} />
      </label>
      <label>Thickness
        <input value={thickText ?? shownThick} onChange={(e) => setThickText(e.target.value)} onBlur={commitThick} onKeyDown={enter(commitThick)} />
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

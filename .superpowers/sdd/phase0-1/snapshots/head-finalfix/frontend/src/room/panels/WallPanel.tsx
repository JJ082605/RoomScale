import { wallLengthIn } from '../geometry'
import { useRoomStore } from '../store'
import LengthField from './LengthField'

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
  if (!sketch || !room || !id || !wall) return null
  const n = sketch.walls.findIndex((w) => w.id === id) + 1
  const stored = sketch.wall_measurements[id]

  const clear = () => {
    const { [id]: _gone, ...rest } = sketch.wall_measurements
    setRoom({ ...sketch, wall_measurements: rest })
  }

  return (
    <section className="wall-panel">
      <h3>Wall {n}</h3>
      <LengthField label="Length (tape measure)" valueMm={stored ?? wallLengthIn(room, sketch, id)} unit={unit} resetKey={id} storedMm={stored ?? null}
        onCommit={(mm) => (setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } }), null)} />
      <LengthField label="Thickness" valueMm={wall.thickness} unit={unit} resetKey={id}
        onCommit={(mm) => (setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) }), null)} />
      <div className="form-actions">
        <button onClick={() => setRoom({ ...sketch, closure_wall_id: id })} disabled={sketch.closure_wall_id === id}>
          {sketch.closure_wall_id === id ? 'This wall absorbs the gap' : 'Use this wall to absorb the gap'}
        </button>
        <button onClick={clear} disabled={stored === undefined}>Clear measurement</button>
      </div>
    </section>
  )
}

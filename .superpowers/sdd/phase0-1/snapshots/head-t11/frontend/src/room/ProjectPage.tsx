import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import ClosureBanner from './ClosureBanner'
import DiagonalPanel from './panels/DiagonalPanel'
import WallPanel from './panels/WallPanel'
import PlanEditor, { type Tool } from './PlanEditor'
import { rectangleRoom } from './geometry'
import { roomFromCorners } from './roomEdit'
import { useRoomStore } from './store'
import { LengthParseError, parseLength } from './units'

export default function ProjectPage() {
  const { id } = useParams()
  const s = useRoomStore()
  const [tool, setTool] = useState<Tool>('select')
  const [picked, setPicked] = useState<string[]>([])
  const [showRect, setShowRect] = useState(false)
  const [w, setW] = useState('')
  const [l, setL] = useState('')
  const [rectErr, setRectErr] = useState<string | null>(null)

  useEffect(() => {
    if (id) void useRoomStore.getState().load(id)
    return () => useRoomStore.getState().reset()
  }, [id])

  const sketch = s.project?.room
  const changeTool = (t: Tool) => {
    setTool(t)
    setPicked([])
  }

  const makeRect = () => {
    if (!sketch) return
    try {
      const width = parseLength(w, s.unit)
      const length = parseLength(l, s.unit)
      const hasStuff = sketch.doors.length + sketch.windows.length + sketch.slopes.length + sketch.beams.length > 0
      if (hasStuff && !window.confirm('Replace the room? Doors, windows and other items will be removed.')) return
      const r = rectangleRoom(width, length)
      s.setRoom(roomFromCorners(sketch, r.walls.map((x) => x.start)))
      s.select(null)
      setShowRect(false)
      setRectErr(null)
    } catch (e) {
      setRectErr(e instanceof LengthParseError ? e.message : String(e))
    }
  }

  if (s.loadError) return <p className="form-error">Could not open this project: {s.loadError}</p>
  if (!s.project || !sketch) return <p>Loading…</p>

  return (
    <div className="project-page">
      {s.blockedReason && (
        <div className="blocked-banner" role="alert">
          Autosave stopped: {s.blockedReason}
        </div>
      )}
      {s.saveError && <div className="warn-banner" role="alert">Not saved: {s.saveError}</div>}
      {s.computeError && (
        <div className="warn-banner" role="alert">Could not update the room (results may be out of date): {s.computeError}</div>
      )}

      <div className="toolbar">
        <strong>{s.project.name}</strong>
        <button aria-pressed={tool === 'select'} onClick={() => changeTool('select')}>Select</button>
        <button aria-pressed={tool === 'draw'} onClick={() => changeTool('draw')}>Draw room</button>
        <button aria-pressed={showRect} onClick={() => setShowRect(!showRect)}>Rectangle room</button>
        <label>Units{' '}
          <select value={s.unit} onChange={(e) => s.setUnit(e.target.value as 'cm' | 'in')}>
            <option value="cm">cm</option>
            <option value="in">inches</option>
          </select>
        </label>
        {tool === 'draw' && <span>Click corners; click the first corner to close; Shift turns off angle snap; Esc cancels.</span>}
        {tool === 'absorb' && <span>Click the wall that should absorb the gap.</span>}
      </div>
      {showRect && (
        <div className="form-actions">
          <input aria-label="Width" placeholder="Width" value={w} onChange={(e) => setW(e.target.value)} />
          ×
          <input aria-label="Length" placeholder="Length" value={l} onChange={(e) => setL(e.target.value)} />
          <button onClick={makeRect}>Create</button>
          {rectErr && <span className="form-error">{rectErr}</span>}
        </div>
      )}

      <ClosureBanner
        gapMm={s.gapMm}
        residuals={s.residuals}
        unit={s.unit}
        wallIds={sketch.walls.map((x) => x.id)}
        onChooseAbsorb={() => changeTool('absorb')}
        onAddDiagonal={() => changeTool('diagonal')}
      />

      <div className="project-layout">
        <PlanEditor
          tool={tool}
          onToolChange={changeTool}
          diagPicked={picked}
          onCornerPicked={(cid) => setPicked((p) => (p.length >= 2 || p.includes(cid) ? p : [...p, cid]))}
        />
        <div className="view3d-placeholder">3D view</div>
        <aside className="side-panels">
          <WallPanel />
          <DiagonalPanel active={tool === 'diagonal'} picked={picked} onStart={() => changeTool('diagonal')} onDone={() => changeTool('select')} />
          {s.issues.length > 0 && (
            <section>
              <h3>Issues</h3>
              <ul>{s.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul>
            </section>
          )}
          {/* Task 12: openings / ceiling / surfaces panels go here */}
        </aside>
      </div>
    </div>
  )
}

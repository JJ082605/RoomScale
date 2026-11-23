import { lazy, Suspense, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import ClosureBanner from './ClosureBanner'
import DiagonalPanel from './panels/DiagonalPanel'
import CeilingPanel from './panels/CeilingPanel'
import OpeningsPanel from './panels/OpeningsPanel'
import SurfacesPanel from './panels/SurfacesPanel'
import WallPanel from './panels/WallPanel'
import PlanEditor, { type Tool } from './PlanEditor'
import { rectangleRoom } from './geometry'
import { areAdjacent, hasContent, roomFromCorners } from './roomEdit'
import { useRoomStore } from './store'
import { LengthParseError, parseLength } from './units'
import { confirmAction } from '../ui/confirm'

// Loaded on demand so three.js stays out of the main bundle.
const Room3D = lazy(() => import('./Room3D'))

export default function ProjectPage() {
  const { id } = useParams()
  const s = useRoomStore()
  const [tool, setTool] = useState<Tool>('select')
  const [picked, setPicked] = useState<string[]>([])
  const [showRect, setShowRect] = useState(false)
  const [w, setW] = useState('')
  const [l, setL] = useState('')
  const [fitSignal, setFitSignal] = useState(0)
  const [diagMsg, setDiagMsg] = useState<string | null>(null)
  const [rectErr, setRectErr] = useState<string | null>(null)

  useEffect(() => {
    if (id) void useRoomStore.getState().load(id)
    return () => useRoomStore.getState().reset()
  }, [id])

  const sketch = s.project?.room
  const changeTool = (t: Tool) => {
    setTool(t)
    setPicked([])
    setDiagMsg(null)
  }

  const makeRect = async () => {
    if (!sketch) return
    try {
      const width = parseLength(w, s.unit)
      const length = parseLength(l, s.unit)
      if (hasContent(sketch) && !(await confirmAction('Replace the room? Your measurements, doors, windows and other items will be removed.', 'Replace room'))) return
      const r = rectangleRoom(width, length)
      const current = useRoomStore.getState().project?.room ?? sketch
      s.setRoom(roomFromCorners(current, r.walls.map((x) => x.start)))
      s.select(null)
      setFitSignal((n) => n + 1)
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
        <button onClick={() => setFitSignal((n) => n + 1)}>Fit</button>
        <label>Units{' '}
          <select value={s.unit} onChange={(e) => s.setUnit(e.target.value as 'cm' | 'in')}>
            <option value="cm">cm</option>
            <option value="in">inches</option>
          </select>
        </label>
        {tool === 'draw' && <span>Click corners; click the first corner to close; Shift turns off angle snap; Esc cancels.</span>}
        {tool === 'beam' && <span>Click the beam's start and end points; Esc cancels.</span>}
        {tool === 'absorb' && <span>Click the wall that should absorb the gap.</span>}
      </div>
      {showRect && (
        <div className="form-actions">
          <input aria-label="Width" placeholder="Width" value={w} onChange={(e) => setW(e.target.value)} />
          ×
          <input aria-label="Length" placeholder="Length" value={l} onChange={(e) => setL(e.target.value)} />
          <button onClick={() => void makeRect()}>Create</button>
          {rectErr && <span className="form-error">{rectErr}</span>}
        </div>
      )}

      <ClosureBanner
        gapMm={s.gapMm}
        residuals={s.residuals}
        unit={s.unit}
        wallIds={sketch.walls.map((x) => x.id)}
        closureWallId={sketch.closure_wall_id}
        onChooseAbsorb={() => changeTool('absorb')}
        onAddDiagonal={() => changeTool('diagonal')}
      />

      <div className="project-layout">
        <PlanEditor
          tool={tool}
          onToolChange={changeTool}
          diagPicked={picked}
          fitSignal={fitSignal}
          onCornerPicked={(cid) => {
            if (picked.length === 1 && areAdjacent(sketch, picked[0], cid)) {
              setDiagMsg('Those corners share a wall. Pick two corners that are not next to each other.')
              return
            }
            setDiagMsg(null)
            setPicked((p) => (p.length >= 2 || p.includes(cid) ? p : [...p, cid]))
          }}
        />
        <Suspense fallback={<div className="view3d"><div className="view3d-bar"><span>3D view</span></div></div>}>
          <Room3D />
        </Suspense>
        <aside className="side-panels">
          <WallPanel />
          <OpeningsPanel />
          <DiagonalPanel active={tool === 'diagonal'} picked={picked} message={diagMsg} onStart={() => changeTool('diagonal')} onDone={() => changeTool('select')} />
          {s.issues.length > 0 && (
            <section>
              <h3>Issues</h3>
              <ul>{s.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul>
            </section>
          )}
          <CeilingPanel onBeamTool={() => changeTool('beam')} />
          <SurfacesPanel />
        </aside>
      </div>
    </div>
  )
}

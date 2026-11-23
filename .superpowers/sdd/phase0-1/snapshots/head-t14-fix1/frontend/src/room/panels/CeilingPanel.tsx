import { useState } from 'react'
import { addSlope, removeBeam, removeSlope, riseOverDepth, updateBeam, updateSlope } from '../openings'
import { useRoomStore } from '../store'
import { LengthParseError, parseLength } from '../units'
import LengthField from './LengthField'

export default function CeilingPanel({ onBeamTool }: { onBeamTool: () => void }) {
  const project = useRoomStore((s) => s.project)
  const selected = useRoomStore((s) => s.selected)
  const unit = useRoomStore((s) => s.unit)
  const setRoom = useRoomStore((s) => s.setRoom)
  const select = useRoomStore((s) => s.select)
  const sketch = project?.room ?? null
  if (!sketch) return null

  const slope = selected?.kind === 'slope' ? sketch.slopes.find((s) => s.id === selected.id) : undefined
  const beam = selected?.kind === 'beam' ? sketch.beams.find((b) => b.id === selected.id) : undefined
  const wallSel = selected?.kind === 'wall' ? selected.id : null

  return (
    <section className="ceiling-panel">
      <h3>Ceiling</h3>
      <LengthField label="Ceiling height" valueMm={sketch.ceiling_height} unit={unit}
        onCommit={(mm) => (mm <= 0 ? 'Height must be more than zero.' : (setRoom({ ...sketch, ceiling_height: mm }), null))} />
      <div className="form-actions">
        <button disabled={!wallSel} onClick={() => { const r = addSlope(sketch, wallSel!); setRoom(r.room); select({ kind: 'slope', id: r.id }) }}>
          Add slope to selected wall
        </button>
        <button onClick={onBeamTool}>Add beam (click two points)</button>
      </div>
      {slope && <SlopeEditor key={slope.id} slopeId={slope.id} />}
      {beam && (
        <div>
          <h4>Beam</h4>
          <LengthField label="Beam width" valueMm={beam.width} unit={unit} resetKey={beam.id}
            onCommit={(mm) => (mm <= 0 ? 'Width must be more than zero.' : (setRoom(updateBeam(sketch, beam.id, { width: mm })), null))} />
          <LengthField label="Beam drop" valueMm={beam.drop} unit={unit} resetKey={beam.id}
            onCommit={(mm) => (mm <= 0 ? 'Drop must be more than zero.' : (setRoom(updateBeam(sketch, beam.id, { drop: mm })), null))} />
          <button onClick={() => { setRoom(removeBeam(sketch, beam.id)); select(null) }}>Delete beam</button>
        </div>
      )}
    </section>
  )
}

/** Keyed by slope id so typed text can never be applied to a different slope. */
function SlopeEditor({ slopeId }: { slopeId: string }) {
  const project = useRoomStore((s) => s.project)
  const unit = useRoomStore((s) => s.unit)
  const setRoom = useRoomStore((s) => s.setRoom)
  const select = useRoomStore((s) => s.select)
  const [rise, setRise] = useState('')
  const [depth, setDepth] = useState('')
  const [angleText, setAngleText] = useState<string | null>(null)
  const [angleErr, setAngleErr] = useState<string | null>(null)
  const sketch = project?.room
  const slope = sketch?.slopes.find((x) => x.id === slopeId)
  if (!sketch || !slope) return null

  let helper: number | null = null
  let helperErr: string | null = null
  if (rise.trim() && depth.trim()) {
    try {
      const r = parseLength(rise, unit), d = parseLength(depth, unit)
      if (d <= 0) helperErr = 'Depth must be more than zero.'
      else helper = riseOverDepth(r, d)
    } catch (e) {
      helperErr = e instanceof LengthParseError ? e.message : String(e)
    }
  }
  const validAngle = (deg: number) => deg > 0 && deg < 90
  const setAngle = (deg: number) => {
    if (!validAngle(deg)) return 'Angle must be between 0 and 90 degrees.'
    setRoom(updateSlope(sketch, slope.id, { angle_deg: deg }))
    return null
  }
  return (
    <div>
      <h4>Slope on wall {sketch.walls.findIndex((w) => w.id === slope.wall_id) + 1}</h4>
      <LengthField label="Knee height" valueMm={slope.knee_height} unit={unit}
        onCommit={(mm) => (mm < 0 ? 'Knee height cannot be negative.' : (setRoom(updateSlope(sketch, slope.id, { knee_height: mm })), null))} />
      <label>Angle (degrees)
        <input value={angleText ?? String(slope.angle_deg)} onChange={(e) => setAngleText(e.target.value)}
          onBlur={() => {
            if (angleText === null) return
            const v = Number(angleText.replace(',', '.'))
            const e = Number.isFinite(v) && angleText.trim() ? (v === slope.angle_deg ? null : setAngle(v)) : 'Enter the angle as a number.'
            setAngleErr(e)
            if (!e) setAngleText(null)
          }} />
      </label>
      {angleErr && <p className="form-error">{angleErr}</p>}
      <fieldset>
        <legend>Rise over depth</legend>
        <label>Rise<input value={rise} onChange={(e) => setRise(e.target.value)} /></label>
        <label>Depth<input value={depth} onChange={(e) => setDepth(e.target.value)} /></label>
        {helper !== null && <p>Angle: <span data-testid="rise-angle">{helper.toFixed(1)}</span>°{' '}
          <button disabled={!validAngle(helper)} onClick={() => { const e = setAngle(helper!); setAngleErr(e); if (!e) setAngleText(null) }}>Use this angle</button></p>}
        {helperErr && <p className="form-error">{helperErr}</p>}
      </fieldset>
      <button onClick={() => { setRoom(removeSlope(sketch, slope.id)); select({ kind: 'wall', id: slope.wall_id }) }}>Delete slope</button>
    </div>
  )
}

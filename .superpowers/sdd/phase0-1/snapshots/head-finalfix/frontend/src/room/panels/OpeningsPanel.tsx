import { useState } from 'react'
import { wallLengthIn } from '../geometry'
import { addOpening, removeOpening, updateOpening, type OpeningKind } from '../openings'
import { useRoomStore } from '../store'
import { formatLength } from '../units'
import LengthField from './LengthField'

export default function OpeningsPanel() {
  const project = useRoomStore((s) => s.project)
  const exact = useRoomStore((s) => s.exact)
  const selected = useRoomStore((s) => s.selected)
  const unit = useRoomStore((s) => s.unit)
  const setRoom = useRoomStore((s) => s.setRoom)
  const select = useRoomStore((s) => s.select)
  const [addErr, setAddErr] = useState<string | null>(null)
  const sketch = project?.room ?? null
  if (!sketch) return null
  const room = exact ?? sketch

  const kind: OpeningKind | null = selected?.kind === 'door' || selected?.kind === 'window' ? selected.kind : null
  const opening = kind
    ? (kind === 'door' ? sketch.doors : sketch.windows).find((o) => o.id === selected!.id)
    : undefined
  const wallId = opening ? opening.wall_id : selected?.kind === 'wall' ? selected.id : null
  if (!wallId || !sketch.walls.some((w) => w.id === wallId)) return null
  const len = wallLengthIn(room, sketch, wallId)
  const corner = sketch.walls.findIndex((w) => w.id === wallId) + 1

  const add = (k: OpeningKind) => {
    const r = addOpening(sketch, k, wallId, len)
    if (!r) return setAddErr(`This wall (${formatLength(len, unit)}) is too short for a ${k}.`)
    setAddErr(null)
    setRoom(r.room)
    select({ kind: k, id: r.id })
  }
  const patch = (p: Record<string, unknown>) => setRoom(updateOpening(sketch, kind!, opening!.id, p))

  return (
    <section className="openings-panel">
      <h3>{opening ? (kind === 'door' ? 'Door' : 'Window') : `Openings on wall ${corner}`}</h3>
      {!opening && (
        <div className="form-actions">
          <button onClick={() => add('door')}>Add door</button>
          <button onClick={() => add('window')}>Add window</button>
        </div>
      )}
      {!opening && addErr && <p className="form-error">{addErr}</p>}
      {opening && kind && (
        <>
          <LengthField label={`Offset from corner ${corner}`} valueMm={opening.offset} unit={unit} resetKey={opening.id} allowZero
            onCommit={(mm) => {
              if (mm + opening.width > len) return `Offset puts it past the end of the wall (wall is ${formatLength(len, unit)}, door/window is ${formatLength(opening.width, unit)} wide).`
              patch({ offset: mm })
              return null
            }} />
          <LengthField label="Width" valueMm={opening.width} unit={unit} resetKey={opening.id}
            onCommit={(mm) => {
              if (mm <= 0) return 'Width must be more than zero.'
              if (opening.offset + mm > len) return 'Width puts it past the end of the wall.'
              patch({ width: mm })
              return null
            }} />
          <LengthField label="Height" valueMm={opening.height} unit={unit} resetKey={opening.id}
            onCommit={(mm) => (mm <= 0 ? 'Height must be more than zero.' : (patch({ height: mm }), null))} />
          {kind === 'window' && 'sill_height' in opening && (
            <LengthField label="Sill height" valueMm={opening.sill_height} unit={unit} resetKey={opening.id} allowZero
              onCommit={(mm) => (patch({ sill_height: mm }), null)} />
          )}
          {kind === 'door' && 'hinge' in opening && (
            <div className="form-actions">
              {/* The room is counter-clockwise, so its interior is left of the wall direction. A person inside
                  facing the wall has the wall's START corner on their right: hinge 'start' = right, 'end' = left. */}
              <button onClick={() => patch({ hinge: opening.hinge === 'start' ? 'end' : 'start' })}>
                Hinge: {opening.hinge === 'start' ? 'Right (seen from inside)' : 'Left (seen from inside)'}
              </button>
              <button onClick={() => patch({ swing: opening.swing === 'in' ? 'out' : 'in' })}>
                Swing: {opening.swing}
              </button>
            </div>
          )}
          <button onClick={() => { setRoom(removeOpening(sketch, kind, opening.id)); select({ kind: 'wall', id: wallId }) }}>
            Delete
          </button>
        </>
      )}
    </section>
  )
}

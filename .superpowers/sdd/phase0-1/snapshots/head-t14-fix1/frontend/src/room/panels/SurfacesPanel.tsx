import type { FloorMaterial, Surfaces } from '../../api/types'
import { useRoomStore } from '../store'

const MATERIALS: FloorMaterial[] = ['wood', 'tile', 'carpet', 'concrete', 'other']

export default function SurfacesPanel() {
  const project = useRoomStore((s) => s.project)
  const setRoom = useRoomStore((s) => s.setRoom)
  const sketch = project?.room
  if (!sketch) return null
  const sf = sketch.surfaces
  const set = (p: Partial<Surfaces>) => setRoom({ ...sketch, surfaces: { ...sf, ...p } })
  return (
    <section className="surfaces-panel">
      <h3>Surfaces</h3>
      <label>Wall color <input type="color" value={sf.wall_color.toLowerCase()} onChange={(e) => set({ wall_color: e.target.value.toUpperCase() })} /></label>
      <label>Floor color <input type="color" value={sf.floor_color.toLowerCase()} onChange={(e) => set({ floor_color: e.target.value.toUpperCase() })} /></label>
      <label>Ceiling color <input type="color" value={sf.ceiling_color.toLowerCase()} onChange={(e) => set({ ceiling_color: e.target.value.toUpperCase() })} /></label>
      <label>Floor material{' '}
        <select value={sf.floor_material} onChange={(e) => set({ floor_material: e.target.value as FloorMaterial })}>
          {MATERIALS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </label>
    </section>
  )
}

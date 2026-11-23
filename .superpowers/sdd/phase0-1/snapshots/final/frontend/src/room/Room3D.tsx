import { Component, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { BufferAttribute, BufferGeometry, DoubleSide, FrontSide } from 'three'
import type { Room } from '../api/types'
import { buildRoomMesh, type MeshData } from './buildRoomMesh'
import { useRoomStore } from './store'

function toGeometry(m: MeshData): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(m.positions, 3))
  g.setIndex(new BufferAttribute(m.indices, 1))
  g.computeVertexNormals()
  return g
}

function Scene({ room, showCeiling }: { room: Room; showCeiling: boolean }) {
  const mesh = useMemo(() => buildRoomMesh(room), [room])
  const geo = useMemo(
    () => ({
      floor: toGeometry(mesh.floor),
      ceiling: toGeometry(mesh.ceiling),
      walls: mesh.walls.map((w) => ({ id: w.wallId, g: toGeometry(w) })),
    }),
    [mesh],
  )
  useEffect(
    () => () => [geo.floor, geo.ceiling, ...geo.walls.map((w) => w.g)].forEach((g) => g.dispose()),
    [geo],
  )
  const s = room.surfaces
  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[6, 12, 8]} intensity={0.9} />
      <mesh geometry={geo.floor}>
        <meshStandardMaterial color={s.floor_color} side={FrontSide} flatShading />
      </mesh>
      {/* Wall faces point into the room, so walls nearest the camera are culled (dollhouse view). */}
      {geo.walls.map((w) => (
        <mesh key={w.id} geometry={w.g}>
          <meshStandardMaterial color={s.wall_color} side={FrontSide} flatShading />
        </mesh>
      ))}
      {showCeiling && (
        <mesh geometry={geo.ceiling}>
          <meshStandardMaterial color={s.ceiling_color} side={DoubleSide} flatShading />
        </mesh>
      )}
      {mesh.beams.map((b, k) => (
        <mesh key={k} position={b.center} rotation={[0, b.rotationY, 0]}>
          <boxGeometry args={b.size} />
          <meshStandardMaterial color={s.ceiling_color} flatShading />
        </mesh>
      ))}
    </>
  )
}

/** Keeps the rest of the page usable if WebGL is unavailable. */
class GlBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <p className="view3d-msg">The 3D view could not start (WebGL unavailable).</p> : this.props.children
  }
}

/** Initial camera framing the room from above one corner; fixed afterwards so edits don't move it. */
function initialView(room: Room) {
  const xs = room.walls.map((w) => w.start.x / 1000)
  const ys = room.walls.map((w) => w.start.y / 1000)
  const [x0, x1] = xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, 0]
  const [y0, y1] = ys.length ? [Math.min(...ys), Math.max(...ys)] : [0, 0]
  const h = room.ceiling_height / 1000
  const span = Math.max(x1 - x0, y1 - y0, 2)
  const target: [number, number, number] = [(x0 + x1) / 2, h / 3, -(y0 + y1) / 2]
  const position: [number, number, number] = [target[0] + span * 0.8, h + span * 1.1, target[2] + span * 1.2]
  return { target, position }
}

function View3DFrame({ children }: { children?: ReactNode }) {
  return (
    <div className="view3d">
      <div className="view3d-bar"><span>3D view</span></div>
      {children}
    </div>
  )
}

export default function Room3D() {
  const room = useRoomStore((s) => s.exact ?? s.project?.room ?? null)
  const [showCeiling, setShowCeiling] = useState(false)
  const [view] = useState(() => (room ? initialView(room) : null))
  if (!room || !view) return <View3DFrame />
  if (typeof ResizeObserver === 'undefined') {
    return <View3DFrame><p className="view3d-msg">The 3D view needs a newer browser.</p></View3DFrame>
  }
  return (
    <div className="view3d">
      <div className="view3d-bar">
        <span>3D view</span>
        <label>
          <input type="checkbox" checked={showCeiling} onChange={(e) => setShowCeiling(e.target.checked)} /> Show ceiling
        </label>
      </div>
      <GlBoundary>
        <Canvas camera={{ position: view.position, fov: 45, near: 0.05, far: 500 }}>
          <Scene room={room} showCeiling={showCeiling} />
          <OrbitControls target={view.target} makeDefault />
        </Canvas>
      </GlBoundary>
    </div>
  )
}

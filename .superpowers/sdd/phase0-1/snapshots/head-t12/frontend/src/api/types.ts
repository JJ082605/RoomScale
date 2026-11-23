export type Units = 'cm' | 'in'

export interface AppSettings {
  units: Units
}

export type ProviderType =
  | 'ollama'
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'openrouter'
  | 'openai_compatible'

export const PROVIDER_TYPES: ProviderType[] = [
  'ollama',
  'openai',
  'anthropic',
  'google',
  'openrouter',
  'openai_compatible',
]

export const DEFAULT_BASE_URLS: Record<ProviderType, string | null> = {
  ollama: 'http://localhost:11434',
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com',
  google: 'https://generativelanguage.googleapis.com/v1beta/openai',
  openrouter: 'https://openrouter.ai/api/v1',
  openai_compatible: null,
}

export interface ProviderProfile {
  id: string
  name: string
  type: ProviderType
  base_url: string
  has_api_key: boolean
}

export interface ModelInfo {
  id: string
  vision: boolean | null
}

export interface TestResult {
  ok: boolean
  models: ModelInfo[]
  error: string | null
}

export interface ProfileResult {
  profile: ProviderProfile
  warning: string | null
}

// ---- Room model (mirrors backend/roombuilder/geometry/room.py; all lengths integer mm) ----

export interface Point {
  x: number
  y: number
}

export interface Wall {
  id: string
  start: Point
  thickness: number
}

export interface Door {
  id: string
  wall_id: string
  offset: number
  width: number
  height: number
  hinge: 'start' | 'end'
  swing: 'in' | 'out'
}

export interface Window {
  id: string
  wall_id: string
  offset: number
  width: number
  sill_height: number
  height: number
}

export interface CeilingSlope {
  id: string
  wall_id: string
  knee_height: number
  angle_deg: number
}

export interface Beam {
  id: string
  start: Point
  end: Point
  width: number
  drop: number
}

export type FloorMaterial = 'wood' | 'tile' | 'carpet' | 'concrete' | 'other'

export interface Surfaces {
  wall_color: string
  floor_material: FloorMaterial
  floor_color: string
  ceiling_color: string
}

export interface Diagonal {
  id: string
  a: string
  b: string
  length: number
}

export interface Room {
  walls: Wall[]
  ceiling_height: number
  doors: Door[]
  windows: Window[]
  slopes: CeilingSlope[]
  beams: Beam[]
  surfaces: Surfaces
  wall_measurements: Record<string, number>
  diagonals: Diagonal[]
  closure_wall_id: string | null
}

export interface Project {
  schema_version: 1
  id: string
  name: string
  room: Room
  created_at: string
  updated_at: string
}

export interface ProjectSummary {
  id: string
  name: string
  updated_at: string | null
  error: string | null
}

export interface RoomIssue {
  code: string
  message: string
  element_id: string | null
}

export interface WallDescriptor {
  wall_id: string
  length: number
  has_door: boolean
  has_window: boolean
  is_longest: boolean
}

export interface ValidateResult {
  room: Room
  issues: RoomIssue[]
  walls: WallDescriptor[]
}

export interface Residual {
  ref_id: string
  kind: 'wall' | 'diagonal'
  measured: number
  actual: number
  delta: number
}

export interface ReconcileResult {
  room: Room
  gap_mm: number
  residuals: Residual[]
}

export interface Zone {
  kind: string
  element_id: string
  polygon: Point[]
  max_height: number | null
}

export interface DerivedResult {
  keepout: Zone[]
  keeplow: Zone[]
}

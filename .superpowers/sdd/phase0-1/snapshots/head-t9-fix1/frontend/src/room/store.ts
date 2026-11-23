import { create } from 'zustand'
import { api, ApiError } from '../api/client'
import type {
  AppSettings, DerivedResult, Project, ReconcileResult, Residual, Room, RoomIssue,
  Units, ValidateResult, WallDescriptor, Zone,
} from '../api/types'

export type Selection = { kind: string; id: string } | null

const COMPUTE_DEBOUNCE_MS = 150
const AUTOSAVE_MS = 500

interface RoomState {
  /** project.room is the SKETCH: what is drawn/dragged plus measurements. It is what gets saved. */
  project: Project | null
  /** Latest reconcile result, for display only. Never saved, never fed back into the sketch. */
  exact: Room | null
  issues: RoomIssue[]
  wallInfo: WallDescriptor[]
  residuals: Residual[]
  gapMm: number
  keepout: Zone[]
  keeplow: Zone[]
  selected: Selection
  unit: Units
  blockedReason: string | null
  loadError: string | null
  load: (id: string) => Promise<void>
  setRoom: (room: Room) => void
  select: (sel: Selection) => void
  setUnit: (unit: Units) => void
  save: () => Promise<void>
  reset: () => void
}

const initial = {
  project: null, exact: null, issues: [], wallInfo: [], residuals: [], gapMm: 0,
  keepout: [], keeplow: [], selected: null, unit: 'cm' as Units,
  blockedReason: null, loadError: null,
}

// Module-level plumbing (timers, sequence numbers) so stale work can be discarded.
let computeSeq = 0
let loadSeq = 0
let computeTimer: ReturnType<typeof setTimeout> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined
let saving = false
let saveAgain = false

function clearTimers() {
  clearTimeout(computeTimer)
  clearTimeout(saveTimer)
}

export const useRoomStore = create<RoomState>((set, get) => {
  const canSave = () => {
    const s = get()
    return s.project !== null && s.blockedReason === null && s.loadError === null
  }
  const scheduleSave = () => {
    clearTimeout(saveTimer)
    if (!canSave()) return
    saveTimer = setTimeout(() => void get().save(), AUTOSAVE_MS)
  }

  async function compute(seq: number, sketch: Room) {
    try {
      // 1. orientation: adopt validate's normalized sketch
      const v1 = await api.post<ValidateResult>('/api/rooms/validate', { room: sketch })
      if (seq !== computeSeq) return
      const normalized = v1.room
      if (JSON.stringify(normalized) !== JSON.stringify(sketch)) {
        set((s) => (s.project ? { project: { ...s.project, room: normalized } } : {}))
      }
      // 2. reconcile the sketch (display only)
      const rec = await api.post<ReconcileResult>('/api/rooms/reconcile', { room: normalized })
      if (seq !== computeSeq) return
      // 3. issues + derived zones on the exact room
      const [v2, der] = await Promise.all([
        api.post<ValidateResult>('/api/rooms/validate', { room: rec.room }),
        api.post<DerivedResult>('/api/rooms/derived', { room: rec.room }),
      ])
      if (seq !== computeSeq) return
      set({
        exact: rec.room, gapMm: rec.gap_mm, residuals: rec.residuals,
        issues: v2.issues, wallInfo: v2.walls, keepout: der.keepout, keeplow: der.keeplow,
      })
    } catch (e) {
      console.error('room compute failed', e)
    }
  }

  return {
    ...initial,

    reset: () => {
      clearTimers()
      computeSeq++
      loadSeq++
      saving = false
      saveAgain = false
      set({ ...initial })
    },

    load: async (id) => {
      get().reset()
      const seq = loadSeq
      try {
        const [project, settings] = await Promise.all([
          api.get<Project>(`/api/projects/${id}`),
          api.get<AppSettings>('/api/settings').catch(() => null),
        ])
        if (seq !== loadSeq) return
        set({ project, ...(settings ? { unit: settings.units } : {}) })
        get().setRoom(project.room)
        clearTimeout(saveTimer) // loading alone is not an edit
      } catch (e) {
        if (seq !== loadSeq) return
        const detail = e instanceof ApiError ? e.detail : String(e)
        set({ loadError: detail, blockedReason: e instanceof ApiError && e.status === 409 ? detail : null })
      }
    },

    setRoom: (room) => {
      const s = get()
      if (!s.project) return
      set({ project: { ...s.project, room } })
      const seq = ++computeSeq
      clearTimeout(computeTimer)
      computeTimer = setTimeout(() => void compute(seq, room), COMPUTE_DEBOUNCE_MS)
      scheduleSave()
    },

    select: (selected) => set({ selected }),
    setUnit: (unit) => set({ unit }),

    save: async () => {
      clearTimeout(saveTimer)
      if (!canSave()) return
      if (saving) {
        saveAgain = true
        return
      }
      saving = true
      try {
        const p = get().project!
        const saved = await api.put<Project>(`/api/projects/${p.id}`, { room: p.room })
        // keep the local sketch; only take the server's timestamp
        set((s) => (s.project?.id === saved.id ? { project: { ...s.project, updated_at: saved.updated_at } } : {}))
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          set({ blockedReason: e.detail })
          saveAgain = false
        } else {
          console.error('save failed', e)
        }
      } finally {
        saving = false
        if (saveAgain) {
          saveAgain = false
          scheduleSave()
        }
      }
    },
  }
})

import { create } from 'zustand'
import { api, ApiError } from '../api/client'
import type {
  AppSettings, DerivedResult, Project, ReconcileResult, Residual, Room, RoomIssue,
  Units, ValidateResult, WallDescriptor, Zone,
} from '../api/types'

export type SelectionKind = 'wall' | 'corner' | 'door' | 'window' | 'slope' | 'beam' | 'diagonal'
export type Selection = { kind: SelectionKind; id: string } | null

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
  /** Set when saving failed (not a 409); cleared by the next successful save. */
  saveError: string | null
  /** Set when the last compute failed; exact/issues are then stale. Cleared on the next success. */
  computeError: string | null
  load: (id: string) => Promise<void>
  setRoom: (room: Room) => void
  select: (sel: Selection) => void
  setUnit: (unit: Units) => void
  save: () => Promise<void>
  /** Save any pending edit now; call on unmount. */
  flush: () => Promise<void>
  reset: () => void
}

const initial = {
  project: null, exact: null, issues: [], wallInfo: [], residuals: [], gapMm: 0,
  keepout: [], keeplow: [], selected: null, unit: 'cm' as Units,
  blockedReason: null, loadError: null, saveError: null, computeError: null,
}

// Module-level plumbing (timers, sequence numbers) so stale work can be discarded.
let computeSeq = 0
let loadSeq = 0
let computeTimer: ReturnType<typeof setTimeout> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined
let savePending = false
let inflight: Promise<void> | null = null
let saveAgain = false

/** Tab closing: a normal async save may never finish, so send the pending edit with a keepalive PUT. */
function flushKeepalive() {
  const s = useRoomStore.getState()
  if (!savePending || !s.project || s.blockedReason !== null || s.loadError !== null) return
  clearTimeout(saveTimer)
  savePending = false
  void fetch(`/api/projects/${s.project.id}`, {
    method: 'PUT',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room: s.project.room }),
  }).catch(() => {})
}

const errMsg = (e: unknown) => (e instanceof ApiError ? e.detail : e instanceof Error ? e.message : String(e))

function clearTimers() {
  clearTimeout(computeTimer)
  clearTimeout(saveTimer)
  savePending = false
}

export const useRoomStore = create<RoomState>((set, get) => {
  const canSave = () => {
    const s = get()
    return s.project !== null && s.blockedReason === null && s.loadError === null
  }
  const scheduleSave = () => {
    clearTimeout(saveTimer)
    savePending = false
    if (!canSave()) return
    savePending = true
    saveTimer = setTimeout(() => void get().save(), AUTOSAVE_MS)
  }

  async function compute(seq: number, sketch: Room) {
    try {
      // 1. orientation: adopt validate's normalized sketch
      const v1 = await api.post<ValidateResult>('/api/rooms/validate', { room: sketch })
      if (seq !== computeSeq) return
      const normalized = v1.room
      if (JSON.stringify(normalized) !== JSON.stringify(sketch)) {
        // wall ids may now name different physical walls: drop the selection
        set((s) => (s.project ? { project: { ...s.project, room: normalized }, selected: null } : {}))
        scheduleSave()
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
        computeError: null,
      })
    } catch (e) {
      if (seq === computeSeq) set({ computeError: errMsg(e) })
    }
  }

  return {
    ...initial,

    reset: () => {
      // don't lose an edit made just before leaving: start its PUT now (it captures the current room)
      if (savePending && canSave()) void get().save()
      clearTimers()
      computeSeq++
      loadSeq++
      saveAgain = false
      inflight = null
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
        savePending = false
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

    save: () => {
      clearTimeout(saveTimer)
      savePending = false
      if (!canSave()) return inflight ?? Promise.resolve()
      if (inflight) {
        saveAgain = true
        return inflight
      }
      const id = get().project!.id
      const mine: Promise<void> = (async () => {
        try {
          do {
            saveAgain = false
            const p = get().project
            if (!p || p.id !== id || !canSave()) break
            try {
              const saved = await api.put<Project>(`/api/projects/${id}`, { room: p.room })
              // keep the local sketch; only take the server's timestamp
              set((s) => (s.project?.id === id ? { project: { ...s.project, updated_at: saved.updated_at }, saveError: null } : {}))
            } catch (e) {
              if (e instanceof ApiError && e.status === 409) {
                set({ blockedReason: e.detail })
                saveAgain = false
              } else {
                set({ saveError: errMsg(e) })
                saveAgain = false
              }
            }
          } while (saveAgain)
        } finally {
          saveAgain = false
        }
      })()
      inflight = mine
      void mine.then(() => {
        if (inflight === mine) inflight = null
      })
      return mine
    },

    flush: async () => {
      if (savePending || saveAgain) await get().save()
      else if (inflight) await inflight
    },
  }
})

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushKeepalive)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushKeepalive()
  })
}

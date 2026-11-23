import { useEffect, useRef } from 'react'
import { create } from 'zustand'

// In-app replacement for window.confirm. Native dialogs are blocked in some
// browsers (e.g. VS Code's built-in browser), where confirm() silently returns
// false and prompt() returns null — so every guarded action would do nothing.

type Pending = { message: string; confirmLabel: string; resolve: (ok: boolean) => void }

const useConfirmStore = create<{ pending: Pending | null }>(() => ({ pending: null }))

function settle(ok: boolean) {
  const p = useConfirmStore.getState().pending
  useConfirmStore.setState({ pending: null })
  p?.resolve(ok)
}

/** Ask the user to confirm. Resolves true on confirm, false on Cancel/Escape. */
export function confirmAction(message: string, confirmLabel = 'Continue'): Promise<boolean> {
  settle(false) // a newer question replaces (and declines) any unanswered one
  return new Promise((resolve) => {
    useConfirmStore.setState({ pending: { message, confirmLabel, resolve } })
  })
}

/** Mount once near the app root. */
export function ConfirmHost() {
  const pending = useConfirmStore((s) => s.pending)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!pending) return
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        settle(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [pending])

  if (!pending) return null
  return (
    <div className="confirm-backdrop">
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-message" className="confirm-dialog">
        <p id="confirm-message">{pending.message}</p>
        <div className="confirm-actions">
          <button ref={cancelRef} onClick={() => settle(false)}>Cancel</button>
          <button className="confirm-danger" onClick={() => settle(true)}>{pending.confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}

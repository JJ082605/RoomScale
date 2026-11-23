import { useEffect, useState } from 'react'
import { formatLength, LengthParseError, parseLength } from '../units'
import type { Units } from '../../api/types'

interface Props {
  label: string
  valueMm: number
  unit: Units
  /** Called with the parsed mm when it differs from valueMm. Return an error message to reject it. */
  onCommit: (mm: number) => string | null
  /** Changes when the edited element changes, to drop in-progress text. */
  resetKey?: string
  /** Accept 0 (default: lengths must be greater than zero). */
  allowZero?: boolean
}

/** A length input that commits only when the user edited it and the parsed value differs from the stored one. */
export default function LengthField({ label, valueMm, unit, onCommit, resetKey, allowZero }: Props) {
  const [text, setText] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { setText(null); setErr(null) }, [resetKey, unit])
  const shown = formatLength(valueMm, unit)
  const commit = () => {
    if (text === null) return
    if (text === shown) return setText(null)
    try {
      const mm = parseLength(text, unit, { allowZero })
      if (mm === valueMm) { setErr(null); return setText(null) }
      const e = onCommit(mm)
      setErr(e)
      if (!e) setText(null)
    } catch (e) {
      setErr(e instanceof LengthParseError ? e.message : String(e))
    }
  }
  return (
    <div>
      <label>{label}
        <input value={text ?? shown} onChange={(e) => setText(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') commit() }} />
      </label>
      {err && <p className="form-error">{err}</p>}
    </div>
  )
}

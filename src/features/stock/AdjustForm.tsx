import { useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Notice, Tabs } from '../../components/ui'
import { formatDate, type StockRow } from '../medicines/stock'
import { REASONS, adjustStock } from './api'

type Direction = 'out' | 'in'

const OUT_REASONS = ['damage', 'expired', 'loss_theft', 'count_correction', 'other']
const IN_REASONS = ['count_correction', 'other']

export interface AdjustStart {
  direction: Direction
  qty: string
  reason: string
}

interface Props {
  row: StockRow
  start?: AdjustStart
  onDone: (message: string) => void
  onCancel: () => void
}

export function AdjustForm({ row, start, onDone, onCancel }: Props) {
  const [direction, setDirection] = useState<Direction>(start?.direction ?? 'out')
  const [qty, setQty] = useState(start?.qty ?? '')
  const [reason, setReason] = useState(start?.reason ?? 'damage')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const [problem, setProblem] = useState<{ message: string; technical?: string } | null>(null)

  const current = row.dbStock // the stock the database really holds
  const n = Number(qty)
  const validQty = qty.trim() !== '' && Number.isInteger(n) && n >= 1
  const after = validQty ? current + (direction === 'out' ? -n : n) : null
  const reasons = direction === 'out' ? OUT_REASONS : IN_REASONS

  function chooseDirection(d: Direction) {
    setDirection(d)
    if (!(d === 'out' ? OUT_REASONS : IN_REASONS).includes(reason)) setReason('count_correction')
  }

  async function save() {
    if (busy.current) return
    setProblem(null)
    if (!validQty) return setProblem({ message: 'Qty 1 કે વધુ પૂર્ણાંક લખો.' })
    if (direction === 'out' && n > current) return setProblem({ message: `હાલનો stock ${current} જ છે, એનાથી વધુ ઘટાડી શકાય નહીં.` })
    if (reason === 'other' && note.trim() === '') return setProblem({ message: '"બીજું કારણ" માં નોંધ લખો.' })

    busy.current = true
    setSaving(true)
    const res = await adjustStock(row.batchId, direction === 'out' ? -n : n, reason, note.trim())
    busy.current = false
    setSaving(false)
    if (!res.ok) return setProblem({ message: res.message, technical: res.technical })
    onDone(`${row.name} (batch ${row.batchNo}): stock હવે ${res.data}.`)
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
      <p className="text-sm">
        <span className="font-semibold">{row.name}</span> · Batch {row.batchNo} · Exp {formatDate(row.expiryDate)} · હાલનો stock{' '}
        <span className="font-bold">{current}</span>
      </p>

      <Tabs<Direction>
        label="Stock ઘટાડવો કે વધારવો"
        value={direction}
        onChange={chooseDirection}
        disabled={saving}
        items={[
          { value: 'out', label: 'ઘટાડો (−)', icon: 'arrowDown' },
          { value: 'in', label: 'વધારો (+)', icon: 'arrowUp' },
        ]}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor={`adj-q-${row.batchId}`} className="mb-1 block text-sm font-medium">કેટલા નંગ</label>
          <input id={`adj-q-${row.batchId}`} inputMode="numeric" className="field" value={qty} disabled={saving} onChange={(e) => setQty(e.target.value)} />
        </div>
        <div className="min-w-0">
          <label htmlFor={`adj-r-${row.batchId}`} className="mb-1 block text-sm font-medium">કારણ</label>
          <select id={`adj-r-${row.batchId}`} className="field" value={reason} disabled={saving} onChange={(e) => setReason(e.target.value)}>
            {reasons.map((r) => (
              <option key={r} value={r}>{REASONS[r]}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor={`adj-n-${row.batchId}`} className="mb-1 block text-sm font-medium">નોંધ{reason === 'other' ? ' *' : ' (વૈકલ્પિક)'}</label>
        <input id={`adj-n-${row.batchId}`} className="field" value={note} disabled={saving} onChange={(e) => setNote(e.target.value)} />
      </div>

      {after !== null && (
        <p className={`text-sm font-semibold ${after < 0 ? 'text-red-700 dark:text-red-300' : ''}`}>
          નવો stock: {current} → {after}
        </p>
      )}

      {problem && (
        <Notice kind="error">
          <p className="font-semibold">{problem.message}</p>
          {problem.technical && <p className="mt-1 break-words font-mono text-xs">Technical: {problem.technical}</p>}
        </Notice>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary gap-2" disabled={saving} onClick={() => void save()}>
          <Icon name="check" />
          {saving ? 'સેવ થઈ રહ્યું છે…' : 'સેવ કરો'}
        </button>
        <button type="button" className="btn-ghost gap-2" disabled={saving} onClick={onCancel}>
          <Icon name="close" />
          રદ કરો
        </button>
      </div>
    </div>
  )
}

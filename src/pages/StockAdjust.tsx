import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useBranch } from '../branch/BranchContext'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { EmptyState, LoadingBlock, Notice, SearchField, Tabs, type TabItem } from '../components/ui'
import { StatusBadges } from '../features/medicines/StatusBadge'
import { formatDate, type StockRow } from '../features/medicines/stock'
import { useStockRows } from '../features/medicines/useStockRows'
import { AdjustForm, type AdjustStart } from '../features/stock/AdjustForm'
import { REASONS, fetchAdjustments, type AdjustmentRow } from '../features/stock/api'

const CAN_ADJUST = ['owner', 'branch_manager', 'store_keeper']
const MAX_SHOWN = 50

type View = 'batches' | 'history'
type Filter = 'all' | 'expired' | 'expiring'

function when(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
}

function History({ branchId, refreshKey }: { branchId: string; refreshKey: number }) {
  const [rows, setRows] = useState<AdjustmentRow[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [technical, setTechnical] = useState('')
  const [key, setKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState('loading')
    void fetchAdjustments(branchId).then((res) => {
      if (cancelled) return
      if (!res.ok) {
        setTechnical(res.technical)
        setState('error')
        return
      }
      setRows(res.data)
      setState('ready')
    })
    return () => {
      cancelled = true
    }
  }, [branchId, key, refreshKey])

  if (state === 'loading') return <LoadingBlock />
  if (state === 'error') {
    return (
      <Notice kind="error">
        <p className="font-semibold">ઇતિહાસ લોડ થયો નથી.</p>
        <p className="mt-1 break-words font-mono text-xs">Technical: {technical}</p>
        <button type="button" className="btn-primary mt-3 gap-2" onClick={() => setKey((k) => k + 1)}>
          <Icon name="refresh" />
          ફરી પ્રયાસ
        </button>
      </Notice>
    )
  }
  if (rows.length === 0) return <EmptyState icon="layers" title="હજી કોઈ stock સુધારો નથી" />

  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.id} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${r.change < 0 ? 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300' : 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300'}`} aria-hidden="true">
            <Icon name={r.change < 0 ? 'arrowDown' : 'arrowUp'} className="size-4" />
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="break-words font-semibold">{r.medicine || 'દવા'}</p>
            <p className="text-slate-600 dark:text-slate-400">
              Batch {r.batchNo || '—'} · {REASONS[r.reason] ?? r.reason} · {when(r.date)}
            </p>
            {r.note && <p className="break-words text-slate-600 dark:text-slate-400">{r.note}</p>}
          </div>
          <p className={`shrink-0 text-lg font-bold ${r.change < 0 ? 'text-orange-700 dark:text-orange-300' : 'text-green-700 dark:text-green-400'}`}>
            {r.change > 0 ? `+${r.change}` : r.change}
          </p>
        </li>
      ))}
    </ul>
  )
}

function StockInner({ branchId, branchName }: { branchId: string; branchName: string }) {
  const { rows, state, reload } = useStockRows(branchId)
  const [view, setView] = useState<View>('batches')
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<{ id: string; start?: AdjustStart } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [historyKey, setHistoryKey] = useState(0)

  const batches = useMemo(() => rows.filter((r) => r.hasBatch), [rows])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return batches.filter((r) => {
      if (filter === 'expired' && !r.statuses.includes('expired')) return false
      if (filter === 'expiring' && !r.statuses.includes('expiring')) return false
      return !q || r.name.toLowerCase().includes(q) || r.batchNo.toLowerCase().includes(q)
    })
  }, [batches, filter, query])

  const expiredCount = batches.filter((r) => r.statuses.includes('expired')).length
  const shown = visible.slice(0, MAX_SHOWN)

  const filterTabs: TabItem<Filter>[] = [
    { value: 'all', label: 'બધા', icon: 'layers' },
    { value: 'expired', label: 'Expired', icon: 'alert', badge: expiredCount },
    { value: 'expiring', label: '90 દિવસમાં', icon: 'clock' },
  ]
  const viewTabs: TabItem<View>[] = [
    { value: 'batches', label: 'Batch સુધારો', icon: 'edit' },
    { value: 'history', label: 'ઇતિહાસ', icon: 'clipboard' },
  ]

  function done(message: string) {
    setNotice(message)
    setOpen(null)
    setHistoryKey((k) => k + 1)
    reload()
  }

  function card(r: StockRow) {
    const isOpen = open?.id === r.batchId
    return (
      <li key={r.batchId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong dark:bg-brand/25 dark:text-brand-bright">
            <Icon name="pill" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold leading-tight">{r.name}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Batch {r.batchNo} · Exp {formatDate(r.expiryDate)} ({r.daysLeft < 0 ? 'સમાપ્ત' : `${r.daysLeft} દિવસ`})
            </p>
            <div className="mt-1"><StatusBadges statuses={r.statuses} /></div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm text-slate-600 dark:text-slate-400">Stock</p>
            <p className="text-2xl font-bold">{r.dbStock}</p>
            {r.stock !== r.dbStock && (
              <p className="flex items-center justify-end gap-1 text-xs text-amber-700 dark:text-amber-400" title="ગણતરી અને database નો stock અલગ છે">
                <Icon name="alert" className="size-3.5" />
                ગણતરી {r.stock}
              </p>
            )}
          </div>
        </div>

        {!isOpen && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-ghost gap-2" onClick={() => { setNotice(null); setOpen({ id: r.batchId }) }}>
              <Icon name="edit" />
              સુધારો
            </button>
            {r.statuses.includes('expired') && r.dbStock > 0 && (
              <button type="button" className="btn-ghost gap-2 text-red-800 dark:text-red-300"
                onClick={() => { setNotice(null); setOpen({ id: r.batchId, start: { direction: 'out', qty: String(r.dbStock), reason: 'expired' } }) }}>
                <Icon name="trash" />
                Expired કાઢો ({r.dbStock})
              </button>
            )}
          </div>
        )}
        {isOpen && <AdjustForm row={r} start={open?.start} onDone={done} onCancel={() => setOpen(null)} />}
      </li>
    )
  }

  return (
    <div>
      <PageHeader icon="layers" title="Stock સુધારો" subtitle={branchName} />

      <Tabs<View> className="sm:max-w-md" label="વિભાગ" value={view} onChange={setView} items={viewTabs} />

      {notice && <Notice kind="success" className="mt-4" onClose={() => setNotice(null)}>{notice}</Notice>}

      {view === 'history' && (
        <div className="mt-4">
          <History branchId={branchId} refreshKey={historyKey} />
        </div>
      )}

      {view === 'batches' && (
        <div className="mt-4">
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
            તૂટેલી, Expired કે ખોવાયેલી દવા stock માંથી કાઢવા, અથવા ગણતરી ખોટી હોય તો સુધારવા. દરેક સુધારો ઇતિહાસમાં નોંધાય છે અને બદલાતો નથી.
          </p>
          <div className="grid gap-3 sm:max-w-2xl sm:grid-cols-2">
            <SearchField id="stk-q" label="દવા અથવા batch શોધો" placeholder="દવા અથવા batch શોધો" value={query} onChange={setQuery} />
            <Tabs<Filter> label="ફિલ્ટર" value={filter} onChange={setFilter} items={filterTabs} />
          </div>

          <div className="mt-4">
            {state === 'loading' && <LoadingBlock />}
            {state === 'error' && (
              <Notice kind="error">
                <p className="font-semibold">Stock લોડ થયો નથી.</p>
                <button type="button" className="btn-primary mt-3 gap-2" onClick={reload}>
                  <Icon name="refresh" />
                  ફરી પ્રયાસ
                </button>
              </Notice>
            )}
            {state === 'ready' && batches.length === 0 && <EmptyState icon="box" title="આ શાખામાં હજી કોઈ batch નથી" text="Purchases માંથી stock ઉમેરો." />}
            {state === 'ready' && batches.length > 0 && visible.length === 0 && <EmptyState icon="search" title="આ પસંદગીમાં કંઈ મળ્યું નથી" />}
            {state === 'ready' && shown.length > 0 && (
              <>
                <ul className="space-y-3">{shown.map(card)}</ul>
                {visible.length > MAX_SHOWN && (
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">પહેલા {MAX_SHOWN} દેખાય છે, કુલ {visible.length}. શોધીને સાંકડું કરો.</p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function StockAdjust() {
  const { selected } = useBranch()
  const { profile } = useAuth()
  if (!selected) return null
  if (!profile || !CAN_ADJUST.includes(profile.role)) {
    return (
      <div>
        <PageHeader icon="layers" title="Stock સુધારો" />
        <p className="text-slate-600 dark:text-slate-400">તમારી role થી stock સુધારી શકાતો નથી.</p>
      </div>
    )
  }
  return <StockInner key={selected.id} branchId={selected.id} branchName={selected.name} />
}

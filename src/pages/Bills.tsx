import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useBranch } from '../branch/BranchContext'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { EmptyState, LoadingBlock, Notice, SearchField, Tabs, type TabItem } from '../components/ui'
import { money } from '../features/billing/cart'
import { fetchBills, methodLabel, type BillRow } from '../features/bills/api'
import { BillDetail } from '../features/bills/BillDetail'
import { todayISO } from '../features/purchases/form'

const CAN_VIEW = ['owner', 'branch_manager', 'billing_staff', 'accountant']
const CAN_CANCEL = ['owner', 'branch_manager']

type Status = 'all' | 'active' | 'cancelled'
type Load = 'loading' | 'ready' | 'error'

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function presets(): { label: string; from: string; to: string }[] {
  const n = new Date()
  return [
    { label: 'આજે', from: iso(n), to: iso(n) },
    { label: '7 દિવસ', from: iso(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6)), to: iso(n) },
    { label: 'આ મહિનો', from: iso(new Date(n.getFullYear(), n.getMonth(), 1)), to: iso(n) },
  ]
}

function when(isoTime: string): string {
  const d = new Date(isoTime)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
}

function payText(b: BillRow): string {
  const labels = [...new Set(b.payments.map((p) => methodLabel(p.method)))]
  return labels.join(' + ') || '—'
}

function BillsInner({ branchId, branchName, canCancel }: { branchId: string; branchName: string; canCancel: boolean }) {
  const quick = useMemo(() => presets(), [])
  const [from, setFrom] = useState(quick[1].from)
  const [to, setTo] = useState(quick[1].to)
  const [status, setStatus] = useState<Status>('all')
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<BillRow[]>([])
  const [state, setState] = useState<Load>('loading')
  const [problem, setProblem] = useState<{ message: string; technical: string } | null>(null)
  const [key, setKey] = useState(0)
  const [params, setParams] = useSearchParams()
  const [openId, setOpenId] = useState<string | null>(params.get('open')) // ?open=<bill id> opens that bill

  const rangeError = from === '' || to === '' ? 'બંને તારીખ પસંદ કરો.' : from > to ? '"થી" તારીખ "સુધી" પછી ન હોઈ શકે.' : null

  useEffect(() => {
    if (rangeError) return
    let cancelled = false
    setState('loading')
    setProblem(null)
    void fetchBills(branchId, from, to).then((res) => {
      if (cancelled) return
      if (!res.ok) {
        setProblem({ message: res.message, technical: res.technical })
        setState('error')
        return
      }
      setRows(res.data)
      setState('ready')
    })
    return () => {
      cancelled = true
    }
  }, [branchId, from, to, rangeError, key])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (status === 'active' && r.cancelled) return false
      if (status === 'cancelled' && !r.cancelled) return false
      return !q || r.billNo.toLowerCase().includes(q) || r.customer.toLowerCase().includes(q)
    })
  }, [rows, status, query])

  const activeTotal = Math.round(visible.filter((r) => !r.cancelled).reduce((s, r) => s + r.total * 100, 0)) / 100
  const cancelledCount = visible.filter((r) => r.cancelled).length

  if (openId) {
    return (
      <BillDetail
        key={openId}
        branchId={branchId}
        billId={openId}
        canCancel={canCancel}
        onBack={() => {
          setOpenId(null)
          setParams({}, { replace: true })
        }}
        onChanged={() => setKey((k) => k + 1)}
      />
    )
  }

  const statusTabs: TabItem<Status>[] = [
    { value: 'all', label: 'બધા', icon: 'list' },
    { value: 'active', label: 'ચાલુ', icon: 'check' },
    { value: 'cancelled', label: 'રદ', icon: 'ban' },
  ]

  return (
    <div>
      <PageHeader icon="list" title="Bills" subtitle={branchName} />

      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="min-w-0">
          <label htmlFor="b-from" className="mb-1 block text-sm font-medium">થી</label>
          <input id="b-from" type="date" max={todayISO()} className="field" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="min-w-0">
          <label htmlFor="b-to" className="mb-1 block text-sm font-medium">સુધી</label>
          <input id="b-to" type="date" max={todayISO()} className="field" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="ઝડપી તારીખ">
        {quick.map((p) => (
          <button key={p.label} type="button" className="btn-ghost gap-2" onClick={() => { setFrom(p.from); setTo(p.to) }}>
            <Icon name="calendar" />
            {p.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:max-w-2xl sm:grid-cols-2">
        <SearchField id="b-q" label="Bill નંબર કે customer શોધો" placeholder="Bill નંબર કે customer" value={query} onChange={setQuery} />
        <Tabs<Status> label="Bill સ્થિતિ" value={status} onChange={setStatus} items={statusTabs} />
      </div>

      <div className="mt-4">
        {rangeError && <Notice kind="error">{rangeError}</Notice>}
        {!rangeError && state === 'loading' && <LoadingBlock />}
        {!rangeError && state === 'error' && problem && (
          <Notice kind="error">
            <p className="font-semibold">{problem.message}</p>
            <p className="mt-1 break-words font-mono text-xs">Technical: {problem.technical}</p>
            <button type="button" className="btn-primary mt-3 gap-2" onClick={() => setKey((k) => k + 1)}>
              <Icon name="refresh" />
              ફરી પ્રયાસ
            </button>
          </Notice>
        )}

        {!rangeError && state === 'ready' && rows.length === 0 && <EmptyState icon="receipt" title="આ તારીખોમાં કોઈ bill નથી" />}
        {!rangeError && state === 'ready' && rows.length > 0 && visible.length === 0 && <EmptyState icon="search" title="આ પસંદગીમાં કોઈ bill નથી" />}

        {!rangeError && state === 'ready' && visible.length > 0 && (
          <>
            <p className="mb-2 text-sm text-slate-600 dark:text-slate-400">
              {visible.length} bills · ચાલુ bills નું કુલ <span className="font-bold text-slate-900 dark:text-slate-100">{money.format(activeTotal)}</span>
              {cancelledCount > 0 && ` · ${cancelledCount} રદ`}
              {rows.length >= 500 && ' · પહેલા 500 દેખાય છે, તારીખ સાંકડી કરો'}
            </p>

            <ul className="space-y-3 md:hidden">
              {visible.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setOpenId(r.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:bg-slate-900 ${r.cancelled ? 'border-red-300 dark:border-red-900' : 'border-slate-200 hover:border-brand dark:border-slate-800'}`}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong dark:bg-brand/25 dark:text-brand-bright">
                      <Icon name={r.cancelled ? 'ban' : 'receipt'} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-all font-semibold leading-tight">{r.billNo}</span>
                      <span className="block text-sm text-slate-600 dark:text-slate-400">{when(r.date)} · {r.customer || 'Walk-in'}</span>
                      <span className="block text-xs text-slate-600 dark:text-slate-400">{payText(r)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={`block font-bold ${r.cancelled ? 'text-slate-500 line-through dark:text-slate-400' : ''}`}>{money.format(r.total)}</span>
                      {r.cancelled && <span className="rounded-md bg-red-100 px-1.5 text-xs font-bold text-red-900 dark:bg-red-950 dark:text-red-200">રદ</span>}
                    </span>
                    <Icon name="chevronRight" className="size-5 shrink-0 text-slate-500 dark:text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th scope="col" className="px-3 py-3">Bill</th>
                    <th scope="col" className="px-3 py-3">તારીખ</th>
                    <th scope="col" className="px-3 py-3">Customer</th>
                    <th scope="col" className="px-3 py-3">Payment</th>
                    <th scope="col" className="px-3 py-3 text-right">કુલ</th>
                    <th scope="col" className="px-3 py-3"><span className="sr-only">જુઓ</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 align-middle dark:divide-slate-800">
                  {visible.map((r) => (
                    <tr key={r.id} className={r.cancelled ? 'bg-red-50/60 dark:bg-red-950/30' : ''}>
                      <td className="break-all px-3 py-3 font-semibold">
                        {r.billNo}
                        {r.cancelled && <span className="ml-2 rounded-md bg-red-100 px-1.5 text-xs font-bold text-red-900 dark:bg-red-950 dark:text-red-200">રદ</span>}
                      </td>
                      <td className="px-3 py-3">{when(r.date)}</td>
                      <td className="px-3 py-3">{r.customer || 'Walk-in'}</td>
                      <td className="px-3 py-3">{payText(r)}</td>
                      <td className={`px-3 py-3 text-right font-bold ${r.cancelled ? 'text-slate-500 line-through dark:text-slate-400' : ''}`}>{money.format(r.total)}</td>
                      <td className="px-3 py-1">
                        <button type="button" className="btn-ghost gap-2" onClick={() => setOpenId(r.id)}>
                          <Icon name="chevronRight" />
                          જુઓ
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function Bills() {
  const { selected } = useBranch()
  const { profile } = useAuth()
  if (!selected) return null
  if (!profile || !CAN_VIEW.includes(profile.role)) {
    return (
      <div>
        <PageHeader icon="list" title="Bills" />
        <p className="text-slate-600 dark:text-slate-400">તમારી role થી Bills જોઈ શકાતા નથી.</p>
      </div>
    )
  }
  return <BillsInner key={selected.id} branchId={selected.id} branchName={selected.name} canCancel={CAN_CANCEL.includes(profile.role)} />
}

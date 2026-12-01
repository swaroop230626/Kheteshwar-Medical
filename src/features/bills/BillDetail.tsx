import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { LoadingBlock, Notice, Tabs } from '../../components/ui'
import { WhatsAppShare } from '../billing/WhatsAppShare'
import { PrintBill, useShop, type Paper } from '../billing/PrintBill'
import { money } from '../billing/cart'
import { formatDate } from '../medicines/stock'
import { cancelBill, fetchBillDetail, type BillDetailData } from './api'

interface Props {
  branchId: string
  billId: string
  canCancel: boolean
  onBack: () => void
  onChanged: () => void // the bill list must be refreshed
}

function when(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

export function BillDetail({ branchId, billId, canCancel, onBack, onChanged }: Props) {
  const shop = useShop(branchId)
  const [data, setData] = useState<BillDetailData | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [problem, setProblem] = useState<{ message: string; technical: string } | null>(null)
  const [key, setKey] = useState(0)
  const [paper, setPaper] = useState<Paper>('thermal')
  const [confirming, setConfirming] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [cancelError, setCancelError] = useState<{ message: string; technical: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    setState('loading')
    void fetchBillDetail(branchId, billId).then((res) => {
      if (cancelled) return
      if (!res.ok) {
        setProblem({ message: res.message, technical: res.technical })
        setState('error')
        return
      }
      setData(res.data)
      setState('ready')
    })
    return () => {
      cancelled = true
    }
  }, [branchId, billId, key])

  async function doCancel() {
    if (busyRef.current) return
    setCancelError(null)
    if (reason.trim().length < 3) return setCancelError({ message: 'રદ કરવાનું કારણ લખો (ઓછામાં ઓછા 3 અક્ષર).', technical: '' })
    busyRef.current = true
    setBusy(true)
    const res = await cancelBill(billId, reason.trim())
    busyRef.current = false
    setBusy(false)
    if (!res.ok) return setCancelError({ message: res.message, technical: res.technical })
    setConfirming(false)
    setReason('')
    setKey((k) => k + 1)
    onChanged()
  }

  const back = (
    <button type="button" className="btn-ghost gap-2 print:hidden" onClick={onBack}>
      <Icon name="arrowLeft" />
      બધા Bills
    </button>
  )

  if (state === 'loading') return <div>{back}<LoadingBlock /></div>
  if (state === 'error' || !data) {
    return (
      <div className="space-y-4">
        {back}
        <Notice kind="error">
          <p className="font-semibold">{problem?.message ?? 'Bill લોડ થયું નથી.'}</p>
          {problem && <p className="mt-1 break-words font-mono text-xs">Technical: {problem.technical}</p>}
          <button type="button" className="btn-primary mt-3 gap-2" onClick={() => setKey((k) => k + 1)}>
            <Icon name="refresh" />
            ફરી પ્રયાસ
          </button>
        </Notice>
      </div>
    )
  }

  const bill = data.summary

  return (
    <>
      <style>{`@media print { @page { size: ${paper === 'a4' ? 'A4' : '80mm auto'}; margin: 4mm; } }`}</style>

      <div className="mx-auto max-w-2xl space-y-4 print:hidden">
        {back}

        {data.cancelled && (
          <Notice kind="error">
            <p className="font-semibold">આ bill રદ થયેલું છે.</p>
            {data.cancelReason && <p>કારણ: {data.cancelReason}</p>}
            <p>Stock પાછો ઉમેરાઈ ગયો છે અને ઉધાર હોય તો ઘટાડાઈ ગયું છે.</p>
          </Notice>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-all text-xl font-bold">{bill.billNo}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">{when(bill.date)}</p>
              <p className="mt-1 text-sm">Customer: <span className="font-medium">{bill.customer}</span></p>
            </div>
            <p className="shrink-0 text-2xl font-bold">{money.format(bill.total)}</p>
          </div>

          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {bill.items.map((i, n) => (
              <li key={`${i.name}-${i.batchNo}-${n}`} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{i.name}</p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Batch {i.batchNo || '—'}{i.expiryDate && ` · Exp ${formatDate(i.expiryDate)}`} · {i.qty} × {money.format(i.mrp)} · GST {i.gstRate}%
                  </p>
                </div>
                <p className="shrink-0 font-semibold">{money.format(i.total)}</p>
              </li>
            ))}
          </ul>

          <dl className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{money.format(bill.taxable)}</dd></div>
            <div className="flex justify-between"><dt>CGST</dt><dd>{money.format(bill.cgst)}</dd></div>
            <div className="flex justify-between"><dt>SGST</dt><dd>{money.format(bill.sgst)}</dd></div>
            <div className="flex justify-between text-lg font-bold"><dt>કુલ</dt><dd>{money.format(bill.total)}</dd></div>
          </dl>
          <ul className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
            {bill.payments.map((p, n) => (
              <li key={`${p.label}-${n}`} className="flex justify-between"><span>{p.label}</span><span>{money.format(p.amount)}</span></li>
            ))}
          </ul>
        </section>

        {!data.cancelled && (
          <>
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-label="Print">
              <Tabs<Paper>
                label="Paper size"
                value={paper}
                onChange={setPaper}
                items={[
                  { value: 'thermal', label: 'Receipt (80mm)', icon: 'receipt' },
                  { value: 'a4', label: 'A4', icon: 'clipboard' },
                ]}
              />
              <button type="button" className="btn-primary gap-2" onClick={() => window.print()}>
                <Icon name="printer" />
                Print bill
              </button>
            </section>

            <WhatsAppShare bill={bill} shopName={shop?.name || 'Kheteshwar Medical'} shopPhone={shop?.phone ?? ''} />

            {canCancel && (
              <section className="space-y-3 rounded-2xl border border-red-300 bg-white p-4 shadow-sm dark:border-red-900 dark:bg-slate-900" aria-label="Bill રદ કરો">
                <h2 className="flex items-center gap-2 font-semibold text-red-800 dark:text-red-300">
                  <Icon name="ban" className="size-5" />
                  Bill રદ કરો
                </h2>
                {!confirming ? (
                  <button type="button" className="btn-ghost gap-2 text-red-800 dark:text-red-300" onClick={() => { setConfirming(true); setCancelError(null) }}>
                    <Icon name="ban" />
                    આ bill રદ કરવું છે
                  </button>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-700 dark:text-slate-300">
                      રદ કરવાથી દવાઓનો stock પાછો ઉમેરાશે, અને ઉધાર હોય તો customer નું બાકી ઘટશે. આ પાછું કરી શકાશે નહીં.
                    </p>
                    <div>
                      <label htmlFor="cancel-reason" className="mb-1 block text-sm font-medium">રદ કરવાનું કારણ *</label>
                      <input id="cancel-reason" className="field" value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} />
                    </div>
                    {cancelError && (
                      <Notice kind="error">
                        <p className="font-semibold">{cancelError.message}</p>
                        {cancelError.technical && <p className="mt-1 break-words font-mono text-xs">Technical: {cancelError.technical}</p>}
                      </Notice>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={busy} onClick={() => void doCancel()}>
                        <Icon name="ban" />
                        {busy ? 'રદ થઈ રહ્યું છે…' : 'હા, રદ કરો'}
                      </button>
                      <button type="button" className="btn-ghost gap-2" disabled={busy} onClick={() => setConfirming(false)}>
                        <Icon name="close" />
                        ના
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {!data.cancelled && <PrintBill bill={bill} branchId={branchId} paper={paper} />}
    </>
  )
}

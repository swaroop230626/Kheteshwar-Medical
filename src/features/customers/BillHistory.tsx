import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { EmptyState, LoadingBlock } from '../../components/ui'
import { fetchCustomerBills, type CustomerBill } from './api'
import { money } from './BalanceBadge'

function when(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { dateStyle: 'medium' })
}

// This customer's latest bills (each opens in the Bills page when the role may see it)
export function BillHistory({ customerId, canView }: { customerId: string; canView: boolean }) {
  const [bills, setBills] = useState<CustomerBill[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [key, setKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState('loading')
    fetchCustomerBills(customerId)
      .then((b) => {
        if (cancelled) return
        setBills(b)
        setState('ready')
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [customerId, key])

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h3 className="flex items-center gap-2 font-semibold">
        <Icon name="receipt" className="size-5 text-brand dark:text-brand-bright" />
        Bills (છેલ્લા 20)
      </h3>
      {state === 'loading' && <LoadingBlock />}
      {state === 'error' && (
        <p role="alert" className="mt-3 text-sm text-red-800 dark:text-red-300">
          Bills લોડ થયા નથી.{' '}
          <button type="button" className="underline" onClick={() => setKey((k) => k + 1)}>ફરી પ્રયાસ</button>
        </p>
      )}
      {state === 'ready' && bills.length === 0 && (
        <div className="mt-3"><EmptyState icon="receipt" title="આ customer ના નામે હજી કોઈ bill નથી" /></div>
      )}
      {state === 'ready' && bills.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
          {bills.map((b) => {
            const body = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block break-all font-medium">{b.billNo}</span>
                  <span className="block text-sm text-slate-600 dark:text-slate-400">
                    {when(b.date)}
                    {b.credit > 0 && ` · ઉધાર ${money.format(b.credit)}`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={`block font-semibold ${b.cancelled ? 'text-slate-500 line-through dark:text-slate-400' : ''}`}>{money.format(b.total)}</span>
                  {b.cancelled && <span className="text-xs font-bold text-red-800 dark:text-red-300">રદ</span>}
                </span>
                {canView && <Icon name="chevronRight" className="size-5 shrink-0 text-slate-500 dark:text-slate-400" />}
              </>
            )
            return (
              <li key={b.id}>
                {canView ? (
                  <Link to={`/bills?open=${b.id}`} className="flex min-h-12 items-center gap-3 py-2 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand dark:hover:bg-slate-800">
                    {body}
                  </Link>
                ) : (
                  <div className="flex min-h-12 items-center gap-3 py-2">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

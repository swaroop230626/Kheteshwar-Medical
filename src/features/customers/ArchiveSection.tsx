import { useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Notice } from '../../components/ui'
import { archiveCustomer, type Customer } from './api'
import { money } from './BalanceBadge'

// "Remove customer": hides the customer, keeps every bill and the ledger
export function ArchiveSection({ customer, onArchived }: { customer: Customer; onArchived: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [problem, setProblem] = useState<{ message: string; technical: string } | null>(null)
  const owes = customer.balance !== 0

  async function run() {
    if (busyRef.current) return
    setProblem(null)
    busyRef.current = true
    setBusy(true)
    const res = await archiveCustomer(customer.id)
    busyRef.current = false
    setBusy(false)
    if (!res.ok) return setProblem({ message: res.message, technical: res.technical })
    onArchived()
  }

  return (
    <section className="space-y-3 rounded-xl border border-red-300 bg-white p-4 dark:border-red-900 dark:bg-slate-900" aria-label="Customer કાઢો">
      <h3 className="flex items-center gap-2 font-semibold text-red-800 dark:text-red-300">
        <Icon name="trash" className="size-5" />
        Customer કાઢો
      </h3>
      {owes ? (
        <p className="text-sm text-slate-700 dark:text-slate-300">
          આ customer નું {money.format(customer.balance)} બાકી છે, એટલે કાઢી શકાય નહીં. પહેલાં payment નોંધી હિસાબ પૂરો કરો.
        </p>
      ) : !confirming ? (
        <>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            ભૂલથી બનેલા કે હવે ન જોઈતા customer ને યાદીમાંથી હટાવી શકાય. જૂના bill અને હિસાબ સચવાયેલા રહે છે.
          </p>
          <button type="button" className="btn-ghost gap-2 text-red-800 dark:text-red-300" onClick={() => { setConfirming(true); setProblem(null) }}>
            <Icon name="trash" />
            આ customer કાઢવો છે
          </button>
        </>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            <span className="font-semibold">{customer.name}</span> યાદીમાંથી હટી જશે અને Billing માં દેખાશે નહીં. ખાતરી?
          </p>
          {problem && (
            <Notice kind="error">
              <p className="font-semibold">{problem.message}</p>
              <p className="mt-1 break-words font-mono text-xs">Technical: {problem.technical}</p>
            </Notice>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={busy} onClick={() => void run()}>
              <Icon name="trash" />
              {busy ? 'કાઢી રહ્યા છીએ…' : 'હા, કાઢો'}
            </button>
            <button type="button" className="btn-ghost gap-2" disabled={busy} onClick={() => setConfirming(false)}>
              <Icon name="close" />
              ના
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

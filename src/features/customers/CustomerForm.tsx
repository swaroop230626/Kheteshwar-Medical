import { useRef, useState, type FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import { Notice } from '../../components/ui'
import { addCustomer, updateCustomer, type Customer } from './api'

interface Props {
  branchId: string
  customer?: Customer // set = edit this customer
  canEditLimit?: boolean // only owner / branch manager may change the credit limit
  onCancel: () => void
  onSaved: () => void
}

export function CustomerForm({ branchId, customer, canEditLimit = true, onCancel, onSaved }: Props) {
  const editing = customer !== undefined
  const [name, setName] = useState(customer?.name ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [address, setAddress] = useState(customer?.address ?? '')
  const [limit, setLimit] = useState(customer ? String(customer.creditLimit) : '0')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const [problem, setProblem] = useState<{ message: string; technical?: string } | null>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy.current) return
    setProblem(null)

    const cleanPhone = phone.trim()
    const lim = limit.trim() === '' ? 0 : Number(limit)
    if (name.trim() === '') return setProblem({ message: 'નામ લખવું જરૂરી છે.' })
    if (cleanPhone !== '' && !/^[0-9+\-\s]{7,15}$/.test(cleanPhone)) return setProblem({ message: 'Phone નંબર ખોટો છે.' })
    if (!Number.isFinite(lim) || lim < 0) return setProblem({ message: 'Credit limit 0 કે વધુ હોવી જોઈએ.' })

    busy.current = true
    setSaving(true)
    const fields = { name: name.trim(), phone: cleanPhone, address: address.trim(), creditLimit: lim }
    const res = customer ? await updateCustomer(customer.id, fields) : await addCustomer({ branchId, ...fields })
    busy.current = false
    setSaving(false)
    if (!res.ok) return setProblem({ message: res.message, technical: res.technical })
    onSaved()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Icon name={editing ? 'edit' : 'plus'} className="size-5 text-brand dark:text-brand-bright" />
          {editing ? 'Customer સુધારો' : 'નવો customer'}
        </h2>
        <button type="button" className="btn-ghost gap-2" onClick={onCancel} disabled={saving}>
          <Icon name="close" />
          રદ કરો
        </button>
      </div>

      <div>
        <label htmlFor="c-name" className="mb-1 block text-sm font-medium">નામ *</label>
        <input id="c-name" className="field" value={name} onChange={(e) => setName(e.target.value)} disabled={saving} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="c-phone" className="mb-1 block text-sm font-medium">Phone</label>
          <input id="c-phone" inputMode="tel" className="field" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={saving} />
        </div>
        <div className="min-w-0">
          <label htmlFor="c-limit" className="mb-1 block text-sm font-medium">Credit limit (₹)</label>
          <input id="c-limit" inputMode="decimal" className="field" value={limit} onChange={(e) => setLimit(e.target.value)} disabled={saving || !canEditLimit} />
        </div>
      </div>
      <div>
        <label htmlFor="c-addr" className="mb-1 block text-sm font-medium">સરનામું</label>
        <input id="c-addr" className="field" value={address} onChange={(e) => setAddress(e.target.value)} disabled={saving} />
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-400">
        {editing
          ? 'બાકી રકમ અહીંથી બદલાતી નથી, તે bill, payment અને return થી જ બદલાય છે. જૂના bill માં જૂનું નામ જ રહેશે.'
          : 'Credit limit 0 હોય તો આ customer ને ઉધાર વેચાણ થઈ શકે નહીં.'}
        {!canEditLimit && ' Credit limit ફક્ત owner અને branch manager બદલી શકે.'}
      </p>

      {problem && (
        <Notice kind="error">
          <p className="font-semibold">{problem.message}</p>
          {problem.technical && <p className="mt-1 break-words font-mono text-xs">Technical: {problem.technical}</p>}
        </Notice>
      )}

      <button type="submit" className="btn-primary w-full gap-2 sm:w-auto" disabled={saving}>
        <Icon name="check" />
        {saving ? 'સેવ થઈ રહ્યું છે…' : editing ? 'ફેરફાર સેવ કરો' : 'Customer સેવ કરો'}
      </button>
    </form>
  )
}

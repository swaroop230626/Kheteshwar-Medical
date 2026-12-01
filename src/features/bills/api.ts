import { supabase } from '../../lib/supabase'
import { isRecord, toNum } from '../../lib/parse'
import type { BillSummary } from '../billing/BillResult'
import { PAY_METHODS } from '../billing/cart'

export interface BillRow {
  id: string
  billNo: string
  date: string // ISO time
  customer: string
  total: number
  cancelled: boolean
  cancelReason: string
  payments: { method: string; amount: number }[]
}

export interface BillDetailData {
  summary: BillSummary
  cancelled: boolean
  cancelReason: string
}

export type Result<T> = { ok: true; data: T } | { ok: false; message: string; technical: string }

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

function fail<T>(message: string, technical: string): Result<T> {
  return { ok: false, message, technical }
}

const METHOD_LABEL = new Map(PAY_METHODS.map((m) => [m.value as string, m.label]))
export const methodLabel = (m: string): string => METHOD_LABEL.get(m) ?? m

// from / to are India dates (YYYY-MM-DD). Cancelled bills are included (marked).
export async function fetchBills(branchId: string, from: string, to: string): Promise<Result<BillRow[]>> {
  try {
    const { data, error } = await supabase
      .from('bills')
      .select('id, bill_no, bill_date, customer_name, total_amount, deleted_at, cancel_reason, bill_payments(method, amount)')
      .eq('branch_id', branchId)
      .gte('bill_date', `${from}T00:00:00+05:30`)
      .lte('bill_date', `${to}T23:59:59.999+05:30`)
      .order('bill_date', { ascending: false })
      .limit(500)
    if (error) {
      const missing = error.message.includes('cancel_reason')
      return fail(
        missing ? 'Bills ની સુવિધા અધૂરી છે. supabase/bills_and_stock.sql ચલાવો.' : 'Bills લોડ થઈ શક્યા નથી. ઇન્ટરનેટ તપાસી ફરી પ્રયાસ કરો.',
        `${error.code ?? ''} ${error.message}`.trim(),
      )
    }
    const out: BillRow[] = []
    for (const r of (data ?? []) as unknown[]) {
      if (!isRecord(r) || typeof r.id !== 'string' || typeof r.bill_no !== 'string') continue
      const pays = (Array.isArray(r.bill_payments) ? (r.bill_payments as unknown[]) : []).flatMap((p) =>
        isRecord(p) && typeof p.method === 'string' ? [{ method: p.method, amount: toNum(p.amount) ?? 0 }] : [],
      )
      out.push({
        id: r.id,
        billNo: r.bill_no,
        date: text(r.bill_date),
        customer: text(r.customer_name),
        total: toNum(r.total_amount) ?? 0,
        cancelled: typeof r.deleted_at === 'string',
        cancelReason: text(r.cancel_reason),
        payments: pays,
      })
    }
    return { ok: true, data: out }
  } catch (e) {
    return fail('ઇન્ટરનેટ કે server ની સમસ્યા.', e instanceof Error ? e.message : String(e))
  }
}

function batchOf(v: unknown): { batchNo: string; expiry: string } {
  const one = Array.isArray(v) ? (v[0] as unknown) : v
  return isRecord(one) ? { batchNo: text(one.batch_no), expiry: text(one.expiry_date) } : { batchNo: '', expiry: '' }
}

export async function fetchBillDetail(branchId: string, billId: string): Promise<Result<BillDetailData>> {
  try {
    const billRes = await supabase
      .from('bills')
      .select('id, bill_no, bill_date, customer_id, customer_name, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount, deleted_at, cancel_reason')
      .eq('id', billId)
      .eq('branch_id', branchId)
      .maybeSingle()
    if (billRes.error) return fail('Bill લોડ થયું નથી.', `${billRes.error.code ?? ''} ${billRes.error.message}`.trim())
    const b: unknown = billRes.data
    if (!isRecord(b) || typeof b.id !== 'string' || typeof b.bill_no !== 'string') return fail('Bill મળ્યું નથી.', 'bill not found')
    const customerId = typeof b.customer_id === 'string' ? b.customer_id : null

    const [itemsRes, payRes, custRes] = await Promise.all([
      supabase
        .from('bill_items')
        .select('id, medicine_name, qty, mrp, gst_rate, line_total, stock_batches(batch_no, expiry_date)')
        .eq('bill_id', billId)
        .order('id'),
      supabase.from('bill_payments').select('method, amount').eq('bill_id', billId).order('created_at'),
      customerId ? supabase.from('customers').select('phone').eq('id', customerId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ])
    if (itemsRes.error) return fail('Bill ની items લોડ થઈ નથી.', `${itemsRes.error.code ?? ''} ${itemsRes.error.message}`.trim())
    if (payRes.error) return fail('Payment લોડ થયું નથી.', `${payRes.error.code ?? ''} ${payRes.error.message}`.trim())

    const items = ((itemsRes.data ?? []) as unknown[]).flatMap((r) => {
      if (!isRecord(r)) return []
      const bt = batchOf(r.stock_batches)
      return [{
        name: text(r.medicine_name),
        batchNo: bt.batchNo,
        expiryDate: bt.expiry,
        qty: toNum(r.qty) ?? 0,
        mrp: toNum(r.mrp) ?? 0,
        gstRate: toNum(r.gst_rate) ?? 0,
        total: toNum(r.line_total) ?? 0,
      }]
    })
    const payments = ((payRes.data ?? []) as unknown[]).flatMap((p) =>
      isRecord(p) && typeof p.method === 'string' ? [{ label: methodLabel(p.method), amount: toNum(p.amount) ?? 0 }] : [],
    )
    const cust: unknown = custRes.data
    const cgst = toNum(b.cgst_amount) ?? 0
    const sgst = toNum(b.sgst_amount) ?? 0
    const igst = toNum(b.igst_amount) ?? 0

    return {
      ok: true,
      data: {
        cancelled: typeof b.deleted_at === 'string',
        cancelReason: text(b.cancel_reason),
        summary: {
          billNo: b.bill_no,
          phone: isRecord(cust) ? text(cust.phone) : '',
          date: text(b.bill_date),
          customer: text(b.customer_name) || 'Walk-in',
          items,
          taxable: toNum(b.taxable_amount) ?? 0,
          cgst,
          sgst,
          gst: Math.round((cgst + sgst + igst) * 100) / 100,
          total: toNum(b.total_amount) ?? 0,
          payments,
        },
      },
    }
  } catch (e) {
    return fail('ઇન્ટરનેટ કે server ની સમસ્યા.', e instanceof Error ? e.message : String(e))
  }
}

function cancelMessage(err: { message: string; code?: string }): string {
  const m = err.message
  if (m.includes('REASON_REQUIRED')) return 'રદ કરવાનું કારણ લખો (ઓછામાં ઓછા 3 અક્ષર).'
  if (m.includes('ALREADY_CANCELLED')) return 'આ bill પહેલેથી રદ થયેલું છે.'
  if (m.includes('HAS_RETURNS')) return 'આ bill માંથી return થયા છે, એટલે રદ થઈ શકે નહીં.'
  if (m.includes('BILL_NOT_FOUND')) return 'Bill મળ્યું નથી.'
  if (m.includes('NOT_ALLOWED') || err.code === '42501' || m.toLowerCase().includes('row-level security')) return 'ફક્ત owner અને branch manager bill રદ કરી શકે.'
  if (err.code === 'PGRST202' || m.includes('Could not find the function')) return 'cancel_bill function બનાવ્યું નથી. supabase/bills_and_stock.sql ચલાવો.'
  return 'Bill રદ થઈ શક્યું નથી. કંઈ પણ બદલાયું નથી.'
}

export async function cancelBill(billId: string, reason: string): Promise<Result<null>> {
  try {
    const { error } = await supabase.rpc('cancel_bill', { p_bill_id: billId, p_reason: reason })
    if (error) return fail(cancelMessage(error), `${error.code ?? ''} ${error.message}`.trim())
    return { ok: true, data: null }
  } catch (e) {
    return fail('ઇન્ટરનેટ કે server ની સમસ્યા.', e instanceof Error ? e.message : String(e))
  }
}

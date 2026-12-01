import { supabase } from '../../lib/supabase'
import { isRecord, toNum } from '../../lib/parse'

export const REASONS: Record<string, string> = {
  damage: 'તૂટેલી / ખરાબ દવા',
  expired: 'Expired',
  loss_theft: 'ખોવાઈ / ચોરી',
  count_correction: 'ગણતરી સુધારો',
  other: 'બીજું કારણ',
}

export interface AdjustmentRow {
  id: string
  date: string
  medicine: string
  batchNo: string
  change: number
  reason: string
  note: string
}

export type Result<T> = { ok: true; data: T } | { ok: false; message: string; technical: string }

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const one = (v: unknown): unknown => (Array.isArray(v) ? (v[0] as unknown) : v)

export async function fetchAdjustments(branchId: string): Promise<Result<AdjustmentRow[]>> {
  try {
    const { data, error } = await supabase
      .from('stock_adjustments')
      .select('id, created_at, qty_change, reason, note, stock_batches(batch_no, medicines(name))')
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) return { ok: false, message: 'ઇતિહાસ લોડ થયો નથી.', technical: `${error.code ?? ''} ${error.message}`.trim() }
    const out: AdjustmentRow[] = []
    for (const r of (data ?? []) as unknown[]) {
      if (!isRecord(r) || typeof r.id !== 'string') continue
      const sb = one(r.stock_batches)
      const med = isRecord(sb) ? one(sb.medicines) : null
      out.push({
        id: r.id,
        date: text(r.created_at),
        medicine: isRecord(med) ? text(med.name) : '',
        batchNo: isRecord(sb) ? text(sb.batch_no) : '',
        change: toNum(r.qty_change) ?? 0,
        reason: text(r.reason),
        note: text(r.note),
      })
    }
    return { ok: true, data: out }
  } catch (e) {
    return { ok: false, message: 'ઇન્ટરનેટ કે server ની સમસ્યા.', technical: e instanceof Error ? e.message : String(e) }
  }
}

function translate(err: { message: string; code?: string }): string {
  const m = err.message
  if (m.includes('NOT_ENOUGH_STOCK')) {
    const n = m.split('NOT_ENOUGH_STOCK:')[1]?.split('\n')[0]?.trim()
    return `હાલનો stock ${n ?? '?'} જ છે, એનાથી વધુ ઘટાડી શકાય નહીં.`
  }
  if (m.includes('INVALID_QTY')) return 'Qty 1 કે વધુ પૂર્ણાંક હોવી જોઈએ.'
  if (m.includes('INVALID_REASON')) return 'કારણ પસંદ કરો.'
  if (m.includes('REASON_NEEDS_DECREASE')) return 'આ કારણથી stock ફક્ત ઘટાડી શકાય.'
  if (m.includes('NOTE_REQUIRED')) return '"બીજું કારણ" માં નોંધ લખવી જરૂરી છે.'
  if (m.includes('BATCH_NOT_FOUND')) return 'Batch મળ્યો નથી.'
  if (err.code === '42501' || m.toLowerCase().includes('row-level security')) return 'તમને stock સુધારવાની પરવાનગી નથી.'
  if (err.code === '23514') return 'Stock 0 થી ઓછો થઈ શકે નહીં.'
  if (err.code === 'PGRST202' || m.includes('Could not find the function')) return 'adjust_stock function બનાવ્યું નથી. supabase/bills_and_stock.sql ચલાવો.'
  return 'Stock સુધારી શકાયો નથી. કંઈ પણ બદલાયું નથી.'
}

// change > 0 adds stock, change < 0 removes it. Returns the new stock of the batch.
export async function adjustStock(batchId: string, change: number, reason: string, note: string): Promise<Result<number>> {
  try {
    const { data, error } = await supabase.rpc('adjust_stock', {
      p_batch_id: batchId,
      p_qty_change: change,
      p_reason: reason,
      p_note: note === '' ? null : note,
    })
    if (error) return { ok: false, message: translate(error), technical: `${error.code ?? ''} ${error.message}`.trim() }
    return { ok: true, data: toNum(data) ?? 0 }
  } catch (e) {
    return { ok: false, message: 'ઇન્ટરનેટ કે server ની સમસ્યા.', technical: e instanceof Error ? e.message : String(e) }
  }
}

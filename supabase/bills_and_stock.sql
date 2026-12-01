-- Bills list (cancel a bill) and Stock adjustment. Run once in Supabase SQL Editor.
-- Both functions are SECURITY INVOKER: the caller's RLS applies (own branch only).
--
-- cancel_bill: only owner / branch_manager. The reason is required and kept with the bill.
--   The existing trigger puts every item's stock back and reverses any credit (ઉધાર) on the customer's account.
--   A bill that already has sales returns cannot be cancelled (return the items instead).
-- adjust_stock: owner / branch_manager / store_keeper. Writes a stock_adjustments row; the existing trigger
--   changes the batch quantity. Stock can never go below zero.

alter table bills add column if not exists cancelled_by  uuid references auth.users(id);
alter table bills add column if not exists cancel_reason text;

create or replace function cancel_bill(p_bill_id uuid, p_reason text) returns void
language plpgsql security invoker set search_path = public as $$
declare
  b        bills;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not has_role('owner', 'branch_manager') then raise exception 'NOT_ALLOWED'; end if;
  if length(v_reason) < 3 then raise exception 'REASON_REQUIRED'; end if;

  select * into b from bills where id = p_bill_id;
  if not found then raise exception 'BILL_NOT_FOUND'; end if;
  if b.deleted_at is not null then raise exception 'ALREADY_CANCELLED'; end if;
  if exists (select 1 from sales_returns r where r.bill_id = p_bill_id) then raise exception 'HAS_RETURNS'; end if;

  update bills
     set deleted_at = now(), cancel_reason = v_reason, cancelled_by = auth.uid()
   where id = p_bill_id and deleted_at is null;
  if not found then raise exception 'NOT_ALLOWED'; end if;   -- RLS can hide the row from UPDATE
end $$;

create or replace function adjust_stock(p_batch_id uuid, p_qty_change int, p_reason text, p_note text) returns int
language plpgsql security invoker set search_path = public as $$
declare
  sb     stock_batches;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_new  int;
begin
  if p_qty_change is null or p_qty_change = 0 then raise exception 'INVALID_QTY'; end if;
  if p_reason is null or p_reason not in ('damage', 'expired', 'loss_theft', 'count_correction', 'other') then
    raise exception 'INVALID_REASON';
  end if;
  if p_reason in ('damage', 'expired', 'loss_theft') and p_qty_change > 0 then raise exception 'REASON_NEEDS_DECREASE'; end if;
  if p_reason = 'other' and v_note is null then raise exception 'NOTE_REQUIRED'; end if;

  select * into sb from stock_batches where id = p_batch_id;       -- RLS: only this branch's batches
  if not found then raise exception 'BATCH_NOT_FOUND'; end if;
  if sb.qty_on_hand + p_qty_change < 0 then raise exception 'NOT_ENOUGH_STOCK:%', sb.qty_on_hand; end if;

  insert into stock_adjustments (branch_id, batch_id, qty_change, reason, note)
  values (sb.branch_id, sb.id, p_qty_change, p_reason, v_note);

  select qty_on_hand into v_new from stock_batches where id = sb.id;
  return v_new;
end $$;

revoke execute on function cancel_bill(uuid, text) from public, anon;
revoke execute on function adjust_stock(uuid, int, text, text) from public, anon;
grant  execute on function cancel_bill(uuid, text) to authenticated;
grant  execute on function adjust_stock(uuid, int, text, text) to authenticated;

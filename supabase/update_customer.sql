-- Customers: edit name, phone, address and credit limit. Run once in Supabase SQL Editor.
-- SECURITY INVOKER: the caller's RLS applies (owner / branch_manager / billing_staff, own branch only).
--
-- * The balance (બાકી) is NOT touched here; it only changes through bills, payments and returns.
-- * The credit limit can be changed only by owner / branch_manager (billing staff can fix name, phone, address).
-- * A phone number already used by another customer of the same branch is refused.
-- * Old bills keep the name they were made with.

create or replace function update_customer(
  p_id           uuid,
  p_name         text,
  p_phone        text,
  p_address      text,
  p_credit_limit numeric
) returns void
language plpgsql security invoker set search_path = public as $$
declare
  c        customers;
  v_name   text := btrim(coalesce(p_name, ''));
begin
  if v_name = '' then raise exception 'INVALID_NAME'; end if;
  if p_credit_limit is null or p_credit_limit < 0 then raise exception 'INVALID_LIMIT'; end if;

  select * into c from customers where id = p_id and deleted_at is null;   -- RLS: own branch only
  if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;

  if round(p_credit_limit, 2) <> c.credit_limit and not has_role('owner', 'branch_manager') then
    raise exception 'LIMIT_NOT_ALLOWED';
  end if;

  update customers
     set name         = v_name,
         phone        = nullif(btrim(coalesce(p_phone, '')), ''),
         address      = nullif(btrim(coalesce(p_address, '')), ''),
         credit_limit = round(p_credit_limit, 2)
   where id = p_id;
  if not found then raise exception 'NOT_ALLOWED'; end if;   -- RLS can hide the row from UPDATE
end $$;

revoke execute on function update_customer(uuid, text, text, text, numeric) from public, anon;
grant  execute on function update_customer(uuid, text, text, text, numeric) to authenticated;

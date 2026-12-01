-- Customers: remove a customer from the lists (archive). Run once in Supabase SQL Editor.
-- SECURITY INVOKER (RLS applies). Only owner / branch_manager.
-- Safe by design: nothing is erased. The customer is only hidden (deleted_at is set), so old bills,
-- payments and the ledger stay complete. A customer who still owes money cannot be removed.
-- The phone number becomes free to use again for a new customer.

create or replace function archive_customer(p_id uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare
  c customers;
begin
  if not has_role('owner', 'branch_manager') then raise exception 'NOT_ALLOWED'; end if;

  select * into c from customers where id = p_id and deleted_at is null;   -- RLS: own branch only
  if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
  if c.balance <> 0 then raise exception 'HAS_BALANCE:%', c.balance; end if;

  update customers set deleted_at = now() where id = p_id and deleted_at is null;
  if not found then raise exception 'NOT_ALLOWED'; end if;   -- RLS can hide the row from UPDATE
end $$;

revoke execute on function archive_customer(uuid) from public, anon;
grant  execute on function archive_customer(uuid) to authenticated;

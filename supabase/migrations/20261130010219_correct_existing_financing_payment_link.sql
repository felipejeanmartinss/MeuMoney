create or replace function private.reconcile_financing_installment_v2(
  contract_id_in uuid, entry_id_in uuid, transaction_id_in uuid, version_in timestamptz,
  amount_in bigint, date_in date, account_in uuid, accept_difference boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  c public.financing_contracts%rowtype;
  e public.financing_schedule_entries%rowtype;
  fgts bigint;
  corrected bigint;
  changes jsonb;
begin
  if owner_id is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  select * into strict c from public.financing_contracts where id=contract_id_in and user_id=owner_id for update;
  select * into strict e from public.financing_schedule_entries where id=entry_id_in and contract_id=c.id and user_id=owner_id for update;
  select coalesce(max(fgts_amount_minor),0) into fgts from public.financing_amortization_sources
    where contract_id=c.id and installment_number=e.installment_number;
  corrected := amount_in + fgts - e.extra_amortization_minor;
  if corrected <= 0 or e.total_amount_minor <= 0 then raise exception 'invalid_installment_correction'; end if;
  if corrected <> e.total_amount_minor and accept_difference is not true then raise exception 'confirm_difference'; end if;

  -- Permit rechecking the SAME existing link, never silently replacing its source.
  -- This clear is transaction-local: any validation failure rolls it back.
  if e.linked_transaction_id is not null then
    if e.linked_transaction_id <> transaction_id_in then raise exception 'already_linked'; end if;
    if c.updated_at is distinct from version_in then raise exception 'financing_conflict'; end if;
    update public.financing_schedule_entries set linked_transaction_id=null
      where id=e.id and user_id=owner_id;
  end if;

  -- Reuse all ownership, version, transaction snapshot and duplicate-link checks.
  perform private.reconcile_financing_installment(contract_id_in,entry_id_in,transaction_id_in,
    version_in,amount_in,date_in,account_in,accept_difference);

  if corrected <> e.total_amount_minor then
    with candidates as (
      select s.id, s.installment_number, s.total_amount_minor as before_minor,
        round(s.total_amount_minor::numeric * corrected / e.total_amount_minor)::bigint as after_minor
      from public.financing_schedule_entries s
      where s.contract_id=c.id and s.user_id=owner_id
        and s.installment_number>e.installment_number and s.due_date>e.due_date
        and s.payment_status='scheduled' and s.linked_transaction_id is null
      for update
    ), changed as (
      update public.financing_schedule_entries s set total_amount_minor=x.after_minor
      from candidates x where s.id=x.id
      returning x.installment_number,x.before_minor,x.after_minor
    ) select coalesce(jsonb_agg(to_jsonb(changed) order by installment_number),'[]'::jsonb) into changes from changed;
    update public.financing_schedule_entries set total_amount_minor=corrected where id=e.id and user_id=owner_id;
    insert into public.financing_payment_adjustments(user_id,contract_id,transaction_id,installment_number,
      previous_total_minor,corrected_total_minor,future_changes)
    values(owner_id,c.id,transaction_id_in,e.installment_number,e.total_amount_minor,corrected,changes);
  end if;
end;
$$;

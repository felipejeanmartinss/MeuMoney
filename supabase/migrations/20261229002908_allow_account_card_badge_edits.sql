-- Accounts and cards use column-level grants; newly added fields need explicit write access.
grant insert (badge_text, tax_deductible_pension)
on table public.accounts to authenticated;

grant update (badge_text, tax_deductible_pension)
on table public.accounts to authenticated;

grant insert (badge_text)
on table public.credit_cards to authenticated;

grant update (badge_text)
on table public.credit_cards to authenticated;

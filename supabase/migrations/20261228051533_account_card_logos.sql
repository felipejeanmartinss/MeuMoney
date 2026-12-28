alter table public.accounts
  add column logo_url text
  constraint accounts_logo_https check (
    logo_url is null or (char_length(logo_url) <= 500 and logo_url ~* '^https://')
  );

alter table public.credit_cards
  add column logo_url text
  constraint credit_cards_logo_https check (
    logo_url is null or (char_length(logo_url) <= 500 and logo_url ~* '^https://')
  );

-- Existing owner-only RLS policies on accounts and credit_cards also cover these columns.

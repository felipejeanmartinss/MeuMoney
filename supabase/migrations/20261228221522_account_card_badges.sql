alter table public.accounts
  add column badge_text text
  constraint accounts_badge_text_format check (badge_text is null or badge_text ~ '^[A-Z0-9]{1,3}$');

alter table public.credit_cards
  add column badge_text text
  constraint credit_cards_badge_text_format check (badge_text is null or badge_text ~ '^[A-Z0-9]{1,3}$');

-- Existing investment operations already validate owner, currency and context.
-- Broaden only their source-account check; all cash-flow and RLS rules remain.
do $$
declare
  function_name text;
  definition text;
  original_check text := 'and type = ''investment''';
  replacement_check text := 'and type in (''investment'', ''checking'', ''savings'')';
begin
  foreach function_name in array array[
    'create_investment_account_entry',
    'create_planned_investment_income'
  ] loop
    select pg_get_functiondef(procedure.oid) into definition
    from pg_proc procedure
    join pg_namespace namespace on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'private' and procedure.proname = function_name;
    if definition is null
      or length(definition) - length(replace(definition, original_check, '')) <> length(original_check) then
      raise exception 'Unexpected source-account validation in private.%', function_name;
    end if;
    execute replace(definition, original_check, replacement_check);
  end loop;
end;
$$;

notify pgrst, 'reload schema';

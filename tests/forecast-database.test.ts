import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const owner="00000000-0000-0000-0000-000000000001";
const other="00000000-0000-0000-0000-000000000002";
const account="00000000-0000-0000-0000-000000000011";
const contract="00000000-0000-0000-0000-000000000021";
const tx="00000000-0000-0000-0000-000000000031";
const installment="00000000-0000-0000-0000-000000000041";
const invoice="00000000-0000-0000-0000-000000000051";
let db:PGlite;
const sql=(path:string)=>readFileSync(path,"utf8");
beforeAll(async()=>{
 db=new PGlite();
 await db.exec(sql("tests/fixtures/forecast-database.sql"));
 await db.exec(sql("supabase/migrations/20260920164500_fix_invoice_payment_forecast_confirmation.sql"));
 await db.exec(sql("supabase/migrations/20261115225017_reconcile_financing_installment.sql"));
 await db.exec(sql("supabase/migrations/20261130003310_account_forecasts_reconciliation.sql"));
 await db.exec(sql("supabase/migrations/20261130003314_financing_payment_correction_preview.sql"));
 await db.exec(sql("supabase/migrations/20261130010219_correct_existing_financing_payment_link.sql"));
},60000);
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{
 await db.exec(`begin; set request.jwt.claim.sub='${owner}';
 insert into auth.users values('${owner}'),('${other}');
 insert into accounts(id,user_id,name,currency,opening_balance_minor) values('${account}','${owner}','Test','BRL',10000);
 insert into financing_contracts(id,user_id,currency,updated_at) values('${contract}','${owner}','BRL','2026-01-01');
 insert into transactions(id,user_id,account_id,transaction_type,amount_minor,transaction_date,status)
 values('${tx}','${owner}','${account}','expense',11000,'2026-11-05','completed');
 insert into financing_schedule_entries(id,user_id,contract_id,installment_number,due_date,total_amount_minor)
 values('${installment}','${owner}','${contract}',1,'2026-11-05',10000);
 insert into financing_schedule_entries(id,user_id,contract_id,installment_number,due_date,total_amount_minor,payment_status)
 select gen_random_uuid(),'${owner}','${contract}',n,('2026-11-05'::date+(n-1)*interval '1 month')::date,9000,
 case when n=3 then 'paid' else 'scheduled' end from generate_series(2,4) n;
 `);
});
afterEach(async()=>{await db.exec("reset role; rollback;");});
const link=(accept=true)=>db.query(`select public.reconcile_financing_installment_v2($1,$2,$3,'2026-01-01',11000,'2026-11-05',$4,$5)`,[contract,installment,tx,account,accept]);

describe("PostgreSQL financing correction",()=>{
 it("corrects an old linked installment and does not compound the variation on repeat",async()=>{
   await db.exec(`update financing_schedule_entries set linked_transaction_id='${tx}',payment_status='paid',paid_amount_minor=11000 where id='${installment}'`);
   await link();
   expect((await db.query<{total_amount_minor:number}>("select total_amount_minor from financing_schedule_entries order by installment_number")).rows.map(r=>Number(r.total_amount_minor))).toEqual([11000,9900,9000,9900]);
   const version=(await db.query<{updated_at:Date}>("select updated_at from financing_contracts")).rows[0].updated_at;
   await db.query("select public.reconcile_financing_installment_v2($1,$2,$3,$4,11000,'2026-11-05',$5,true)",[contract,installment,tx,version,account]);
   expect((await db.query("select * from financing_payment_adjustments")).rows).toHaveLength(1);
 });
 it("requires confirmation and rejects changes without modifying the flow",async()=>{
   await db.exec("savepoint rejected");
   await expect(link(false)).rejects.toThrow("confirm_difference");
   await db.exec("rollback to rejected");
   expect((await db.query<{total_amount_minor:number}>(`select total_amount_minor from financing_schedule_entries where id='${installment}'`)).rows[0].total_amount_minor).toBe(10000);
 });
 it("links exact actual amount, scales only future unpaid rows and records audit",async()=>{
   await link();
   const rows=(await db.query<{total_amount_minor:number,payment_status:string}>("select total_amount_minor,payment_status from financing_schedule_entries order by installment_number")).rows;
   expect(rows.map(r=>Number(r.total_amount_minor))).toEqual([11000,9900,9000,9900]);
   expect(rows[0].payment_status).toBe("paid");
   expect((await db.query("select * from financing_payment_adjustments")).rows).toHaveLength(1);
   await db.exec(`set role authenticated; set request.jwt.claim.sub='${other}'`);
   expect((await db.query("select * from financing_payment_adjustments")).rows).toHaveLength(0);
 });
 it("rejects another owner's contract and stale data",async()=>{
   await db.exec(`set request.jwt.claim.sub='${other}'; savepoint rejected`);
   await expect(link()).rejects.toThrow();
   await db.exec(`rollback to rejected; set request.jwt.claim.sub='${owner}'; update financing_contracts set updated_at='2026-02-01'; savepoint stale`);
   await expect(link()).rejects.toThrow("financing_conflict");
   await db.exec("rollback to stale");
 });
 it("preserves future links and extras, including FGTS, and rejects repeated application",async()=>{
   await db.exec(`update financing_schedule_entries set extra_amortization_minor=5000 where id='${installment}';
   insert into financing_amortization_sources values('${contract}',1,5000);
   update financing_schedule_entries set linked_transaction_id=gen_random_uuid() where installment_number=4;`);
   await link();
   expect((await db.query<{total_amount_minor:number}>("select total_amount_minor from financing_schedule_entries order by installment_number")).rows.map(r=>Number(r.total_amount_minor))).toEqual([11000,9900,9000,9000]);
   expect(Number((await db.query<{paid_amount_minor:number}>(`select paid_amount_minor from financing_schedule_entries where id='${installment}'`)).rows[0].paid_amount_minor)).toBe(16000);
   await db.exec("savepoint repeated");
   await expect(link()).rejects.toThrow("financing_conflict");
   await db.exec("rollback to repeated");
   expect((await db.query("select * from financing_payment_adjustments")).rows).toHaveLength(1);
 });
});

describe("PostgreSQL balance and reconciliation",()=>{
 it("completes both sides of a pending investment transfer without duplicating money",async()=>{
   await db.exec(`insert into transfers(id,user_id,source_account_id,destination_account_id,amount_minor,destination_amount_minor,transaction_date,status)
     values('${invoice}','${owner}','${account}','${contract}',500,500,'2026-11-29','pending');
     insert into transfer_entries(id,user_id,transfer_id,account_id,direction,amount_minor,transaction_date,status) values
     ('${invoice}','${owner}','${invoice}','${account}','outflow',500,'2026-11-29','pending'),
     ('${contract}','${owner}','${invoice}','${contract}','inflow',500,'2026-11-29','pending');`);
   const before=(await db.query("select projected_balance_minor from account_forecast_balances")).rows;
   await db.query("select private.set_account_entry_reconciled('transfer_entry',$1,true)",[invoice]);
   expect((await db.query<{status:string}>("select status from transfer_entries")).rows.map(r=>r.status)).toEqual(['completed','completed']);
   expect((await db.query("select projected_balance_minor from account_forecast_balances")).rows).toEqual(before);
 });
 it("includes today and pending past in current; future only in projection; view obeys RLS",async()=>{
   await db.exec(`update transactions set transaction_date=(now() at time zone 'America/Sao_Paulo')::date,status='pending';
   insert into transactions(user_id,account_id,transaction_type,amount_minor,transaction_date,status) values
   ('${owner}','${account}','income',5000,(now() at time zone 'America/Sao_Paulo')::date+1,'pending'); set role authenticated;`);
   const row=(await db.query<{current_balance_minor:number,projected_balance_minor:number}>("select * from account_forecast_balances")).rows[0];
   expect(Number(row.current_balance_minor)).toBe(-1000);
   expect(Number(row.projected_balance_minor)).toBe(4000);
   await db.exec(`set request.jwt.claim.sub='${other}'`);
   expect((await db.query("select * from account_forecast_balances")).rows).toHaveLength(0);
 });
 it("pays an invoice using the forecast itself, with no duplicate expense on retry",async()=>{
   await db.exec(`insert into credit_cards values('${invoice}','${owner}','Test','BRL');
   insert into credit_card_invoices(id,user_id,credit_card_id,reference_month,status,total_amount) values('${invoice}','${owner}','${invoice}','2026-11-01','open',11000);
   update transactions set credit_card_invoice_id='${invoice}',origin_type='credit_card_invoice_payment',status='pending' where id='${tx}';`);
   await db.query("select private.set_account_entry_reconciled('transaction',$1,true)",[tx]);
   await db.query("select private.set_account_entry_reconciled('transaction',$1,true)",[tx]);
   expect((await db.query<{status:string}>("select status from credit_card_invoices")).rows[0].status).toBe("paid");
   expect((await db.query("select * from credit_card_payments")).rows).toHaveLength(1);
   expect((await db.query("select * from transactions")).rows).toHaveLength(1);
 });
 it("refuses invoice amount mismatch atomically",async()=>{
   await db.exec(`insert into credit_card_invoices(id,user_id,status,total_amount) values('${invoice}','${owner}','closed',12000);
   update transactions set credit_card_invoice_id='${invoice}',origin_type='credit_card_invoice_payment',status='pending'; savepoint mismatch;`);
   await expect(db.query("select private.set_account_entry_reconciled('transaction',$1,true)",[tx])).rejects.toThrow("invoice_forecast_amount_mismatch");
   await db.exec("rollback to mismatch");
   expect((await db.query<{status:string}>("select status from transactions")).rows[0].status).toBe("pending");
 });
});

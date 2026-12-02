-- Tách từ CRM (ai_billing_retention_indexes.sql). Schema đích: public của Supabase RIÊNG của thầy. Chỉ schema, không dữ liệu.
-- Retain cost totals without blocking the 90-day purge of student chat content.
alter table public.ai_billing_usage add column id uuid not null default gen_random_uuid();
alter table public.ai_billing_usage drop constraint ai_billing_usage_pkey;
alter table public.ai_billing_usage alter column message_id drop not null;
alter table public.ai_billing_usage add primary key(id);
alter table public.ai_billing_usage add unique(message_id);
alter table public.ai_billing_usage drop constraint ai_billing_usage_message_id_fkey;
alter table public.ai_billing_usage add foreign key(message_id) references public.ai_messages(id) on delete set null;
alter table public.ai_billing_ledger drop constraint ai_billing_ledger_message_id_fkey;
alter table public.ai_billing_ledger add foreign key(message_id) references public.ai_messages(id) on delete set null;
create index ai_billing_pending_reservations_idx on public.ai_billing_reservations(created_at) where state='pending';
create index ai_billing_usage_agent_idx on public.ai_billing_usage(agent_id);

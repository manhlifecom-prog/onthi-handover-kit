-- Tách từ CRM (ai_prepaid_billing.sql). ĐÃ BỎ: thông tin tài khoản ngân hàng, bảng thanh toán và hàm đối soát chuyển khoản.
-- Ngân sách mặc định TẮT (enabled=false): AI chạy không giới hạn ví; nạp ví làm thủ công bằng SQL nếu muốn.
-- Organization-level AI budget: separate from learner credit wallets.
create table public.ai_billing_settings (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 hosting_expires_at timestamptz, created_at timestamptz not null default now()
);
insert into public.ai_billing_settings(singleton) values(true);
create table public.ai_billing_wallet (
 singleton boolean primary key default true check(singleton),
 balance_nano_usd bigint not null default 0 check(balance_nano_usd>=0),
 reserved_nano_usd bigint not null default 0 check(reserved_nano_usd>=0 and reserved_nano_usd<=balance_nano_usd),
 updated_at timestamptz not null default now()
);
insert into public.ai_billing_wallet(singleton) values(true);
create table public.ai_billing_reservations (
 request_key text primary key, user_id uuid not null,
 reserved_nano_usd bigint not null check(reserved_nano_usd>=0), billable boolean not null,
 state text not null default 'pending' check(state in ('pending','completed','failed')),
 created_at timestamptz not null default now()
);
create table public.ai_billing_usage (
 message_id uuid primary key references public.ai_messages(id),
 agent_id uuid references public.ai_teaching_agents(id),
 input_tokens integer not null,output_tokens integer not null,
 cost_nano_usd bigint not null check(cost_nano_usd>=0),
 charged boolean not null, pricing_snapshot jsonb not null,
 created_at timestamptz not null default now()
);
create index ai_billing_usage_created_idx on public.ai_billing_usage(created_at,agent_id);
create table public.ai_billing_ledger (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('topup','usage','annual_hosting')),
 payment_ref text unique,
 message_id uuid unique references public.ai_messages(id),
 nano_usd_delta bigint not null default 0,
 amount_vnd integer not null default 0,
 created_at timestamptz not null default now()
);

create function public.ai_billing_reserve(p_key text,p_user uuid,p_nano_usd bigint) returns void
language plpgsql set search_path='' as $$
declare v_enabled boolean;v_expired bigint;
begin
 if p_nano_usd<1 or p_nano_usd>100000000000 then raise exception 'billing_invalid_reservation';end if;
 perform 1 from public.ai_billing_wallet where singleton for update;
 with expired as(update public.ai_billing_reservations set state='failed' where state='pending' and created_at<now()-interval '5 minutes' returning reserved_nano_usd)
 select coalesce(sum(reserved_nano_usd),0) into v_expired from expired;
 update public.ai_billing_wallet set reserved_nano_usd=reserved_nano_usd-v_expired where singleton;
 if exists(select 1 from public.ai_billing_reservations where request_key=p_key) then raise exception 'billing_duplicate_request';end if;
 select enabled into v_enabled from public.ai_billing_settings where singleton;
 if v_enabled and not exists(select 1 from public.ai_billing_wallet where singleton and balance_nano_usd-reserved_nano_usd>=p_nano_usd) then raise exception 'ai_budget_insufficient';end if;
 insert into public.ai_billing_reservations(request_key,user_id,reserved_nano_usd,billable)values(p_key,p_user,case when v_enabled then p_nano_usd else 0 end,v_enabled);
 if v_enabled then update public.ai_billing_wallet set reserved_nano_usd=reserved_nano_usd+p_nano_usd where singleton;end if;
end;$$;
create function public.ai_billing_release(p_key text) returns void
language plpgsql set search_path='' as $$
declare v_reserved bigint;
begin
 perform 1 from public.ai_billing_wallet where singleton for update;
 update public.ai_billing_reservations set state='failed' where request_key=p_key and state='pending' returning reserved_nano_usd into v_reserved;
 if found then update public.ai_billing_wallet set reserved_nano_usd=reserved_nano_usd-v_reserved where singleton;end if;
end;$$;

create function public.ai_billing_capture_usage() returns trigger
language plpgsql set search_path='' as $$
declare v_cost bigint;v_meta jsonb;v_res public.ai_billing_reservations;v_agent uuid;
begin
 v_meta:=new.moderation->'billing_usage';
 if new.role<>'assistant' or v_meta is null then return new;end if;
 v_cost:=(v_meta->>'costNanoUsd')::bigint;
 if v_cost is null or v_cost<0 or coalesce(new.model,'')='' then raise exception 'billing_invalid_usage';end if;
 perform 1 from public.ai_billing_wallet where singleton for update;
 select * into v_res from public.ai_billing_reservations where request_key=new.request_id and user_id=new.user_id and state='pending' for update;
 if not found then raise exception 'billing_reservation_missing';end if;
 if v_res.billable and v_cost>v_res.reserved_nano_usd then raise exception 'billing_reservation_exceeded';end if;
 select teaching_agent_id into v_agent from public.ai_conversations where id=new.conversation_id;
 insert into public.ai_billing_usage(message_id,agent_id,input_tokens,output_tokens,cost_nano_usd,charged,pricing_snapshot)
 values(new.id,v_agent,new.input_tokens,new.output_tokens,v_cost,v_res.billable,v_meta);
 if v_res.billable then
  update public.ai_billing_wallet set balance_nano_usd=balance_nano_usd-v_cost,reserved_nano_usd=reserved_nano_usd-v_res.reserved_nano_usd,updated_at=now() where singleton;
  insert into public.ai_billing_ledger(kind,message_id,nano_usd_delta)values('usage',new.id,-v_cost);
 end if;
 update public.ai_billing_reservations set state='completed' where request_key=new.request_id;
 return new;
end;$$;
create trigger ai_billing_capture_after_message after insert on public.ai_messages for each row execute function public.ai_billing_capture_usage();


create function public.ai_billing_teacher_totals() returns table(agent_id uuid,input_tokens bigint,output_tokens bigint,total_tokens bigint,cost_nano_usd bigint,charged_nano_usd bigint,requests bigint)
language sql stable set search_path='' as $$
 select u.agent_id,sum(u.input_tokens)::bigint,sum(u.output_tokens)::bigint,sum(u.input_tokens+u.output_tokens)::bigint,sum(u.cost_nano_usd)::bigint,sum(case when u.charged then u.cost_nano_usd else 0 end)::bigint,count(*) from public.ai_billing_usage u group by u.agent_id;
$$;

alter table public.ai_billing_settings enable row level security;
alter table public.ai_billing_wallet enable row level security;
alter table public.ai_billing_reservations enable row level security;
alter table public.ai_billing_usage enable row level security;
alter table public.ai_billing_ledger enable row level security;
revoke all on public.ai_billing_settings,public.ai_billing_wallet,public.ai_billing_reservations,public.ai_billing_usage,public.ai_billing_ledger from anon,authenticated;
grant all on public.ai_billing_settings,public.ai_billing_wallet,public.ai_billing_reservations,public.ai_billing_usage,public.ai_billing_ledger to service_role;
revoke all on function public.ai_billing_reserve(text,uuid,bigint),public.ai_billing_release(text),public.ai_billing_capture_usage(),public.ai_billing_teacher_totals() from public,anon,authenticated;
grant execute on function public.ai_billing_reserve(text,uuid,bigint),public.ai_billing_release(text),public.ai_billing_capture_usage(),public.ai_billing_teacher_totals() to service_role;

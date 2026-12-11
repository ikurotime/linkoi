create table public.linkoi_usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  key_id uuid not null references public.linkoi_api_keys(id) on delete cascade,
  day date not null,
  requests integer not null default 0 check (requests >= 0),
  success integer not null default 0 check (success >= 0),
  client_errors integer not null default 0 check (client_errors >= 0),
  server_errors integer not null default 0 check (server_errors >= 0),
  rate_limited integer not null default 0 check (rate_limited >= 0),
  cache_hits integer not null default 0 check (cache_hits >= 0),
  cache_misses integer not null default 0 check (cache_misses >= 0),
  latency_ms_sum bigint not null default 0 check (latency_ms_sum >= 0),
  latency_samples integer not null default 0 check (latency_samples >= 0),
  primary key (user_id, key_id, day)
);
create index linkoi_usage_daily_user_day on public.linkoi_usage_daily(user_id, day desc);

create table public.linkoi_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id text not null unique check (request_id ~ '^[A-Za-z0-9._-]{8,128}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  key_id uuid not null references public.linkoi_api_keys(id) on delete cascade,
  created_at timestamptz not null default now(),
  status integer not null check (status between 100 and 599),
  cache text check (cache is null or cache in ('hit', 'stale', 'miss', 'bypass', 'none')),
  latency_ms integer not null check (latency_ms between 0 and 300000),
  error_code text check (error_code is null or char_length(error_code) between 1 and 64)
);
create index linkoi_request_events_user_time on public.linkoi_request_events(user_id, created_at desc);
create index linkoi_request_events_user_status_time on public.linkoi_request_events(user_id, status, created_at desc);
create index linkoi_request_events_key_time on public.linkoi_request_events(key_id, created_at desc);

alter table public.linkoi_usage_daily enable row level security;
alter table public.linkoi_request_events enable row level security;
revoke all on public.linkoi_usage_daily, public.linkoi_request_events from public, anon, authenticated;
grant select,insert,update,delete on public.linkoi_usage_daily, public.linkoi_request_events to service_role;

create or replace function public.linkoi_authorize(p_hash text,p_consume boolean default true)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare k public.linkoi_api_keys; a public.linkoi_accounts; t timestamptz := now(); m date := date_trunc('month',now() at time zone 'UTC')::date; d date := (now() at time zone 'UTC')::date;
begin
  select * into k from public.linkoi_api_keys where key_hash=p_hash and revoked_at is null for update;
  if not found then return jsonb_build_object('status',401); end if;
  if not exists(select 1 from auth.users where id=k.user_id and (banned_until is null or banned_until<t) and deleted_at is null) then
    return jsonb_build_object('status',401);
  end if;
  select * into a from public.linkoi_accounts where user_id=k.user_id for update;
  if a.month_start<>m then a.month_start:=m; a.month_requests:=0; end if;
  if a.minute_start<>date_trunc('minute',t) then a.minute_start:=date_trunc('minute',t); a.minute_requests:=0; end if;
  if p_consume and a.month_requests>=a.monthly_limit then
    return jsonb_build_object('status',429,'reason','monthly_limit','retry_after',ceil(extract(epoch from (m+interval '1 month') at time zone 'UTC'-t)));
  end if;
  if p_consume and a.minute_requests>=a.minute_limit then
    return jsonb_build_object('status',429,'reason','rate_limit','retry_after',ceil(extract(epoch from a.minute_start+interval '1 minute'-t)));
  end if;
  if p_consume then
    update public.linkoi_accounts set month_start=a.month_start,month_requests=a.month_requests+1,minute_start=a.minute_start,minute_requests=a.minute_requests+1 where user_id=k.user_id;
    update public.linkoi_api_keys set last_used_at=t,requests_total=requests_total+1 where id=k.id;
    insert into public.linkoi_usage_daily(user_id,key_id,day,requests) values(k.user_id,k.id,d,1)
      on conflict (user_id,key_id,day) do update set requests=public.linkoi_usage_daily.requests+1;
  end if;
  return jsonb_build_object('status',200,'remaining',greatest(0,a.monthly_limit-a.month_requests-case when p_consume then 1 else 0 end),'limit',a.monthly_limit,'key_id',k.id);
end $$;

create function public.linkoi_record_request(p_request_id text,p_key_id uuid,p_status integer,p_cache text,p_latency_ms integer,p_error_code text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare k public.linkoi_api_keys; d date := (now() at time zone 'UTC')::date; v_id uuid; v_success integer := 0; v_client integer := 0; v_server integer := 0; v_limited integer := 0; v_hits integer := 0; v_misses integer := 0;
begin
  select * into k from public.linkoi_api_keys where id=p_key_id;
  if not found then return jsonb_build_object('recorded',false,'reason','unknown_key'); end if;
  insert into public.linkoi_request_events(request_id,user_id,key_id,status,cache,latency_ms,error_code)
    values(p_request_id,k.user_id,k.id,p_status,p_cache,p_latency_ms,p_error_code)
    on conflict (request_id) do nothing returning id into v_id;
  if v_id is null then return jsonb_build_object('recorded',false,'reason','duplicate'); end if;
  if p_status=429 then v_limited:=1;
  elsif p_status>=500 then v_server:=1;
  elsif p_status>=400 then v_client:=1;
  else v_success:=1;
  end if;
  if p_cache in ('hit','stale') then v_hits:=1; end if;
  if p_cache in ('miss','bypass') then v_misses:=1; end if;
  insert into public.linkoi_usage_daily(user_id,key_id,day,requests,success,client_errors,server_errors,rate_limited,cache_hits,cache_misses,latency_ms_sum,latency_samples)
    values(k.user_id,k.id,d,0,v_success,v_client,v_server,v_limited,v_hits,v_misses,p_latency_ms,1)
    on conflict (user_id,key_id,day) do update set
      success=public.linkoi_usage_daily.success+excluded.success,
      client_errors=public.linkoi_usage_daily.client_errors+excluded.client_errors,
      server_errors=public.linkoi_usage_daily.server_errors+excluded.server_errors,
      rate_limited=public.linkoi_usage_daily.rate_limited+excluded.rate_limited,
      cache_hits=public.linkoi_usage_daily.cache_hits+excluded.cache_hits,
      cache_misses=public.linkoi_usage_daily.cache_misses+excluded.cache_misses,
      latency_ms_sum=public.linkoi_usage_daily.latency_ms_sum+excluded.latency_ms_sum,
      latency_samples=public.linkoi_usage_daily.latency_samples+excluded.latency_samples;
  return jsonb_build_object('recorded',true,'user_id',k.user_id);
end $$;

revoke all on function public.linkoi_authorize(text,boolean) from public,anon,authenticated;
revoke all on function public.linkoi_record_request(text,uuid,integer,text,integer,text) from public,anon,authenticated;
grant execute on function public.linkoi_authorize(text,boolean),public.linkoi_record_request(text,uuid,integer,text,integer,text) to service_role;

import { createClient } from 'npm:@supabase/supabase-js@2.117.1';
import { accountHandler, logEvent, type EventQuery, type LogFn, type RequestEvent } from '../../../packages/accounts/src/handler.ts';
const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const fields='id,name,prefix,created_at,revoked_at,last_used_at,requests_total';
const origins=(Deno.env.get('SITE_ORIGINS')??'https://linkoi.dev,http://127.0.0.1:4323,http://localhost:4323,http://127.0.0.1:5173,http://localhost:5173').split(',').map(origin=>origin.trim()).filter(Boolean);
const functionLog:LogFn=(level,event,fields={})=>logEvent(level,event,{...fields,env:Deno.env.get('ENVIRONMENT')??'production',version:Deno.env.get('VERSION')??'dev'});
function checked<T>({data,error}:{data:T;error:unknown}):T {if(error)throw error;return data}
Deno.serve(accountHandler({
  async user(token){const {data,error}=await client.auth.getUser(token);return error?null:data.user?.id??null},
  async list(user){return checked(await client.from('linkoi_api_keys').select(fields).eq('user_id',user).order('created_at',{ascending:false}))??[]},
  async usage(user){
    const a=checked(await client.from('linkoi_accounts').select('monthly_limit,minute_limit,month_start,month_requests').eq('user_id',user).maybeSingle());
    const month=new Date().toISOString().slice(0,7)+'-01';
    return {monthly_limit:a?.monthly_limit??1000,minute_limit:a?.minute_limit??60,month_start:month,month_requests:a?.month_start===month?a.month_requests:0};
  },
  async series(user,days){
    const since=new Date(Date.now()-days*86400000).toISOString().slice(0,10);
    const daily=checked(await client.from('linkoi_usage_daily').select('day,key_id,requests,success,client_errors,server_errors,rate_limited,cache_hits,cache_misses,latency_ms_sum,latency_samples').eq('user_id',user).gte('day',since).order('day',{ascending:true}));
    const keys=checked(await client.from('linkoi_api_keys').select('id,name,prefix').eq('user_id',user));
    return {days:daily??[],keys:keys??[]};
  },
  async events(user,query:EventQuery){
    let request=client.from('linkoi_request_events').select('request_id,key_id,created_at,status,cache,latency_ms,error_code').eq('user_id',user).order('created_at',{ascending:false}).limit(query.limit);
    if(query.before)request=request.lt('created_at',query.before);
    if(query.keyId)request=request.eq('key_id',query.keyId);
    if(query.status!==undefined)request=request.eq('status',query.status);
    else if(query.statusClass==='success')request=request.gte('status',200).lt('status',300);
    else if(query.statusClass==='client')request=request.gte('status',400).lt('status',500);
    else if(query.statusClass==='server')request=request.gte('status',500).lt('status',600);
    else if(query.statusClass==='rate_limited')request=request.eq('status',429);
    return {events:checked(await request)??[]};
  },
  async issue(user,name,hash,prefix){return checked(await client.rpc('linkoi_issue_key',{p_user:user,p_name:name,p_hash:hash,p_prefix:prefix}))},
  async revoke(user,id){return (checked(await client.from('linkoi_api_keys').update({revoked_at:new Date().toISOString()}).eq('user_id',user).eq('id',id).is('revoked_at',null).select('id'))??[]).length===1},
  async authorize(hash,consume){return checked(await client.rpc('linkoi_authorize',{p_hash:hash,p_consume:consume}))},
  async recordRequest(event:RequestEvent){return checked(await client.rpc('linkoi_record_request',{p_request_id:event.request_id,p_key_id:event.key_id,p_status:event.status,p_cache:event.cache,p_latency_ms:event.latency_ms,p_error_code:event.error_code}))},
},{origins,log:functionLog,internalToken:Deno.env.get('INTERNAL_EVENT_TOKEN')}));

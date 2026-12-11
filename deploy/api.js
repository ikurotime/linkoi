const requestIdPattern=/^[A-Za-z0-9._-]{8,128}$/;
const urlPattern=/https?:\/\/[^\s"'<>]+/gi;
const redactText=value=>value.replace(urlPattern,'[redacted-url]');
const errorDetails=error=>error instanceof Error?{name:error.name,message:redactText(error.message)}:{name:'UnknownError',message:redactText(String(error))};
const requestIdFor=request=>{const incoming=request.headers.get('x-request-id')??request.headers.get('x-client-request-id');return incoming&&requestIdPattern.test(incoming)?incoming:crypto.randomUUID()};
const loggerFor=env=>(level,event,fields={})=>{const record={...fields,ts:new Date().toISOString(),level,service:'linkoi-gateway',env:env?.ENVIRONMENT??'unknown',version:env?.VERSION??'dev',event};const line=JSON.stringify(record);if(level==='error')console.error(line);else if(level==='warn')console.warn(line);else if(level==='info')console.info(line);else console.debug(line)};
export default {
  async fetch(request,env,ctx) {
    const url=new URL(request.url);
    const requestId=requestIdFor(request);
    const log=loggerFor(env);
    const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type,x-request-id,x-client-request-id','access-control-allow-methods':'GET,OPTIONS','access-control-expose-headers':'x-request-id,x-linkoi-cache,x-ratelimit-limit,x-ratelimit-remaining,retry-after'};
    const respond=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store',...cors,...headers,'x-request-id':requestId}});
    const background=promise=>{if(ctx&&typeof ctx.waitUntil==='function')ctx.waitUntil(promise);else void promise};
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'x-request-id':requestId}});
    if(request.method!=='GET'){log('warn','gateway.method_rejected',{request_id:requestId,method:request.method,route:url.pathname,status:405});return respond({error:'Method not allowed'},405,{allow:'GET, OPTIONS'})}
    if(!['/','/health'].includes(url.pathname)){log('warn','gateway.route_not_found',{request_id:requestId,method:request.method,route:url.pathname,status:404});return respond({error:'Not found'},404)}
    const authorization=request.headers.get('authorization')??'';
    const token=/^Bearer (\S+)$/i.exec(authorization)?.[1];
    if(!token){log('warn','gateway.auth_missing',{request_id:requestId,method:request.method,route:url.pathname,status:401});return respond({error:'API key required'},401)}
    if(url.pathname==='/'){
      try {const target=new URL(url.searchParams.get('url'));if(!['http:','https:'].includes(target.protocol))throw Error()}catch{log('warn','gateway.url_rejected',{request_id:requestId,status:400});return respond({error:'A valid HTTP or HTTPS url is required'},400)}
    }
    let quota;
    {
      try {
        const response=await fetch(`${env.ACCOUNTS_URL}/authorize?consume=${url.pathname==='/'}`,{method:'POST',headers:{authorization,apikey:env.SUPABASE_PUBLISHABLE_KEY,'x-request-id':requestId},signal:AbortSignal.timeout(8000),redirect:'manual'});
        quota=await response.json().catch(()=>({}));
        if(!quota||typeof quota!=='object')quota={};
        if(!response.ok){
          const status=[401,429].includes(response.status)?response.status:503;
          log(status===401?'warn':'error','gateway.authorization_failed',{request_id:requestId,status,upstream_status:response.status,reason:quota.reason??null});
          const headers={};
          const retryAfter=response.headers.get('retry-after');
          if(retryAfter)headers['retry-after']=retryAfter;
          return respond({error:response.status===401?'Invalid or revoked API key':quota.reason??'Account service unavailable'},status,headers);
        }
      }catch(error){log('error','gateway.authorization_failed',{request_id:requestId,status:503,error:errorDetails(error)});return respond({error:'Account service unavailable'},503)}
    }
    const recordRequest=async event=>{
      if(!env.ACCOUNTS_EVENT_SECRET||!quota?.key_id)return;
      try {
        const response=await fetch(`${env.ACCOUNTS_URL}/events`,{method:'POST',headers:{'content-type':'application/json',apikey:env.SUPABASE_PUBLISHABLE_KEY,'x-linkoi-internal-token':env.ACCOUNTS_EVENT_SECRET,'x-request-id':requestId},body:JSON.stringify({...event,request_id:requestId,key_id:String(quota.key_id)}),signal:AbortSignal.timeout(5000),redirect:'manual'});
        if(!response.ok)log('error','gateway.event_record_failed',{request_id:requestId,status:response.status});
      }catch(error){log('error','gateway.event_record_failed',{request_id:requestId,error:errorDetails(error)})}
    };
    if(!env.EXTRACTION_API_KEY){log('error','gateway.extraction_unconfigured',{request_id:requestId,status:503});return respond({error:'Extraction service unavailable'},503)}
    const controller=new AbortController();
    const configuredTimeout=Number(env.UPSTREAM_TIMEOUT_MS??15000);
    const timeoutMs=Number.isFinite(configuredTimeout)&&configuredTimeout>0?configuredTimeout:15000;
    const timer=setTimeout(()=>controller.abort(),timeoutMs);
    const extractionStarted=Date.now();
    try {
      const upstream=new Request(request,{headers:{accept:'application/json',authorization:`Bearer ${env.EXTRACTION_API_KEY}`,'x-request-id':requestId},signal:controller.signal});
      const response=await env.METADATA.fetch(upstream);
      const cache=response.headers.get('x-linkoi-cache')??null;
      const headers=new Headers(response.headers);
      for(const [key,value] of Object.entries(cors))headers.set(key,value);
      headers.set('cache-control','no-store');
      headers.set('x-request-id',requestId);
      if(quota?.limit!==undefined)headers.set('x-ratelimit-limit',String(quota.limit));
      if(quota?.remaining!==undefined)headers.set('x-ratelimit-remaining',String(quota.remaining));
      const duration=Date.now()-extractionStarted;
      log(response.status>=500?'error':'info','extract.completed',{request_id:requestId,method:request.method,route:url.pathname,status:response.status,cache,duration_ms:duration,quota_remaining:quota?.remaining??null});
      if(url.pathname==='/')background(recordRequest({status:response.status,cache,latency_ms:duration,error_code:response.status>=400?`http_${response.status}`:null}));
      return new Response(response.body,{status:response.status,headers});
    } catch(error) {
      const duration=Date.now()-extractionStarted;
      log('error','extract.failed',{request_id:requestId,status:502,duration_ms:duration,error:errorDetails(error)});
      if(url.pathname==='/')background(recordRequest({status:502,cache:'none',latency_ms:duration,error_code:'upstream_error'}));
      return respond({error:'Extraction service unavailable'},502);
    } finally {
      clearTimeout(timer);
    }
  }
};

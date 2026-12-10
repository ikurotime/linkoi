import { errorDetails, logEvent, type LogFn } from './logging.js';

export interface Store {
  user(token: string): Promise<string | null>;
  list(user: string): Promise<unknown[]>;
  usage(user: string): Promise<unknown>;
  issue(user: string, name: string, hash: string, prefix: string): Promise<Record<string, unknown>>;
  revoke(user: string, id: string): Promise<boolean>;
  authorize(hash: string, consume: boolean): Promise<{status: number; remaining?: number; limit?: number; retry_after?: number; reason?: string}>;
}

export interface HandlerOptions {
  origins?: string[];
  log?: LogFn;
}

const defaultOrigins = [
  'https://linkoi.dev',
  'http://127.0.0.1:4323',
  'http://localhost:4323',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
];

const requestIdPattern = /^[A-Za-z0-9._-]{8,128}$/;

export async function digest(value: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2,'0')).join('');
}

function newKey() {
  return 'lk_live_' + Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,'0')).join('');
}

function getRequestId(req: Request): string {
  const incoming = req.headers.get('x-request-id') ?? req.headers.get('x-client-request-id');
  return incoming && requestIdPattern.test(incoming) ? incoming : crypto.randomUUID();
}

export function accountHandler(store: Store, options: HandlerOptions = {}) {
  const allowedOrigins = new Set(options.origins ?? defaultOrigins);
  const log = options.log ?? logEvent;
  return async (req: Request): Promise<Response> => {
    const started = Date.now();
    const requestId = getRequestId(req);
    const origin = req.headers.get('origin');
    const method = req.method;
    const headers: Record<string,string> = {
      'content-type':'application/json',
      'cache-control':'no-store',
      'vary':'Origin',
      'x-request-id':requestId,
      'access-control-expose-headers':'x-request-id,retry-after',
      'access-control-allow-headers':'authorization,apikey,content-type,x-client-info,x-request-id,x-client-request-id',
      'access-control-allow-methods':'GET,POST,DELETE,OPTIONS',
      'access-control-max-age':'86400',
    };
    if (origin && allowedOrigins.has(origin)) headers['access-control-allow-origin'] = origin;
    const json = (body:unknown, status=200) => new Response(JSON.stringify(body), {status, headers});
    let route = '/';
    let userId: string | null = null;
    const finish = (body:unknown, status=200, event='accounts.request.completed', fields:Record<string, unknown>={}) => {
      log(status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info', event, {
        request_id:requestId,
        method,
        route,
        status,
        duration_ms:Date.now()-started,
        user_id:userId,
        ...fields,
      });
      return json(body,status);
    };
    if (req.method==='OPTIONS') return new Response(null,{status:204,headers});
    const token=/^Bearer (\S+)$/i.exec(req.headers.get('authorization')??'')?.[1];
    if(!token) return finish({error:'Unauthorized'},401,'accounts.auth.missing');
    try {
      const path=new URL(req.url).pathname.split('/linkoi-accounts')[1]||'/';
      route = path;
      if(path==='/authorize' && req.method==='POST') {
        if(!/^lk_live_[0-9a-f]{64}$/.test(token)) return finish({error:'Invalid API key'},401,'accounts.auth.invalid_key');
        const consume=new URL(req.url).searchParams.get('consume')!=='false';
        const result=await store.authorize(await digest(token),consume);
        if(result.retry_after)headers['retry-after']=String(result.retry_after);
        return finish(result,result.status,'accounts.authorize',{consume,reason:result.reason??null});
      }
      const user=await store.user(token);
      if(!user) return finish({error:'Unauthorized'},401,'accounts.auth.invalid_session');
      userId = user;
      if(path==='/keys' && req.method==='GET') {
        const keys=await store.list(user);
        return finish({keys},200,'accounts.keys.listed',{key_count:keys.length});
      }
      if(path==='/usage' && req.method==='GET') return finish(await store.usage(user),200,'accounts.usage.read');
      if(path==='/keys' && req.method==='POST') {
        const text=await req.text();
        if(text.length>1024)return finish({error:'Request too large'},413,'accounts.keys.rejected',{reason:'body_too_large'});
        let body;try{body=JSON.parse(text)}catch{return finish({error:'Invalid JSON'},400,'accounts.keys.rejected',{reason:'invalid_json'})}
        const name=typeof body?.name==='string'?body.name.trim():'';
        if(!name||name.length>64)return finish({error:'Use a name between 1 and 64 characters'},400,'accounts.keys.rejected',{reason:'invalid_name'});
        const key=newKey();
        const record=await store.issue(user,name,await digest(key),key.slice(0,16));
        if(record.error==='key_limit')return finish({error:'You can have up to 10 active keys'},409,'accounts.keys.limit');
        return finish({...record,key},201,'accounts.keys.created',{key_id:record.id});
      }
      const id=/^\/keys\/([0-9a-f-]{36})$/.exec(path)?.[1];
      if(id && req.method==='DELETE') {
        if(await store.revoke(user,id)) return finish({revoked:true},200,'accounts.keys.revoked',{key_id:id});
        return finish({error:'Key not found'},404,'accounts.keys.not_found',{key_id:id});
      }
      return finish({error:'Not found'},404,'accounts.route.not_found');
    } catch(error) {
      log('error','accounts.request.failed',{
        request_id:requestId,
        method,
        route,
        status:503,
        duration_ms:Date.now()-started,
        user_id:userId,
        error:errorDetails(error),
      });
      return json({error:'Account service unavailable'},503);
    }
  };
}

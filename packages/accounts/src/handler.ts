export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFields = Record<string, unknown>;
export type LogFn = (level: LogLevel, event: string, fields?: LogFields) => void;

const sensitiveKeys = new Set([
  'authorization',
  'apikey',
  'api_key',
  'cookie',
  'set-cookie',
  'token',
  'access_token',
  'refresh_token',
  'key',
  'key_hash',
  'hash',
  'password',
  'secret',
  'url',
  'href',
  'target',
  'canonical',
]);

const urlPattern = /https?:\/\/[^\s"'<>]+/gi;

export function redactText(value: string): string {
  return value.replace(urlPattern, '[redacted-url]');
}

function redactValue(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') return redactText(value);
  if (Array.isArray(value)) return value.map((item) => redactValue(item, seen));
  if (value && typeof value === 'object') {
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = sensitiveKeys.has(key.toLowerCase()) ? '[redacted]' : redactValue(item, seen);
    }
    return output;
  }
  return value;
}

export function redact(fields: LogFields): LogFields {
  return redactValue(fields, new WeakSet()) as LogFields;
}

export function errorDetails(error: unknown): LogFields {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: redactText(error.message),
      stack: error.stack ? redactText(error.stack) : null,
    };
  }
  return { name: 'UnknownError', message: redactText(String(error)) };
}

export function logEvent(level: LogLevel, event: string, fields: LogFields = {}): void {
  const record = {
    ...redact(fields),
    ts: new Date().toISOString(),
    level,
    service: 'linkoi-accounts',
    event,
  };
  const line = JSON.stringify(record);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else if (level === 'info') console.info(line);
  else console.debug(line);
}

export interface RequestEvent {
  request_id: string;
  key_id: string;
  status: number;
  cache: string | null;
  latency_ms: number;
  error_code: string | null;
}

export type StatusClass = 'success' | 'client' | 'server' | 'rate_limited';

export interface EventQuery {
  limit: number;
  before?: string;
  status?: number;
  statusClass?: StatusClass;
  keyId?: string;
}

export interface Store {
  user(token: string): Promise<string | null>;
  list(user: string): Promise<unknown[]>;
  usage(user: string): Promise<unknown>;
  series(user: string, days: number): Promise<unknown>;
  events(user: string, query: EventQuery): Promise<unknown>;
  issue(user: string, name: string, hash: string, prefix: string): Promise<Record<string, unknown>>;
  revoke(user: string, id: string): Promise<boolean>;
  authorize(hash: string, consume: boolean): Promise<{status: number; remaining?: number; limit?: number; retry_after?: number; reason?: string; key_id?: string}>;
  recordRequest(event: RequestEvent): Promise<unknown>;
}

export interface HandlerOptions {
  origins?: string[];
  log?: LogFn;
  internalToken?: string;
}

const defaultOrigins = [
  'https://linkoi.dev',
  'http://127.0.0.1:4323',
  'http://localhost:4323',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
];

const requestIdPattern = /^[A-Za-z0-9._-]{8,128}$/;
const uuidPattern = /^[0-9a-f-]{36}$/;
const cacheValues = new Set(['hit', 'stale', 'miss', 'bypass', 'none']);
const statusClasses = new Set<StatusClass>(['success', 'client', 'server', 'rate_limited']);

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseRequestEvent(body: unknown): RequestEvent | null {
  if (!isRecord(body)) return null;
  const requestId = body.request_id;
  const keyId = body.key_id;
  const status = body.status;
  const latency = body.latency_ms;
  const cache = body.cache === undefined || body.cache === null ? null : body.cache;
  const errorCode = body.error_code === undefined || body.error_code === null ? null : body.error_code;
  if (typeof requestId !== 'string' || !requestIdPattern.test(requestId)) return null;
  if (typeof keyId !== 'string' || !uuidPattern.test(keyId)) return null;
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599) return null;
  if (typeof latency !== 'number' || !Number.isInteger(latency) || latency < 0 || latency > 300000) return null;
  if (cache !== null && (typeof cache !== 'string' || !cacheValues.has(cache))) return null;
  if (errorCode !== null && (typeof errorCode !== 'string' || errorCode.length < 1 || errorCode.length > 64)) return null;
  return { request_id: requestId, key_id: keyId, status, cache, latency_ms: latency, error_code: errorCode };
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
    const path=new URL(req.url).pathname.split('/linkoi-accounts')[1]||'/';
    route = path;
    try {
      if(path==='/events' && req.method==='POST') {
        const provided=req.headers.get('x-linkoi-internal-token');
        if(!options.internalToken || provided!==options.internalToken) return finish({error:'Unauthorized'},401,'accounts.internal.unauthorized');
        const text=await req.text();
        if(text.length>1024)return finish({error:'Request too large'},413,'accounts.events.rejected',{reason:'body_too_large'});
        let body;try{body=JSON.parse(text)}catch{return finish({error:'Invalid JSON'},400,'accounts.events.rejected',{reason:'invalid_json'})}
        const event=parseRequestEvent(body);
        if(!event)return finish({error:'Invalid request event'},400,'accounts.events.rejected',{reason:'invalid_event'});
        const result=await store.recordRequest(event);
        if(isRecord(result) && typeof result.user_id==='string') userId=result.user_id;
        return finish(result,200,'accounts.request.recorded',{key_id:event.key_id,status_code:event.status});
      }
      const token=/^Bearer (\S+)$/i.exec(req.headers.get('authorization')??'')?.[1];
      if(!token) return finish({error:'Unauthorized'},401,'accounts.auth.missing');
      if(path==='/authorize' && req.method==='POST') {
        if(!/^lk_live_[0-9a-f]{64}$/.test(token)) return finish({error:'Invalid API key'},401,'accounts.auth.invalid_key');
        const consume=new URL(req.url).searchParams.get('consume')!=='false';
        const result=await store.authorize(await digest(token),consume);
        if(result.retry_after)headers['retry-after']=String(result.retry_after);
        return finish(result,result.status,'accounts.authorize',{consume,reason:result.reason??null,key_id:result.key_id??null});
      }
      const user=await store.user(token);
      if(!user) return finish({error:'Unauthorized'},401,'accounts.auth.invalid_session');
      userId = user;
      if(path==='/keys' && req.method==='GET') {
        const keys=await store.list(user);
        return finish({keys},200,'accounts.keys.listed',{key_count:keys.length});
      }
      if(path==='/usage' && req.method==='GET') return finish(await store.usage(user),200,'accounts.usage.read');
      if(path==='/usage/series' && req.method==='GET') {
        const raw=new URL(req.url).searchParams.get('days');
        const days=raw===null?30:Number(raw);
        if(!Number.isInteger(days)||days<1||days>90) return finish({error:'days must be between 1 and 90'},400,'accounts.usage.rejected',{reason:'invalid_days'});
        return finish(await store.series(user,days),200,'accounts.usage.series',{days});
      }
      if(path==='/events' && req.method==='GET') {
        const params=new URL(req.url).searchParams;
        const rawLimit=Number(params.get('limit')??50);
        const limit=Number.isInteger(rawLimit)?Math.min(Math.max(rawLimit,1),100):50;
        const statusRaw=params.get('status');
        const status=statusRaw===null?undefined:Number(statusRaw);
        if(status!==undefined && (!Number.isInteger(status)||status<100||status>599)) return finish({error:'Invalid status'},400,'accounts.events.rejected',{reason:'invalid_status'});
        const statusClassRaw=params.get('status_class');
        const statusClass=statusClassRaw===null?undefined:statusClassRaw;
        if(statusClass!==undefined && !statusClasses.has(statusClass as StatusClass)) return finish({error:'Invalid status class'},400,'accounts.events.rejected',{reason:'invalid_status_class'});
        const keyId=params.get('key_id')??undefined;
        if(keyId!==undefined && !uuidPattern.test(keyId)) return finish({error:'Invalid key id'},400,'accounts.events.rejected',{reason:'invalid_key_id'});
        const before=params.get('before')??undefined;
        if(before!==undefined && Number.isNaN(Date.parse(before))) return finish({error:'Invalid before cursor'},400,'accounts.events.rejected',{reason:'invalid_before'});
        return finish(await store.events(user,{limit,before,status,statusClass:statusClass as StatusClass|undefined,keyId}),200,'accounts.events.listed');
      }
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

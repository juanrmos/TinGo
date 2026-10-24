import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { IdentityError, type AuthThrottle, type Principal } from '../application/identity/contracts.ts';
import type { createIdentityService } from '../application/identity/identity-service.ts';
import { publicHeaders } from './http.ts';
import { requireIdentityCapability } from '../application/identity/identity-service.ts';
import { accountOperation, handleAccountOperation, type AccountService } from './identity/account-http.ts';
import { OwnershipError } from '../application/catalog/ownership-service.ts';
import { ownershipOperation, handleOwnershipOperation, type OwnershipService } from './catalog/ownership-http.ts';
import { ContentError } from '../application/catalog/content-service.ts';
import { contentOperation, handleContentOperation, type ContentServices } from './catalog/content-http.ts';
import { MediaError } from '../application/catalog/media-service.ts';
import { mediaOperation, handleMediaOperation, type MediaService } from './catalog/media-http.ts';
import { ownerBusinessProjection, type OwnerBusinessService } from './catalog/owner-business-http.ts';
import { PriceReportError } from '../application/catalog/price-report-service.ts';
import { priceReportOperation, handlePriceReportOperation, type PriceReportService } from './catalog/price-report-http.ts';
import type { createDashboardService } from '../application/catalog/dashboard-service.ts';
import { removalOperation, removalProjection, type RemovalService } from './catalog/removal-http.ts';
import { directoryOperation, readDirectory } from './catalog/management-directory-http.ts';

const sessionName='__Host-tingo_session',csrfName='__Host-tingo_csrf';
const cookieOptions='Path=/; Secure; HttpOnly; SameSite=Lax';
const operations=new Set(['auth/csrf','auth/login','auth/session','auth/password','auth/reauthenticate','auth/logout']);
type Identity = Pick<ReturnType<typeof createIdentityService>,'login'|'session'|'logout'|'reauthenticate'|'changeOwnPassword'>;
interface AuthDependencies { origin: string; secret: string; identity: Identity; throttle: AuthThrottle; accounts?: AccountService; ownership?: OwnershipService; content?: ContentServices; media?: MediaService; ownerBusinesses?: OwnerBusinessService; priceReports?: PriceReportService; dashboard?: ReturnType<typeof createDashboardService>; removals?: RemovalService; now?: ()=>number }

class AuthHttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter?: number;
  constructor(status: number,code: string,retryAfter?: number) {
    super(code);this.status=status;this.code=code;this.retryAfter=retryAfter;
  }
}

function cookies(request: Request) {
  const source=request.headers.get('Cookie')??'';
  if (source.length>8192) throw new AuthHttpError(400,'invalid_input');
  const found=new Map<string,string>();
  for (const part of source.split(';')) {
    const separator=part.indexOf('='),name=part.slice(0,separator).trim();
    if (separator<0 || ![sessionName,csrfName].includes(name)) continue;
    const value=part.slice(separator+1).trim();
    if (found.has(name) || !value || value.length>200 || !/^[A-Za-z0-9_.-]+$/.test(value)) throw new AuthHttpError(400,'invalid_input');
    found.set(name,value);
  }
  const session=found.get(sessionName);
  if (session && !/^[A-Za-z0-9_-]{43}$/.test(session)) throw new AuthHttpError(400,'invalid_input');
  return { session,csrf:found.get(csrfName) };
}

function response(status: number,value?: unknown) {
  const headers=publicHeaders();
  headers.set('Cache-Control','no-store');
  headers.set('Pragma','no-cache');
  if (value!==undefined) headers.set('Content-Type','application/json; charset=utf-8');
  return new Response(value===undefined?null:JSON.stringify(value),{status,headers});
}

async function jsonBody(request: Request, fields: readonly string[]): Promise<Record<string, string>>;
async function jsonBody(request: Request, fields: readonly string[], structured: true, maxBytes?: number): Promise<Record<string, unknown>>;
async function jsonBody(request: Request,fields: readonly string[], structured = false, maxBytes = 8192) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type')??'')) throw new AuthHttpError(415,'unsupported_media_type');
  if (request.headers.has('Content-Encoding') && request.headers.get('Content-Encoding')!=='identity') throw new AuthHttpError(415,'unsupported_media_type');
  const length=request.headers.get('Content-Length');
  if (length!==null && (!/^\d+$/.test(length) || Number(length)>maxBytes)) throw new AuthHttpError(413,'body_too_large');
  if (!request.body) throw new AuthHttpError(400,'invalid_input');
  const reader=request.body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline=new Promise<never>((_,reject)=>{ timer=setTimeout(()=>reject(new AuthHttpError(408,'request_timeout')),5000); });
  try {
    let size=0;
    const chunks: Uint8Array[]=[];
    while (true) {
      const chunk=await Promise.race([reader.read(),deadline]);
      if (chunk.done) break;
      size+=chunk.value.byteLength;
      if (size>maxBytes) throw new AuthHttpError(413,'body_too_large');
      chunks.push(chunk.value);
    }
    let value: unknown;
    try { value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))); }
    catch { throw new AuthHttpError(400,'invalid_input'); }
    if (!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).length!==fields.length ||
        Object.keys(value).some((field)=>!fields.includes(field)) ||
        (!structured && fields.some((field)=>typeof (value as Record<string,unknown>)[field]!=='string' ||
          !(value as Record<string,string>)[field].length || (value as Record<string,string>)[field].length>(field==='email'?254:256)))) {
      throw new AuthHttpError(400,'invalid_input');
    }
    return value as Record<string,string>;
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(()=>{});
  }
}

const account=(principal: Principal)=>({ id:principal.accountId,role:principal.role,passwordChangeRequired:principal.restricted });
const same=(left: string,right: string)=>{
  if (left.length!==right.length) return false;
  const a=Buffer.from(left),b=Buffer.from(right);
  return a.length===b.length && timingSafeEqual(a,b);
};

export function createAuthHttp({origin,secret,identity,throttle,accounts,ownership,content,media,ownerBusinesses,priceReports,dashboard,removals,now=Date.now}: AuthDependencies) {
  if (!/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(secret)) throw new Error('Invalid authentication secret');
  const key=Buffer.from(secret,'base64url');
  const mac=(scope: string,value: string)=>createHmac('sha256',key).update(scope+'\0'+value).digest('base64url');
  const binding=(session?: string)=>session?createHash('sha256').update(session).digest('hex'):'';
  const sign=(payload: string,session?: string)=>mac('csrf',payload+'.'+binding(session));
  function csrfToken(session?: string) {
    const payload=Math.floor(now()/1000)+'.'+randomBytes(32).toString('base64url');
    return payload+'.'+sign(payload,session);
  }
  function originCheck(request: Request,mutation: boolean) {
    // The installed Astro Node adapter trusts X-Forwarded-For when constructing
    // clientAddress. Until a trusted ingress policy exists, reject forwarded
    // authentication requests instead of accepting an attacker-selected bucket.
    if (['X-Forwarded-For','Forwarded','X-Real-IP'].some((name)=>request.headers.has(name))) throw new AuthHttpError(403,'untrusted_proxy');
    const source=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
    if ((mutation && source!==origin) || (source!==null && source!==origin) ||
        (site!==null && !['same-origin','none'].includes(site))) throw new AuthHttpError(403,'csrf_failed');
  }
  function csrfCheck(request: Request,values: ReturnType<typeof cookies>) {
    const token=request.headers.get('X-CSRF-Token')??'';
    if (!values.csrf || !same(token,values.csrf) || !/^\d{1,12}\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(token)) throw new AuthHttpError(403,'csrf_failed');
    const [issued,nonce,signature]=token.split('.'),age=now()/1000-Number(issued);
    if (age<0 || age>=900 || !same(signature,sign(issued+'.'+nonce,values.session))) throw new AuthHttpError(403,'csrf_failed');
  }
  function sessionResponse(principal: Principal,token: string) {
    const csrf=csrfToken(token),result=response(200,{account:account(principal),csrfToken:csrf});
    result.headers.append('Set-Cookie',`${sessionName}=${token}; ${cookieOptions}`);
    result.headers.append('Set-Cookie',`${csrfName}=${csrf}; ${cookieOptions}; Max-Age=900`);
    return result;
  }
  let costly=0;
  let uploads=0;
  async function limited<T>(accountIdentity: string,peer: string,operation: ()=>Promise<T>) {
    if (!isIP(peer)) throw new AuthHttpError(503,'temporarily_unavailable');
    if (costly>=4) throw new AuthHttpError(429,'rate_limited',1);
    costly++;
    try {
      const accountKey=createHmac('sha256',key).update('auth-account\0'+accountIdentity).digest('hex');
      const ipKey=createHmac('sha256',key).update('auth-ip\0'+peer).digest('hex');
      const attempt=await throttle.begin(accountKey,ipKey);
      if (!attempt.id) throw new AuthHttpError(429,'rate_limited',Math.max(1,attempt.retryAfter));
      let value: T;
      try { value=await operation(); }
      catch (error) {
        // Count password failures. Non-credential failures release reservations.
        await throttle.finish(attempt.id,error instanceof IdentityError && error.code==='invalid_credentials'?false:true);
        throw error;
      }
      await throttle.finish(attempt.id,true);
      return value;
    } finally { costly--; }
  }
  return {
    async handle(request: Request,path: string,peer: string) {
      try {
        const directoryRoute = directoryOperation(path,request.method);
        const directory = directoryRoute && (directoryRoute.kind==='accounts'?accounts:ownership) ? directoryRoute : undefined;
        const managed = accounts ? accountOperation(path) : undefined;
        const proposal = ownership ? ownershipOperation(path) : undefined;
        const editorial = content ? contentOperation(path) : undefined;
        const image = media ? mediaOperation(path) : undefined;
        const ownerLookup = ownerBusinesses && path==='owner/businesses';
        const report = priceReports ? priceReportOperation(path) : undefined;
        const overview = dashboard && path==='admin/dashboard';
        const removal = removals && removalOperation(path);
        if (!operations.has(path) && !directory && !managed && !proposal && !editorial && !image && !ownerLookup && !report && !overview && !removal) return response(404,{error:{code:'not_found'}});
        const read=Boolean(directory)||path==='auth/csrf'||path==='auth/session'||Boolean(ownerLookup)||Boolean(overview)||Boolean(removal)||Boolean((managed || proposal || editorial || image || report) && request.method==='GET');
        const method=directory?'GET':managed?.method??proposal?.method??editorial?.method??image?.method??report?.method??(read?'GET':'POST');
        if (!method.split(', ').includes(request.method)) { const result=response(405,{error:{code:'method_not_allowed'}});result.headers.set('Allow',method);return result; }
        const url=new URL(request.url);
        if (directory && [...url.searchParams.keys()].some((key)=>!directory.fields.includes(key) || url.searchParams.getAll(key).length!==1)) throw new AuthHttpError(400,'invalid_input');
        if (report && url.search) {
          const fields = read && report.kind==='staff' ? ['after','state'] : read && report.kind==='owner' ? ['after'] : [];
          if ([...url.searchParams.keys()].some((key)=>!fields.includes(key) || url.searchParams.getAll(key).length!==1)) throw new AuthHttpError(400,'invalid_input');
        }
        if (overview && ([...url.searchParams.keys()].length!==2 || ['from','to'].some((key)=>url.searchParams.getAll(key).length!==1))) throw new AuthHttpError(400,'invalid_input');
        if (!directory && !overview && !report && url.search && !(ownerLookup && [...url.searchParams.keys()].length===1 && url.searchParams.has('after')) && !((editorial?.kind==='catalog' || image?.kind==='collection' && read) && [...url.searchParams.keys()].length===1 && url.searchParams.has('q'))) throw new AuthHttpError(400,'invalid_input');
        originCheck(request,!read);
        const values=cookies(request);
        if (directory) {
          if (!values.session) throw new IdentityError('session_required');
          requireIdentityCapability(await identity.session(values.session,'passive'),directory.kind==='accounts'?'accounts':'catalog',now());
          return response(200,await readDirectory(directory,values.session,url.searchParams,accounts,ownership));
        }
        if (removal) {
          if (!values.session) throw new IdentityError('session_required');
          requireIdentityCapability(await identity.session(values.session,'passive'),'removals',now());
          return response(200,await removalProjection(removals!,values.session,removal));
        }
        if (overview) {
          if (!values.session) throw new IdentityError('session_required');
          requireIdentityCapability(await identity.session(values.session,'passive'),'dashboard',now());
          return response(200,await dashboard!.read(values.session,url.searchParams.get('from')!,url.searchParams.get('to')!));
        }
        if (report) {
          if (!read) csrfCheck(request,values);
          if (!values.session) throw new IdentityError('session_required');
          const capability=report.kind==='owner'||report.kind==='context'?'owner_reports':'catalog';
          requireIdentityCapability(await identity.session(values.session,'passive'),capability,now());
          const body=read?{}:await jsonBody(request,report.fields,true);
          if (!read) requireIdentityCapability(await identity.session(values.session,'interaction'),capability,now());
          const result=await handlePriceReportOperation(priceReports!,report,values.session,request.method,body,url.searchParams);
          return response(result.status,result.value);
        }
        if (ownerLookup) {
          if (!values.session) throw new IdentityError('session_required');
          requireIdentityCapability(await identity.session(values.session,'passive'),'owner_pages',now());
          return response(200,await ownerBusinessProjection(ownerBusinesses!,values.session,url.searchParams.get('after')));
        }
        if (image) {
          if (!read) csrfCheck(request,values);
          if (!values.session) throw new IdentityError('session_required');
          const capability=image.kind==='decision'?'approval':'catalog';
          requireIdentityCapability(await identity.session(values.session,'passive'),capability,now());
          if (image.kind==='bytes' && uploads>=2) throw new AuthHttpError(429,'rate_limited',2);
          if (image.kind==='bytes') uploads++;
          try {
            const body=read || image.kind==='bytes'?{}:await jsonBody(request,image.fields,true);
            if (!read) requireIdentityCapability(await identity.session(values.session,'interaction'),capability,now());
            const result=await handleMediaOperation(media!,image,values.session,request,body);
            if ('response' in result && result.response) return result.response;
            const output=response(result.status,result.value);
            if ('location' in result && result.location) output.headers.set('Location',result.location);
            return output;
          } finally {
            if (image.kind==='bytes') { uploads--; if (!request.bodyUsed) void request.body?.cancel().catch(()=>{}); }
          }
        }
        if (editorial) {
          if (!read) csrfCheck(request,values);
          if (!values.session) throw new IdentityError('session_required');
          const capability=editorial.kind==='decision'?'approval':'catalog';
          requireIdentityCapability(await identity.session(values.session,'passive'),capability,now());
          const body=read?{}:await jsonBody(request,editorial.fields,true,editorial.kind==='members'?262144:8192);
          if (!read) requireIdentityCapability(await identity.session(values.session,'interaction'),capability,now());
          const result=await handleContentOperation(content!,editorial,values.session,body,url.searchParams.get('q')??'');
          const output=response(result.status,result.value);
          if ('location' in result && result.location) output.headers.set('Location',result.location);
          return output;
        }
        if (proposal) {
          if (!read) csrfCheck(request,values);
          if (!values.session) throw new IdentityError('session_required');
          const capability=proposal.kind==='decision'?'ownership_transfer':'catalog';
          requireIdentityCapability(await identity.session(values.session,'passive'),capability,now());
          const body=read?{}:await jsonBody(request,proposal.fields,true);
          if (!read) requireIdentityCapability(await identity.session(values.session,'interaction'),capability,now());
          const result=await handleOwnershipOperation(ownership!,proposal,values.session,body);
          const output=response(result.status,result.value);
          if ('location' in result && result.location) output.headers.set('Location',result.location);
          return output;
        }
        if (managed) {
          if (!read) csrfCheck(request,values);
          if (!values.session) throw new IdentityError('session_required');
          const principal=await identity.session(values.session,'passive');
          requireIdentityCapability(principal,'accounts',now());
          const body=read?{}:await jsonBody(request,managed.fields);
          const operation=async()=>{
            // Both the application guard and the SQL transaction recheck authority.
            if (!read) {
              requireIdentityCapability(await identity.session(values.session!,'interaction'),'accounts',now());
            }
            return handleAccountOperation(accounts!,managed,request.method,values.session!,body);
          };
          const result=managed.kind==='create'||managed.kind==='reset'
            ? await limited('account:'+principal.accountId,peer,operation) : await operation();
          const output=response(result.status,result.value);
          if ('location' in result && result.location) output.headers.set('Location',result.location);
          return output;
        }
        if (path==='auth/csrf') {
          const csrf=csrfToken(values.session),result=response(200,{csrfToken:csrf});
          result.headers.append('Set-Cookie',`${csrfName}=${csrf}; ${cookieOptions}; Max-Age=900`);
          return result;
        }
        if (path==='auth/session') {
          if (!values.session) throw new IdentityError('session_required');
          return response(200,{account:account(await identity.session(values.session,'passive'))});
        }
        csrfCheck(request,values);
        if (path==='auth/logout') {
          await jsonBody(request,[]);
          if (values.session) await identity.logout(values.session);
          const result=response(204);
          for (const name of [sessionName,csrfName]) result.headers.append('Set-Cookie',`${name}=; ${cookieOptions}; Max-Age=0`);
          return result;
        }
        if (path==='auth/login') {
          const body=await jsonBody(request,['email','password']);
          const canonical=await throttle.canonicalEmail(body.email);
          const result=await limited('email:'+canonical,peer,()=>identity.login(body.email,body.password,values.session));
          return sessionResponse(result.principal,result.token);
        }
        if (!values.session) throw new IdentityError('session_required');
        const body=await jsonBody(request,path==='auth/password'?['currentPassword','newPassword']:['password']);
        const principal=await identity.session(values.session,'passive');
        if (path==='auth/reauthenticate' && principal.restricted) throw new IdentityError('password_change_required');
        if (path==='auth/password') {
          const result=await limited('account:'+principal.accountId,peer,()=>identity.changeOwnPassword(values.session!,body.currentPassword,body.newPassword));
          return sessionResponse(result.principal,result.token);
        }
        await limited('account:'+principal.accountId,peer,()=>identity.reauthenticate(values.session!,body.password));
        return response(204);
      } catch (error) {
        if (error instanceof PriceReportError) {
          const status=error.code==='session_required'?401:error.code==='not_found'?404:
            ['conflict','stale_public_base'].includes(error.code)?409:error.code==='quota_exceeded'?429:error.code==='invalid_input'?422:403;
          return response(status,{error:{code:error.code}});
        }
        if (error instanceof AuthHttpError) {
          const result=response(error.status,{error:{code:error.code}});
          if (error.retryAfter) result.headers.set('Retry-After',String(error.retryAfter));
          return result;
        }
        if (error instanceof MediaError) {
          const status=error.code==='session_required'?401:error.code==='not_found'?404:error.code==='conflict'?409:
            error.code==='quota_exceeded'?429:error.code==='body_too_large'?413:error.code==='request_timeout'?408:
            error.code==='unsupported_media_type'?415:error.code==='temporarily_unavailable'?503:
            ['forbidden','password_change_required','reauthentication_required'].includes(error.code)?403:422;
          return response(status,{error:{code:error.code}});
        }
        if (error instanceof IdentityError || error instanceof OwnershipError || error instanceof ContentError) {
          const status=error.code==='invalid_input'?422:['session_required','invalid_credentials'].includes(error.code)?401:
            error.code==='not_found'?404:['conflict','email_in_use','last_administrator','assignment_conflict','stale_public_base','blocked_request'].includes(error.code)?409:
            ['invalid_owner','empty_request','unsupported_request','invalid_publication','category_in_use','logical_id_conflict','public_id_conflict'].includes(error.code)?422:403;
          return response(status,{error:{code:error.code}});
        }
        return response(503,{error:{code:'temporarily_unavailable'}});
      }
    },
  };
}

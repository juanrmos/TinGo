import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,rm } from 'node:fs/promises';
import { resolve,sep } from 'node:path';
import { serverConfig } from '../../../src/config/server.ts';
import { jsonResponse,failure } from '../../../src/server/http.ts';
import { readApprovedImage } from '../../../src/infrastructure/media/approved-images.ts';
import { parsePublicCatalog,publicText } from '../../../src/application/catalog/public-catalog.ts';
import { loadCatalog } from '../../../src/infrastructure/http/load-catalog.ts';
import { categories,usePublishedCategories } from '../../../src/config/categories.ts';
import { ALL } from '../../../src/server/routes/api.ts';
import { directionsUrl } from '../../../src/domain/navigation/directions.ts';

const detail=()=>({ id:'public-place',version:'2',categoryId:'dynamic-category',kind:'attraction',latitude:-9.295,longitude:-75.995,
  arrivalLatitude:-9.295,arrivalLongitude:-75.995,address:null,admissionMode:'free',sourceCheckedOn:'2026-10-22',verifiedAt:null,
  texts:[{ locale:'es',name:'Synthetic name',description:'Synthetic description',visitNotes:null,access:null,hours:null,admission:null,stayNote:null }],
  contacts:[],images:[],sources:[],bookingUrl:null,menuSections:[],items:[],features:[] });
test('public mapping strips nested private additions and preserves explicit Spanish fallback',()=>{
  const place=detail();place.ownerEmail='private@example.invalid';place.texts[0].password_hash='secret';
  const catalog=parsePublicCatalog({ revision:'9007199254740993',categories:[{ id:'dynamic-category',es:'Synthetic',en:'Synthetic',icon:'pin',ownerId:'private' }],details:[place],private:'secret' });
  assert.equal(catalog.revision,'9007199254740993');
  assert.equal(JSON.stringify(catalog).includes('secret'),false);assert.equal(JSON.stringify(catalog).includes('private'),false);
  assert.deepEqual(publicText(catalog.details[0].texts,'description','en'),{ text:'Synthetic description',lang:'es' });
  assert.equal(catalog.places[0].categoryId,'dynamic-category');
  assert.equal(new URL(directionsUrl({ ...catalog.places[0],arrival:{ latitude:-9.296,longitude:-75.996 } })).searchParams.get('destination'),'-9.296,-75.996');
  const unsafe=detail();unsafe.bookingUrl='javascript:alert(1)';
  assert.throws(()=>parsePublicCatalog({ revision:'1',categories:catalog.categories,details:[unsafe] }),/Invalid public URL/);
});
test('runtime configuration requires an explicit matching target finite pool and safe TLS settings',()=>{
  const config={ TINGO_DATABASE_URL:'postgresql://synthetic@127.0.0.1/synthetic',TINGO_DATABASE_NAME:'synthetic',TINGO_ORIGIN:'https://tingo.example' };
  assert.equal(serverConfig(config).max,4);assert.equal(serverConfig(config).ssl,false);
  for (const values of [{},{ ...config,TINGO_DATABASE_NAME:'other' },{ ...config,TINGO_DATABASE_URL:config.TINGO_DATABASE_URL+'?sslmode=disable' },
    { ...config,TINGO_POOL_MAX:'0' },{ ...config,TINGO_POOL_MAX:'11' },{ ...config,TINGO_ORIGIN:'https://tingo.example/path' },{ ...config,TINGO_ORIGIN:'http://public.example' }]) assert.throws(()=>serverConfig(values));
  assert.deepEqual(serverConfig({ ...config,TINGO_DATABASE_URL:'postgresql://synthetic@database.example/synthetic' }).ssl,{ rejectUnauthorized:true });
});
test('HTTP validators revalidate content and preserve HEAD 304 and no-store errors',async()=>{
  const response=jsonResponse(new Request('https://tingo.example/catalog.json'),{ revision:'1' });
  const tag=response.headers.get('ETag');
  const cached=jsonResponse(new Request('https://tingo.example/catalog.json',{ headers:{ 'If-None-Match':`"other", W/${tag}` } }),{ revision:'1' });
  assert.equal(cached.status,304);assert.equal(await cached.text(),'');
  assert.equal(jsonResponse(new Request('https://tingo.example/catalog.json',{ headers:{ 'If-None-Match':tag } }),{ revision:'2' }).status,200);
  assert.equal(await jsonResponse(new Request('https://tingo.example/catalog.json',{ method:'HEAD' }),{}).text(),'');
  const unavailable=failure(new Request('https://tingo.example'),503,'temporarily_unavailable');
  assert.equal(unavailable.headers.get('Cache-Control'),'no-store');assert.equal(unavailable.headers.has('ETag'),false);
});
test('connected discovery accepts approved dynamic categories without leaking unrecognized properties',async()=>{
  const previous=categories;
  try {
    const places=await loadCatalog(new AbortController().signal,async(path)=>{
      assert.equal(path,'/api/v1/public/catalog/');return Response.json({ categories:[{ id:'dynamic-category',es:'Synthetic',en:'Synthetic',icon:'landmark' }],places:[{ id:'published',name:'Synthetic',latitude:-9.295,longitude:-75.995,categoryId:'dynamic-category',private:'secret' }] });
    },true);
    assert.equal(places[0].categoryId,'dynamic-category');assert.equal('private' in places[0],false);
  } finally { usePublishedCategories(previous); }
});
test('public-only router exposes no login or management operations and rejects unsupported queries',async(t)=>{
  const enabled=process.env.TINGO_AUTH_ENABLED;
  process.env.TINGO_AUTH_ENABLED='0';
  t.after(()=>{ if(enabled===undefined)delete process.env.TINGO_AUTH_ENABLED;else process.env.TINGO_AUTH_ENABLED=enabled; });
  const route=(path,method='GET')=>ALL({ request:new Request(`https://tingo.example/api/v1/${path}`,{ method }),params:{ path } });
  assert.equal((await route('auth/session')).status,404);
  assert.equal((await route('auth/login','POST')).status,405);
  assert.equal((await route('manage/change-requests')).status,404);
  assert.equal((await ALL({ request:new Request('https://tingo.example/api/v1/public/catalog?latitude=1'),params:{ path:'public/catalog' } })).status,400);
});
test('approved derivative reader rejects traversal wrong types and oversized images',async(t)=>{
  const cache=resolve('.cache');await mkdir(cache,{ recursive:true });const directory=await mkdtemp(resolve(cache,'public-media-unit-'));
  t.after(async()=>{ if (!resolve(directory).startsWith(cache+sep)) throw new Error('Unexpected fixture cleanup');await rm(directory,{ recursive:true }); });
  await writeFile(resolve(directory,'fixture.png'),Buffer.from('89504e470d0a1a0a','hex'));
  assert.equal((await readApprovedImage(directory,'fixture.png')).type,'image/png');
  await writeFile(resolve(directory,'unsafe.svg'),'<svg/>');
  await writeFile(resolve(directory,'oversized.png'),Buffer.alloc(10*1024*1024+1));
  await assert.rejects(readApprovedImage(directory,'oversized.png'),/Invalid derivative size/);
  for (const key of ['../outside.png','sub/../fixture.png','fixture.png/extra','unsafe.svg','C:\\private.png']) await assert.rejects(readApprovedImage(directory,key));
});

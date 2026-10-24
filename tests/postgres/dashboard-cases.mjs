import assert from 'node:assert/strict';
import { Client } from 'pg';
import { createDashboardService } from '../../src/application/catalog/dashboard-service.ts';
import { createPostgresDashboardStore } from '../../src/infrastructure/postgres/dashboard-store.ts';
import { identitySecurity } from '../../src/infrastructure/security/identity-security.mjs';

export async function dashboardCases({migration,runtime,tokens}) {
  const dashboard=createDashboardService(createPostgresDashboardStore(runtime),identitySecurity);
  const today=(await migration.query("SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date::text AS day")).rows[0].day;
  const yesterday=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
  const before=await dashboard.read(tokens.administrator,yesterday,today);
  assert.equal(before.catalog.published.hotel,'2');assert.equal(before.catalog.published.attraction,'3');assert.equal(before.catalog.published.restaurant,'0');
  assert.equal(before.metrics.total,null);assert.equal(before.metrics.collectionStartedAt,null);assert.ok(before.metrics.days.every(d=>d.views===null));
  for(const role of ['operator','business_owner']) await assert.rejects(dashboard.read(tokens[role],today,today),e=>e.code==='forbidden');
  for(const table of ['metric_routes','daily_page_views','tingo_public.metric_collection']) await assert.rejects(runtime.query('SELECT * FROM '+table),e=>e.code==='42501');
  await assert.rejects(runtime.query('SELECT tingo_review.dashboard_actor($1)',[identitySecurity.sessionDigest(tokens.administrator)]),e=>e.code==='42501');
  await assert.rejects(dashboard.record({routeKind:'place',placeId:'unknown'}),e=>e.code==='not_found');
  const contender=new Client({...runtime.connectionParameters,password:runtime.password});await contender.connect();
  try {
    const second=createDashboardService(createPostgresDashboardStore(contender),identitySecurity);
    await Promise.all([dashboard.record({routeKind:'place',placeId:'hotel-shushupe'}),second.record({routeKind:'place',placeId:'hotel-shushupe'})]);
  } finally {await contender.end();}
  await dashboard.record({routeKind:'discovery'});
  let result=await dashboard.read(tokens.administrator,yesterday,today);
  assert.equal(result.metrics.total,'3');assert.deepEqual(result.metrics.days.map(d=>d.views),[null,'3']);
  assert.equal(result.metrics.topPlaces[0].publicId,'hotel-shushupe');assert.equal(result.metrics.topPlaces[0].views,'2');
  await migration.query("UPDATE tingo_public.metric_collection SET minute_at=date_trunc('minute',clock_timestamp()),minute_count=600");
  await assert.rejects(dashboard.record({routeKind:'discovery'}),e=>e.message==='rate_limited');
  await migration.query('UPDATE tingo_public.metric_collection SET minute_count=0');
  await migration.query("INSERT INTO daily_page_views SELECT id,($1::date-90),8 FROM metric_routes WHERE route_kind='discovery'",[today]);
  await dashboard.record({routeKind:'discovery'});
  assert.equal((await migration.query('SELECT count(*)::int AS n FROM daily_page_views WHERE utc_date<$1::date-89',[today])).rows[0].n,0);
  // A transaction isolates this synthetic rights withdrawal and leaves the fixture intact.
  await migration.query('BEGIN');
  try {
    const local=createDashboardService(createPostgresDashboardStore(migration),identitySecurity);
    await migration.query("UPDATE media_asset_payloads SET rights_status='rejected' WHERE id IN (SELECT m.media_id FROM place_media m JOIN tingo_public.eligible_places e ON e.id=m.place_revision_id WHERE e.public_id='hotel-shushupe')");
    assert.equal((await local.read(tokens.administrator,today,today)).metrics.topPlaces.length,0);
    await assert.rejects(local.record({routeKind:'place',placeId:'hotel-shushupe'}),e=>e.code==='not_found');
  } finally {await migration.query('ROLLBACK');}
  result=await dashboard.read(tokens.administrator,today,today);assert.equal(result.metrics.total,'4');
  // Simulate metrics-only database failure while leaving the catalog grant available.
  await migration.query('REVOKE EXECUTE ON FUNCTION tingo_review.dashboard_metrics(text,date,date) FROM tingo_runtime');
  try {assert.deepEqual((await dashboard.read(tokens.administrator,today,today)).metrics,{status:'unavailable'});}
  finally {await migration.query('GRANT EXECUTE ON FUNCTION tingo_review.dashboard_metrics(text,date,date) TO tingo_runtime');}
  process.stdout.write('Dashboard PostgreSQL checks passed: admin isolation, private grants, no invented history, atomic concurrent increments, route eligibility, retention, quota and independent outage.\n');
}

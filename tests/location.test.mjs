import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocationController } from '../src/location/location-controller.ts';
import { createBrowserLocation, LOCATION_OPTIONS } from '../src/location/browser-location.ts';
import { provinceRegion } from '../src/domain/region.ts';
import { DISCOVERY_CENTER } from '../src/config/discovery.ts';

const inside = { latitude: -9.3289, longitude: -76.0274 };
const outside = { latitude: -12.05, longitude: -77.03 };
function setup({ width = 360, coarse = true, permission = 'prompt', available = true, afterExplanation } = {}) {
  const requests = [], centers = [], views = [], sequence = [];
  let selected = false, queries = 0;
  const source = {
    available,
    async permission() { queries++; return typeof permission === 'function' ? permission() : permission; },
    request(success, failure) { sequence.push('request'); requests.push({ success, failure }); }
  };
  const controller = createLocationController({
    source, eligibleMobile: () => coarse && width < 768, contains: provinceRegion.contains,
    hasSelection: () => selected,
    afterExplanation: afterExplanation ?? (async () => { sequence.push('explanation-painted'); }),
    onCenter: (point) => centers.push(point), onView: (view) => views.push(view)
  });
  return { controller, source, requests, centers, views, sequence, queries: () => queries,
    select: (value = true) => { selected = value; } };
}

test('entry policy covers primary pointer, 767/768 boundary and every permission state', async () => {
  for (const width of [360, 767, 768, 1024, 1440]) for (const coarse of [false, true]) {
    for (const permission of ['prompt', 'granted', 'denied', 'unknown']) {
      const scenario = setup({ width, coarse, permission });
      await scenario.controller.enter();
      const eligible = coarse && width < 768;
      assert.equal(scenario.queries(), Number(eligible));
      assert.equal(scenario.requests.length, Number(eligible && ['prompt', 'granted'].includes(permission)));
      await scenario.controller.enter();
      assert.ok(scenario.requests.length <= 1);
    }
  }
});

test('explanation precedes the request and repeated entry cannot re-prompt after denial', async () => {
  const scenario = setup();
  await scenario.controller.enter();
  assert.deepEqual(scenario.sequence, ['explanation-painted', 'request']);
  scenario.requests[0].failure(1);
  assert.deepEqual(scenario.views.at(-1), { status: 'denied', pending: false });
  await scenario.controller.enter();
  assert.equal(scenario.requests.length, 1);
  scenario.controller.locate();
  assert.equal(scenario.requests.length, 2); // An explicit retry is allowed.
});

test('desktop and unknown/denied permissions retain explicit Locate without automatic requests', async () => {
  for (const options of [{ width: 1440 }, { permission: 'unknown' }, { permission: 'denied' },
    { permission: () => { throw new Error('Test-only unsupported permissions'); } }]) {
    const scenario = setup(options);
    await scenario.controller.enter();
    assert.equal(scenario.requests.length, 0);
    scenario.controller.locate();
    assert.equal(scenario.requests.length, 1);
    scenario.requests[0].success(inside);
    assert.deepEqual(scenario.centers, [inside]);
  }
});

test('one active request, finite success, outside fallback and duplicate callbacks', () => {
  for (const [result, expected, status] of [[inside, inside, 'located'], [outside, DISCOVERY_CENTER, 'outside']]) {
    const scenario = setup();
    scenario.controller.locate();
    scenario.controller.locate();
    assert.equal(scenario.requests.length, 1);
    scenario.requests[0].success(result);
    scenario.requests[0].success(outside);
    scenario.requests[0].failure(1);
    assert.deepEqual(scenario.centers, [expected]);
    assert.deepEqual(scenario.views.at(-1), { status, pending: false });
  }
});

test('denial, unavailable, timeout and invalid coordinates never move the map', () => {
  for (const [code, status] of [[1, 'denied'], [2, 'unavailable'], [3, 'timeout'], [999, 'unavailable']]) {
    const scenario = setup();
    scenario.controller.locate();
    scenario.requests[0].failure(code);
    assert.deepEqual(scenario.centers, []);
    assert.deepEqual(scenario.views.at(-1), { status, pending: false });
  }
  const invalid = setup();
  invalid.controller.locate();
  invalid.requests[0].success({ latitude: NaN, longitude: 0 });
  assert.equal(invalid.views.at(-1).status, 'unavailable');
  assert.deepEqual(invalid.centers, []);
});

test('manual interaction invalidates pending position callbacks without overlapping requests', () => {
  const scenario = setup();
  scenario.controller.locate();
  scenario.controller.interrupt();
  scenario.controller.locate();
  assert.equal(scenario.requests.length, 1);
  assert.deepEqual(scenario.views.at(-1), { status: 'interrupted', pending: true });
  scenario.requests[0].success(inside);
  assert.deepEqual(scenario.centers, []);
  assert.deepEqual(scenario.views.at(-1), { status: 'interrupted', pending: false });
  scenario.controller.locate();
  scenario.requests[1].success(inside);
  assert.deepEqual(scenario.centers, [inside]);
});

test('manual browsing after completion clears stale location feedback without losing browsing context', () => {
  const scenario = setup();
  scenario.controller.locate();
  scenario.requests[0].success(inside);
  scenario.controller.interrupt();
  assert.deepEqual(scenario.views.at(-1), { status: 'idle', pending: false });
  assert.deepEqual(scenario.centers, [inside]);
});

test('a manual action during a permission query or explanation prevents the later automatic request', async () => {
  let resolvePermission;
  const permission = new Promise((resolve) => { resolvePermission = resolve; });
  const querying = setup({ permission: () => permission });
  const entry = querying.controller.enter();
  querying.controller.interrupt();
  resolvePermission('granted');
  await entry;
  assert.equal(querying.requests.length, 0);

  let resolveExplanation;
  const explanation = new Promise((resolve) => { resolveExplanation = resolve; });
  const explaining = setup({ afterExplanation: () => explanation });
  const entering = explaining.controller.enter();
  await Promise.resolve();
  explaining.controller.interrupt();
  resolveExplanation();
  await entering;
  assert.equal(explaining.requests.length, 0);
});

test('explicit Locate supersedes a delayed entry query; old callbacks cannot complete a newer request', async () => {
  let resolvePermission;
  const scenario = setup({ permission: () => new Promise((resolve) => { resolvePermission = resolve; }) });
  const entry = scenario.controller.enter();
  scenario.controller.locate();
  resolvePermission('granted');
  await entry;
  assert.equal(scenario.requests.length, 1);
  scenario.requests[0].failure(3);
  scenario.controller.locate();
  scenario.requests[0].success(outside);
  scenario.requests[1].success(inside);
  assert.deepEqual(scenario.centers, [inside]);
});

test('existing and newly selected places are preserved, including selection closed before a late result', async () => {
  const selected = setup();
  selected.select();
  await selected.controller.enter();
  selected.controller.locate();
  assert.equal(selected.requests.length, 0);
  assert.equal(selected.views.at(-1).status, 'selection');

  const pending = setup();
  pending.controller.locate();
  pending.select();
  pending.controller.interrupt();
  pending.select(false);
  pending.requests[0].success(inside);
  assert.deepEqual(pending.centers, []);
});

test('unsupported API and destruction suppress all requests/results; a new visit rechecks permission', async () => {
  const unsupported = setup({ available: false });
  await unsupported.controller.enter();
  unsupported.controller.locate();
  assert.equal(unsupported.requests.length, 0);
  assert.equal(unsupported.views.at(-1).status, 'unsupported');
  const pending = setup();
  pending.controller.locate();
  const viewCount = pending.views.length;
  pending.controller.destroy();
  pending.requests[0].success(inside);
  pending.controller.locate();
  assert.equal(pending.views.length, viewCount);
  assert.deepEqual(pending.centers, []);
  const nextVisit = setup({ permission: 'denied' });
  await nextVisit.controller.enter();
  assert.equal(nextVisit.queries(), 1);
  assert.equal(nextVisit.requests.length, 0);
});

test('browser transport uses only one-shot coordinates, error codes and bounded acquisition options', async () => {
  let transportCalls = 0;
  const points = [], errors = [];
  const browser = {
    permissions: { query: async (descriptor) => { assert.deepEqual(descriptor, { name: 'geolocation' }); return { state: 'granted' }; } },
    geolocation: {
      getCurrentPosition(success, failure, options) {
        transportCalls++;
        assert.deepEqual(options, { maximumAge: 0, timeout: 10000, enableHighAccuracy: false });
        success({ coords: { ...inside, accuracy: 10, altitude: 100 }, timestamp: 123 });
        failure({ code: 3, message: 'Must not be displayed or logged' });
      },
      watchPosition() { assert.fail('Continuous tracking must never start'); }
    }
  };
  const source = createBrowserLocation(browser, true);
  assert.equal(await source.permission(), 'granted');
  source.request((point) => points.push(point), (code) => errors.push(code));
  assert.equal(transportCalls, 1);
  assert.deepEqual(points, [inside]);
  assert.deepEqual(errors, [3]);
  assert.ok(Object.isFrozen(LOCATION_OPTIONS));
  assert.equal(createBrowserLocation(browser, false).available, false);
  for (const permissions of [undefined, { query: () => { throw new TypeError('Unsupported'); } }, { query: async () => ({ state: 'invalid' }) }]) {
    assert.equal(await createBrowserLocation({ ...browser, permissions }, true).permission(), 'unknown');
  }
});

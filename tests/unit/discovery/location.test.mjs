import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocationController, LOCATION_FRESH_MS, CAMERA_DEADBAND_METERS } from '../../../src/location/location-controller.ts';
import { createBrowserLocation, LOCATION_OPTIONS } from '../../../src/location/browser-location.ts';
import { provinceRegion } from '../../../src/data/province-region.ts';

const inside = { latitude: -9.3289, longitude: -76.0274 };
const outside = { latitude: -12.05, longitude: -77.03 };
function setup({ permission = 'prompt', available = true, afterExplanation } = {}) {
  const watches = [], centers = [], views = [], sequence = [], timers = new Map();
  let selected = false, queries = 0, now = 1_000_000, timerId = 0;
  const source = {
    available,
    async permission() { queries++; return typeof permission === 'function' ? permission() : permission; },
    watch(success, failure) {
      sequence.push('watch');
      const watch = { success, failure, cleared: 0 };
      watches.push(watch);
      return () => watch.cleared++;
    }
  };
  const controller = createLocationController({
    source, contains: provinceRegion.contains, hasSelection: () => selected,
    afterExplanation: afterExplanation ?? (async () => { sequence.push('explanation-painted'); }),
    onCenter: (point) => centers.push(point), onView: (view) => views.push(view),
    clock: {
      now: () => now,
      schedule(callback, delay) { const id = ++timerId; timers.set(id, { callback, at: now + delay }); return id; },
      cancel(id) { timers.delete(id); }
    }
  });
  return { controller, source, watches, centers, views, sequence, timers, queries: () => queries,
    select: (value = true) => { selected = value; },
    fix(point = inside, extra = {}, index = watches.length - 1) {
      now += 100;
      watches[index].success({ ...point, accuracy: 10, timestamp: now, ...extra });
    },
    advance(ms) {
      now += ms;
      for (const [id, timer] of timers) if (timer.at <= now) { timers.delete(id); timer.callback(); }
    }, now: () => now
  };
}

test('automatic entry explains once and respects denied, missing or failed permission queries', async () => {
  for (const permission of ['prompt', 'granted', 'denied', 'unknown', () => { throw new TypeError('Unsupported'); }]) {
    const s = setup({ permission });
    await s.controller.enter();
    await s.controller.enter();
    assert.equal(s.queries(), 1);
    assert.equal(s.watches.length, Number(permission !== 'denied'));
    if (permission !== 'denied') assert.deepEqual(s.sequence, ['explanation-painted', 'watch']);
  }
});

test('consecutive fixes update position, uncertainty and camera with one watch; Locate reuses it', () => {
  const s = setup();
  s.controller.locate();
  s.controller.locate();
  s.fix();
  s.fix({ latitude: -9.33, longitude: -76.03 }, { accuracy: 250 });
  assert.equal(s.watches.length, 1);
  assert.equal(s.centers.length, 2);
  assert.equal(s.views.at(-1).fix.accuracy, 250);
  assert.equal(s.views.at(-1).fresh, true);
  assert.equal(s.timers.size, 1);
  s.controller.locate();
  assert.equal(s.watches.length, 1);
  assert.equal(s.centers.length, 3);
});

test('manual browsing pauses camera following while fixes continue; Locate restores following', () => {
  const s = setup();
  s.controller.locate();
  s.fix();
  s.controller.interrupt();
  s.fix({ latitude: -9.33, longitude: -76.03 });
  assert.equal(s.centers.length, 1);
  assert.equal(s.views.at(-1).status, 'located');
  assert.equal(s.views.at(-1).following, false);
  assert.equal(s.views.at(-1).fix.latitude, -9.33);
  s.controller.locate();
  assert.equal(s.centers.length, 2);
  assert.equal(s.views.at(-1).following, true);
  assert.equal(s.watches.length, 1);
});

test('small jitter never fabricates coordinates or accuracy and does not repeatedly move camera', () => {
  const s = setup();
  s.controller.locate(); s.fix();
  const jitter = { latitude: inside.latitude + 0.000001, longitude: inside.longitude };
  s.fix(jitter, { accuracy: 3 });
  assert.equal(s.centers.length, 1);
  assert.equal(s.views.at(-1).fix.latitude, jitter.latitude);
  assert.equal(s.views.at(-1).fix.accuracy, 3);
  assert.equal(CAMERA_DEADBAND_METERS, 5);
});

test('outside positions stay outside and never substitute the province centre', () => {
  const s = setup(); s.controller.locate(); s.fix(outside);
  assert.equal(s.views.at(-1).status, 'outside');
  assert.equal(s.views.at(-1).fix.latitude, outside.latitude);
  assert.deepEqual(s.centers, []);
});

test('invalid, cached, future, duplicate and out-of-order fixes cannot replace a valid fix', () => {
  const s = setup(); s.controller.locate(); s.fix();
  const accepted = s.views.at(-1).fix;
  for (const extra of [
    { latitude: NaN }, { latitude: 91 }, { longitude: Infinity }, { accuracy: -1 }, { accuracy: NaN },
    { timestamp: NaN }, { timestamp: s.now() + 60_000 },
    { timestamp: s.now() - LOCATION_FRESH_MS }, { timestamp: accepted.timestamp }, { timestamp: accepted.timestamp - 1 }
  ]) s.fix(inside, extra);
  assert.equal(s.views.at(-1).fix, accepted);
  assert.equal(s.centers.length, 1);
});

test('freshness expires from the fix timestamp and recovers on a later valid fix', () => {
  const s = setup(); s.controller.locate();
  s.fix(inside, { timestamp: s.now() - 10_000 });
  s.advance(19_899);
  assert.equal(s.views.at(-1).fresh, true);
  s.advance(1);
  assert.equal(s.views.at(-1).status, 'stale');
  assert.equal(s.views.at(-1).fresh, false);
  assert.ok(s.views.at(-1).fix);
  s.fix();
  assert.equal(s.views.at(-1).status, 'located');
  assert.equal(s.views.at(-1).fresh, true);
});

test('temporary errors retain a last-known fix and recover on the same watch; denial stops and removes it', () => {
  for (const [code, status] of [[2, 'unavailable'], [3, 'timeout'], [999, 'unavailable']]) {
    const s = setup(); s.controller.locate(); s.fix();
    s.watches[0].failure(code);
    assert.equal(s.views.at(-1).status, status);
    assert.equal(s.views.at(-1).fresh, false);
    assert.equal(s.watches[0].cleared, 0);
    s.fix();
    assert.equal(s.views.at(-1).fresh, true);
    assert.equal(s.watches.length, 1);
  }
  const s = setup(); s.controller.locate(); s.fix(); s.watches[0].failure(1);
  assert.equal(s.watches[0].cleared, 1);
  assert.equal(s.views.at(-1).fix, null);
  assert.equal(s.views.at(-1).status, 'denied');
  s.fix();
  assert.equal(s.views.at(-1).status, 'denied');
  s.controller.visibility(true); s.controller.visibility(false);
  assert.equal(s.watches.length, 1);
  s.controller.locate();
  assert.equal(s.watches.length, 2);
});

test('pause, visibility suspension and destruction clear watches and suppress late callbacks', () => {
  const s = setup(); s.controller.locate(); s.fix();
  s.controller.visibility(true);
  assert.equal(s.watches[0].cleared, 1);
  assert.equal(s.views.at(-1).status, 'suspended');
  s.fix(outside);
  assert.equal(s.views.at(-1).status, 'suspended');
  s.controller.visibility(false); s.controller.visibility(false);
  assert.equal(s.watches.length, 2);
  s.fix();
  s.controller.pause();
  assert.equal(s.watches[1].cleared, 1);
  assert.equal(s.views.at(-1).fresh, false);
  s.controller.visibility(true); s.controller.visibility(false);
  assert.equal(s.watches.length, 2);
  s.controller.locate(); s.fix();
  assert.equal(s.watches.length, 3);
  const count = s.views.length;
  s.controller.destroy(); s.fix(outside); s.controller.locate();
  assert.equal(s.watches[2].cleared, 1);
  assert.equal(s.views.length, count);
  assert.equal(s.timers.size, 0);
});

test('selection prevents automatic entry; explicit Locate can follow without closing inspection', async () => {
  const s = setup(); s.select();
  await s.controller.enter();
  assert.equal(s.watches.length, 0);
  s.controller.locate(); s.fix();
  assert.equal(s.watches.length, 1);
  assert.equal(s.views.at(-1).fresh, true);
  assert.equal(s.centers.length, 1);
  s.select(false); s.controller.locate();
  assert.equal(s.centers.length, 2);
});

test('manual intent, pause, hiding or destruction cancels a delayed permission/explanation entry', async () => {
  for (const action of ['interrupt', 'pause', 'visibility', 'destroy']) {
    for (const phase of ['permission', 'explanation']) {
      let resolve;
      const held = new Promise((done) => { resolve = done; });
      const s = setup(phase === 'permission' ? { permission: () => held } : { afterExplanation: () => held });
      const entering = s.controller.enter();
      await Promise.resolve(); await Promise.resolve();
      s.controller[action](true);
      resolve('granted'); await entering;
      assert.equal(s.watches.length, 0, `${action} during ${phase}`);
    }
  }
});

test('explicit Locate supersedes a delayed entry and old-watch callbacks cannot update a newer watch', async () => {
  let resolve;
  const s = setup({ permission: () => new Promise((done) => { resolve = done; }) });
  const entering = s.controller.enter();
  s.controller.locate(); resolve('granted'); await entering;
  assert.equal(s.watches.length, 1);
  s.controller.pause(); s.controller.locate(); s.fix();
  const latest = s.views.at(-1).fix;
  s.fix(outside, {}, 0);
  assert.equal(s.views.at(-1).fix, latest);
});

test('unsupported and denied entry allow browsing without a watch; explicit retry works after denial', async () => {
  const s = setup({ available: false });
  await s.controller.enter(); s.controller.locate();
  assert.equal(s.views.at(-1).status, 'unsupported');
  assert.equal(s.watches.length, 0);
  const denied = setup({ permission: 'denied' });
  await denied.controller.enter();
  assert.equal(denied.watches.length, 0);
  denied.controller.locate(); denied.fix();
  assert.equal(denied.views.at(-1).fresh, true);
});

test('initially hidden discovery defers automatic entry, while hidden shared-link entry stays opt-in', async () => {
  const s = setup();
  s.controller.visibility(true);
  await s.controller.enter();
  assert.equal(s.watches.length, 0);
  s.controller.visibility(false);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  assert.equal(s.watches.length, 1);
  const shared = setup();
  shared.controller.visibility(true); shared.controller.visibility(false);
  await Promise.resolve();
  assert.equal(shared.watches.length, 0);
});

test('browser transport owns watch/clear and forwards only coordinates, accuracy, timestamp and error codes', async () => {
  let calls = 0;
  const points = [], errors = [], clears = [];
  const browser = {
    permissions: { query: async () => ({ state: 'granted' }) },
    geolocation: {
      getCurrentPosition() { assert.fail('One-shot transport is superseded'); },
      watchPosition(success, failure, options) {
        calls++;
        assert.deepEqual(options, { maximumAge: 0, timeout: 10000, enableHighAccuracy: false });
        success({ coords: { ...inside, accuracy: 10, altitude: 100 }, timestamp: 123 });
        failure({ code: 3, message: 'Never display or log this raw message' });
        return 42;
      },
      clearWatch(id) { clears.push(id); }
    }
  };
  const source = createBrowserLocation(browser, true);
  assert.equal(await source.permission(), 'granted');
  const clear = source.watch((point) => points.push(point), (code) => errors.push(code));
  clear();
  assert.equal(calls, 1);
  assert.deepEqual(points, [{ ...inside, accuracy: 10, timestamp: 123 }]);
  assert.deepEqual(errors, [3]); assert.deepEqual(clears, [42]);
  assert.ok(Object.isFrozen(LOCATION_OPTIONS));
  assert.equal(createBrowserLocation(browser, false).available, false);
  for (const permissions of [undefined, { query: () => { throw new TypeError('Unsupported'); } }, { query: async () => ({ state: 'invalid' }) }]) {
    assert.equal(await createBrowserLocation({ ...browser, permissions }, true).permission(), 'unknown');
  }
});

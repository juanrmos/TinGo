import test from 'node:test';
import assert from 'node:assert/strict';
import { developmentOptions, resourceNames, createDevelopmentState, validateDevelopmentState, assertOwnedResource, databaseUrl } from '../../../scripts/development/config.mjs';
import { serverConfig } from '../../../src/config/server.ts';

test('normal development starts the managed connected app; public/configured modes are explicit', () => {
  assert.equal(developmentOptions([]).mode, 'managed');
  assert.equal(developmentOptions(['--public']).mode, 'public');
  assert.equal(developmentOptions(['--configured', '--port', '4337']).port, 4337);
  assert.throws(() => developmentOptions(['--configured', '--public']));
});

test('local start rejects remote bindings, invalid ports and instances that escape private workspace storage', () => {
  for (const args of [['--host', '0.0.0.0'], ['--port', '0'], ['--port', '65536'], ['--port', '4;echo'], ['--instance', '../../other'], ['--root', 'tests/browser/fixtures/access-site']]) {
    assert.throws(() => developmentOptions(args));
  }
});

test('resource identity stays stable within a checkout and isolates independent instances', () => {
  const first = resourceNames(process.cwd(), 'default');
  assert.deepEqual(resourceNames(process.cwd(), 'default'), first);
  assert.notEqual(resourceNames(process.cwd(), 'other').container, first.container);
  assert.notEqual(resourceNames(process.cwd() + '/other-checkout', 'default').workspace, first.workspace);
});

test('foreign containers and volumes cannot be adopted even when their names match', () => {
  const state = createDevelopmentState(), names = resourceNames(process.cwd(), 'default');
  const labels = { 'dev.tingo.purpose': 'local-development', 'dev.tingo.workspace': names.workspace, 'dev.tingo.instance': state.instanceId };
  assert.doesNotThrow(() => assertOwnedResource({ Labels: labels }, names, state));
  for (const resource of [{}, { Labels: { ...labels, 'dev.tingo.workspace': 'other' } }, { Config: { Labels: { ...labels, 'dev.tingo.instance': 'other' } } }]) {
    assert.throws(() => assertOwnedResource(resource, names, state));
  }
});

test('generated state has unique auth credentials accepted by the real server and refuses damaged private state', () => {
  const state = createDevelopmentState();
  assert.equal(validateDevelopmentState(state), state);
  assert.notEqual(state.authSecret, createDevelopmentState().authSecret);
  const config = serverConfig({ TINGO_AUTH_ENABLED: '1', TINGO_AUTH_SECRET: state.authSecret,
    TINGO_DATABASE_URL: databaseUrl('tingo_local_runtime', state.runtimePassword, 54329),
    TINGO_DATABASE_NAME: 'tingo_development', TINGO_ORIGIN: 'http://127.0.0.1:4321' });
  assert.equal(config.databaseName, 'tingo_development');
  assert.throws(() => validateDevelopmentState({ ...state, runtimePassword: 'broken' }));
});

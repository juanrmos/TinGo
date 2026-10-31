import assert from 'node:assert/strict';
import test from 'node:test';
import { admitAlert, alertRole, alertSignature, alertTimeout, maxVisibleAlerts } from '../../../src/ui/feedback/alert-policy.ts';

const visible = (...kinds) => kinds.map((kind, index) => ({ id: index + 1, kind, signature: alertSignature(kind, `message-${index}`) }));

test('the more serious the alert, the longer it stays', () => {
  for (const kind of ['success', 'info', 'warning', 'error']) assert.ok(alertTimeout(kind) > 0);
  assert.ok(alertTimeout('warning') > alertTimeout('success'));
  assert.ok(alertTimeout('error') > alertTimeout('warning'));
});

test('warnings and errors interrupt assistive technology, the rest are polite', () => {
  assert.deepEqual(['success', 'info', 'warning', 'error'].map(alertRole), ['status', 'status', 'alert', 'alert']);
});

test('an identical alert refreshes the visible one instead of stacking', () => {
  const shown = visible('success', 'error');
  assert.deepEqual(admitAlert(shown, shown[1].signature), { duplicateOf: 2, evict: [] });
});

test('the signature separates kind, message and parameters', () => {
  assert.notEqual(alertSignature('success', 'a'), alertSignature('error', 'a'));
  assert.notEqual(alertSignature('success', 'a', { n: 1 }), alertSignature('success', 'a', { n: 2 }));
  assert.equal(alertSignature('info', 'a', { n: 1 }), alertSignature('info', 'a', { n: 1 }));
});

test('a new alert fits while there is room', () => {
  assert.deepEqual(admitAlert(visible('success', 'info'), alertSignature('error', 'new')), { duplicateOf: null, evict: [] });
});

test('the oldest non-error leaves first when the limit is reached', () => {
  const shown = visible('error', 'success', 'info');
  assert.equal(shown.length, maxVisibleAlerts);
  assert.deepEqual(admitAlert(shown, alertSignature('warning', 'new')), { duplicateOf: null, evict: [2] });
});

test('only errors left means the oldest error makes room', () => {
  assert.deepEqual(admitAlert(visible('error', 'error', 'error'), alertSignature('error', 'new')), { duplicateOf: null, evict: [1] });
});

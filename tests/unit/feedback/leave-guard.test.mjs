import assert from 'node:assert/strict';
import test from 'node:test';
import { guardLeave, isLeavePending, whenLeaveSettled } from '../../../src/ui/feedback/leave-guard.ts';

const button = () => Object.assign(new EventTarget(), { dataset: {} });

test('a guard with nothing to lose leaves immediately and never marks the button', () => {
  const target = button(); let left = 0;
  guardLeave(target, () => true, () => { left++; });
  assert.equal(left, 1);
  assert.equal(isLeavePending(target), false);
});

test('a guard that asks keeps the button pending, then leaves once the user agrees', async () => {
  const target = button(); let left = 0, answer;
  guardLeave(target, () => new Promise((resolve) => { answer = resolve; }), () => { left++; });
  assert.equal(isLeavePending(target), true);
  assert.equal(left, 0);
  const settled = whenLeaveSettled(target);
  answer(true);
  assert.equal(await settled, true);
  assert.equal(left, 1);
  assert.equal(isLeavePending(target), false);
});

test('a refusal reports that the task was not left', async () => {
  const target = button(); let left = 0, answer;
  guardLeave(target, () => new Promise((resolve) => { answer = resolve; }), () => { left++; });
  const settled = whenLeaveSettled(target);
  answer(false);
  assert.equal(await settled, false);
  assert.equal(left, 0);
  assert.equal(isLeavePending(target), false);
});

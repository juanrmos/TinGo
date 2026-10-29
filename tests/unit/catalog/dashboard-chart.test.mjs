import test from 'node:test';
import assert from 'node:assert/strict';
import { chartGeometry } from '../../../src/ui/catalog/dashboard-chart.ts';

const days = (...views) => views.map((value, index) => ({ date: `2026-10-${String(index + 1).padStart(2, '0')}`, views: value }));

test('a continuous series draws one line and one area over day slots', () => {
  const chart = chartGeometry(days(2, 4, 0, 4));
  assert.equal(chart.max, 4);
  assert.equal(chart.hasData, true);
  assert.deepEqual(chart.gaps, []);
  assert.equal(chart.lines.length, 1);
  assert.equal(chart.areas.length, 1);
  assert.equal(chart.lines[0], 'M12.5 52L37.5 4L62.5 100L87.5 4');
});

test('days without history break the line and are marked, unlike zero-view days', () => {
  const chart = chartGeometry(days(3, null, 0, 0));
  assert.equal(chart.lines.length, 2);
  assert.deepEqual(chart.gaps, [{ x: 25, width: 25 }]);
  // The isolated first day is a dot, not an area; zero views stay on the baseline.
  assert.equal(chart.lines[0], 'M12.5 4L12.5 4');
  assert.equal(chart.lines[1], 'M62.5 100L87.5 100');
  assert.equal(chart.areas.length, 1);
});

test('a range with no collection history has nothing to chart', () => {
  const chart = chartGeometry(days(null, null, null));
  assert.equal(chart.hasData, false);
  assert.equal(chart.lines.length, 0);
  assert.equal(chart.gaps.length, 3);
});

test('an all-zero series keeps a positive scale so it stays on the baseline', () => {
  const chart = chartGeometry(days(0, 0));
  assert.equal(chart.max, 1);
  assert.equal(chart.lines[0], 'M25 100L75 100');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { cardPosition } from '../../../src/ui/places/place-card-position.ts';

const viewport = { width: 1000, height: 800 };
test('context card stays next to the marker and avoids a control above it', () => {
  const anchor = { x: 500, y: 400 };
  assert.equal(cardPosition(anchor, 300, 200, viewport, []).side, 'above');
  const layout = cardPosition(anchor, 300, 200, viewport, [{ left: 350, right: 650, top: 160, bottom: 380 }]);
  assert.equal(layout.side, 'below');
  assert.equal(layout.y, 432);
});

test('edge and mobile positions remain within the viewport and avoid covering the marker', () => {
  for (const size of [viewport, { width: 360, height: 640 }]) {
    const width = 300, height = 240;
    for (const anchor of [{ x: 12, y: 12 }, { x: size.width - 12, y: 12 },
      { x: 12, y: size.height - 12 }, { x: size.width - 12, y: size.height - 12 }]) {
      const layout = cardPosition(anchor, width, height, size, []);
      assert.ok(layout.x >= 12 && layout.y >= 12);
      assert.ok(layout.x + width <= size.width - 12 && layout.y + height <= size.height - 12);
      assert.ok(layout.arrowX >= 20 && layout.arrowX <= width - 20);
    }
  }
});

test('missing map or offscreen marker uses a compact card without a misleading pointer', () => {
  for (const anchor of [null, { x: -100, y: 100 }, { x: 1200, y: 900 }]) {
    assert.equal(cardPosition(anchor, 300, 200, viewport, []).side, 'compact');
  }
});

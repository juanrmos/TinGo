interface Point { readonly x: number; readonly y: number; }
interface Rect { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number; }

function overlap(a: Rect, b: Rect): number {
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
}

// Pure layout policy: prefer proximity, then avoid controls and viewport clipping.
export function cardPosition(anchor: Point | null, width: number, height: number,
  viewport: { width: number; height: number }, obstacles: readonly Rect[]) {
  const margin = 12;
  const inView = anchor && anchor.x >= 0 && anchor.x <= viewport.width && anchor.y >= 0 && anchor.y <= viewport.height;
  const point = inView ? anchor : { x: viewport.width / 2, y: viewport.height / 2 };
  const positions = [
    { side: 'above', x: point.x - width / 2, y: point.y - 32 - height },
    { side: 'below', x: point.x - width / 2, y: point.y + 32 },
    { side: 'right', x: point.x + 32, y: point.y - height / 2 },
    { side: 'left', x: point.x - 32 - width, y: point.y - height / 2 }
  ];
  if (viewport.width < 640 && viewport.height < 640) {
    positions.push({ side: 'compact', x: viewport.width / 2 - width / 2,
      y: viewport.height - height - margin - 84 });
  }
  const candidates = positions.map((candidate, index) => {
    const x = Math.max(margin, Math.min(candidate.x, viewport.width - margin - width));
    const y = Math.max(margin, Math.min(candidate.y, viewport.height - margin - height));
    const rect = { left: x, top: y, right: x + width, bottom: y + height };
    const covered = obstacles.reduce((sum, obstacle) => sum + overlap(rect, obstacle), 0);
    const markerCovered = candidate.side !== 'compact' && inView && point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height;
    return { x, y, side: candidate.side, score: covered + (markerCovered ? width * height : 0) +
      Math.abs(x - candidate.x) + Math.abs(y - candidate.y) + index };
  }).sort((a, b) => a.score - b.score);
  const best = candidates[0];
  return { ...best, side: inView ? best.side : 'compact',
    arrowX: Math.max(20, Math.min(point.x - best.x, width - 20)),
    arrowY: Math.max(20, Math.min(point.y - best.y, height - 20)) };
}

export function bindPlaceCardPosition(root: HTMLElement, card: HTMLElement, anchor: () => Point | null) {
  let frame = 0;
  function place(): void {
    frame = 0;
    if (card.hidden) return;
    const bounds = root.getBoundingClientRect();
    const obstacles = [...root.querySelectorAll<HTMLElement>('.map-heading, #map-category-filters, .bottom-stack, .map-attribution, .leaflet-control-zoom')]
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => {
        const r = element.getBoundingClientRect();
        return { left: r.left - bounds.left, right: r.right - bounds.left, top: r.top - bounds.top, bottom: r.bottom - bounds.top };
      });
    const position = cardPosition(anchor(), card.offsetWidth, card.offsetHeight, bounds, obstacles);
    card.style.left = `${position.x}px`;
    card.style.top = `${position.y}px`;
    card.style.setProperty('--card-arrow-x', `${position.arrowX}px`);
    card.style.setProperty('--card-arrow-y', `${position.arrowY}px`);
    card.dataset.placement = position.side;
  }
  function refresh(): void { if (!frame) frame = requestAnimationFrame(place); }
  const observer = new ResizeObserver(refresh);
  for (const element of [card, root, ...root.querySelectorAll('.map-heading, #map-category-filters, .bottom-stack')]) observer.observe(element);
  return { refresh, destroy() { observer.disconnect(); cancelAnimationFrame(frame); } };
}

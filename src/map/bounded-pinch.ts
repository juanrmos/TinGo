import type { LatLngBounds, Map } from 'leaflet';

// Calculate independently of the current minZoom so resize and pinch release can lower it.
export function minimumViewportZoom(map: Map, bounds: LatLngBounds): number {
  const northwest = map.project(bounds.getNorthWest(), 0);
  const southeast = map.project(bounds.getSouthEast(), 0);
  const size = map.getSize();
  return Math.ceil(Math.log2(Math.max(size.x / (southeast.x - northwest.x), size.y / (southeast.y - northwest.y))));
}

// Leaflet's pinch handler bypasses setView's bounds clamp while the fingers are moving.
// Limit a centered pinch before it begins so every intermediate viewport fits the rectangle.
export function bindBoundedPinch(container: HTMLElement, map: Map, bounds: LatLngBounds): () => void {
  let pinching = false;

  function begin(event: TouchEvent): void {
    if (event.touches.length !== 2 || pinching) return;
    pinching = true;
    const zoom = map.getZoom();
    const center = map.project(map.getCenter(), zoom);
    const northwest = map.project(bounds.getNorthWest(), zoom);
    const southeast = map.project(bounds.getSouthEast(), zoom);
    const size = map.getSize();
    const horizontalRoom = Math.min(center.x - northwest.x, southeast.x - center.x);
    const verticalRoom = Math.min(center.y - northwest.y, southeast.y - center.y);
    const scale = Math.max(size.x / (2 * horizontalRoom), size.y / (2 * verticalRoom));
    const minimum = Math.ceil(zoom + Math.log2(scale));
    // Rounding at an edge must never cause the gesture itself to zoom in.
    map.setMinZoom(Math.max(map.getMinZoom(), Math.min(zoom, minimum)));
  }

  function end(event: TouchEvent): void {
    if (!pinching || event.touches.length >= 2) return;
    pinching = false;
    map.setMinZoom(minimumViewportZoom(map, bounds));
  }

  // Capture runs before Leaflet's touch handler; no custom tracking or gesture cancellation.
  container.addEventListener('touchstart', begin, { capture: true, passive: true });
  document.addEventListener('touchend', end, { capture: true, passive: true });
  document.addEventListener('touchcancel', end, { capture: true, passive: true });
  return () => {
    container.removeEventListener('touchstart', begin, true);
    document.removeEventListener('touchend', end, true);
    document.removeEventListener('touchcancel', end, true);
  };
}

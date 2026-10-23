import * as L from 'leaflet';
import type { MapAdapter, MapOptions } from './map-adapter';
import { DISCOVERY_CENTER, INITIAL_ZOOM } from '../config/discovery';
import { provinceRegion } from '../data/province-region';
import { bindBoundedPinch, minimumViewportZoom } from './bounded-pinch';
import { categoryIcon } from '../ui/discovery/category-icons';
import { RESOURCE_TIMEOUT_MS } from '../config/recovery';

export function createLeafletMap(container: HTMLElement, options: MapOptions): MapAdapter {
  const { south, west, north, east } = provinceRegion.bounds;
  const provinceBounds = L.latLngBounds([[south, west], [north, east]]);
  const map = L.map(container, {
    attributionControl: false,
    zoomControl: true,
    zoomAnimation: false,
    fadeAnimation: false,
    center: [DISCOVERY_CENTER.latitude, DISCOVERY_CENTER.longitude],
    zoom: INITIAL_ZOOM,
    maxZoom: options.source.maxZoom,
    maxBounds: provinceBounds,
    maxBoundsViscosity: 1,
    bounceAtZoomLimits: false,
    inertia: false,
    scrollWheelZoom: 'center',
    doubleClickZoom: 'center',
    touchZoom: 'center'
  });
  // The entire viewport must fit inside the rectangle, rather than fitting the rectangle in it.
  const updateMinimumZoom = () => {
    map.setMinZoom(minimumViewportZoom(map, provinceBounds));
    map.panInsideBounds(provinceBounds, { animate: false });
  };
  updateMinimumZoom();
  map.on('resize', updateMinimumZoom);
  map.on('move zoom resize', () => options.onViewChange?.());
  const unbindPinch = bindBoundedPinch(container, map, provinceBounds);

  const markers = new Map<string, L.Marker>();
  const names = new Map(options.places.map((place) => [place.id, place.name]));
  let selectedId: string | null = null;
  // Lay out actual text boxes so translated names never overlap other labels.
  function layoutLabels(): void {
    const occupied: DOMRect[] = [];
    const viewport = container.getBoundingClientRect();
    const ordered = [...markers.entries()].sort(([a], [b]) => Number(b === selectedId) - Number(a === selectedId));
    for (const [id, marker] of ordered) {
      const element = marker.getElement();
      const label = element?.querySelector<HTMLElement>('.place-map-label');
      if (!element?.isConnected || !label || !map.hasLayer(marker)) continue;
      element.classList.add('is-label-visible');
      element.classList.remove('label-left');
      if (label.getBoundingClientRect().right > viewport.right - 8) element.classList.add('label-left');
      const rect = label.getBoundingClientRect();
      const inside = rect.left >= viewport.left + 4 && rect.right <= viewport.right - 4 && rect.top >= viewport.top && rect.bottom <= viewport.bottom;
      const overlaps = occupied.some((other) => rect.left < other.right + 8 && rect.right + 8 > other.left && rect.top < other.bottom + 8 && rect.bottom + 8 > other.top);
      const visible = id === selectedId || (inside && !overlaps);
      element.classList.toggle('is-label-visible', visible);
      if (visible) occupied.push(rect);
    }
  }
  map.on('moveend zoomend resize', layoutLabels);
  const radiusCircle = L.circle([DISCOVERY_CENTER.latitude, DISCOVERY_CENTER.longitude], {
    radius: 0, interactive: false, color: '#175e42', weight: 2, fillOpacity: 0.06
  });
  const userDot = L.marker([0, 0], {
    keyboard: false, interactive: false, zIndexOffset: 1500,
    icon: L.divIcon({ className: 'user-location', html: '<span class="user-location-dot"></span>',
      iconSize: [22, 22], iconAnchor: [11, 11] })
  });
  const accuracyCircle = L.circle([0, 0], {
    radius: 0, interactive: false, color: '#1769c2', weight: 1, fillOpacity: 0.1,
    className: 'user-location-accuracy'
  });
  options.places.forEach((place) => {
    const label = document.createElement('span');
    label.className = `place-pin category-${place.categoryId ?? 'other'}`;
    label.append(categoryIcon(place.categoryId));
    const mapLabel = document.createElement('span');
    mapLabel.className = 'place-map-label';
    mapLabel.textContent = place.name;
    label.append(mapLabel);
    label.setAttribute('aria-hidden', 'true');
    const marker = L.marker([place.latitude, place.longitude], {
      title: place.name,
      keyboard: true,
      autoPanOnFocus: false,
      icon: L.divIcon({ html: label, className: 'place-marker', iconSize: [44, 44], iconAnchor: [22, 42] })
    });
    markers.set(place.id, marker);
    marker.on('click', () => {
      const element = marker.getElement();
      if (element) options.onSelectPlace(place.id, element);
    });
    marker.on('add', () => {
      const element = marker.getElement();
      if (element) {
        element.setAttribute('role', 'button');
        element.setAttribute('aria-label', names.get(place.id)!);
        element.setAttribute('title', names.get(place.id)!);
        mapLabel.textContent = names.get(place.id)!;
        element.setAttribute('aria-controls', 'place-card');
        element.setAttribute('aria-pressed', String(place.id === selectedId));
        element.classList.toggle('is-selected', place.id === selectedId);
        element.dataset.placeId = place.id;
        if (!element.dataset.keyboardBound) element.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            options.onSelectPlace(place.id, element);
          }
        });
        element.dataset.keyboardBound = 'true';
      }
    });
    marker.addTo(map);
  });
  layoutLabels();

  let tiles: L.TileLayer | undefined;
  let alive = true;
  let retryAllowed = false;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const failedTiles = new Set<HTMLElement>();
  const tileState = (state: 'loading' | 'ready' | 'error' | 'disabled') => {
    if (alive) options.onTileState(state);
  };
  const beginTileLoad = () => {
    clearTimeout(deadline); retryAllowed = false; tileState('loading');
    deadline = setTimeout(() => { retryAllowed = true; tileState('error'); }, RESOURCE_TIMEOUT_MS);
  };
  if (options.tilesEnabled) {
    tileState('loading');
    // Fill the rectangular viewport, including neighboring context at provincial edges.
    tiles = L.tileLayer(options.source.url, {
      tileSize: options.source.tileSize,
      maxZoom: options.source.maxZoom,
      detectRetina: false,
      keepBuffer: 0,
      updateWhenIdle: true,
      updateWhenZooming: false,
      noWrap: true
    });
    tiles.on('loading', beginTileLoad);
    tiles.on('tileerror', ({ tile }) => { failedTiles.add(tile); retryAllowed = true; tileState('error'); });
    tiles.on('tileload', ({ tile }) => failedTiles.delete(tile));
    tiles.on('tileunload', ({ tile }) => {
      failedTiles.delete(tile);
      if (!tiles!.isLoading()) tileState(failedTiles.size ? 'error' : 'ready');
    });
    tiles.on('load', () => {
      clearTimeout(deadline); retryAllowed = failedTiles.size > 0;
      tileState(retryAllowed ? 'error' : 'ready');
    });
    tiles.addTo(map);
  } else {
    tileState('disabled');
  }
  return {
    retryTiles() {
      if (!tiles || (!retryAllowed && tiles.isLoading())) return;
      failedTiles.clear();
      // Leaflet may already consider a stalled layer loading and omit another loading event.
      beginTileLoad();
      tiles.redraw();
    },
    getPlaceAnchor(id) {
      const element = markers.get(id)?.getElement();
      if (!element?.isConnected) return null;
      const rect = element.getBoundingClientRect();
      const viewport = container.getBoundingClientRect();
      return { x: rect.left + rect.width / 2 - viewport.left, y: rect.top + rect.height / 2 - viewport.top };
    },
    setPlaceNames(labels) {
      for (const [id, label] of labels) {
        names.set(id, label);
        const element = markers.get(id)?.getElement();
        element?.setAttribute('aria-label', label);
        element?.setAttribute('title', label);
        const mapLabel = element?.querySelector('.place-map-label');
        if (mapLabel) mapLabel.textContent = label;
      }
      layoutLabels();
    },
    setControlLabels(labels) {
      for (const [selector, label] of [['.leaflet-control-zoom-in', labels.zoomIn], ['.leaflet-control-zoom-out', labels.zoomOut]]) {
        const control = container.querySelector<HTMLElement>(selector);
        control?.setAttribute('aria-label', label);
        control?.setAttribute('title', label);
      }
    },
    setCenter(point) {
      map.setView([point.latitude, point.longitude], map.getZoom(), { animate: false });
    },
    setVisiblePlaces(ids) {
      const visible = new Set(ids);
      for (const [id, marker] of markers) {
        if (visible.has(id) && !map.hasLayer(marker)) marker.addTo(map);
        else if (!visible.has(id) && map.hasLayer(marker)) map.removeLayer(marker);
      }
      layoutLabels();
    },
    setRadius(radiusKm, origin) {
      if (radiusKm === null || !origin) map.removeLayer(radiusCircle);
      else {
        radiusCircle.setLatLng([origin.latitude, origin.longitude]);
        radiusCircle.setRadius(radiusKm * 1000);
        if (!map.hasLayer(radiusCircle)) radiusCircle.addTo(map);
      }
    },
    setUserLocation(fix, fresh, label) {
      if (!fix) { map.removeLayer(userDot); map.removeLayer(accuracyCircle); return; }
      const point: [number, number] = [fix.latitude, fix.longitude];
      userDot.setLatLng(point);
      accuracyCircle.setLatLng(point).setRadius(fix.accuracy);
      accuracyCircle.setStyle({ color: fresh ? '#1769c2' : '#657281' });
      if (!map.hasLayer(accuracyCircle)) accuracyCircle.addTo(map);
      if (!map.hasLayer(userDot)) userDot.addTo(map);
      const element = userDot.getElement();
      element?.classList.toggle('is-last-known', !fresh);
      element?.setAttribute('role', 'img');
      element?.setAttribute('aria-label', label);
      element?.setAttribute('title', label);
    },
    setSelectedPlace(id) {
      selectedId = id;
      for (const [placeId, marker] of markers) {
        const element = marker.getElement();
        element?.classList.toggle('is-selected', placeId === id);
        element?.setAttribute('aria-pressed', String(placeId === id));
        marker.setZIndexOffset(placeId === id ? 1000 : 0);
      }
      layoutLabels();
    },
    destroy() { alive = false; clearTimeout(deadline); unbindPinch(); map.remove(); failedTiles.clear(); }
  };
}

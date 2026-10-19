import * as L from 'leaflet';
import type { MapAdapter, MapOptions } from './map-adapter';
import { DISCOVERY_CENTER, INITIAL_ZOOM } from '../config/discovery';
import { provinceRegion } from '../domain/region';
import { bindBoundedPinch, minimumViewportZoom } from './bounded-pinch';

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
  const unbindPinch = bindBoundedPinch(container, map, provinceBounds);

  const markers = new Map<string, L.Marker>();
  const names = new Map(options.places.map((place) => [place.id, place.name]));
  const center = () => {
    const point = map.getCenter();
    return { latitude: point.lat, longitude: ((point.lng + 180) % 360 + 360) % 360 - 180 };
  };
  const initialCenter = center();
  const radiusCircle = L.circle([initialCenter.latitude, initialCenter.longitude], {
    radius: 0, interactive: false, color: '#175e42', weight: 2, fillOpacity: 0.06
  });
  map.on('moveend', () => {
    const point = center();
    radiusCircle.setLatLng([point.latitude, point.longitude]);
    options.onCenterChange(point);
  });
  options.places.forEach((place, index) => {
    const label = document.createElement('span');
    label.className = 'place-pin';
    label.textContent = String(index + 1);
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
        element.setAttribute('aria-controls', 'place-card');
        element.setAttribute('aria-pressed', 'false');
        element.dataset.placeId = place.id;
        element.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            options.onSelectPlace(place.id, element);
          }
        });
      }
    });
    marker.addTo(map);
  });

  if (options.tilesEnabled) {
    options.onTileState('loading');
    // Fill the rectangular viewport, including neighboring context at provincial edges.
    const tiles = L.tileLayer(options.source.url, {
      tileSize: options.source.tileSize,
      maxZoom: options.source.maxZoom,
      detectRetina: false,
      keepBuffer: 0,
      updateWhenIdle: true,
      updateWhenZooming: false,
      noWrap: true
    });
    let tileFailed = false;
    tiles.on('tileerror', () => { tileFailed = true; options.onTileState('error'); });
    tiles.on('load', () => { if (!tileFailed) options.onTileState('ready'); });
    tiles.addTo(map);
  } else {
    options.onTileState('disabled');
  }
  return {
    setPlaceNames(labels) {
      for (const [id, label] of labels) {
        names.set(id, label);
        const element = markers.get(id)?.getElement();
        element?.setAttribute('aria-label', label);
        element?.setAttribute('title', label);
      }
    },
    setControlLabels(labels) {
      for (const [selector, label] of [['.leaflet-control-zoom-in', labels.zoomIn], ['.leaflet-control-zoom-out', labels.zoomOut]]) {
        const control = container.querySelector<HTMLElement>(selector);
        control?.setAttribute('aria-label', label);
        control?.setAttribute('title', label);
      }
    },
    getCenter: center,
    setCenter(point) {
      map.setView([point.latitude, point.longitude], map.getZoom(), { animate: false });
    },
    setVisiblePlaces(ids) {
      const visible = new Set(ids);
      for (const [id, marker] of markers) {
        if (visible.has(id) && !map.hasLayer(marker)) marker.addTo(map);
        else if (!visible.has(id) && map.hasLayer(marker)) map.removeLayer(marker);
      }
    },
    setRadius(radiusKm) {
      if (radiusKm === null) map.removeLayer(radiusCircle);
      else {
        radiusCircle.setRadius(radiusKm * 1000);
        if (!map.hasLayer(radiusCircle)) radiusCircle.addTo(map);
      }
    },
    setSelectedPlace(id) {
      for (const [placeId, marker] of markers) {
        const element = marker.getElement();
        element?.classList.toggle('is-selected', placeId === id);
        element?.setAttribute('aria-pressed', String(placeId === id));
      }
    },
    destroy() { unbindPinch(); map.remove(); }
  };
}

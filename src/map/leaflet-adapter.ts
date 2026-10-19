import * as L from 'leaflet';
import type { MapAdapter, MapOptions } from './map-adapter';

export function createLeafletMap(container: HTMLElement, options: MapOptions): MapAdapter {
  const map = L.map(container, {
    attributionControl: false,
    zoomControl: true,
    zoomAnimation: false,
    fadeAnimation: false
  });
  // One initial overview of supplied markers, before adding any tile source.
  // This does not select a geographic fallback, boundary, or application Rmax.
  map.fitBounds(options.places.map((place): [number, number] => [place.latitude, place.longitude]), {
    padding: [48, 200], animate: false
  });

  options.places.forEach((place, index) => {
    const label = document.createElement('span');
    label.className = 'place-pin';
    label.textContent = String(index + 1);
    const marker = L.marker([place.latitude, place.longitude], {
      title: place.name,
      keyboard: true,
      icon: L.divIcon({ html: label, className: 'place-marker', iconSize: [36, 44], iconAnchor: [18, 42] })
    }).addTo(map);
    const element = marker.getElement();
    if (element) {
      element.setAttribute('role', 'img');
      element.setAttribute('aria-label', place.name);
      element.dataset.placeId = place.id;
    }
  });

  if (options.tilesEnabled) {
    options.onTileState('loading');
    const tiles = L.tileLayer(options.source.url, {
      tileSize: options.source.tileSize,
      maxZoom: options.source.maxZoom,
      detectRetina: false,
      keepBuffer: 0,
      updateWhenIdle: true,
      updateWhenZooming: false
    });
    let tileFailed = false;
    tiles.on('tileerror', () => { tileFailed = true; options.onTileState('error'); });
    tiles.on('load', () => { if (!tileFailed) options.onTileState('ready'); });
    tiles.addTo(map);
  } else {
    options.onTileState('disabled');
  }
  return { destroy: () => map.remove() };
}

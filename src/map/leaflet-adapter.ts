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

  const markers = new Map<string, L.Marker>();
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
    }).addTo(map);
    markers.set(place.id, marker);
    const element = marker.getElement();
    if (element) {
      element.setAttribute('role', 'button');
      element.setAttribute('aria-label', place.name);
      element.setAttribute('aria-controls', 'place-card');
      element.setAttribute('aria-pressed', 'false');
      element.dataset.placeId = place.id;
      marker.on('click', () => options.onSelectPlace(place.id, element));
      element.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          options.onSelectPlace(place.id, element);
        }
      });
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
  return {
    setSelectedPlace(id) {
      for (const [placeId, marker] of markers) {
        const element = marker.getElement();
        element?.classList.toggle('is-selected', placeId === id);
        element?.setAttribute('aria-pressed', String(placeId === id));
      }
    },
    destroy: () => map.remove()
  };
}

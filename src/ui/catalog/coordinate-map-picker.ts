import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import source from '../../config/tile-source.json';
import { DISCOVERY_CENTER } from '../../config/discovery';
import { provinceRegion } from '../../data/province-region';
import { validCoordinates } from '../../domain/discovery/radius';
import { tilesEnabledForHost } from '../../map/tile-policy';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

export interface CoordinatesPoint {
  latitude: number | null;
  longitude: number | null;
}

export interface CoordinateMapOptions {
  readonly: boolean;
  getPoint: () => CoordinatesPoint;
  setPoint: (latitude: number, longitude: number) => void;
  getReferencePoint?: () => CoordinatesPoint | null;
  pinVariant?: 'primary' | 'entrance';
}

const roundCoord = (value: number) => Number(value.toFixed(6));

const isFinitePoint = (point: CoordinatesPoint | null | undefined): point is { latitude: number; longitude: number } =>
  Boolean(point && point.latitude !== null && point.longitude !== null && Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && validCoordinates({ latitude: point.latitude, longitude: point.longitude }));

const PROVINCE_RING_LATLNG: [number, number][] = provinceRegion.ring.map(([lng, lat]) => [lat, lng]);

export function parseCoordinatePair(raw: string): { latitude: number; longitude: number } | null {
  const text = raw.trim();
  if (!text) return null;
  // Google Maps pin fragment (!3dlat!4dlng) takes priority over viewport center (@lat,lng).
  const pinMatch = /!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/.exec(text);
  const pairMatch = /(?:@|[?&](?:q|ll|query)=|^\s*)(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)/.exec(text);
  const match = pinMatch ?? pairMatch;
  if (!match) return null;
  const latitude = roundCoord(Number(match[1]));
  const longitude = roundCoord(Number(match[2]));
  if (!validCoordinates({ latitude, longitude })) return null;
  return { latitude, longitude };
}

function createPinIcon(variant: 'primary' | 'entrance') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 28 36');
  svg.setAttribute('width', '28');
  svg.setAttribute('height', '36');
  svg.setAttribute('aria-hidden', 'true');
  const body = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  body.setAttribute('d', 'M14 2C7.4 2 2 7.4 2 14c0 9 12 20 12 20s12-11 12-20c0-6.6-5.4-12-12-12z');
  body.setAttribute('fill', variant === 'entrance' ? '#9a4a00' : '#175e42');
  body.setAttribute('stroke', '#ffffff');
  body.setAttribute('stroke-width', '2.5');
  const core = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  core.setAttribute('cx', '14');
  core.setAttribute('cy', '14');
  core.setAttribute('r', '4.5');
  core.setAttribute('fill', '#ffffff');
  svg.append(body, core);
  return L.divIcon({
    html: svg,
    className: variant === 'entrance' ? 'content-map-leaflet-pin is-entrance' : 'content-map-leaflet-pin',
    iconSize: [28, 36],
    iconAnchor: [14, 34]
  });
}

export function createCoordinateMapPicker(
  parent: HTMLElement,
  language: WorkspaceLanguage,
  options: CoordinateMapOptions
) {
  const variant = options.pinVariant ?? 'primary';
  const wrapper = document.createElement('div');
  wrapper.className = 'content-map-picker';
  wrapper.dataset.variant = variant;

  // Header toolbar: province bounds status + quick center / zoom actions
  const toolbar = document.createElement('div');
  toolbar.className = 'content-map-toolbar';

  const statusPill = document.createElement('span');
  statusPill.className = 'content-map-status';
  toolbar.append(statusPill);

  const actions = document.createElement('div');
  actions.className = 'content-map-actions';

  const makeButton = (key: WorkspaceMessageKey, navOnly = false) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'content-map-btn';
    if (navOnly) button.dataset.stepControl = '';
    language.set(button, key);
    return button;
  };

  let copyButton: HTMLButtonElement | undefined;
  if (options.getReferencePoint && !options.readonly) {
    copyButton = makeButton('workspaceEditorMapCopyMain');
    actions.append(copyButton);
  }

  let centerButton: HTMLButtonElement | undefined;
  if (!options.readonly) {
    centerButton = makeButton('workspaceEditorMapCenterTingo');
    actions.append(centerButton);
  }

  const provinceButton = makeButton('workspaceEditorMapProvinceView', true);
  const zoomInButton = makeButton('workspaceEditorMapZoomIn', true);
  const zoomOutButton = makeButton('workspaceEditorMapZoomOut', true);
  language.attribute(zoomInButton, 'aria-label', 'workspaceEditorMapZoomInLabel');
  language.attribute(zoomOutButton, 'aria-label', 'workspaceEditorMapZoomOutLabel');
  actions.append(provinceButton, zoomOutButton, zoomInButton);
  toolbar.append(actions);

  // Interactive Leaflet map container
  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'content-map-canvas-wrap';
  canvasWrap.setAttribute('role', 'region');
  language.attribute(canvasWrap, 'aria-label', 'workspaceEditorMapCanvasLabel');

  const mapNode = document.createElement('div');
  mapNode.className = 'content-map-canvas';
  canvasWrap.append(mapNode);

  // Optional quick coordinate / Google Maps URL paste strip
  let pasteRow: HTMLElement | undefined;
  if (!options.readonly) {
    pasteRow = document.createElement('div');
    pasteRow.className = 'content-map-paste-row';
    const pasteInput = document.createElement('input');
    pasteInput.type = 'text';
    pasteInput.className = 'content-map-paste-input';
    pasteInput.autocomplete = 'off';
    language.attribute(pasteInput, 'aria-label', 'workspaceEditorMapPasteLabel');
    language.attribute(pasteInput, 'placeholder', 'workspaceEditorMapPastePlaceholder');
    const applyPaste = () => {
      const parsed = parseCoordinatePair(pasteInput.value);
      if (!parsed) return;
      options.setPoint(parsed.latitude, parsed.longitude);
      sync(true, true);
      pasteInput.value = '';
    };
    pasteInput.addEventListener('change', applyPaste);
    pasteInput.addEventListener('paste', () => { window.setTimeout(applyPaste, 0); });
    pasteRow.append(pasteInput);
  }

  // Footer hints + exact numeric readout
  const footer = document.createElement('div');
  footer.className = 'content-map-footer';
  const hint = document.createElement('span');
  hint.className = 'content-map-hint';

  const providerFree = new URLSearchParams(window.location.search).get('tiles') === 'off' || Boolean(navigator.webdriver);
  const tilesEnabled = tilesEnabledForHost(source.deployedHosts, window.location.hostname, import.meta.env.DEV, providerFree);

  language.set(hint, options.readonly ? 'workspaceEditorMapReadonlyHint' : tilesEnabled ? 'workspaceEditorMapStreetHint' : 'workspaceEditorMapPickHint');
  const readout = document.createElement('span');
  readout.className = 'content-map-readout';
  footer.append(hint, readout);

  wrapper.append(toolbar, canvasWrap);
  if (pasteRow) wrapper.append(pasteRow);
  wrapper.append(footer);
  parent.append(wrapper);

  // Mount Leaflet map with province boundary polygon and optional OpenStreetMap street tiles.
  const initial = options.getPoint();
  const provinceBounds = L.latLngBounds(
    [provinceRegion.bounds.south, provinceRegion.bounds.west],
    [provinceRegion.bounds.north, provinceRegion.bounds.east]
  );
  const paddedMaxBounds = provinceBounds.pad(0.35);

  const map = L.map(mapNode, {
    attributionControl: false,
    zoomControl: false,
    zoomAnimation: false,
    fadeAnimation: false,
    center: isFinitePoint(initial) ? [initial.latitude, initial.longitude] : [DISCOVERY_CENTER.latitude, DISCOVERY_CENTER.longitude],
    zoom: isFinitePoint(initial) ? 16 : 15,
    minZoom: 8,
    maxZoom: source.maxZoom,
    maxBounds: paddedMaxBounds,
    maxBoundsViscosity: 0.7
  });

  if (tilesEnabled) {
    L.tileLayer(source.url, {
      tileSize: source.tileSize,
      maxZoom: source.maxZoom,
      detectRetina: false,
      noWrap: true
    }).addTo(map);
  }

  const provincePolygon = L.polygon(PROVINCE_RING_LATLNG, {
    color: '#175e42',
    weight: 2,
    dashArray: '6 4',
    fillColor: '#175e42',
    fillOpacity: tilesEnabled ? 0.03 : 0.08,
    interactive: false
  }).addTo(map);

  // Subtle reference ring at Tingo María center when street tiles are off
  if (!tilesEnabled) {
    L.circleMarker([DISCOVERY_CENTER.latitude, DISCOVERY_CENTER.longitude], {
      radius: 4,
      color: '#47634f',
      fillColor: '#47634f',
      fillOpacity: 0.7,
      weight: 1,
      interactive: false
    }).addTo(map);
  }

  let referenceCircle: L.CircleMarker | undefined;
  let activeMarker: L.Marker | undefined;

  function updateStatusAndButtons(point: CoordinatesPoint) {
    if (isFinitePoint(point)) {
      const inside = provinceRegion.contains(point);
      statusPill.dataset.tone = inside ? 'ok' : 'warning';
      language.set(statusPill, inside ? 'workspaceEditorMapInside' : 'workspaceEditorMapOutside');
      readout.textContent = `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}${tilesEnabled ? ' · © OpenStreetMap' : ''}`;
    } else {
      statusPill.dataset.tone = 'neutral';
      language.set(statusPill, 'workspaceEditorMapUnset');
      readout.textContent = tilesEnabled ? '© OpenStreetMap' : '';
    }
    if (copyButton && options.getReferencePoint) {
      copyButton.disabled = options.readonly || !isFinitePoint(options.getReferencePoint());
    }
    zoomInButton.disabled = map.getZoom() >= map.getMaxZoom();
    zoomOutButton.disabled = map.getZoom() <= map.getMinZoom();
  }

  function renderMarkers() {
    const refPoint = options.getReferencePoint?.();
    if (isFinitePoint(refPoint)) {
      if (!referenceCircle) {
        referenceCircle = L.circleMarker([refPoint.latitude, refPoint.longitude], {
          radius: 7,
          color: '#175e42',
          fillColor: '#ffffff',
          fillOpacity: 0.9,
          weight: 2.5,
          dashArray: '3 3',
          interactive: false
        }).addTo(map);
      } else {
        referenceCircle.setLatLng([refPoint.latitude, refPoint.longitude]);
      }
    } else if (referenceCircle) {
      referenceCircle.remove();
      referenceCircle = undefined;
    }

    const point = options.getPoint();
    if (isFinitePoint(point)) {
      if (!activeMarker) {
        activeMarker = L.marker([point.latitude, point.longitude], {
          icon: createPinIcon(variant),
          draggable: !options.readonly,
          keyboard: true
        }).addTo(map);
        if (!options.readonly) {
          activeMarker.on('dragend', () => {
            const pos = activeMarker!.getLatLng();
            const lat = roundCoord(pos.lat);
            const lng = roundCoord(pos.lng);
            if (validCoordinates({ latitude: lat, longitude: lng })) {
              options.setPoint(lat, lng);
              updateStatusAndButtons({ latitude: lat, longitude: lng });
            }
          });
        }
      } else {
        activeMarker.setLatLng([point.latitude, point.longitude]);
      }
    } else if (activeMarker) {
      activeMarker.remove();
      activeMarker = undefined;
    }

    updateStatusAndButtons(point);
  }

  if (!options.readonly) {
    map.on('click', (event: L.LeafletMouseEvent) => {
      const lat = roundCoord(event.latlng.lat);
      const lng = roundCoord(event.latlng.lng);
      if (!validCoordinates({ latitude: lat, longitude: lng })) return;
      options.setPoint(lat, lng);
      renderMarkers();
    });
  }

  map.on('zoomend', () => updateStatusAndButtons(options.getPoint()));
  zoomInButton.addEventListener('click', () => map.zoomIn());
  zoomOutButton.addEventListener('click', () => map.zoomOut());
  provinceButton.addEventListener('click', () => map.fitBounds(provincePolygon.getBounds(), { padding: [12, 12], animate: false }));
  centerButton?.addEventListener('click', () => {
    map.setView([DISCOVERY_CENTER.latitude, DISCOVERY_CENTER.longitude], 16, { animate: false });
    if (!isFinitePoint(options.getPoint())) {
      options.setPoint(DISCOVERY_CENTER.latitude, DISCOVERY_CENTER.longitude);
      renderMarkers();
    }
  });
  copyButton?.addEventListener('click', () => {
    const ref = options.getReferencePoint?.();
    if (!isFinitePoint(ref)) return;
    map.setView([ref.latitude, ref.longitude], Math.max(map.getZoom(), 17), { animate: false });
    options.setPoint(ref.latitude, ref.longitude);
    renderMarkers();
  });

  const resizeObserver = new ResizeObserver(() => map.invalidateSize({ animate: false }));
  resizeObserver.observe(mapNode);
  map.whenReady(() => window.setTimeout(() => map.invalidateSize({ animate: false }), 0));

  function sync(recenter = false, streetZoom = false) {
    const point = options.getPoint();
    if (recenter && isFinitePoint(point)) {
      map.setView([point.latitude, point.longitude], streetZoom ? Math.max(map.getZoom(), 16) : map.getZoom(), { animate: false });
    }
    renderMarkers();
  }

  renderMarkers();

  return {
    sync,
    destroy() {
      resizeObserver.disconnect();
      map.remove();
    }
  };
}

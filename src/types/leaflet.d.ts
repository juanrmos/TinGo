// Narrow declaration for the pinned renderer boundary; no extra type package.
declare module 'leaflet' {
  export interface Map {
    getCenter(): { lat: number; lng: number };
    getZoom(): number;
    getMinZoom(): number;
    getMaxZoom(): number;
    getSize(): Point;
    project(point: LatLng, zoom?: number): Point;
    setMinZoom(zoom: number): this;
    panInsideBounds(bounds: LatLngBounds, options: { animate: boolean }): this;
    setView(point: [number, number], zoom: number, options: { animate: boolean }): this;
    zoomIn(): this;
    zoomOut(): this;
    invalidateSize(options?: { animate?: boolean }): this;
    whenReady(callback: () => void): this;
    on(event: 'click', callback: (event: LeafletMouseEvent) => void): this;
    on(event: string, callback: () => void): this;
    removeLayer(layer: Marker | Circle | CircleMarker | Polygon): this;
    hasLayer(layer: Marker | Circle | CircleMarker | Polygon): boolean;
    fitBounds(points: [number, number][] | LatLngBounds, options: { padding: [number, number]; animate: boolean }): this;
    remove(): void;
  }
  export interface Circle {
    setStyle(style: { color: string }): this;
    addTo(map: Map): this;
    setLatLng(point: [number, number]): this;
    setRadius(meters: number): this;
  }
  export interface CircleMarker {
    addTo(map: Map): this;
    setLatLng(point: [number, number]): this;
    remove(): this;
  }
  export interface Polygon {
    addTo(map: Map): this;
    getBounds(): LatLngBounds;
  }
  export interface Marker {
    getLatLng(): LatLng;
    setLatLng(point: [number, number]): this;
    setZIndexOffset(offset: number): this;
    addTo(map: Map): this;
    on(event: string, callback: () => void): this;
    getElement(): HTMLElement | undefined;
    remove(): this;
  }
  export interface TileLayer {
    on(event: string, callback: (event: { tile: HTMLElement }) => void): this;
    addTo(map: Map): this;
    redraw(): this;
    isLoading(): boolean;
  }
  export interface Point { x: number; y: number; }
  export interface LatLng { lat: number; lng: number; }
  export interface LeafletMouseEvent { latlng: LatLng; }
  export interface LatLngBounds {
    getNorthWest(): LatLng;
    getSouthEast(): LatLng;
    pad(bufferRatio: number): LatLngBounds;
  }
  export function latLngBounds(points: [number, number][]): LatLngBounds;
  export function latLngBounds(corner1: [number, number], corner2: [number, number]): LatLngBounds;
  export function map(element: HTMLElement, options: Record<string, unknown>): Map;
  export function marker(point: [number, number], options: Record<string, unknown>): Marker;
  export function circle(point: [number, number], options: Record<string, unknown>): Circle;
  export function circleMarker(point: [number, number], options: Record<string, unknown>): CircleMarker;
  export function polygon(points: [number, number][], options: Record<string, unknown>): Polygon;
  export function divIcon(options: Record<string, unknown>): unknown;
  export function tileLayer(url: string, options: Record<string, unknown>): TileLayer;
}

// Narrow declaration for the pinned renderer boundary; no extra type package.
declare module 'leaflet' {
  export interface Map {
    getCenter(): { lat: number; lng: number };
    getZoom(): number;
    getMinZoom(): number;
    getSize(): Point;
    project(point: LatLng, zoom?: number): Point;
    setMinZoom(zoom: number): this;
    panInsideBounds(bounds: LatLngBounds, options: { animate: boolean }): this;
    setView(point: [number, number], zoom: number, options: { animate: boolean }): this;
    on(event: string, callback: () => void): this;
    removeLayer(layer: Marker | Circle): this;
    hasLayer(layer: Marker | Circle): boolean;
    fitBounds(points: [number, number][], options: { padding: [number, number]; animate: boolean }): this;
    remove(): void;
  }
  export interface Circle {
    setStyle(style: { color: string }): this;
    addTo(map: Map): this;
    setLatLng(point: [number, number]): this;
    setRadius(meters: number): this;
  }
  export interface Marker {
    setLatLng(point: [number, number]): this;
    setZIndexOffset(offset: number): this;
    addTo(map: Map): this;
    on(event: string, callback: () => void): this;
    getElement(): HTMLElement | undefined;
  }
  export interface TileLayer {
    on(event: string, callback: (event: { tile: HTMLElement }) => void): this;
    addTo(map: Map): this;
    redraw(): this;
    isLoading(): boolean;
  }
  export interface Point { x: number; y: number; }
  export interface LatLng { lat: number; lng: number; }
  export interface LatLngBounds {
    getNorthWest(): LatLng;
    getSouthEast(): LatLng;
  }
  export function latLngBounds(points: [number, number][]): LatLngBounds;
  export function map(element: HTMLElement, options: Record<string, unknown>): Map;
  export function marker(point: [number, number], options: Record<string, unknown>): Marker;
  export function circle(point: [number, number], options: Record<string, unknown>): Circle;
  export function divIcon(options: Record<string, unknown>): unknown;
  export function tileLayer(url: string, options: Record<string, unknown>): TileLayer;
}

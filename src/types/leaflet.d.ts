// Narrow declaration for the pinned renderer boundary; no extra type package.
declare module 'leaflet' {
  export interface Map {
    fitBounds(points: [number, number][], options: { padding: [number, number]; animate: boolean }): this;
    remove(): void;
  }
  export interface Marker {
    addTo(map: Map): this;
    on(event: string, callback: () => void): this;
    getElement(): HTMLElement | undefined;
  }
  export interface TileLayer {
    on(event: string, callback: () => void): this;
    addTo(map: Map): this;
  }
  export function map(element: HTMLElement, options: Record<string, unknown>): Map;
  export function marker(point: [number, number], options: Record<string, unknown>): Marker;
  export function divIcon(options: Record<string, unknown>): unknown;
  export function tileLayer(url: string, options: Record<string, unknown>): TileLayer;
}

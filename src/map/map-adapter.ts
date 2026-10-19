import type { Place } from '../domain/places';
import type { Coordinates } from '../domain/radius';

export interface MapAdapter {
  setPlaceNames(names: ReadonlyMap<string, string>): void;
  setControlLabels(labels: { zoomIn: string; zoomOut: string }): void;
  setSelectedPlace(id: string | null): void;
  getPlaceAnchor(id: string): { x: number; y: number } | null;
  getCenter(): Coordinates;
  setCenter(point: Coordinates): void;
  setVisiblePlaces(ids: readonly string[]): void;
  setRadius(radiusKm: number | null): void;
  destroy(): void;
}

export interface TileSource {
  readonly url: string;
  readonly attribution: string;
  readonly attributionUrl: string;
  readonly localDevelopmentOnly: boolean;
  readonly tileSize: number;
  readonly maxZoom: number;
}

export interface MapOptions {
  readonly places: readonly Place[];
  readonly source: TileSource;
  readonly tilesEnabled: boolean;
  readonly onTileState: (state: 'loading' | 'ready' | 'error' | 'disabled') => void;
  readonly onSelectPlace: (id: string, trigger: HTMLElement) => void;
  readonly onCenterChange: (center: Coordinates) => void;
  readonly onViewChange?: () => void;
}

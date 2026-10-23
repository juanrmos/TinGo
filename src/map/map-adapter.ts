import type { Place } from '../domain/catalog/places';
import type { Coordinates } from '../domain/discovery/radius';
import type { LocationFix } from '../location/location-controller';

export interface MapAdapter {
  setPlaceNames(names: ReadonlyMap<string, string>): void;
  setControlLabels(labels: { zoomIn: string; zoomOut: string }): void;
  setSelectedPlace(id: string | null): void;
  getPlaceAnchor(id: string): { x: number; y: number } | null;
  setCenter(point: Coordinates): void;
  setVisiblePlaces(ids: readonly string[]): void;
  setRadius(radiusKm: number | null, origin: Coordinates | null): void;
  setUserLocation(fix: LocationFix | null, fresh: boolean, label: string): void;
  retryTiles(): void;
  destroy(): void;
}

export interface TileSource {
  readonly url: string;
  readonly attribution: string;
  readonly attributionUrl: string;
  readonly deployedHosts: readonly string[];
  readonly tileSize: number;
  readonly maxZoom: number;
}

export interface MapOptions {
  readonly places: readonly Place[];
  readonly source: TileSource;
  readonly tilesEnabled: boolean;
  readonly onTileState: (state: 'loading' | 'ready' | 'error' | 'disabled') => void;
  readonly onSelectPlace: (id: string, trigger: HTMLElement) => void;
  readonly onViewChange?: () => void;
}

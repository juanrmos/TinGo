import type { Place } from '../domain/places';

export interface MapAdapter {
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
}

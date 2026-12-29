/** Web-Mercator maths for the pinpoint map: 256px OpenStreetMap tiles, all positions in "world pixels" at a zoom. */
export const TILE_SIZE = 256;
export const MIN_ZOOM = 4;
export const MAX_ZOOM = 19;
/** Where the web map opens when nothing is chosen (Hyderabad). */
export const DEFAULT_CENTER: LatLng = { latitude: 17.385, longitude: 78.4867 };

export interface LatLng { latitude: number; longitude: number }
export interface Tile { key: string; url: string; left: number; top: number }

/** Mercator has no poles; this is the last latitude the tiles show. */
const MAX_LATITUDE = 85.05112878;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const worldSize = (zoom: number) => TILE_SIZE * 2 ** zoom;

export function toWorld({ latitude, longitude }: LatLng, zoom: number): { x: number; y: number } {
  const sin = Math.sin((clamp(latitude, -MAX_LATITUDE, MAX_LATITUDE) * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * worldSize(zoom),
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize(zoom),
  };
}

export function fromWorld(x: number, y: number, zoom: number): LatLng {
  const size = worldSize(zoom);
  const turns = x / size - Math.floor(x / size); // past the date line, start again on the other side
  const n = Math.PI * (1 - 2 * clamp(y / size, 0, 1));
  return { latitude: (Math.atan(Math.sinh(n)) * 180) / Math.PI, longitude: turns * 360 - 180 };
}

/** The new centre after the map is dragged by dx, dy screen pixels. */
export function pan(center: LatLng, zoom: number, dx: number, dy: number): LatLng {
  const { x, y } = toWorld(center, zoom);
  return fromWorld(x - dx, y - dy, zoom);
}

/** Tiles that cover the view, plus `margin` pixels around it so a drag doesn't show empty edges. */
export function visibleTiles(center: LatLng, zoom: number, width: number, height: number, margin = 128): Tile[] {
  const { x, y } = toWorld(center, zoom);
  const left = x - width / 2;
  const top = y - height / 2;
  const count = 2 ** zoom;
  const tiles: Tile[] = [];
  for (let ty = Math.floor((top - margin) / TILE_SIZE); ty * TILE_SIZE < top + height + margin; ty++) {
    if (ty < 0 || ty >= count) continue;
    for (let tx = Math.floor((left - margin) / TILE_SIZE); tx * TILE_SIZE < left + width + margin; tx++) {
      const column = ((tx % count) + count) % count;
      tiles.push({
        key: `${zoom}/${tx}/${ty}`,
        url: `https://tile.openstreetmap.org/${zoom}/${column}/${ty}.png`,
        left: Math.round(tx * TILE_SIZE - left),
        top: Math.round(ty * TILE_SIZE - top),
      });
    }
  }
  return tiles;
}

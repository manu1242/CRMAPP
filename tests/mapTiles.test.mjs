import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CENTER, fromWorld, pan, toWorld, visibleTiles } from '../src/utils/mapTiles.ts';

const near = (a, b, off = 1e-6) => assert.ok(Math.abs(a - b) < off, `${a} is not near ${b}`);

test('a point survives the trip to pixels and back', () => {
  for (const point of [DEFAULT_CENTER, { latitude: -33.86, longitude: 151.2 }, { latitude: 0, longitude: 0 }]) {
    const { x, y } = toWorld(point, 16);
    const back = fromWorld(x, y, 16);
    near(back.latitude, point.latitude);
    near(back.longitude, point.longitude);
  }
});

test('Hyderabad is on the tile OpenStreetMap documents for it', () => {
  // slippy-map formula: x = floor((lon+180)/360 * 2^z), y from asinh(tan(lat))
  const { x, y } = toWorld(DEFAULT_CENTER, 12);
  const lat = (DEFAULT_CENTER.latitude * Math.PI) / 180;
  assert.equal(Math.floor(x / 256), Math.floor(((DEFAULT_CENTER.longitude + 180) / 360) * 4096));
  assert.equal(Math.floor(y / 256), Math.floor(((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * 4096));
});

test('dragging the map right and down moves the centre west and north', () => {
  const moved = pan(DEFAULT_CENTER, 14, 100, 100);
  assert.ok(moved.longitude < DEFAULT_CENTER.longitude);
  assert.ok(moved.latitude > DEFAULT_CENTER.latitude);
  const back = pan(moved, 14, -100, -100);
  near(back.latitude, DEFAULT_CENTER.latitude);
  near(back.longitude, DEFAULT_CENTER.longitude);
});

test('tiles cover the whole view and are never requested twice', () => {
  const tiles = visibleTiles(DEFAULT_CENTER, 12, 360, 240);
  assert.equal(new Set(tiles.map((t) => t.key)).size, tiles.length);
  assert.ok(Math.min(...tiles.map((t) => t.left)) <= 0 && Math.min(...tiles.map((t) => t.top)) <= 0);
  assert.ok(Math.max(...tiles.map((t) => t.left)) + 256 >= 360 && Math.max(...tiles.map((t) => t.top)) + 256 >= 240);
  assert.ok(tiles.length <= 16, `${tiles.length} tiles`);
});

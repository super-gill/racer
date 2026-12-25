/**
 * Scars in the ground where something scraped along it: a dark groove with the dirt thrown up at either side.
 *
 * Anything can make one, on any track: a Scratcher each (scrape.js does it with the sparks and dirt). They take their colour from
 * the track's dust.
 *
 * Every scar is part of one mesh, drawn in one call. They stay for the whole race: there is room for about ten
 * kilometres of them, and then the oldest go first.
 *
 * Each piece of a scar knows when in the race it was made. A replay keeps the race's own aside, lays its own as it plays, and
 * when it jumps to another moment fills in what was there by then (keepScars, scarsAt).
 */
import * as THREE from 'three';
import { scene } from './scene.js';
import { race } from '../shared/race.js';
import { trackInfo } from '../shared/track.js';
import { randRange } from '../shared/utils.js';

const MAX = 8000;                // pieces
const PIECE = 1.3;               // units: how long each is
const GAP = 12;                  // units: further than this from the last piece is another scar (a respawn, a skip)
const FADE_IN = 3;               // units from nothing to full depth, so a scar starts and ends in a point
const REPEAT = 9;                // units before the pattern comes round again
const HEIGHT = 0.06;

/** Across: thrown-up edge, groove, edge. Along: rough, broken up in places. */
function groove() {
  const canvas = document.createElement('canvas');
  const w = canvas.width = 128, h = canvas.height = 512;
  const g = canvas.getContext('2d'), image = g.createImageData(w, h);
  // Noise that joins up end to end.
  const waves = Array.from({ length: 9 }, (_, k) => [1 + k * 2, randRange(0, 6.3), randRange(0.4, 1) / (1 + k * 0.25)]);
  const wander = (v, shift) => waves.reduce((sum, [f, p, a]) => sum + a * Math.sin(v * f * Math.PI * 2 + p * shift), 0) / 4;
  // Lumps a few dots across, run together at their edges.
  const cols = w / 4, rows = h / 4, coarse = Float32Array.from({ length: cols * rows }, () => Math.random());
  const lumps = (x, y) => {
    const cx = Math.floor(x / 4), cy = Math.floor(y / 4), u = x / 4 - cx, v = y / 4 - cy;
    const at = (i, j) => coarse[((cy + j) % rows) * cols + Math.min(cols - 1, cx + i)];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(0, 0), at(1, 0), u), THREE.MathUtils.lerp(at(0, 1), at(1, 1), u), v);
  };
  for (let y = 0; y < h; y++) {
    const v = y / h, middle = 0.04 * wander(v, 1), half = 0.2 + 0.07 * wander(v, 2.3), left = 0.6 + 0.5 * wander(v, 3.1), right = 0.6 + 0.5 * wander(v, 4.7);
    for (let x = 0; x < w; x++) {
      const across = (x + 0.5) / w * 2 - 1 - middle, away = Math.abs(across), speck = lumps(x, y);
      const inside = 1 - THREE.MathUtils.smoothstep(away, half * 0.75, half * 1.25);
      const heap = across < 0 ? left : right;                 // how much dirt lies on this side, here
      const edge = Math.exp(-(((away - half - 0.2) / (0.12 + 0.12 * heap)) ** 2)) * THREE.MathUtils.clamp(heap, 0.15, 1);
      const scratch = 0.8 + 0.2 * Math.sin(across * 70 + wander(v, 1.7) * 2);
      // Darker down one wall of the groove than the other, and lumps of dirt with their shadows beside it.
      const light = inside * (0.17 + 0.12 * across / half) * scratch + (1 - inside) * (0.3 + 0.7 * THREE.MathUtils.smoothstep(speck, 0.3, 0.5));
      const k = (y * w + x) * 4;
      image.data[k] = image.data[k + 1] = image.data[k + 2] = 255 * light;
      image.data[k + 3] = 255 * Math.min(1, inside * 0.85 + edge * (0.25 + 0.75 * THREE.MathUtils.smoothstep(Math.abs(speck - 0.45), 0.05, 0.3))) * THREE.MathUtils.smoothstep(1 - Math.abs((x + 0.5) / w * 2 - 1), 0, 0.12);
    }
  }
  g.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const lists = { position: new Float32Array(MAX * 12), uv: new Float32Array(MAX * 8), color: new Float32Array(MAX * 16) };
const madeAt = new Float32Array(MAX);                 // race time of each piece
let next = 0, count = 0;

const geometry = new THREE.BufferGeometry();
const attributes = Object.entries(lists).map(([name, list]) => {
  const attribute = new THREE.BufferAttribute(list, list.length / MAX / 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute(name, attribute);
  return attribute;
});
{
  const up = new Float32Array(MAX * 12), index = new Uint16Array(MAX * 6);
  for (let i = 0; i < MAX * 4; i++) up[i * 3 + 1] = 1;
  for (let i = 0; i < MAX; i++) index.set([0, 1, 2, 1, 3, 2].map((k) => i * 4 + k), i * 6);
  geometry.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);
}
const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: groove(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }));
mesh.frustumCulled = false;
mesh.receiveShadow = true;
scene.add(mesh);

const _tint = new THREE.Color();

/** One end of a piece: the two corners, how far along the scar it is and how deep it is there. */
const writeEnd = (i, end, { corners, along, depth }) => {
  const k = i * 4 + end * 2;
  lists.position.set([corners[0], HEIGHT, corners[1], corners[2], HEIGHT, corners[3]], k * 3);
  lists.uv.set([0, along / REPEAT, 1, along / REPEAT], k * 2);
  lists.color.set([_tint.r, _tint.g, _tint.b, depth, _tint.r, _tint.g, _tint.b, depth], k * 4);
};

function addPiece(from, to) {
  const i = next;
  next = (next + 1) % MAX;
  count = Math.max(count, i + 1);
  const [r, g, b] = trackInfo.look.dust;
  _tint.setRGB(r, g, b, THREE.SRGBColorSpace);
  writeEnd(i, 0, from);
  writeEnd(i, 1, to);
  madeAt[i] = race.time;
  for (const attribute of attributes) {
    attribute.addUpdateRange(i * 4 * attribute.itemSize, 4 * attribute.itemSize);
    attribute.needsUpdate = true;
  }
  geometry.setDrawRange(0, count * 6);
}

/** Makes one scar at a time, as whatever it belongs to goes along. */
export class Scratcher {
  constructor() { this.last = null; }

  /** It is on the ground at x, z. depth: 0 to 1. width: of the whole scar, in units. */
  mark(x, z, depth, width) {
    const last = this.last;
    const dx = last ? x - last.x : 0, dz = last ? z - last.z : 0, far = Math.hypot(dx, dz);
    if (!last || far > GAP) { this.last = { x, z, along: randRange(0, REPEAT), run: 0, depth: 0, corners: null }; return; }
    if (far < PIECE) return;
    const rx = -dz / far * width / 2, rz = dx / far * width / 2;
    const run = last.run + far;
    const here = { x, z, run, along: last.along + far, depth: depth * Math.min(1, run / FADE_IN), corners: [x - rx, z - rz, x + rx, z + rz] };
    // It starts in a point.
    last.corners ??= [last.x - rx * 0.3, last.z - rz * 0.3, last.x + rx * 0.3, last.z + rz * 0.3];
    addPiece(last, here);
    this.last = here;
    this.rx = rx; this.rz = rz; this.dx = dx / far; this.dz = dz / far;
  }

  /** It has come off the ground: the scar runs out in a point. */
  lift() {
    const last = this.last;
    if (last?.corners) {
      const x = last.x + this.dx * PIECE, z = last.z + this.dz * PIECE;
      addPiece(last, { along: last.along + PIECE, depth: 0, corners: [x - this.rx * 0.3, z - this.rz * 0.3, x + this.rx * 0.3, z + this.rz * 0.3] });
    }
    this.last = null;
  }
}

/** Smooth ground: a new race. */
export function clearScars() {
  next = count = 0;
  geometry.setDrawRange(0, 0);
}

/* ---------- Replays ---------- */

/** The scars there are now, to be handed to scarsAt. */
export const keepScars = () => ({ next, count, madeAt: madeAt.slice(0, count),
  lists: Object.fromEntries(Object.entries(lists).map(([name, list]) => [name, list.slice(0, count * list.length / MAX)])) });

/** Only the kept scars that had been made by a time in the race. */
export function scarsAt(kept, time) {
  clearScars();
  // Oldest first: once the list has filled up, that is the one about to be written over.
  const first = kept.count === MAX ? kept.next : 0;
  for (let n = 0; n < kept.count; n++) {
    const from = (first + n) % kept.count;
    if (kept.madeAt[from] > time) break;
    for (const [name, list] of Object.entries(lists)) {
      const size = list.length / MAX;
      list.set(kept.lists[name].subarray(from * size, (from + 1) * size), count * size);
    }
    madeAt[count++] = kept.madeAt[from];
  }
  next = count % MAX;
  for (const attribute of attributes) {
    attribute.clearUpdateRanges();                      // all of it
    attribute.needsUpdate = true;
  }
  geometry.setDrawRange(0, count * 6);
}

/** How many pieces there are, for tests. */
export const scarCount = () => count;

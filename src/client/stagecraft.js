/**
 * What scenes with people in them are built from: boxes, boards with words on, pilots on their feet. Used by the podium
 * (podiumScene.js) and the tents at the track (paddock.js).
 */
import * as THREE from 'three';
import { seededRandom } from '../shared/utils.js';

const random = seededRandom(61);

export const std = (color, roughness = 0.8, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
export const wood = std(0x4a3524, 0.9), steel = std(0x3a332b, 0.6, 0.5), dark = std(0x211c17, 0.7, 0.3), gold = std(0xe8b84a, 0.25, 1), skin = std(0xa8744e), visor = std(0x14232c, 0.15, 0.6);

/** A shape that casts and takes shadows, at x, y, z of parent. */
export function mesh(geometry, material, x, y, z, parent) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = (w, h, d, material, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);

/** A board with a few words on it. */
export function board(w, h, draw, x, y, z, parent) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * 90); canvas.height = Math.round(h * 90);
  draw(canvas.getContext('2d'), canvas.width, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.9, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }), x, y, z, parent);
  m.castShadow = false;
  return m;
}
/** Words as big as they fit. */
export function words(g, text, w, h, colour, font = 'Impact, "Arial Narrow", sans-serif') {
  g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${Math.round(h * 0.62)}px ${font}`;
  g.fillText(text, w / 2, h * 0.53, w * 0.92);
}

/** A pilot on their feet, in the machine's colours, arms to be waved. cup: do they have the trophy? */
export function pilot({ base, accent }, cup) {
  const g = new THREE.Group(), suit = std(base, 0.75), trim = std(accent, 0.45);
  for (const s of [-1, 1]) {
    mesh(new THREE.CapsuleGeometry(0.115, 0.6, 4, 10), suit, s * 0.14, 0.5, 0, g);
    box(0.17, 0.13, 0.32, dark, s * 0.14, 0.07, 0.05, g);
  }
  mesh(new THREE.CapsuleGeometry(0.235, 0.42, 4, 14).scale(1.1, 1, 0.8), suit, 0, 1.15, 0, g);
  box(0.5, 0.09, 0.4, trim, 0, 0.9, 0, g);
  box(0.12, 0.5, 0.05, trim, 0, 1.2, 0.18, g);
  mesh(new THREE.SphereGeometry(0.13, 12, 10), skin, 0, 1.62, 0.02, g);
  mesh(new THREE.SphereGeometry(0.215, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.75), trim, 0, 1.68, 0, g);
  mesh(new THREE.SphereGeometry(0.222, 20, 8, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.36, Math.PI * 0.24), visor, 0, 1.68, 0, g);
  const arms = [-1, 1].map((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.27, 1.4, 0);
    mesh(new THREE.CapsuleGeometry(0.08, 0.5, 4, 10), suit, 0, 0.3, 0, arm);
    mesh(new THREE.SphereGeometry(0.1, 10, 8), dark, 0, 0.66, 0, arm);
    g.add(arm);
    return arm;
  });
  let trophy = null;
  if (cup) {
    trophy = new THREE.Group();
    const bowl = [[0, 0], [0.2, 0], [0.2, 0.06], [0.05, 0.1], [0.04, 0.26], [0.12, 0.34], [0.24, 0.52], [0.27, 0.74], [0.24, 0.74], [0.2, 0.52], [0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y));
    mesh(new THREE.LatheGeometry(bowl, 20), gold, 0, 0, 0, trophy);
    for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 14), gold, s * 0.29, 0.56, 0, trophy);
    g.add(trophy);
  }
  return { g, arms, trophy, beat: 5.5 + 2 * random(), phase: random() * 6 };
}

/** Takes everything out of a group and frees it. The materials all scenes share stay. */
export function strike(group) {
  const kept = new Set([wood, steel, dark, gold, skin, visor]);
  group.traverse((/** @type {any} */ o) => {
    o.geometry?.dispose();
    if (o.material && !kept.has(o.material)) { o.material.map?.dispose(); o.material.dispose(); }
  });
  group.clear();
}

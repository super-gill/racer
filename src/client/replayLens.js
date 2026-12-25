/**
 * The lens of a replay's cameras. By itself (null) each camera picks its own; otherwise it is one of these focal
 * lengths, as on a film camera (24 mm of picture, top to bottom).
 *
 * A short lens has to come close to fill the picture, so what is near towers over what is far: pods look huge. A long
 * one does it from far off, and presses the pods and the scenery behind them together.
 */
import * as THREE from 'three';

const LENSES = [12, 16, 20, 24, 35, 50, 85, 135, 200, 400];       // mm
const FILM = 24;
const ZOOM = 7;                                                     // how smartly the lens turns, share a second

const angleOf = (mm) => THREE.MathUtils.radToDeg(2 * Math.atan(FILM / 2 / mm));
const lengthOf = (fov) => FILM / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));

let picked = null;                 // mm, or null: the camera's own choice
let zoom = 0, from = 0;            // on the way from one lens (ln mm) to the next: 1 at the start, 0 when there

/** The next lens longer (1) or shorter (-1) than what the camera shows now, or its own choice again (0). fov: what it shows. */
export function turnLens(way, fov) {
  const shown = lengthOf(fov), now = picked ?? shown;
  const next = way > 0 ? LENSES.find((mm) => mm > now * 1.02) : way < 0 ? LENSES.findLast((mm) => mm < now / 1.02) : null;
  if (next === undefined) return;
  picked = next;
  from = Math.log(shown); zoom = 1;
}

/** A new replay, or the end of one. */
export function resetLens() { picked = null; zoom = 0; }

/** The lens angle to use now, for a camera that by itself would use `own`. */
export function lensAngle(own) {
  const to = Math.log(picked ?? lengthOf(own));
  return angleOf(Math.exp(to + (from - to) * zoom));
}

/** Every frame: seconds of real time, as you turn the lens even with the race standing still. */
export function moveLens(dt) { zoom = zoom < 0.01 ? 0 : zoom * Math.exp(-ZOOM * dt); }

export const lensName = () => (picked ? `${picked} mm` : 'Auto lens');

/**
 * The workshop on a controller. The left stick or d-pad moves down the settings and changes the one you are on, the right
 * stick turns the pod and L2 / R2 zoom, so you can look at what you are changing. R1 goes to the view buttons along the
 * top and back, Cross picks, and Circle goes back: to the settings, then to the way out, then out.
 */
import * as THREE from 'three';
import { pollPad, menuStep, padSticks, padTrigger, padInHand } from './gamepad.js';
import { nextStop, adjust } from './panelNav.js';
import { $, focused } from './dom.js';

const ORBIT = 2.4, TILT = 1.5, ZOOM = 1.3;        // at the end of the stick or trigger, a second
const orbit = new THREE.Spherical(), offset = new THREE.Vector3();
let came = null;                                  // the setting you went to the view buttons from

const stops = (bar) => /** @type {any[]} */ ([...$(bar ? 'viewbar' : 'panel').querySelectorAll('a, button, select, input')]);
const onBar = () => $('viewbar').contains(focused());
const toSettings = () => (came?.isConnected ? came : $('preset')).focus();

function switchBar() {
  if (onBar()) { toSettings(); return; }
  came = $('panel').contains(focused()) ? focused() : null;
  stops(true)[0].focus();
}

/** Every frame. turning: the close-up, where the pod can be turned. Returns true while the right stick or a trigger moves the camera. */
export function workshopPad(dt, camera, target, turning, { minDistance, maxDistance }) {
  const pressed = pollPad(), step = menuStep(true, performance.now() / 1000), at = focused();
  document.body.classList.toggle('on-pad', padInHand());
  if (pressed.has('r1') || pressed.has('l1')) switchBar();
  else if (pressed.has('circle')) {
    if (onBar()) toSettings(); else if (at === $('btn-back')) at.click(); else $('btn-back').focus();
  } else if (pressed.has('cross')) {
    if (at?.matches('select')) adjust(at, 1); else if (at?.matches('a, button')) at.click();
  } else if (step) {
    const across = step === 'ArrowRight' ? 1 : step === 'ArrowLeft' ? -1 : 0, down = step === 'ArrowDown' ? 1 : step === 'ArrowUp' ? -1 : 0;
    const bar = onBar();
    if (!bar && !$('panel').contains(at)) $('preset').focus();
    else if (!across || !adjust(at, across)) {
      // Down from the view buttons is back to the settings.
      if (bar && down) toSettings(); else nextStop(stops(bar), at, across, down)?.focus();
    }
  }
  const { x, y } = padSticks().right, zoom = padTrigger('l2') - padTrigger('r2');
  if (!turning || (!x && !y && !zoom)) return false;
  orbit.setFromVector3(offset.copy(camera.position).sub(target));
  orbit.theta -= x * ORBIT * dt;
  orbit.phi = Math.min(1.5, Math.max(0.15, orbit.phi - y * TILT * dt));
  orbit.radius = Math.min(maxDistance, Math.max(minDistance, orbit.radius * Math.exp(zoom * ZOOM * dt)));
  camera.position.copy(target).add(offset.setFromSpherical(orbit));
  return true;
}

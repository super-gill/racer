/**
 * Water injection: a small tank of water sprayed into the engines while the afterburner is lit. The steam
 * adds push and the water cools the burn, so the reheat pushes harder and heats the engines less. There is
 * only so much of it: once the tank is empty that is it for the race, pit crews included. The skill is
 * when to spend it. The parts that carry it are in parts.js (slot 'compressor'), through two build stats
 * (podBuild.js):
 *
 *   water       seconds of injection in the tank    waterPush   extra push while it flows
 *
 * The push is the same on both engines, like the afterburner's, so it never turns the pod. The water is
 * weight until it is spent. Real jets did this on heavy take-offs, and left the same black smoke.
 * The driver holds a button for it (client/input.js); the AI spends it as soon as it lights the
 * afterburner, which is the quickest way down a sprint (saved for the end, it buys a bigger trap speed).
 */
import { tuning } from './tuning.js';
import { buildOf } from './podBuild.js';
import { emit } from './events.js';

/** Seconds of injection a pod's tank holds when full; 0 without a kit. */
export const waterCapacity = (pod) => Math.max(0, buildOf(pod).water - 1);

/** How lit the afterburner has to be before the water goes in. */
const LIT = 0.5;

/** One step of a pod's water, after its afterburner's: flows while the driver asks and the reheat is lit, until it is gone. */
export function updateWater(pod, controls, dt) {
  const { engineL, engineR } = pod.components;
  const on = controls.water === true && pod.water > 0 && Math.min(engineL.afterburner, engineR.afterburner) > LIT;
  const step = dt / Math.max(0.01, tuning.waterRampTime);
  pod.waterFlow = on ? Math.min(1, pod.waterFlow + step) : Math.max(0, pod.waterFlow - step);
  if (!on) return;
  pod.water = Math.max(0, pod.water - dt);
  if (pod.water === 0) emit('waterOut', { pod });
}

/** Extra push from the water on each engine, as a fraction of full dry thrust. */
export const waterPush = (pod, engine) => Math.max(0, buildOf(pod).waterPush - 1) * pod.waterFlow * engine.afterburner;

/** Extra cooling from the water, on the same scale as the cooler's vents (flaps.js). */
export const waterCooling = (pod, engine) => tuning.waterCooling * pod.waterFlow * engine.afterburner;

/** What the water left in the tank weighs, as a fraction of a stock pod's weight. */
export const waterWeight = (pod) => tuning.waterWeight * pod.water;

/**
 * Headless simulation test. Runs full races with no browser and no graphics, the same way the
 * Node host will. Fails (exit code 1) if any pod doesn't finish.
 *
 *   npm test
 *
 * Scenarios: 1 human with 5 AI (single player), and 4 humans with 2 AI (a full LAN race).
 * Humans are driven by the AI here (autodrive).
 */
import { FIXED_DT, LAPS } from '../src/shared/config.js';
import { setupRace, simStep, pods, race, standings } from '../src/shared/race.js';
import { drainEvents } from '../src/shared/events.js';
import { PRESETS, sanitizeSpec } from '../src/shared/podPresets.js';
import { formatTime } from '../src/shared/utils.js';
import { Pod } from '../src/shared/pod.js';
import { fuelToFinish, stepPodPhysics } from '../src/shared/physics.js';

function runRace(label, humans) {
  const humanPods = setupRace(humans);
  for (const pod of humanPods) pod.autodrive = true;
  const counts = {};
  for (let t = 0; t < 400 && pods.some((p) => p.active); t += FIXED_DT) {
    simStep(FIXED_DT);
    for (const e of drainEvents()) counts[e.type] = (counts[e.type] || 0) + 1;
  }
  console.log(`\n${label}: race time ${formatTime(race.time)}, phase ${race.phase}`);
  for (const pod of standings()) {
    const laps = pod.lapTimes.map(formatTime).join('  ');
    const who = pod.human ? 'human' : 'AI   ';
    console.log(`  ${who} ${pod.name.padEnd(14)} ${pod.finished ? 'finished' : pod.dnf ?? 'running'}  laps ${laps}  wrecks ${pod.crashCount}  fuel ${pod.fuel.toFixed(0)}%`);
  }
  console.log('  Events:', counts);
  return pods.filter((p) => !p.finished).map((p) => `${label}: ${p.name}`);
}

/** Holds a pod's levers for a few seconds and reports how fast it ends up turning and moving. */
function holdLevers(left, right, boost, seconds = 3) {
  const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
  for (let t = 0; t < seconds; t += FIXED_DT) stepPodPhysics(pod, { left, right, boost }, FIXED_DT);
  const { engineL, engineR } = pod.components;
  return { angVel: pod.angVel, speed: Math.hypot(pod.vx, pod.vy), abL: engineL.afterburner, abR: engineR.afterburner, fuel: pod.fuel };
}

// Fuel burns all the time, much faster on afterburner, and a race is a real budget.
function fuelChecks() {
  const errors = [];
  const start = holdLevers(0, 0, false, 0).fuel;
  const used = (left, boost) => start - holdLevers(left, left, boost, 4).fuel;
  const idle = used(0, false), dry = used(1, false), lit = used(1, true);
  if (!(idle > 0)) errors.push('engines burn nothing at idle');
  if (!(lit > dry * 3)) errors.push(`afterburner burn (${lit.toFixed(2)}) not well above full dry (${dry.toFixed(2)})`);
  const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
  const need = fuelToFinish(pod);
  if (!(need > 35 && need < 80)) errors.push(`a dry race needs ${need.toFixed(0)}% of the tank (want 35 to 80)`);
  const spareSeconds = (pod.fuel - need) / ((lit - dry) / 4);
  if (!(spareSeconds > 8 && spareSeconds < 40)) errors.push(`spare fuel buys ${spareSeconds.toFixed(0)} s of afterburner (want 8 to 40)`);
  console.log(`\n=== Fuel ===\n  4 s burn: idle ${idle.toFixed(2)}, full dry ${dry.toFixed(2)}, afterburner ${lit.toFixed(2)}`);
  console.log(`  dry race needs ${need.toFixed(0)}%, the rest buys about ${spareSeconds.toFixed(0)} s of afterburner`);
  return errors.map((e) => `fuel: ${e}`);
}

// The afterburner is shared: it lights on both engines together and adds no turning force.
function afterburnerChecks() {
  const errors = [];
  const straightDry = holdLevers(1, 1, false), straightAb = holdLevers(1, 1, true);
  if (!(straightAb.speed > straightDry.speed * 1.05)) errors.push('afterburner adds no speed on a straight');
  const turnDry = holdLevers(1, 0.4, false), turnAb = holdLevers(1, 0.4, true);
  if (turnAb.abL < 0.99 || turnAb.abL !== turnAb.abR) errors.push('afterburner not lit evenly on both engines while turning');
  if (Math.abs(turnAb.angVel - turnDry.angVel) > Math.abs(turnDry.angVel) * 0.05) {
    errors.push(`afterburner changes turn rate (${turnDry.angVel.toFixed(3)} dry, ${turnAb.angVel.toFixed(3)} lit)`);
  }
  console.log(`\n=== Afterburner ===\n  straight speed ${straightDry.speed.toFixed(1)} dry, ${straightAb.speed.toFixed(1)} lit`);
  console.log(`  turn rate ${turnDry.angVel.toFixed(3)} dry, ${turnAb.angVel.toFixed(3)} lit`);
  return errors.map((e) => `afterburner: ${e}`);
}

/** Every preset must already be a valid spec: sanitising it changes nothing. */
function presetChecks() {
  const bad = Object.entries(PRESETS).filter(([, spec]) => JSON.stringify(sanitizeSpec(spec)) !== JSON.stringify(spec));
  console.log(`\nPresets: ${Object.keys(PRESETS).length}, ${bad.length ? 'invalid: ' + bad.map(([n]) => n).join(', ') : 'all valid'}`);
  return bad.map(([name]) => `preset ${name} is not a valid spec`);
}

const failures = [
  ...presetChecks(),
  ...afterburnerChecks(),
  ...fuelChecks(),
  ...runRace('1 human + 5 AI', [{ name: 'You', spec: PRESETS['Redline Special'] }]),
  ...runRace('4 humans + 2 AI', ['P1', 'P2', 'P3', 'P4'].map((name, i) => ({ name, spec: Object.values(PRESETS)[i] }))),
  ...runRace('4 humans on salvage-yard pods', ['P1', 'P2', 'P3', 'P4'].map((name, i) => ({ name, spec: Object.values(PRESETS)[6 + i] }))),
];

if (failures.length) {
  console.error(`\nFAIL: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nPASS');

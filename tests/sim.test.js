/**
 * Headless simulation test. Runs full races with no browser and no graphics, the same way the
 * Node host will. Fails (exit code 1) if any pod doesn't finish.
 *
 *   npm test
 *   node tests/sim.test.js general     only that part: 'general', 'tournament', 'racers', 'reset', 'replay', 'school' (the flying lesson's track), 'reversed' or track ids (several can be given)
 *
 * Scenarios: 1 human with 5 AI (single player), and 4 humans with 2 AI (a full LAN race), on every
 * track. Humans are driven by the AI here (autodrive). Jumps, shortcuts and fuel are checked per track.
 */
import { FIXED_DT, LAPS, SAMPLE_SPACING } from '../src/shared/config.js';
import { setupRace, simStep, pods, race, standings, loadSetup, resetRace } from '../src/shared/race.js';
import { drainEvents } from '../src/shared/events.js';
import { PRESETS, sanitizeSpec } from '../src/shared/podPresets.js';
import { FRAMES } from '../src/shared/tryOuts.js';
import { formatTime, seededRandom } from '../src/shared/utils.js';
import { Pod } from '../src/shared/pod.js';
import { podMass } from '../src/shared/podMass.js';
import { fuelToFinish, stepPodPhysics, collideWithTrack, collideWithObstacles, collidePods } from '../src/shared/physics.js';
import { podBars, barGap, tangled } from '../src/shared/podShape.js';
import { aiKicks, updateTangles } from '../src/shared/tangle.js';
import { mostGive, shareOf, stepGive } from '../src/shared/podGive.js';
import { routes, shortcuts, ramps, obstacles, crossings, mainIndexFor, indexDelta, loadTrack, trackInfo, heatAt, N, track, raceLaps, roadAt, wallAt, insideRoute, nearestOnRoute, gates, pitLane, pitBox, pitLimiter, courseLo, courseHi, openCourse, wrapIndex, startIndex, lapSamples, gardens, vents, rockfalls, faults } from '../src/shared/track.js';
import { TRACKS, SCHOOL_TRACK } from '../src/shared/tracks.js';
import { AI_DRIVERS } from '../src/shared/config.js';
import { ENGINE_BENCH } from '../src/shared/engineBuild.js';
import { podCondition, hitPod, wreckSpeed } from '../src/shared/damage.js';
import { tuning, TUNING_DEFAULTS } from '../src/shared/tuning.js';
import { newTournament, nextTrack, scoreRace, table, standingsView, isOver, POINTS, FINISH_FIELD_LIMIT } from '../src/shared/tournament.js';
import { finishField } from '../src/shared/race.js';
import { entryChecks, entryFaults, entryProblems, meetRule } from '../src/shared/entry.js';
import { podBuild, podStats, podRating, ratingAsNew, thickAirDrag, topSpeed, compareBuilds, STOCK_RATING, fuelCapacity, tanksOn, roughFelt } from '../src/shared/podBuild.js';
import { PARTS, MAKERS, SLOT_KEYS, BASE_PARTS, STAT_WORDS, rolledStats, engineAir, specStats, isSold } from '../src/shared/parts.js';
import { shapeStats } from '../src/shared/shapes.js';
import { KITS, KITBASHES, PROTOTYPES, FORMULA, hullOf, makerOfBody } from '../src/shared/kitbash.js';
import { MIX, kindOf, machinesIn } from '../src/shared/machines.js';
import { applyHumanInput, Levers } from '../src/shared/levers.js';
import { stickLever, padSteer, rawLevers, triggerSide, TRIGGER_JOBS } from '../src/client/gamepad.js';
import { STEER_RATES, steerKind, steerLimit, steerTravel, steerRate, stepSteerRate } from '../src/client/steerRate.js';
import { Box3 } from 'three';
import { KINDS as LANDMARKS, buildLandmark, placeOf } from '../src/client/landmarks.js';
import { PointSteer, pointBalance, KeySteer } from '../src/client/steadySteer.js';
import { sanitizeInput, packPod, unpackPod } from '../src/shared/netState.js';
import { wrapAngle } from '../src/shared/utils.js';
import { clone } from '../src/shared/podPresets.js';
import { DIFFICULTIES } from '../src/shared/ai.js';
import { lineOf, shortcutGain } from '../src/shared/aiLine.js';
import { crewSetup, cleanSetup, forecast } from '../src/shared/raceSetup.js';
import { tankLevel } from '../src/shared/fuelTanks.js';
import { FUEL_MAPS } from '../src/shared/fuelMap.js';
import { heatTargetOf, topHeat } from '../src/shared/flaps.js';
import { applySystemsInput, IDLE_INPUT } from '../src/shared/race.js';
import { updateAero, washHeat, draftDrag } from '../src/shared/aero.js';
import * as Garage from '../src/shared/garage.js';
import * as Deals from '../src/shared/deals.js';
import * as Bays from '../src/shared/podBays.js';
import * as Lot from '../src/shared/usedLot.js';
import { mash, sensibleRating } from '../src/shared/kitMash.js';
import { cleanRecipe } from '../src/shared/kitPieces.js';
import { LEGENDS, LEGEND_SLOTS } from '../src/shared/legends.js';
import { BRANDS, SPONSORS, sponsorDef } from '../src/shared/brands.js';
import { CREWS } from '../src/shared/crew.js';
import { serviceTime } from '../src/shared/pits.js';
import * as Shops from '../src/shared/shops.js';
import * as Career from '../src/shared/career.js';
import * as CareerStore from '../src/client/careerStore.js';
import { CUPS, cupDef, isCupId } from '../src/shared/cups.js';
import { reversed } from '../src/shared/reverse.js';
import * as Season from '../src/shared/season.js';
import { RACERS, WORKS_PODS, racerDef, racerPod, legendDriver, FRONT, MIDDLE, BACK } from '../src/shared/racers.js';
import { KINDS, STYLES, isTrackId, isSprint, trackDef } from '../src/shared/tracks.js';
import { dropLoose } from '../src/client/looseGlass.js';
import { rockfallAt, ventAt, updateHazards, inVent, FALL_TIME } from '../src/shared/hazards.js';
import { startCondition, COND_MIN, ZONES } from '../src/shared/parts.js';
import { sanitizeSavedPod } from '../src/shared/podPresets.js';
import { ReplayTape, ROW_DT } from '../src/shared/replayTape.js';
import { placeCameras, placeBeside, stillSees } from '../src/shared/trackCameras.js';

const PARTS_OF_FIELD = [FRONT, MIDDLE, BACK];

function runRace(label, humans) {
  label = `${trackInfo.name}, ${label}`;
  const humanPods = setupRace(humans);
  for (const pod of humanPods) pod.autodrive = true;
  const counts = {};
  const shortcutRuns = new Map();
  for (let t = 0; t < 800 && pods.some((p) => p.active); t += FIXED_DT) {
    const before = pods.map((p) => p.route);
    simStep(FIXED_DT);
    pods.forEach((p, i) => { if (p.route > 0 && before[i] === 0) shortcutRuns.set(p.name, (shortcutRuns.get(p.name) ?? 0) + 1); });
    for (const e of drainEvents()) counts[e.type] = (counts[e.type] || 0) + 1;
  }
  console.log(`\n${label}: race time ${formatTime(race.time)}, phase ${race.phase}`);
  for (const pod of standings()) {
    const laps = pod.lapTimes.map(formatTime).join('  ');
    const who = pod.human ? 'human' : 'AI   ';
    console.log(`  ${who} ${pod.name.padEnd(14)} ${pod.finished ? 'finished' : pod.dnf ?? 'running'}  laps ${laps}  wrecks ${pod.crashCount}  fuel ${pod.fuel.toFixed(0)}%  shortcuts ${shortcutRuns.get(pod.name) ?? 0}`);
  }
  console.log('  Events:', counts);
  // A pod destroyed by damage is a legitimate result; anything else that didn't finish is a failure.
  const errors = pods.filter((p) => !p.finished && p.dnf !== 'Destroyed').map((p) => `${label}: ${p.name}`);
  if (ramps.length && !(counts.jump > 0)) errors.push(`${label}: nobody jumped`);
  // A pit lane counts as one, unless the race needs no stop (spare in tracks.js).
  if (shortcuts.some((r) => !r.pit || !trackInfo.pit.spare) && !shortcutRuns.size) errors.push(`${label}: nobody took a shortcut`);
  return errors;
}

/** Holds a pod's levers for a few seconds and reports how fast it ends up turning and moving. */
function holdLevers(left, right, boost, seconds = 3, spec = PRESETS['Redline Special']) {
  const pod = new Pod({ id: 0, name: 'test', spec, color: 0, ai: {} });
  for (let t = 0; t < seconds; t += FIXED_DT) stepPodPhysics(pod, { left, right, boost }, FIXED_DT);
  const { engineL, engineR } = pod.components;
  return { angVel: pod.angVel, speed: Math.hypot(pod.vx, pod.vy), abL: engineL.afterburner, abR: engineR.afterburner, fuel: pod.fuel };
}

/**
 * Keyboard steering. A playtest found classic linked levers fishtail: a key tap keeps the pod turning
 * long after it is let go (the engines lag), so new players over-correct. Assisted steering (the default)
 * must stop the spin soon after the key is let go, without swinging back, and still turn usefully.
 * Classic linked levers must be unchanged.
 */
function steeringChecks() {
  const errors = [];
  const keys = (mode, steer) => ({ mode, throttle: 1, steer, left: 0, right: 0, full: false, cut: false, boost: false });
  const drive = (mode, hold, after = 3) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    let turned = 0;                                                       // unwrapped heading change
    const step = (steer) => {
      const before = pod.heading;
      stepPodPhysics(pod, applyHumanInput(pod.levers, keys(mode, steer), FIXED_DT, pod), FIXED_DT);
      turned += wrapAngle(pod.heading - before);
    };
    for (let t = 0; t < 4; t += FIXED_DT) step(0);                       // up to speed in a straight line
    turned = 0;
    for (let t = 0; t < hold; t += FIXED_DT) step(1);
    const atRelease = turned;
    let back = 0, maxSlip = 0;
    for (let t = 0; t < after; t += FIXED_DT) {
      step(0);
      if (pod.angVel < -0.15) back = Math.max(back, -pod.angVel);             // swinging the other way
      if (pod.speed > 10) maxSlip = Math.max(maxSlip, Math.abs(wrapAngle(Math.atan2(pod.vy, pod.vx) - pod.heading)));
    }
    return { coast: turned - atRelease, spin: Math.abs(pod.angVel), back, maxSlip, total: turned };
  };
  const deg = (r) => `${(r * 180 / Math.PI).toFixed(0)} deg`;
  for (const hold of [0.1, 0.4, 1]) {
    const classic = drive('linked', hold), assisted = drive('assisted', hold);
    console.log(`  ${hold} s tap: classic keeps turning ${deg(classic.coast)} after release, assisted ${deg(assisted.coast)} (slip ${deg(classic.maxSlip)} vs ${deg(assisted.maxSlip)})`);
    if (!(Math.abs(assisted.coast) < 0.45)) errors.push(`assisted: a ${hold} s tap keeps turning ${deg(assisted.coast)} after release`);
    if (!(Math.abs(assisted.coast) < Math.abs(classic.coast) * 0.6)) errors.push(`assisted: a ${hold} s tap coasts ${deg(assisted.coast)}, not much less than classic ${deg(classic.coast)}`);
    if (assisted.spin > 0.05) errors.push(`assisted: still spinning ${assisted.spin.toFixed(2)} rad/s 3 s after a ${hold} s tap`);
    if (assisted.back > 0.25) errors.push(`assisted: swings back at ${assisted.back.toFixed(2)} rad/s after a ${hold} s tap`);
  }
  // Still turns properly: a held key keeps turning at about the rate asked for.
  const held = drive('assisted', 3, 0);
  if (!(held.total > 2.5)) errors.push(`assisted: holding a key 3 s only turned ${deg(held.total)}`);

  // Classic linked levers unchanged: a full split at full throttle reaches the reverser, as before.
  const lv = new Levers();
  for (let t = 0; t < 1; t += FIXED_DT) applyHumanInput(lv, keys('linked', 1), FIXED_DT);
  if (!(Math.abs(lv.right - (1 - tuning.splitDepth)) < 1e-9 && lv.left === 1)) errors.push(`classic linked levers changed (L ${lv.left}, R ${lv.right})`);

  // Mouse steering: the wheel asks the assist for a turn rate, so a steady wheel gives a steady turn
  // at that fraction of the full rate, and centring it stops the spin without a swing back.
  const mouseIn = (balance) => ({ ...keys('mouse', 0), balance });
  const mouseDrive = (balance, hold) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    let turned = 0;
    const step = (b) => {
      const before = pod.heading;
      stepPodPhysics(pod, applyHumanInput(pod.levers, mouseIn(b), FIXED_DT, pod), FIXED_DT);
      turned += wrapAngle(pod.heading - before);
    };
    for (let t = 0; t < 4; t += FIXED_DT) step(0);
    turned = 0;
    for (let t = 0; t < hold; t += FIXED_DT) step(balance);
    const rate = pod.angVel, atRelease = turned;
    let back = 0;
    for (let t = 0; t < 3; t += FIXED_DT) { step(0); if (pod.angVel < -0.15) back = Math.max(back, -pod.angVel); }
    return { rate, coast: turned - atRelease, back, spin: Math.abs(pod.angVel) };
  };
  const gentle = mouseDrive(0.2, 2), fullWheel = mouseDrive(1, 2), flick = mouseDrive(1, 0.4);
  console.log(`  mouse: 20% wheel turns at ${gentle.rate.toFixed(2)} rad/s, full ${fullWheel.rate.toFixed(2)} (asks ${(0.2 * tuning.assistTurnRate).toFixed(2)} / ${tuning.assistTurnRate}); 0.4 s flick coasts ${(flick.coast * 180 / Math.PI).toFixed(0)} deg`);
  if (!(Math.abs(gentle.rate - 0.2 * tuning.assistTurnRate) < 0.1)) errors.push(`mouse: 20% wheel turns at ${gentle.rate.toFixed(2)} rad/s, not about ${(0.2 * tuning.assistTurnRate).toFixed(2)}`);
  if (!(fullWheel.rate > gentle.rate * 3)) errors.push(`mouse: full wheel ${fullWheel.rate.toFixed(2)} rad/s barely more than 20% ${gentle.rate.toFixed(2)}`);
  if (!(Math.abs(flick.coast) < 0.45) || flick.back > 0.25 || flick.spin > 0.05) errors.push(`mouse: centring after a flick coasts ${flick.coast.toFixed(2)} rad, swings back ${flick.back.toFixed(2)}, spin ${flick.spin.toFixed(2)}`);
  const lan = sanitizeInput({ mode: 'mouse', balance: 3 });
  if (lan.balance !== 1 || sanitizeInput({ mode: 'mouse', balance: 'x' }).balance !== 0) errors.push('LAN input does not clamp the mouse balance');

  // Steering amount: sprints turn far less for the same wheel, and no amount asks for more than full lock.
  const sprintWheel = mouseDrive(steerLimit(steerRate('sprint')), 2);
  if (!(sprintWheel.rate < fullWheel.rate * 0.4 && sprintWheel.rate > 0.2)) errors.push(`steering amount: full wheel on a sprint turns at ${sprintWheel.rate.toFixed(2)} rad/s, against ${fullWheel.rate.toFixed(2)} on a circuit`);
  if (STEER_RATES.some((r) => steerLimit(r) > 1 || steerTravel(r) < 1)) errors.push('steering amount: a setting goes past full lock');
  const kinds = Object.fromEntries(TRACKS.map((d) => [d.id, steerKind(d)]));
  if (kinds['salt-dash'] !== 'sprint' || kinds['canyon-dash'] !== 'circuit' || kinds.desert !== 'circuit') errors.push(`steering amount: wrong kinds ${JSON.stringify(kinds)}`);
  for (let i = 0; i < 20; i++) stepSteerRate('sprint', -1);
  if (steerRate('sprint') !== STEER_RATES[0] || steerRate('circuit') !== 1) errors.push('steering amount: stepping down does not stop at the lowest, or changes circuits too');

  // The easier schemes (steadySteer.js). Point to steer: the pod turns by about as far as the mouse was moved, straightens up
  // by itself with the wheel back in the centre, and never turns harder than the end of the wheel does.
  const steadied = (steer, seconds) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    let turned = 0, fastest = 0, furthest = 0;
    const run = (time, now) => {
      for (let t = 0; t < time; t += FIXED_DT) {
        const before = pod.heading;
        stepPodPhysics(pod, applyHumanInput(pod.levers, mouseIn(steer(pod, now)), FIXED_DT, pod), FIXED_DT);
        turned += wrapAngle(pod.heading - before);
        fastest = Math.max(fastest, pod.angVel);
        furthest = Math.max(furthest, turned);
      }
    };
    run(4, 'before');
    turned = furthest = 0;
    run(seconds, 'steering');
    const atRelease = turned;
    run(4, 'after');
    return { turned, coast: turned - atRelease, back: furthest - turned, spin: Math.abs(pod.angVel), fastest };
  };
  for (const angle of [0.1, 0.5, 1]) {
    const point = new PointSteer();
    let wheel = 0, moved = false;
    const r = steadied((pod, now) => {
      if (now !== 'before' && !moved) { wheel = angle; moved = true; }
      wheel = point.unwind(wheel, pod.heading);
      return pointBalance(wheel, pod.angVel);
    }, FIXED_DT);
    console.log(`  point to steer: mouse moved ${deg(angle)} turns the pod ${deg(r.turned)}, swinging back ${deg(r.back)}`);
    if (!(Math.abs(r.turned - angle) < 0.08 && r.back < 0.06 && r.spin < 0.05 && Math.abs(wheel) < 0.08)) errors.push(`point to steer: ${deg(angle)} of mouse turns ${deg(r.turned)}, back ${deg(r.back)}, spin ${r.spin.toFixed(2)}, wheel ${wheel.toFixed(2)}`);
    if (r.fastest > fullWheel.rate + 0.1) errors.push(`point to steer turns at ${r.fastest.toFixed(2)} rad/s, the wheel's end only at ${fullWheel.rate.toFixed(2)}`);
  }
  if (Math.abs(pointBalance(1, 0, 0.3)) > 0.3) errors.push('point to steer goes past the steering amount');
  const put = new PointSteer();
  put.unwind(0.5, 0);
  if (put.unwind(0.5, 2) !== 0) errors.push('point to steer: still turning after the pod is put back on the track');
  // Steadied keys: a tap turns a little, longer turns more, and the nose stops soon after the key is let go and stays there.
  let last = 0;
  for (const hold of [0.1, 0.4, 1]) {
    const keySteer = new KeySteer();
    const r = steadied((pod, now) => keySteer.step(now === 'steering' ? 1 : 0, pod, FIXED_DT), hold), classic = drive('linked', hold);
    console.log(`  steadied keys: ${hold} s press turns ${deg(r.turned)}, ${deg(r.coast)} of it after release (linked levers ${deg(classic.total)}, ${deg(classic.coast)})`);
    if (!(r.turned > last && Math.abs(r.coast) < 0.45 && r.back < 0.12 && r.spin < 0.05)) errors.push(`steadied keys: ${hold} s press turns ${deg(r.turned)}, ${deg(r.coast)} after release, back ${deg(r.back)}, spin ${r.spin.toFixed(2)}`);
    if (hold === 0.1 && r.turned > 0.2) errors.push(`steadied keys: a tap turns ${deg(r.turned)}`);
    last = r.turned;
  }
  const longHold = new KeySteer(), wide = steadied((pod, now) => longHold.step(now === 'steering' ? 1 : 0, pod, FIXED_DT), 4);
  if (!(wide.fastest > fullWheel.rate * 0.9 && wide.fastest < fullWheel.rate + 0.1)) errors.push(`steadied keys: held turns at ${wide.fastest.toFixed(2)} rad/s, the wheel's end at ${fullWheel.rate.toFixed(2)}`);

  // Controller: sticks as a thumb holds them (never quite matched, never quite to the end), y up being -1.
  const padIn = (mode, ly, ry, more = {}) => {
    const sticks = [stickLever(ly), stickLever(ry)], [leverL, leverR] = mode === 'sticksRaw' ? rawLevers(...sticks) : sticks;
    return { ...keys(mode, 0), leverL, leverR, balance: mode === 'sticks' ? padSteer(leverL, leverR) : 0, ...more };
  };
  const padDrive = (mode, phases, spec = PRESETS['Redline Special']) => {
    const pod = new Pod({ id: 0, name: 'test', spec, color: 0, ai: {} });
    return phases.map(([seconds, ly, ry, more]) => {
      let turned = 0, lit = 0;
      for (let t = 0; t < seconds; t += FIXED_DT) {
        const before = pod.heading;
        stepPodPhysics(pod, applyHumanInput(pod.levers, padIn(mode, ly, ry, more), FIXED_DT, pod), FIXED_DT);
        turned += wrapAngle(pod.heading - before);
        lit = Math.max(lit, pod.components.engineL.afterburner);
      }
      return { turned, lit, speed: pod.speed, rate: pod.angVel };
    });
  };
  const [cruise, burn] = padDrive('sticks', [[6, -0.94, -1], [2, -0.94, -1, { boost: true }]]);
  if (Math.abs(cruise.turned) > 0.01) errors.push(`controller: thumbs a little apart turn the pod ${deg(cruise.turned)}`);
  if (!(burn.lit > 0.9)) errors.push('controller: the afterburner needs the sticks pushed right to the end');
  const [, right, after] = padDrive('sticks', [[4, -1, -1], [0.4, -1, 0], [3, -1, -1]]);
  const [, rawRight, rawAfter] = padDrive('sticksRaw', [[4, -1, -1], [0.4, -1, 0], [3, -1, -1]]);
  console.log(`  controller: right stick back for 0.4 s, steadied turns ${deg(right.turned)} then ${deg(after.turned)} more, raw ${deg(rawRight.turned)} then ${deg(rawAfter.turned)}`);
  if (!(right.turned > 0.1 && rawRight.turned > 0.05)) errors.push('controller: easing the right stick back does not turn right');
  if (!(Math.abs(after.turned) < 0.45 && Math.abs(after.turned) < Math.abs(rawAfter.turned))) errors.push(`controller: steadied sticks turn on ${deg(after.turned)}, raw ${deg(rawAfter.turned)}`);
  for (const mode of ['sticks', 'sticksRaw']) {
    const [fast, braked] = padDrive(mode, [[5, -1, -1], [1.5, 1, 1]]);
    if (!(braked.speed < fast.speed * 0.6) || Math.abs(braked.turned) > 0.01) errors.push(`controller, ${mode}: both sticks back goes from ${fast.speed.toFixed(0)} to ${braked.speed.toFixed(0)}, turning ${deg(braked.turned)}`);
    const [, loose] = padDrive(mode, [[4, -1, -1], [2, 0, 0]]), [, caught] = padDrive(mode, [[4, -1, -1], [1, -1, 0, { slideCatch: true }]]);
    if (!(loose.speed < fast.speed)) errors.push(`controller, ${mode}: letting go does not drop to idle`);
    if (!(Math.abs(caught.turned) < 0.05)) errors.push(`controller, ${mode}: slide catch still steers (${deg(caught.turned)})`);
  }
  // Turning on the engines: easing a stick back turns harder evenly all the way, on light frames and heavy ones, so no part of
  // the travel bites. Pulled right back it still turns hard enough for a hairpin.
  for (const name of ['Redline Special', 'Caravan', 'Citadel', 'Stiletto']) for (const mode of ['sticks', 'sticksRaw']) {
    const turn = (ry) => padDrive(mode, [[4, -1, -1], [2, -1, ry]], FRAMES[name])[1].rate * 180 / Math.PI;
    const [little, half, middle, back] = [-0.8, -0.5, 0, 1].map(turn), steps = [-0.9, -0.7, -0.5, -0.3, -0.1].map(turn);
    console.log(`  ${name}, ${mode}: right stick eased 20% turns ${little.toFixed(0)} deg/s, 50% ${half.toFixed(0)}, in the middle ${middle.toFixed(0)}, right back ${back.toFixed(0)}`);
    if (!(little < 15 && half > 12 && half < 50 && middle > 45 && middle < 100)) errors.push(`controller, ${name}, ${mode}: turns ${little.toFixed(0)}, ${half.toFixed(0)} and ${middle.toFixed(0)} deg/s at 20%, 50% and all of the way to the middle`);
    if (!(back > 78 && back > middle)) errors.push(`controller, ${name}, ${mode}: pulled right back only turns ${back.toFixed(0)} deg/s, in the middle ${middle.toFixed(0)}`);
    for (let i = 1; i < steps.length; i++) if (!(steps[i] - steps[i - 1] > 0 && steps[i] - steps[i - 1] < 25)) errors.push(`controller, ${name}, ${mode}: one fifth of the stick adds ${(steps[i] - steps[i - 1]).toFixed(0)} deg/s`);
  }
  // Raw: the leading stick is its engine's lever, the other never jumps, both back is reverse, and mirrored it is the same.
  for (let l = -1; l <= 1; l += 0.05) for (let r = -1; r <= 1; r += 0.05) {
    const [a, b] = rawLevers(l, r), [c, d] = rawLevers(r, l), [, near] = rawLevers(l, r - 0.001);
    if (Math.abs(a - d) > 1e-9 || Math.abs(b - c) > 1e-9 || Math.abs(Math.max(a, b) - Math.max(l, r)) > 1e-9 || Math.min(a, b) < Math.min(l, r) - 1e-9 || (l > r && Math.abs(near - b) > 0.03)) { errors.push(`raw sticks at ${l.toFixed(2)}, ${r.toFixed(2)} give levers ${a.toFixed(2)}, ${b.toFixed(2)}`); break; }
  }
  // Set throttle: with nothing pulled both engines are where the buttons put them. A trigger turns the frame to its side, harder
  // the further it goes and with no jumps, and never pushes its engine harder than the throttle set.
  for (const job of Object.keys(TRIGGER_JOBS)) {
    const pulled = (pull) => {
      const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} }), rest = triggerSide(1, 0, job), side = triggerSide(1, pull, job);
      for (let t = 0; t < 6; t += FIXED_DT) {
        const r = t > 4 ? side : rest;
        stepPodPhysics(pod, applyHumanInput(pod.levers, { ...keys('sticks', 0), leverL: rest.lever, leverR: r.lever, balance: padSteer(rest.lever, r.lever), brakeL: rest.brake, brakeR: r.brake }, FIXED_DT, pod), FIXED_DT);
      }
      return pod.angVel * 180 / Math.PI;
    };
    const turns = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map(pulled);
    console.log(`  set throttle, ${job}: right trigger half in turns ${turns[5].toFixed(0)} deg/s, all the way ${turns[10].toFixed(0)}`);
    if (Math.abs(turns[0]) > 0.1 || !(turns[10] > 45)) errors.push(`set throttle, ${job}: turns ${turns[0].toFixed(1)} with nothing pulled, ${turns[10].toFixed(0)} deg/s fully`);
    for (let i = 1; i < turns.length; i++) if (!(turns[i] - turns[i - 1] > -1.5 && turns[i] - turns[i - 1] < 25)) errors.push(`set throttle, ${job}: from ${i - 1} to ${i} tenths of the trigger goes from ${turns[i - 1].toFixed(0)} to ${turns[i].toFixed(0)} deg/s`);
    for (const set of [-0.5, 0, 0.4, 1]) for (let pull = 0; pull <= 1; pull += 0.05) {
      const { lever, brake } = triggerSide(set, pull, job);
      if (lever > set || lever < -1 || brake < 0 || brake > 1 || (pull === 0 && (lever !== set || brake))) { errors.push(`set throttle, ${job}: at ${set}, ${pull.toFixed(2)} pulled gives lever ${lever}, brake ${brake}`); break; }
    }
  }
  // One engine's air brake: a turn towards that side with the afterburner still lit and both levers at full, that
  // stops when it is let go. Both at once only slow the pod, and a pod with none fitted doesn't turn.
  for (const mode of ['sticks', 'sticksRaw']) {
    const power = (more) => padDrive(mode, [[3, -1, -1], [2, -1, -1, { boost: true }], [1.5, -1, -1, { boost: true, ...more }], [2, -1, -1]]);
    const [, , r, afterR] = power({ brakeR: 1 }), [, , l] = power({ brakeL: 1 }), [, , half] = power({ brakeR: 0.5 }), [, , both] = power({ brakeL: 1, brakeR: 1 }), [, , none] = power({});
    console.log(`  controller, ${mode}: right air brake for 1.5 s on the afterburner turns ${deg(r.turned)} at ${r.speed.toFixed(0)} (${none.speed.toFixed(0)} straight), then ${deg(afterR.turned)} more`);
    if (!(r.turned > 0.8 && Math.abs(r.turned + l.turned) < 0.01 && r.lit > 0.9)) errors.push(`one air brake, ${mode}: turns ${deg(r.turned)} right, ${deg(l.turned)} left, afterburner ${r.lit.toFixed(1)}`);
    if (!(half.turned > r.turned * 0.35 && half.turned < r.turned * 0.65)) errors.push(`one air brake, ${mode}: half pulled turns ${deg(half.turned)}, fully ${deg(r.turned)}`);
    if (!(Math.abs(afterR.turned) < 0.7 && Math.abs(afterR.rate) < 0.05)) errors.push(`one air brake, ${mode}: turns on ${deg(afterR.turned)} after it is let go, still at ${afterR.rate.toFixed(2)} rad/s`);
    if (!(Math.abs(both.turned) < 0.01 && both.speed < none.speed - 3)) errors.push(`both air brakes, ${mode}: turn ${deg(both.turned)}, ${both.speed.toFixed(0)} against ${none.speed.toFixed(0)}`);
  }
  const noBrakes = new Pod({ id: 0, name: 'test', spec: PRESETS.Copperhead, color: 0, ai: {} });
  const facing = noBrakes.heading;
  for (let t = 0; t < 4; t += FIXED_DT) stepPodPhysics(noBrakes, applyHumanInput(noBrakes.levers, padIn('sticks', -1, -1, { brakeR: 1 }), FIXED_DT, noBrakes), FIXED_DT);
  if (Math.abs(wrapAngle(noBrakes.heading - facing)) > 1e-6) errors.push('one air brake turns a pod that has none');
  // One engine's afterburner: a steady turn away from it, no harder than full steering, keeping its speed. Both, lit one
  // by one, are the shared afterburner. An overheat puts both out.
  for (const mode of ['sticks', 'sticksRaw']) {
    const burn = (more) => padDrive(mode, [[5, -1, -1], [1.5, -1, -1, more], [2, -1, -1]]);
    const [dry, one, afterOne] = burn({ boostL: true }), [, other] = burn({ boostR: true }), [, pair] = burn({ boostL: true, boostR: true }), [, shared] = burn({ boost: true });
    console.log(`  controller, ${mode}: left afterburner alone for 1.5 s turns ${deg(one.turned)} at ${one.speed.toFixed(0)}, then ${deg(afterOne.turned)} more`);
    if (!(one.turned > 0.5 && one.rate < tuning.assistTurnRate && Math.abs(one.turned + other.turned) < 0.01)) errors.push(`one afterburner, ${mode}: left turns ${deg(one.turned)} (${one.rate.toFixed(2)} rad/s), right ${deg(other.turned)}`);
    if (!(one.speed > dry.speed * 0.95)) errors.push(`one afterburner, ${mode}: slows from ${dry.speed.toFixed(0)} to ${one.speed.toFixed(0)}`);
    if (!(Math.abs(afterOne.turned) < 0.5 && Math.abs(afterOne.rate) < 0.05)) errors.push(`one afterburner, ${mode}: turns on ${deg(afterOne.turned)}`);
    if (Math.abs(pair.turned) > 0.01 || Math.abs(pair.speed - shared.speed) > 1e-9) errors.push(`both afterburners, ${mode}: turn ${deg(pair.turned)}, ${pair.speed.toFixed(1)} against ${shared.speed.toFixed(1)} shared`);
  }
  // With a stick eased back as well, the afterburner doesn't add to a full steer.
  const [, steered] = padDrive('sticks', [[4, -1, -1], [1.5, -1, 0]]), [, burned] = padDrive('sticks', [[4, -1, -1], [1.5, -1, 0, { boostL: true }]]);
  if (!(Math.abs(burned.turned - steered.turned) < 0.15)) errors.push(`one afterburner with full steering turns ${deg(burned.turned)}, ${deg(steered.turned)} without`);
  // Vents by hand: each engine its own, shut they climb to a flameout, and nothing given leaves them automatic.
  const vented = (more, seconds) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    let out = false;
    for (let t = 0; t < seconds; t += FIXED_DT) {
      stepPodPhysics(pod, applyHumanInput(pod.levers, padIn('sticks', -1, -1, more), FIXED_DT, pod), FIXED_DT);
      out ||= pod.components.engineL.flameout > 0 || pod.components.engineR.flameout > 0;
    }
    return { l: pod.components.engineL, r: pod.components.engineR, out };
  };
  const split = vented({ flapL: 1, flapR: 0 }, 15), shutUp = vented({ flapL: 0, flapR: 0 }, 30), alone = vented({}, 30);
  if (!(split.l.flapPos === 1 && split.r.flapPos === 0 && split.l.heat < split.r.heat - 0.2)) errors.push(`vents by hand: left open ${split.l.heat.toFixed(2)}, right shut ${split.r.heat.toFixed(2)}`);
  if (!shutUp.out || alone.out) errors.push(`vents shut for 30 s flame out: ${shutUp.out}, automatic: ${alone.out}`);
  const hands = sanitizeInput({ boostL: true, boostR: 'yes', flapL: 9, flapR: 'x' });
  if (hands.boostL !== true || hands.boostR !== false || hands.flapL !== 1 || hands.flapR !== null || sanitizeInput({}).flapL !== null) errors.push(`LAN input does not clean up afterburners and vents: ${JSON.stringify(hands)}`);
  const brakesOverLan = sanitizeInput({ brakeL: 0.5, brakeR: -4 });
  if (brakesOverLan.brakeL !== 0.5 || brakesOverLan.brakeR !== 0) errors.push('LAN input does not clean up the air brakes');
  const overLan = sanitizeInput({ ...padIn('sticks', -1, 0), leverL: 7, leverR: 'x' });
  if (overLan.mode !== 'sticks' || overLan.leverL !== 1 || overLan.leverR !== 0) errors.push(`LAN input does not clean up the controller's levers: ${JSON.stringify(overLan)}`);

  // Slide catch: out of the same fishtail, holding it swings the pod far less and loses no speed to thrust;
  // in a straight line it only costs the brakes' drag; a tap costs next to nothing; no air brakes, no catch.
  const fishtail = (mode, slideCatch, preset = 'Redline Special') => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS[preset], color: 0, ai: {} });
    let swing = 0, turned = 0;
    const step = (steer, held = false) => {
      const before = pod.heading;
      const input = { ...keys(mode, steer), balance: steer, slideCatch: held };
      if (mode === 'manual') { input.left = steer < 0 ? -1 : 1; input.right = steer > 0 ? -1 : 1; }
      stepPodPhysics(pod, applyHumanInput(pod.levers, input, FIXED_DT, pod), FIXED_DT);
      turned += wrapAngle(pod.heading - before);
      swing = Math.max(swing, Math.abs(turned));
    };
    for (let t = 0; t < 4; t += FIXED_DT) step(0);
    for (const [steer, seconds] of [[1, 0.35], [-1, 0.6], [1, 0.7]]) for (let t = 0; t < seconds; t += FIXED_DT) step(steer);
    swing = turned = 0;
    // The mouse is still over to one side when the button goes down: the catch has to ignore it.
    for (let t = 0; t < 1; t += FIXED_DT) step(slideCatch && mode === 'mouse' ? 1 : 0, slideCatch);
    return { swing, speed: pod.speed };
  };
  for (const mode of ['mouse', 'linked', 'manual']) {
    const alone = fishtail(mode, false), caught = fishtail(mode, true);
    console.log(`  slide catch, ${mode}: swings on ${deg(caught.swing)} at ${caught.speed.toFixed(0)}, against ${deg(alone.swing)} at ${alone.speed.toFixed(0)} just letting go`);
    if (!(caught.swing < alone.swing * (mode === 'mouse' ? 0.8 : 0.4))) errors.push(`slide catch, ${mode}: swings on ${deg(caught.swing)}, ${deg(alone.swing)} without it`);
    if (!(caught.speed > alone.speed - 1)) errors.push(`slide catch, ${mode}: slower out of a slide (${caught.speed.toFixed(1)} vs ${alone.speed.toFixed(1)})`);
  }
  const bare = fishtail('linked', true, 'Copperhead'), bareAlone = fishtail('linked', false, 'Copperhead');
  if (Math.abs(bare.swing - bareAlone.swing) > 1e-9) errors.push('slide catch works without air brakes');
  const straight = (seconds) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    for (let t = 0; t < 10; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: false }, FIXED_DT);
    const before = pod.speed, heading = pod.heading;
    for (let t = 0; t < seconds; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: false, slideCatch: true }, FIXED_DT);
    return { lost: 1 - pod.speed / before, turned: Math.abs(wrapAngle(pod.heading - heading)) };
  };
  const tap = straight(0.08), hold = straight(1);
  if (!(tap.lost < 0.005)) errors.push(`slide catch: a tap costs ${(tap.lost * 100).toFixed(1)}% speed`);
  if (!(hold.lost > 0.03 && hold.lost < 0.12)) errors.push(`slide catch: a second of it costs ${(hold.lost * 100).toFixed(1)}% speed`);
  if (hold.turned > 1e-9) errors.push('slide catch turns a pod that is going straight');
  // Air brake button: only drag. Same levers, thrust and steering as without it, in every scheme.
  const airBraked = (airBrake, balance) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    const step = (b, on) => stepPodPhysics(pod, applyHumanInput(pod.levers, { ...keys('mouse', 0), balance: b, airBrake: on }, FIXED_DT, pod), FIXED_DT);
    for (let t = 0; t < 8; t += FIXED_DT) step(0, false);
    for (let t = 0; t < 1; t += FIXED_DT) step(balance, airBrake);
    return { speed: pod.speed, spin: pod.angVel, levers: [pod.levers.left, pod.levers.right], thrust: pod.components.engineL.thrust + pod.components.engineR.thrust, open: pod.airBrake };
  };
  for (const balance of [0, 0.5]) {
    const off = airBraked(false, balance), on = airBraked(true, balance);
    const same = Math.abs(on.thrust - off.thrust) < 0.01 && Math.abs(on.spin - off.spin) < 0.02 && on.levers.every((l, i) => Math.abs(l - off.levers[i]) < 0.02);
    console.log(`  air brake button, wheel ${balance}: speed ${on.speed.toFixed(1)} (${off.speed.toFixed(1)} without), spin ${on.spin.toFixed(2)} (${off.spin.toFixed(2)}), thrust ${on.thrust.toFixed(2)} (${off.thrust.toFixed(2)})`);
    if (!(on.open > 0.99 && on.speed < off.speed * 0.97)) errors.push(`air brake button: hardly slows the pod (${on.speed.toFixed(1)} vs ${off.speed.toFixed(1)})`);
    if (!same) errors.push('air brake button changes the thrust or the steering');
  }
  if (sanitizeInput({ airBrake: true }).airBrake !== true || sanitizeInput({}).airBrake !== false) errors.push('LAN input does not carry the air brake button');
  if (sanitizeInput({ slideCatch: true }).slideCatch !== true || sanitizeInput({ slideCatch: 1 }).slideCatch !== false) errors.push('LAN input does not carry the slide catch');

  // LAN: the host keeps each player's scheme.
  for (const mode of ['assisted', 'linked', 'manual', 'mouse']) if (sanitizeInput({ mode }).mode !== mode) errors.push(`LAN input drops the ${mode} scheme`);
  if (sanitizeInput({ mode: 'nonsense' }).mode !== 'linked') errors.push('LAN input accepts an unknown scheme');
  return errors;
}

/** Running dry: coasting to a stop, whole, and out once it stops short of the finish, unless it hits a wall above its wreck speed. */
function dryTankChecks() {
  const errors = [];
  const runDry = (speed, { finished = false, turn = 0 } = {}) => {
    const [pod] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], 'salt-mile', 'normal', { alone: true });
    race.phase = 'racing';
    pod.heading += turn;
    pod.vx = Math.cos(pod.heading) * speed; pod.vy = Math.sin(pod.heading) * speed;
    pod.finished = finished;
    pod.fuel = 1e-6;
    drainEvents();
    const x = pod.x, y = pod.y, types = [];
    for (let t = 0; t < 12; t += FIXED_DT) { simStep(FIXED_DT); types.push(...drainEvents().map((e) => e.type)); }
    const count = (type) => types.filter((t) => t === type).length;
    return { pod, dist: Math.hypot(pod.x - x, pod.y - y), outs: count('out'), crashes: count('crash'), grounded: count('grounded') };
  };
  for (const speed of [0, 10, 60, 100]) {
    const r = runDry(speed);
    if (r.pod.dnf !== 'Out of fuel' || r.pod.state !== 'dead' || r.outs !== 1 || r.crashes || r.grounded !== 1 || r.pod.speed > 1) {
      errors.push(`running dry at ${speed}: ${r.pod.dnf}, ${r.pod.state}, ${r.outs} out, ${r.crashes} crash, ${r.grounded} grounded, speed ${r.pod.speed.toFixed(1)}`);
    }
    if (speed >= 60 && r.dist < speed) errors.push(`running dry at ${speed} only coasted ${r.dist.toFixed(0)}`);
  }
  // It crash lands at a random speed, but that mustn't be what decides whether it reaches the line: it gets about as far every time.
  const runs = Array.from({ length: 20 }, () => runDry(100).dist), far = Math.max(...runs), short = Math.min(...runs);
  console.log(`\n=== Running dry at 100 ===\n  rolls ${short.toFixed(0)} to ${far.toFixed(0)} units`);
  if (short < 160 || far > 205) errors.push(`running dry at 100 rolls anything from ${short.toFixed(0)} to ${far.toFixed(0)}`);
  const wall = runDry(100, { turn: Math.PI / 2 });
  if (wall.pod.state !== 'crashed' || wall.crashes !== 1 || wall.outs !== 1 || wall.pod.dnf !== 'Out of fuel') errors.push('coasting hard into a wall did not destroy the pod');
  const bump = runDry(35, { turn: Math.PI / 2 });
  if (bump.pod.state !== 'dead') errors.push('coasting gently into a wall destroyed the pod');
  const done = runDry(100, { finished: true, turn: Math.PI / 2 });
  if (done.crashes || done.pod.dnf || done.pod.state !== 'dead') errors.push('running dry after the finish changed the result');

  // Running dry just short of the finish and coasting over it: a finish, in the place it crossed the line.
  // On a sprint and a circuit, for a human and an AI pod.
  for (const trackId of ['salt-mile', 'desert']) for (const human of [true, false]) {
    const what = `${human ? 'your' : 'an AI'} pod coasting over the line on ${trackId}`;
    setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], trackId);
    race.phase = 'racing';
    const pod = pods.find((p) => p.human === human);
    const back = 40, at = wrapIndex(raceLaps * lapSamples - Math.round(back / SAMPLE_SPACING) + startIndex), p = track.pts[at];
    Object.assign(pod, { x: p.x, y: p.y, heading: p.angle, vx: Math.cos(p.angle) * 80, vy: Math.sin(p.angle) * 80, fuel: 1e-6 });
    pod.trackIndex = pod.routeIndex = at;
    pod.progress = raceLaps * lapSamples - Math.round(back / SAMPLE_SPACING);
    pod.highestLine = raceLaps - 1;
    drainEvents();
    simStep(FIXED_DT);
    if (pod.state !== 'dead' || !pod.active || race.phase !== 'racing') errors.push(`${what}: out before it stopped`);
    for (let t = 0; t < 12; t += FIXED_DT) simStep(FIXED_DT);
    const types = drainEvents().filter((e) => e.pod === pod).map((e) => e.type);
    if (!pod.finished || pod.dnf || standings()[0] !== pod || !types.includes('finish') || types.includes('out')) {
      errors.push(`${what}: ${pod.finished ? 'finished' : pod.dnf ?? 'still going'}, placed ${standings().indexOf(pod) + 1}`);
    }
  }
  return errors;
}

// Fuel burns all the time, much faster on afterburner, and a race is a real budget.
function fuelChecks() {
  const errors = [];
  const start = holdLevers(0, 0, false, 0).fuel;
  const used = (left, boost) => start - holdLevers(left, left, boost, 4).fuel;
  const idle = used(0, false), dry = used(1, false), lit = used(1, true);
  if (!(idle > 0)) errors.push('engines burn nothing at idle');
  if (!(lit > dry * 3)) errors.push(`afterburner burn (${lit.toFixed(2)}) not well above full dry (${dry.toFixed(2)})`);
  console.log(`\n=== Fuel ===\n  4 s burn: idle ${idle.toFixed(2)}, full dry ${dry.toFixed(2)}, afterburner ${lit.toFixed(2)}`);
  // A tank on each engine: the harder worked one empties faster, the crossfeed evens them out, and they run dry together.
  {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    const hold = (left, right, seconds, more = {}) => { for (let t = 0; t < seconds && pod.fuel > 0; t += FIXED_DT) stepPodPhysics(pod, { left, right, boost: false, ...more }, FIXED_DT); };
    const levels = () => [tankLevel(pod, 'engineL'), tankLevel(pod, 'engineR')], gap = () => { const [l, r] = levels(); return r - l; };
    const adds = () => Math.abs((levels()[0] + levels()[1]) / 2 - pod.fuel / fuelCapacity(pod)) < 1e-9;
    pod.fuel = 60;                  // two full tanks can't be far apart
    hold(1, 0, 10);
    const apart = gap();
    if (!(apart > 0.1 && apart < 0.21) || !adds()) errors.push(`working the left engine alone leaves the tanks ${apart.toFixed(3)} apart`);
    hold(0.5, 0.5, 60);
    if (!(gap() > 0 && gap() < apart * 0.2)) errors.push(`the crossfeed left the tanks ${gap().toFixed(3)} apart, from ${apart.toFixed(3)}`);
    pod.fuel = 6;
    hold(1, 0, 4);
    const low = levels();
    if (!(low[0] > 0 && low[0] < low[1] && adds())) errors.push(`low tanks: ${low.map((x) => x.toFixed(3))}`);
    hold(1, 0, 100);
    if (Math.max(...levels()) > 0.001) errors.push(`one tank ran dry before the other: ${levels()}`);
    console.log(`  tanks: 10 s on the left engine alone puts them ${(apart * 100).toFixed(1)}% apart`);
  }
  // Every track leaves a real budget: enough to finish dry, and some afterburner on top.
  for (const def of TRACKS) {
    loadTrack(def.id);
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    const need = fuelToFinish(pod);
    // A sprint starts part full (fuelLoad), so it is measured against what's in the tank at the start.
    const load = pod.fuel;
    // With a pit lane (pits.js) the race is meant to be tight: a dry run just makes it, anything more means a stop.
    // A very short sprint is run on the afterburner most of the way, with the heat as the limit, not the fuel.
    const short = def.open && def.dryLapSeconds < 25;
    // A long haul has no pits and is all about the fuel: a dry run makes it, with little to spare for the afterburner.
    const longHaul = def.kinds[0] === 'long-haul';
    const [lo, hi] = def.pit ? [0.6, 1] : short ? [0.15, 0.8] : longHaul ? [0.75, 0.9] : [0.35, 0.8];
    if (!(need > load * lo && need < load * hi)) errors.push(`${def.name}: a dry race needs ${(need / load * 100).toFixed(0)}% of the starting fuel (want ${lo * 100} to ${hi * 100})`);
    const spareSeconds = (pod.fuel - need) / ((lit - dry) / 4);
    if (!def.pit && !(spareSeconds > 8 && spareSeconds < 40)) errors.push(`${def.name}: spare fuel buys ${spareSeconds.toFixed(0)} s of afterburner (want 8 to 40)`);
    console.log(`  ${def.name}: dry race needs ${need.toFixed(0)}%, the rest buys about ${spareSeconds.toFixed(0)} s of afterburner`);
    // A small tank still finishes dry with a little to spare, even on the thirstiest preset engines.
    const boneyard = PRESETS['Boneyard'];
    const small = new Pod({ id: 0, name: 'test', spec: { ...boneyard, cockpit: { ...boneyard.cockpit, tank: 'small' } }, color: 0, ai: {} });
    if (!(small.fuel > fuelToFinish(small) * 1.1)) errors.push(`${def.name}: a small tank on big engines can't finish (${small.fuel.toFixed(0)} for ${fuelToFinish(small).toFixed(0)})`);
  }
  loadTrack('desert');
  errors.push(...dryTankChecks());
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

/** Damage: hits land on the right part, wrecks hurt more, overstress wears engines, destroyed pods are out. */
function damageChecks() {
  const errors = [];
  const fresh = () => new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
  const integrity = (pod) => ['engineL', 'engineR', 'cockpit'].map((k) => pod.components[k].integrity);
  drainEvents();

  // Points on the pod: forward along its heading, side to its right ((-sin, cos) of the heading).
  let pod = fresh();
  const rightOf = (p, forward, side) => [p.x + Math.cos(p.heading) * forward - Math.sin(p.heading) * side,
    p.y + Math.sin(p.heading) * forward + Math.cos(p.heading) * side];
  hitPod(pod, ...rightOf(pod, 2.6, 2), 10, 'test', true);
  if (integrity(pod).some((v) => v !== 1)) errors.push('a slow bump did damage');
  hitPod(pod, ...rightOf(pod, 2.6, 2), 35, 'test', true);
  let [l, r, c] = integrity(pod);
  if (!(r < 1 && l === 1 && c === 1)) errors.push(`hard hit on the right engine damaged L ${l} R ${r} C ${c}`);
  hitPod(pod, ...rightOf(pod, -4.4, 0), 35, 'test', true);
  if (!(pod.components.cockpit.integrity < 1)) errors.push('hit from behind missed the cockpit');
  if (!hitPod(fresh(), 0, 0, 30, 'test', false)) errors.push('damage on the grid');

  // A crash ends the race: above the wreck speed the pod is destroyed outright.
  pod = fresh();
  hitPod(pod, ...rightOf(pod, 2.6, -2), tuning.crashSpeed - 1, 'test', true);
  if (pod.dnf) errors.push('a hit just under the wreck speed destroyed a perfect pod');
  pod = fresh();
  drainEvents();
  hitPod(pod, ...rightOf(pod, 2.6, -2), tuning.crashSpeed + 1, 'test', true);
  const events = drainEvents();
  if (pod.dnf !== 'Destroyed' || pod.crashTimer !== Infinity) errors.push(`a crash didn't end the race (dnf ${pod.dnf})`);
  if (!events.some((e) => e.type === 'crash' && e.final) || !events.some((e) => e.type === 'out')) errors.push('destroyed pod sent no final crash and out events');

  // Wear lowers the wreck speed: a hit a perfect pod survives destroys a worn one.
  pod = fresh();
  pod.components.cockpit.integrity = 0.3;
  const wornWreck = wreckSpeed(pod);
  hitPod(pod, ...rightOf(pod, 2.6, 2), tuning.crashSpeed - 5, 'test', true);
  if (!(wornWreck < tuning.crashSpeed - 5) || pod.dnf !== 'Destroyed') errors.push(`worn pod survived a hit over its wreck speed (${wornWreck.toFixed(1)})`);

  // Overstress: running past the red line wears the engine, an overheat flameout costs more.
  pod = fresh();
  pod.components.engineL.heat = 0.9;
  for (let t = 0; t < 0.5; t += FIXED_DT) stepPodPhysics(pod, { left: 0, right: 0, boost: false }, FIXED_DT);
  const worn = pod.components.engineL.integrity;
  if (!(worn < 1 && pod.components.engineR.integrity === 1)) errors.push(`overstress wear ${worn}`);
  Object.assign(pod.components.engineL, { heat: 0.999, spool: 1 });
  pod.components.engineR.spool = 1;
  for (let t = 0; t < 0.5 && pod.components.engineL.flameout <= 0; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: true }, FIXED_DT);
  if (!(pod.components.engineL.flameout > 0 && worn - pod.components.engineL.integrity >= tuning.flameoutDamage * 0.99)) errors.push('overheat flameout did no damage');

  // Damage cuts thrust on both engines alike, so a pod with one worn engine is slower but goes straight.
  const healthy = holdLevers(1, 1, false).speed;
  pod = fresh();
  pod.components.engineL.integrity = 0.3;
  for (let t = 0; t < 3; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: false }, FIXED_DT);
  const damagedSpeed = pod.speed;
  if (!(damagedSpeed < healthy * 0.95)) errors.push('a damaged engine pushes as hard as a healthy one');
  if (Math.abs(pod.angVel) > 1e-6) errors.push(`one damaged engine turns the pod (spin ${pod.angVel.toFixed(4)})`);
  // The afterburner isn't reduced by damage.
  const abHealthy = holdLevers(1, 1, true).speed;
  pod = fresh();
  pod.components.engineL.integrity = 0.3;
  for (let t = 0; t < 3; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: true }, FIXED_DT);
  const abGain = pod.speed - damagedSpeed, abGainHealthy = abHealthy - healthy;
  if (!(abGain > abGainHealthy * 0.9)) errors.push(`afterburner weaker on a damaged pod (+${abGain.toFixed(1)} vs +${abGainHealthy.toFixed(1)})`);

  // Damage off.
  tuning.damageScale = 0;
  pod = fresh();
  hitPod(pod, ...rightOf(pod, 2.6, 2), 40, 'test', true);
  if (integrity(pod).some((v) => v !== 1)) errors.push('damage amount 0 still damaged the pod');
  tuning.damageScale = 1;
  drainEvents();

  console.log(`\n=== Damage ===\n  wreck speed ${tuning.crashSpeed} perfect, ${wornWreck.toFixed(1)} at 30% condition, overstress wear in 0.5 s ${(1 - worn).toFixed(3)}`);
  console.log(`  straight speed healthy ${healthy.toFixed(1)}, left engine at 30% ${damagedSpeed.toFixed(1)}, with afterburner +${abGain.toFixed(1)}`);
  return errors.map((e) => `damage: ${e}`);
}

/** Runs a check with the coolers' vents jammed (they never move): 0 shut, 1 open. So a thermostat can't hide the heat. */
function withVentsJammed(at, run) {
  const { flapMoveTime } = tuning;
  tuning.flapMoveTime = 1e9;
  try { return run((pod) => { pod.components.engineL.flapPos = pod.components.engineR.flapPos = at; return pod; }); }
  finally { tuning.flapMoveTime = flapMoveTime; }
}

/**
 * Aero (aero.js). A follower is held a set distance behind a leader on a straight, both flat out, so
 * only the air between them differs. The slipstream must add speed, most dead behind; the hot jet core
 * must heat the engines dead behind but not a little to one side; compressor stalls must happen only
 * very close (further back behind a smoking pod); air brakes must slow the pod without turning it.
 */
function aeroChecks() {
  const errors = [];
  const track0 = trackInfo.id;
  loadTrack('salt-mile');
  // Vents wide open, so a thermostat doesn't hide the heat the wash adds.
  const tow = ({ gap, lateral = 0, seconds = 20, smoky = false, leaderBoost = false }) => withVentsJammed(1, (jam) => {
    const spec = PRESETS['Redline Special'];
    const lead = new Pod({ id: 0, name: 'lead', spec, color: 0, ai: {} });
    const pod = new Pod({ id: 1, name: 'tow', spec, color: 0, ai: {} });
    for (const p of [lead, pod]) { jam(p); p.x = p.y = p.heading = 0; p.vx = 60; }
    if (smoky) lead.components.engineL.integrity = lead.components.engineR.integrity = 0.2;
    let stalls = 0, wash = 0, draft = 0, heat = 0, speed = 0, n = 0, ns = 0;
    drainEvents();
    for (let t = 0; t < seconds; t += FIXED_DT) {
      Object.assign(lead, { x: pod.x + gap, y: lateral, vx: pod.vx, vy: 0, heading: 0, angVel: 0 });
      updateAero([lead, pod], FIXED_DT, true);
      stepPodPhysics(lead, { left: 1, right: 1, boost: leaderBoost }, FIXED_DT);
      stepPodPhysics(pod, { left: 1, right: 1, boost: false }, FIXED_DT);
      Object.assign(pod, { y: 0, vy: 0, heading: 0, angVel: 0 });   // held on its line: only the air acts on it
      for (const e of drainEvents()) if (e.type === 'stall' && e.pod === pod) stalls++;
      if (t > seconds - 5) { wash += pod.components.engineL.wash + pod.components.engineR.wash; draft += pod.draft; heat += pod.components.engineL.heat; n++; }
      if (t > seconds - 10) { speed += pod.vx; ns++; }
    }
    // avgSpeed: over the last 10 s, so one random stall just before the end doesn't decide a comparison.
    return { speed: pod.vx, avgSpeed: speed / ns, stalls, wash: wash / n / 2, draft: draft / n, heat: heat / n, airBrake: pod.airBrake };
  });
  const alone = tow({ gap: 2000 });
  const behind = tow({ gap: 22 });
  const aside = tow({ gap: 22, lateral: 4.5 });
  const wide = tow({ gap: 22, lateral: 12 });
  const far = tow({ gap: 58 });
  if (!(behind.speed > alone.speed * 1.05)) errors.push(`slipstream dead behind adds too little speed (${behind.speed.toFixed(1)} vs ${alone.speed.toFixed(1)} alone)`);
  if (!(aside.speed > alone.speed * 1.02 && aside.speed < behind.speed)) errors.push(`slipstream a little to one side: ${aside.speed.toFixed(1)} (alone ${alone.speed.toFixed(1)}, dead behind ${behind.speed.toFixed(1)})`);
  if (!(wide.draft < 0.05 && far.draft < behind.draft * 0.3)) errors.push(`slipstream reaches too far (wide ${wide.draft.toFixed(2)}, 58 back ${far.draft.toFixed(2)})`);
  if (!(behind.wash > 0.25 && aside.wash < behind.wash * 0.6 && wide.wash < 0.01)) errors.push(`jet core wash: dead behind ${behind.wash.toFixed(2)}, aside ${aside.wash.toFixed(2)}, wide ${wide.wash.toFixed(2)}`);
  if (!(behind.heat > alone.heat + 0.1 && aside.heat < behind.heat)) errors.push(`hot wash doesn't heat the engines (alone ${alone.heat.toFixed(2)}, dead behind ${behind.heat.toFixed(2)}, aside ${aside.heat.toFixed(2)})`);
  const touching = tow({ gap: 12, seconds: 30 });
  const clean20 = tow({ gap: 20, seconds: 30 });
  const smoky20 = tow({ gap: 20, seconds: 30, smoky: true });
  const smokyFar = tow({ gap: 34, seconds: 30, smoky: true });
  const offsetClose = tow({ gap: 12, lateral: 7, seconds: 30 });
  if (!(touching.stalls > 0)) errors.push('no compressor stalls right up behind another pod');
  if (clean20.stalls > 0 || offsetClose.stalls > 0) errors.push(`stalls too far out (${clean20.stalls} at 20 back, ${offsetClose.stalls} close but out of the jet core)`);
  if (!(smoky20.stalls > 0) || smokyFar.stalls > 0) errors.push(`smoke stalls: ${smoky20.stalls} at 20 back (want some), ${smokyFar.stalls} at 34 (want none)`);
  // Stalls are random, and a run can have none in its last 10 s, so this is the average of several runs.
  // Both for 30 s: a pod is still gaining speed after 20.
  const behind30 = tow({ gap: 22, seconds: 30 }).avgSpeed;
  const runs = 12;
  let closeSpeed = touching.avgSpeed / runs;
  for (let i = 1; i < runs; i++) closeSpeed += tow({ gap: 12, seconds: 30 }).avgSpeed / runs;
  if (!(closeSpeed < behind30)) errors.push(`stalling right up close doesn't cost speed (${closeSpeed.toFixed(1)} vs ${behind30.toFixed(1)} further back, last 10 s)`);

  // Tucked in closer than nose to tail, a stall is no likelier. And after one, that engine runs clean for a while.
  const risk = (gap) => {
    const [lead, pod] = [0, 1].map((id) => new Pod({ id, name: 'risk', spec: PRESETS['Redline Special'], color: 0, ai: {} }));
    for (const p of [lead, pod]) Object.assign(p, { x: p === lead ? gap : 0, y: 0, heading: 0, vx: 80, vy: 0 });
    lead.components.engineL.power = lead.components.engineR.power = 1;
    const last = {};
    let soonest = Infinity;
    updateAero([lead, pod], FIXED_DT, false);
    const { stallRisk } = pod.components.engineL;
    for (let t = 0; t < 60; t += FIXED_DT) {
      updateAero([lead, pod], FIXED_DT, true);
      for (const e of drainEvents()) if (e.type === 'stall') { soonest = Math.min(soonest, t - (last[e.engine] ?? -Infinity)); last[e.engine] = t; }
    }
    return { stallRisk, soonest };
  };
  const tucked = risk(5.8), noseToTail = risk(11);
  if (!(tucked.stallRisk > tuning.stallThreshold && tucked.stallRisk < noseToTail.stallRisk * 1.05)) errors.push(`stall risk tucked in ${tucked.stallRisk.toFixed(2)}, nose to tail ${noseToTail.stallRisk.toFixed(2)}`);
  if (tucked.soonest < tuning.stallTime + tuning.stallRest - 0.02) errors.push(`an engine stalled again after ${tucked.soonest.toFixed(2)} s`);

  // No stalls on the grid.
  const a = new Pod({ id: 0, name: 'a', spec: PRESETS['Redline Special'], color: 0, ai: {} });
  const b = new Pod({ id: 1, name: 'b', spec: PRESETS['Redline Special'], color: 0, ai: {} });
  Object.assign(a, { x: 12, y: 0, heading: 0 }); Object.assign(b, { x: 0, y: 0, heading: 0 });
  a.components.engineL.power = a.components.engineR.power = 1;
  a.components.engineL.afterburner = a.components.engineR.afterburner = 1;
  for (let t = 0; t < 5; t += FIXED_DT) updateAero([a, b], FIXED_DT, false);
  if (b.components.engineL.stall > 0 || b.components.engineR.stall > 0) errors.push('an engine stalled on the grid');

  // Air brakes: open on the reversers, shut on forward levers, slow the pod more, never turn it.
  const brakeDrag = tuning.airBrakeDrag;
  const brake = (drag) => {
    tuning.airBrakeDrag = drag;
    const pod = new Pod({ id: 0, name: 'b', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    Object.assign(pod, { x: 0, y: 0, heading: 0, vx: 80 });
    for (let t = 0; t < 1.5; t += FIXED_DT) stepPodPhysics(pod, { left: -1, right: -1, boost: false }, FIXED_DT);
    tuning.airBrakeDrag = brakeDrag;
    return pod;
  };
  const withBrakes = brake(brakeDrag), without = brake(0);
  const braked = withBrakes.speed;
  if (!(withBrakes.airBrake > 0.99)) errors.push(`air brakes not open when braking (${withBrakes.airBrake.toFixed(2)})`);
  if (!(withBrakes.speed < without.speed - 1)) errors.push(`air brakes don't slow the pod (${withBrakes.speed.toFixed(1)} vs ${without.speed.toFixed(1)} without)`);
  if (!(withBrakes.speed > without.speed * 0.6)) errors.push('air brakes are far too strong');
  if (Math.abs(withBrakes.angVel) > 1e-9) errors.push(`air brakes turn the pod (spin ${withBrakes.angVel})`);
  for (let t = 0; t < 1.5; t += FIXED_DT) stepPodPhysics(withBrakes, { left: 1, right: 1, boost: false }, FIXED_DT);
  if (withBrakes.airBrake > 0.01) errors.push('air brakes stay open on forward levers');

  // AI drivers (Normal and Hard) tuck into the slipstream of pods ahead; Easy ones don't go looking for it.
  const towTime = (difficulty) => {
    setupRace([{ name: 'Solo', spec: PRESETS['Redline Special'] }], 'flats', difficulty)[0].autodrive = true;
    let towed = 0, steps = 0;
    while (race.time < 60) {
      simStep(FIXED_DT);
      if (race.phase === 'countdown') continue;
      for (const p of pods) if (p.active) { steps++; if (p.draft > 0.3) towed++; }
    }
    drainEvents();
    return towed / steps;
  };
  // One race can be spread out with hardly any towing in it, so Normal is an average of three.
  const towNormal = (towTime('normal') + towTime('normal') + towTime('normal')) / 3, towEasy = towTime('easy');
  if (!(towNormal > 0.03)) errors.push(`Normal AI hardly drafts (${(towNormal * 100).toFixed(1)}% of the time in a tow)`);

  // The reference pod's aero is unchanged by the build (every multiplier 1).
  const ref = podBuild(null);
  for (const k of ['drag', 'draft', 'washHeat', 'stall', 'airBrake']) if (ref[k] !== 1) errors.push(`reference pod ${k} is ${ref[k]}, not 1`);

  console.log(`\n=== Aero ===\n  flat out: alone ${alone.speed.toFixed(1)}, towed dead behind ${behind.speed.toFixed(1)} (wash ${behind.wash.toFixed(2)}, heat ${behind.heat.toFixed(2)}), `
    + `4.5 to the side ${aside.speed.toFixed(1)} (wash ${aside.wash.toFixed(2)}, heat ${aside.heat.toFixed(2)}), alone heat ${alone.heat.toFixed(2)}`);
  console.log(`  stalls in 30 s: touching ${touching.stalls}, 20 back ${clean20.stalls}, 20 back of a smoking pod ${smoky20.stalls}, 34 back of it ${smokyFar.stalls}`);
  console.log(`  braking from 80 for 1.5 s: ${braked.toFixed(1)} with air brakes, ${without.speed.toFixed(1)} without`);
  console.log(`  time in a tow, first minute on Salt Flats: Normal AI ${(towNormal * 100).toFixed(1)}%, Easy ${(towEasy * 100).toFixed(1)}%`);
  loadTrack(track0);
  return errors.map((e) => `aero: ${e}`);
}

/**
 * Jumps: a ramp throws a fast pod over the rubble behind it, a slow one hits the rubble, a straight
 * landing does no damage and a crooked one does.
 */
function jumpChecks() {
  const errors = [];
  const ramp = ramps.find((r) => r.route === 0 && r.rubble);
  if (!ramp) return [];
  /** Starts a pod 30 units before the ramp, lined up and at speed, and runs it for a while. */
  const runAt = (speed, yawInAir = 0, lever = 1) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    Object.assign(pod, { x: ramp.x - ramp.tx * 30, y: ramp.y - ramp.ty * 30, heading: ramp.angle,
      vx: ramp.tx * speed, vy: ramp.ty * speed, trackIndex: ramp.index - 8, routeIndex: ramp.index - 8 });
    pod.components.engineL.spool = pod.components.engineR.spool = 0.3 + 0.7 * lever;
    drainEvents();
    let maxZ = 0, rockHits = 0, spun = false, landedAt = null;
    // Until just after touchdown (the track bends further on, and nobody is steering).
    for (let t = 0; t < 2.5 && (landedAt == null || t < landedAt + 0.2); t += FIXED_DT) {
      stepPodPhysics(pod, { left: lever, right: lever, boost: false }, FIXED_DT);
      if (pod.z > 0 && yawInAir && !spun) { pod.heading += yawInAir; spun = true; }
      if (!yawInAir) collideWithTrack(pod, true);     // the crooked run is about the landing, not the wall it drifts to
      collideWithObstacles(pod, true);
      maxZ = Math.max(maxZ, pod.z);
      for (const e of drainEvents()) {
        if (e.type === 'impact' && e.kind === 'rock') rockHits++;
        if (e.type === 'land') landedAt = t;
      }
      if (pod.state !== 'racing') break;
    }
    return { pod, maxZ, rockHits, condition: Math.min(...['engineL', 'engineR', 'cockpit'].map((k) => pod.components[k].integrity)) };
  };
  const fast = runAt(80), slow = runAt(30, 0, 0.3), crooked = runAt(80, 1);
  if (!(fast.maxZ > 3)) errors.push(`fast pod barely left the ground (${fast.maxZ.toFixed(1)})`);
  if (fast.rockHits || fast.condition < 1) errors.push(`fast pod didn't clear the rubble cleanly (${fast.rockHits} hits, condition ${fast.condition.toFixed(2)})`);
  if (!slow.rockHits) errors.push('slow pod flew over the rubble');
  if (!(crooked.condition < 1)) errors.push('a crooked landing did no damage');
  if (crooked.pod.dnf) errors.push('a crooked landing destroyed a healthy pod');
  console.log(`\n=== Jumps: ${trackInfo.name} ===\n  at 80: height ${fast.maxZ.toFixed(1)}, rubble hits ${fast.rockHits}; at 30: rubble hits ${slow.rockHits}; crooked landing condition ${crooked.condition.toFixed(2)}`);
  return errors.map((e) => `jumps (${trackInfo.name}): ${e}`);
}

/**
 * Crossroads (stadium tracks): a pod can drive straight across on either branch, and run wide into the
 * open square, without hitting a wall or being counted onto the other branch.
 */
function crossingChecks() {
  const errors = [];
  const track = routes[0];
  for (const c of crossings) {
    for (const [mine, other] of [[c.a, c.b], [c.b, c.a]]) {
      // Straight across along the centreline, and again 12 units off it.
      for (const lateral of [0, 12]) {
        const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
        let last = (mine - 20 + N) % N;
        Object.assign(pod, { trackIndex: last, routeIndex: last, route: 0 });
        drainEvents();
        let backwards = false, jumped = false;
        for (let k = -20; k <= 20; k++) {
          const p = track.pts[(mine + k + N) % N];
          Object.assign(pod, { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, heading: p.angle, vx: p.tx * 60, vy: p.ty * 60 });
          const index = collideWithTrack(pod, true);
          if (indexDelta(last, index) < 0 || indexDelta(last, index) > 3) jumped = true;
          pod.trackIndex = last = index;
        }
        if (jumped) errors.push(`lap progress jumped crossing at sample ${mine} (lateral ${lateral})`);
        if (drainEvents().some((e) => e.type === 'impact')) errors.push(`hit a wall crossing at sample ${mine} (lateral ${lateral})`);
        if (backwards) errors.push('went backwards');
      }
      // Run wide into the square: on the other branch's centreline a few units off the crossing point.
      const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
      const q = track.pts[(other + c.span - 1) % N], p = track.pts[mine];
      Object.assign(pod, { x: q.x, y: q.y, heading: p.angle, vx: 0, vy: 0, trackIndex: mine, routeIndex: mine, route: 0 });
      const lateral = (q.x - p.x) * p.nx + (q.y - p.y) * p.ny;
      collideWithTrack(pod, false);
      const moved = Math.hypot(pod.x - q.x, pod.y - q.y);
      if (moved > 0.01) errors.push(`pushed ${moved.toFixed(1)} out of the open square at sample ${mine} (${lateral.toFixed(1)} off its own centreline)`);
      if (Math.abs(indexDelta(pod.trackIndex, mine)) > 15) errors.push(`counted onto the other branch at sample ${mine}`);
    }
  }
  drainEvents();
  if (crossings.length) console.log(`\n=== Crossroads: ${trackInfo.name} ===\n  ${crossings.length} crossing(s) at ${crossings.map((c) => `${Math.round(Math.asin(c.sin) * 180 / Math.PI)} degrees`).join(', ')}`);
  return errors.map((e) => `crossroads (${trackInfo.name}): ${e}`);
}

/**
 * Big ramps (launch above 1) over a crossroads: a fast pod clears the far side of the crossroads and
 * lands in one piece, a slow one comes down short.
 */
function bigJumpChecks() {
  const errors = [];
  const results = [];
  // Big ramps over crossroads (the stadiums); elsewhere a big ramp just throws you further.
  for (const ramp of ramps.filter((r) => r.launch > 1 && crossings.length)) {
    const c = crossings.find((x) => [x.a, x.b].some((i) => indexDelta(ramp.index, i) > 0 && indexDelta(ramp.index, i) < 30));
    if (!c) { errors.push(`ramp at sample ${ramp.index} has no crossroads just past it`); continue; }
    const at = [c.a, c.b].find((i) => indexDelta(ramp.index, i) > 0 && indexDelta(ramp.index, i) < 30);
    const clear = Math.hypot(c.x - ramp.x, c.y - ramp.y) + routes[0].halfWidth / c.sin + 6;
    const fly = (speed) => {
      const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
      Object.assign(pod, { x: ramp.x - ramp.tx * 20, y: ramp.y - ramp.ty * 20, heading: ramp.angle,
        vx: ramp.tx * speed, vy: ramp.ty * speed, trackIndex: ramp.index - 5, routeIndex: ramp.index - 5, route: 0 });
      pod.components.engineL.spool = pod.components.engineR.spool = 0.3 + 0.7 * 0.5;
      drainEvents();
      let maxZ = 0, landed = null;
      for (let t = 0; t < 4 && landed == null; t += FIXED_DT) {
        stepPodPhysics(pod, { left: 0.5, right: 0.5, boost: false }, FIXED_DT);
        pod.trackIndex = collideWithTrack(pod, true);
        maxZ = Math.max(maxZ, pod.z);
        if (drainEvents().some((e) => e.type === 'land')) landed = (pod.x - ramp.x) * ramp.tx + (pod.y - ramp.y) * ramp.ty;
      }
      const condition = Math.min(...['engineL', 'engineR', 'cockpit'].map((k) => pod.components[k].integrity));
      return { maxZ, landed, condition };
    };
    const fast = fly(85), slow = fly(40);
    if (!(fast.landed > clear)) errors.push(`at 85 a pod lands ${fast.landed?.toFixed(0)} past the lip, short of the far side of the crossroads (${clear.toFixed(0)})`);
    if (fast.condition < 1) errors.push(`a straight landing at 85 damaged the pod (${fast.condition.toFixed(2)})`);
    if (!(slow.landed < clear)) errors.push(`at 40 a pod still clears the crossroads (${slow.landed?.toFixed(0)})`);
    if (!(fast.maxZ > 10)) errors.push(`big ramp only reaches ${fast.maxZ.toFixed(1)} high at 85`);
    results.push(`sample ${ramp.index} over the crossroads at ${at}: at 85 height ${fast.maxZ.toFixed(1)}, lands ${fast.landed.toFixed(0)} past the lip (clear at ${clear.toFixed(0)}); at 40 lands ${slow.landed.toFixed(0)}`);
  }
  if (results.length) console.log(`\n=== Big jumps: ${trackInfo.name} ===\n  ${results.join('\n  ')}`);
  return errors.map((e) => `big jumps (${trackInfo.name}): ${e}`);
}

/**
 * Shortcuts: a pod that drives into one is tracked along it, lap progress keeps counting forwards,
 * its walls hold, and a recovery puts it back in the shortcut.
 */
function shortcutChecks() {
  return shortcuts.flatMap((s) => shortcutCheck(s));
}

function shortcutCheck(s) {
  const errors = [];
  const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
  const at = (j, lateral = 0) => {
    const p = s.pts[j];
    Object.assign(pod, { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, heading: p.angle, vx: 0, vy: 0 });
  };
  // Walk a pod along the shortcut centreline from the main track before it to the main track after.
  pod.trackIndex = pod.routeIndex = s.entry - 5; pod.route = 0;
  Object.assign(pod, { x: routes[0].pts[s.entry - 5].x, y: routes[0].pts[s.entry - 5].y });
  let entered = false, backwards = false, last = pod.trackIndex;
  for (let j = 0; j < s.count; j += 2) {
    at(j);
    const index = collideWithTrack(pod, true);
    if (pod.route === s.id) entered = true;
    if (indexDelta(last, index) < 0) backwards = true;
    pod.trackIndex = last = index;
  }
  const p = routes[0].pts[s.exit + 4];
  Object.assign(pod, { x: p.x, y: p.y });
  collideWithTrack(pod, true);
  if (!entered) errors.push('driving along it never moved the pod onto the shortcut');
  if (backwards) errors.push('lap progress went backwards along the shortcut');
  if (pod.route !== 0) errors.push('pod still on the shortcut after rejoining the main track');
  if (mainIndexFor(s, s.count - 1) !== s.exit) errors.push('end of the shortcut does not count as its exit');

  // Its walls hold: a pod pushed past the side of the narrow shortcut is pushed back in.
  const mid = Math.round(s.count / 2);
  pod.route = s.id; pod.routeIndex = mid; pod.trackIndex = mainIndexFor(s, mid);
  at(mid, s.halfWidth + 1);
  collideWithTrack(pod, false);
  const q = s.pts[pod.routeIndex];
  const lateral = (pod.x - q.x) * q.nx + (pod.y - q.y) * q.ny;
  if (!(Math.abs(lateral) < s.halfWidth) || pod.route !== s.id) errors.push(`shortcut wall didn't hold (lateral ${lateral.toFixed(1)}, route ${pod.route})`);

  // A recovery in the shortcut stays in the shortcut.
  at(mid, 3);
  pod.state = 'racing'; pod.recoverCooldown = 0;
  pod.recover();
  if (pod.route !== s.id || Math.hypot(pod.x - s.pts[pod.routeIndex].x, pod.y - s.pts[pod.routeIndex].y) > 0.01) errors.push('recovery left the shortcut');
  drainEvents();
  console.log(`\n=== Shortcut: ${trackInfo.name} ===\n  ${s.name}: ${s.length.toFixed(0)} long against ${(indexDelta(s.entry, s.exit) * routes[0].length / routes[0].count).toFixed(0)} of main track, half width ${s.halfWidth}`);
  return errors.map((e) => `shortcut ${s.name}: ${e}`);
}

/** Where the walls open out and close in, a ramp still spans the road exactly, and every rock stands on it. */
function wallWidthChecks() {
  const errors = [];
  loadTrack('foundry');
  const road = routes[0];
  if (!(Math.max(...road.edgeP) > Math.min(...road.edgeP))) errors.push('the walls are one width all the way');
  for (const r of ramps.filter((q) => q.route === 0)) {
    if (Math.abs(r.halfWidth - road.edgeP[r.index]) > 0.01) errors.push(`a ramp reaches ${r.halfWidth.toFixed(1)} where the wall is at ${road.edgeP[r.index].toFixed(1)}`);
  }
  for (const o of obstacles.filter((q) => q.route === 0)) {
    if (Math.abs(o.lateral) + o.radius > road.edgeP[o.index]) errors.push(`a ${o.kind} at ${o.lateral} is in the wall`);
  }
  loadTrack('desert');
  return errors.map((e) => `foundry walls: ${e}`);
}

/** Hot zones: an engine on afterburner heats up faster there. The only other change is the hot-engine power bonus (flaps.js). */
function hotZoneChecks() {
  const errors = [];
  loadTrack('foundry');
  const hot = heatAt.findIndex((h) => h > 1);
  const cool = heatAt.findIndex((h) => h === 1);
  const run = (index) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    pod.trackIndex = index;
    pod.components.engineL.spool = pod.components.engineR.spool = 1;
    for (let t = 0; t < 1.5; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: true }, FIXED_DT);
    return { heat: pod.components.engineL.heat, speed: pod.speed };
  };
  if (hot < 0) errors.push('Foundry Canyon has no hot zone');
  else {
    const h = run(hot), c = run(cool);
    if (!(h.heat > c.heat * 1.3)) errors.push(`engines no hotter in a hot zone (${h.heat.toFixed(3)} vs ${c.heat.toFixed(3)})`);
    if (!(h.speed >= c.speed - 1e-9 && h.speed < c.speed * 1.05)) errors.push(`a hot zone changed the speed by more than the heat bonus (${h.speed.toFixed(2)} vs ${c.speed.toFixed(2)})`);
    const bonus = tuning.heatPowerBonus;
    tuning.heatPowerBonus = 0;
    const h0 = run(hot), c0 = run(cool);
    tuning.heatPowerBonus = bonus;
    if (Math.abs(h0.speed - c0.speed) > 1e-9) errors.push('a hot zone changed the speed with the heat bonus off');
    console.log(`\n=== Hot zones ===\n  heat after 1.5 s on afterburner: ${c.heat.toFixed(3)} outside, ${h.heat.toFixed(3)} inside (${(heatAt.filter((v) => v > 1).length / N * 100).toFixed(0)}% of the lap)`);
  }
  loadTrack('desert');
  return errors.map((e) => `hot zones: ${e}`);
}

/**
 * Pod build: the Redline Special is the reference and handles exactly as the tuning says; each lever
 * moves handling the right way; build effect 0 makes every pod the same; no preset is best at everything.
 */
/**
 * Coolers (flaps.js). A running engine always makes heat; shut vents only ever let it climb. Every cooler
 * is automatic: it holds near its own working heat on each engine by itself, overshoots on the
 * afterburner, and can be eased cooler but never hotter. Each part must do what it says it does, and
 * the heat bonus never turns the pod.
 */
function coolerChecks() {
  const errors = [];
  const stock = PRESETS['Redline Special'];
  const fitted = (cooler, ease = 0, extra = {}) => sanitizeSpec({ ...clone(stock), parts: { ...stock.parts, flaps: cooler }, flaps: { ease }, ...extra });
  const both = (pod) => [pod.components.engineL, pod.components.engineR];
  /** Flat out for some seconds, on the spot: only speed, spin and heat matter here. */
  const hold = (spec, seconds, { lever = 1, boost = false, map = 'normal', setup = (_) => {}, until = (_) => false } = {}) => {
    const pod = new Pod({ id: 0, name: 'test', spec, color: 0, ai: {} });
    pod.fuelMap = map;
    setup(pod);
    let peak = 0, sum = 0, n = 0, rising = true, t = 0;
    for (; t < seconds && !until(pod); t += FIXED_DT) {
      const before = pod.components.engineL.heat;
      stepPodPhysics(pod, { left: lever, right: lever, boost: typeof boost === 'function' ? boost(t) : boost }, FIXED_DT);
      const h = Math.max(...both(pod).map((e) => e.heat));
      if (pod.components.engineL.heat <= before) rising = false;
      peak = Math.max(peak, h);
      if (t > seconds / 2) { sum += h; n++; }
      pod.x = pod.y = 0;
      if (!until(pod) && lever === 1 && !boost) pod.fuel = Math.max(pod.fuel, 5);
    }
    return { pod, peak, late: sum / Math.max(1, n), heat: pod.components.engineL.heat, speed: pod.speed, wear: 1 - pod.components.engineL.integrity, rising, t };
  };
  const jammed = (at, seconds, opts = {}) => withVentsJammed(at, (jam) => hold(stock, seconds, { ...opts, setup: (p) => { jam(p); for (const e of both(p)) e.heat = opts.from ?? 0; } }));

  // The heat itself: open vents settle warm but low, idle or flat out, from hot or cold; shut ones only climb.
  const shut = jammed(0, 15), open = jammed(1, 20);
  console.log(`\n=== Coolers ===\n  flat out: vents shut 15 s heat ${shut.heat.toFixed(2)}, open 20 s heat ${open.heat.toFixed(2)}`);
  if (!(open.heat > 0.2 && open.heat < 0.4)) errors.push(`open vents should settle warm but low at full dry (${open.heat.toFixed(2)})`);
  if (!(jammed(0, 20).speed > open.speed * 1.03)) errors.push('hot engines are not faster than cool ones');
  const [idleWarm, idleCooled, openWarm, openCooled] = [[0, 0], [0, 0.8], [1, 0], [1, 0.8]].map(([lever, from]) => jammed(1, 40, { lever, from }));
  if (!(idleWarm.heat > 0.05 && idleCooled.heat > 0.05 && idleCooled.heat < 0.2)) errors.push('an idling engine with open vents goes cold, or stays hot');
  if (!(Math.abs(openWarm.heat - openCooled.heat) < 0.03 && openWarm.heat > idleWarm.heat + 0.1)) errors.push('open vents do not settle at one heat for the revs');
  for (const lever of [0, 1]) if (!jammed(0, 15, { lever, from: 0.2 }).rising) errors.push(`shut vents let the engine cool (lever ${lever})`);
  const [leanHeat, richHeat] = ['lean', 'rich'].map((map) => jammed(1, 40, { map }).heat);
  if (!(leanHeat < openWarm.heat && openWarm.heat < richHeat)) errors.push('fuel map does not move the heat the engines settle at');
  // An overheated engine cools while it is out even with its vents shut, so it doesn't flame out again on relighting.
  const relit = withVentsJammed(0, (jam) => hold(stock, tuning.flameoutTime + 0.05, { setup: (p) => { jam(p); for (const e of both(p)) { e.heat = 1; e.flameout = tuning.flameoutTime; } } }));
  if (!(relit.heat < 0.75)) errors.push(`an engine relights nearly as hot as it went out (${relit.heat.toFixed(2)})`);
  // Hot engines push harder, but the same on both: a hot pod going straight never turns.
  const uneven = hold(stock, 3, { setup: (p) => { p.components.engineL.heat = 0.8; p.components.engineR.heat = 0.2; } });
  if (Math.abs(uneven.pod.angVel) > 1e-6) errors.push(`uneven heat turns the pod (spin ${uneven.pod.angVel.toFixed(4)})`);
  // A thermostat for each engine: a hot one is vented and a cool one is not chilled with it.
  const split = hold(stock, 0.5, { setup: (p) => { p.components.engineL.heat = p.components.engineL.flapSensed = 0.8; } });
  const [aL, aR] = both(split.pod);
  if (!(aL.flapPos > 0.9 && aR.flapPos < 0.1)) errors.push(`vents not per engine (left ${aL.flapPos.toFixed(2)}, right ${aR.flapPos.toFixed(2)})`);

  // Every cooler holds near its own working heat by itself, and never flames an engine out at full dry.
  const boostTime = (spec, limit = 20) => hold(spec, limit, { boost: true, until: (p) => Math.max(...both(p).map((e) => e.heat)) > tuning.overstressHeat,
    setup: (p) => { for (const e of both(p)) { e.heat = e.flapSensed = topHeat(p) - 0.05; e.flapPos = 0.5; e.spool = 1; } } });
  const row = {};
  for (const id of Object.keys(PARTS.flaps)) {
    const spec = fitted(id), top = topHeat({ spec }), dry = hold(spec, 60), burn = boostTime(spec);
    row[id] = { top, late: dry.late, peak: dry.peak, speed: dry.speed, reheat: burn.t, wear: burn.wear / burn.t > 0.002, fuel: podBuild(spec).reheatFuel };
    if (!(dry.late > top - 0.13 && dry.late < top + 0.03)) errors.push(`${id} should hold about ${top.toFixed(2)} heat, held ${dry.late.toFixed(2)}`);
    if (!(dry.peak < tuning.overstressHeat && dry.wear === 0)) errors.push(`${id} overheats at full dry (${dry.peak.toFixed(2)})`);
  }
  console.log(Object.entries(row).map(([id, c]) => `  ${id.padEnd(10)} works at ${(c.top * 100).toFixed(0)}%, settles at ${(c.late * 100).toFixed(0)}%, ${c.speed.toFixed(1)} top, reheat to the red line ${c.reheat.toFixed(1)} s`).join('\n'));
  const { thermostat: base, gills, louvres, spray, shutters, bleed } = row;
  if (!(shutters.late > base.late + 0.08 && shutters.speed > base.speed && shutters.reheat < base.reheat)) errors.push('quick shutters should run hotter and faster, with less reheat');
  if (!(louvres.late < base.late && louvres.speed < base.speed && louvres.reheat > base.reheat * 1.2)) errors.push('big louvres should run cooler and slower, with more reheat');
  if (!(gills.reheat < base.reheat && gills.speed > base.speed)) errors.push('the gills should be quicker through the air, with less reheat');
  // Reheat modes: longer burns, paid for in fuel (spray) or in engine wear (bleed); no other cooler wears the engine under the red line.
  if (!(spray.reheat > base.reheat * 1.4 && spray.fuel > 1 && !spray.wear)) errors.push('the fuel-spray cooler should buy reheat with fuel');
  if (!(bleed.reheat > shutters.reheat * 1.4 && bleed.wear)) errors.push('the bleed-air cooler should buy reheat with engine wear');
  for (const id of ['thermostat', 'gills', 'louvres', 'shutters']) if (row[id].wear) errors.push(`${id} wears the engine under the red line`);

  // The driver can ease it off, never push it past what the part allows.
  const eased = fitted('thermostat', 0.2), easedRun = hold(eased, 60);
  if (!(easedRun.late < base.late - 0.1 && easedRun.speed < base.speed)) errors.push('easing the cooler off does not run the engines cooler and slower');
  const pod = new Pod({ id: 0, name: 'test', spec: fitted('louvres'), color: 0, ai: {} });
  pod.heatTarget = 0.8;
  if (heatTargetOf(pod) !== topHeat(pod)) errors.push('Q / E can run the engines hotter than the cooler allows');
  pod.heatTarget = 0.4;
  if (heatTargetOf(pod) !== 0.4) errors.push('Q / E cannot run the engines cooler');
  // A low red line caps every cooler under it.
  const strada = { spec: sanitizeSpec({ ...clone(stock), parts: { ...stock.parts, engines: 'strada', flaps: 'shutters' } }) };
  if (!(topHeat(strada) < podStats(strada.spec).redLineHeat)) errors.push('a cooler can hold the engines at their red line');
  // The thermostat reads late, so it overshoots on the afterburner.
  const bursts = hold(stock, 45, { boost: (t) => t % 15 < 2 });
  if (!(bursts.peak > 0.62)) errors.push(`the thermostat didn't overshoot on afterburner (${bursts.peak.toFixed(2)})`);
  // Specs saved with the old manual flaps still load: same part, now automatic.
  const old = { ...clone(stock), parts: { ...stock.parts, flaps: 'gills' }, flaps: { system: 'normally open', target: 0.4 } };
  const loaded = sanitizeSpec(old);
  if (loaded.parts.flaps !== 'gills' || JSON.stringify(loaded.flaps) !== '{"ease":0}') errors.push('an old manual-flap spec does not load as an automatic cooler');
  return errors.map((e) => `coolers: ${e}`);
}

/**
 * A season to test with that is the same every time: ranked events and two of the league's championships in turn, with
 * open races between. Real ones differ from league to league and year to year (seasonShapeChecks).
 */
const plainCalendar = (league) => {
  const { cups, tracks } = Season.LEAGUES[league], always = [['scrap-derby', 'surplus-series'], ['canyon-cup', 'dash-trophy'], ['salt-week', 'stadium-series'], ['iron-cup', 'basin-endurance'], ['long-road', 'grand-championship']][league];
  const own = tracks.length ? tracks : ['desert', 'flats', 'basin'], open = (id) => ({ open: id }), [first, second] = always.map((cup) => ({ cup }));
  if (!always.every((id) => cups.includes(id))) throw new Error('a championship has left its league');
  return [open('desert'), { track: own[0] }, open('salt-mile'), open('flats'), first, open('crossroads'), { track: own[1] }, open('foundry'), open('salt-dash'), second, open('leapfrog'), { track: own[2] }];
};
/** Lets a career's open races go by, up to the next event that scores. */
const skipOpens = (c) => { while (Season.isOpen(c.season.calendar[c.season.at])) Career.skipLeagueEvent(c, () => 0.99); return c; };
/** Skips the next event that scores, and any open races before it. */
const skipScoring = (c, rand) => Career.skipLeagueEvent(skipOpens(c), rand);

/** Seasons, the ranking of 60, going up and down, titles, and what they pay (shared/season.js, racers.js). */
function seasonChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const { YOU, LEAGUES, LEAGUE_SIZE, MOVERS } = Season;

  // Data: 59 different racers, and leagues whose championships are real, with fees that add up to the plan's.
  check(RACERS.length === 59 && new Set(RACERS.map((r) => r.id)).size === 59 && new Set(RACERS.map((r) => r.number)).size === 59, 'the racers are not 59 different ones');
  check(RACERS.every((r) => LEAGUES.every((_, l) => PARTS_OF_FIELD.every((part) => { const { spec } = racerPod(r, l, part); return JSON.stringify(sanitizeSpec(spec)) === JSON.stringify(spec) && spec.livery.number === r.number; }))), 'a racer has an invalid pod');
  const ratings = (part) => LEAGUES.map((_, l) => RACERS.reduce((n, r) => n + podRating(racerPod(r, l, part).spec), 0) / RACERS.length);
  const fields = PARTS_OF_FIELD.map(ratings), climbs = (list, by) => list.every((v, l) => !l || v > list[l - 1] + by);
  check(fields.every((list) => climbs(list, 7)) && fields[0].slice(0, 3).every((v, l) => v > fields[1][l] + 5 && fields[1][l] > fields[2][l]),
    `the pods don't get better up the leagues and up each field (${fields.map((list) => list.map(Math.round).join(', ')).join(' / ')})`);
  check(podRating(PRESETS['Redline Special']) === STOCK_RATING && podRating(WORKS_PODS['Works Strada']) > podRating(PRESETS['Grey Ghost']) && podRating(PRESETS['Grey Ghost']) > STOCK_RATING
    && podRating({ ...PRESETS['Redline Special'], cond: { engines: 0.5, fins: 0.5 } }) < STOCK_RATING, 'the pod rating does not follow the pod');
  LEAGUES.forEach((l) => l.cups.forEach((id) => {
    check(isCupId(id) && cupDef(id).title && cupDef(id).prize[0] > 0, `${l.name}: ${id} is not a championship`);
  }));
  // Water injection: on the front runners' pods in the third league and the top one, for events that are all sprints, within the limit.
  for (const [l, league] of LEAGUES.entries()) for (const part of PARTS_OF_FIELD) for (const r of RACERS) {
    const pod = racerPod(r, l, part, true).spec, wet = pod.parts.water === 'methanol';
    check(wet === (part === FRONT && (l === 2 || l === 4)), `${r.name} has ${wet ? 'a' : 'no'} water kit for sprints in the ${league.name}`);
    check(!league.limit || ratingAsNew(pod) <= league.limit, `${r.name}'s sprint pod is over the ${league.name}'s limit`);
    check(JSON.stringify(sanitizeSpec(pod)) === JSON.stringify(pod), `${r.name} has an invalid sprint pod`);
  }
  // Everyone races on the hull their cockpit is, on much the same rating as the rest of their part of the field.
  for (const [l] of LEAGUES.entries()) for (const part of PARTS_OF_FIELD) {
    const all = RACERS.map((r) => racerPod(r, l, part).spec), rated = all.map(ratingAsNew);
    check(all.every((spec, i) => PARTS.hull[spec.parts.hull].maker === makerOfBody(KITS[RACERS[i].kit].body)), `a racer of the ${LEAGUES[l].name} is on someone else's hull`);
    // Much the same but for the hulls that are out of date there: those have the best that can be done with them.
    const most = Math.max(...rated), best = (r) => ratingAsNew(racerPod(r, LEAGUES.length - 1, FRONT).spec);
    check(rated.every((v, i) => most - v <= 8 || best(RACERS[i]) - v <= 4), `the pods of the ${LEAGUES[l].name} are ${Math.min(...rated)} to ${most}, too far apart for one part of the field`);
  }
  // Machines go out of date up the leagues: each has the mix it should, no two alike in it, and nobody loses their colours over it.
  const start = Season.newSeason(() => 0.5), rivalsIn = (l) => start.leagues[l].filter((id) => id !== YOU), idOf = (number) => RACERS.find((r) => r.number === number).id;
  const count = (kits, kind) => Object.values(kits).filter((kit) => kindOf(kit) === kind).length;
  for (const [l] of LEAGUES.entries()) {
    const kits = machinesIn(l, rivalsIn(l)), all = Object.values(kits), text = `${LEAGUES[l].name}: ${all.join(' ')}`;
    check(all.length === rivalsIn(l).length && new Set(all).size === all.length && all.every((kit) => KITS[kit] && PARTS.hull[hullOf(kit)]), `two machines alike, or an unknown one, in the ${text}`);
    check(count(kits, 'formula') === MIX[l].formula && count(kits, 'kitbash') <= MIX[l].kitbash && all.length - count(kits, 'kitbash') >= LEAGUE_SIZE - MIX[l].kitbash - (l ? 0 : 1), `the wrong mix of machines in the ${text}`);
    for (const id of rivalsIn(l)) {
      const { spec, paint } = Season.lineUp(start, id);
      check(spec.kit === kits[id] && spec.parts.hull === hullOf(kits[id]) && spec.livery.base === paint.base && spec.livery.number === paint.number, `${id} is not in their own colours, or on another hull than their machine's`);
    }
  }
  // Someone who goes up gets a machine for that league, whoever drops out of the top has their own back further down, and the caravan is Wendel Stagg's for good.
  const stagg = idOf(99), up = machinesIn(4, [...rivalsIn(4).slice(0, 9), idOf(3), idOf(37), stagg]), down = machinesIn(2, [idOf(1), stagg, ...rivalsIn(2).slice(2)]);
  check(kindOf(up[idOf(3)]) === 'formula' || kindOf(up[idOf(37)]) === 'formula', 'nobody who reached the Grand Circuit has a formula frame');
  check(up[stagg] === 'homestead' && down[stagg] === 'homestead' && down[idOf(1)] === racerDef(idOf(1)).kit, 'the caravan was swapped, or a racer who fell did not get their own machine back');
  const kits = (l, event) => {
    const s = Season.newSeason(() => 0.5);
    [s.leagues[0], s.leagues[l]] = [s.leagues[l], s.leagues[0]];
    s.calendar[0] = event;
    s.field = s.leagues[l].filter((id) => id !== YOU);
    return Season.rivals(s).filter((d) => d.spec.parts.water === 'methanol').length;
  };
  check([[2, 'salt-week'], [2, 'stadium-series'], [4, 'grand-championship']].map(([l, cup]) => kits(l, { cup })).join() === '2,0,0', 'water kits are not kept to the cups that are all sprints');
  check([[2, 'slag-run'], [2, 'mirror'], [4, 'salt-dash'], [3, 'salt-dash']].map(([l, track]) => kits(l, { track })).join() === '2,0,2,0', 'water kits are not kept to the sprints');
  check(LEAGUES.every((l, i) => CREWS[i].pace >= (CREWS[i - 1]?.pace ?? 1) && CREWS[i].wage >= (CREWS[i - 1]?.wage ?? 0)) && CREWS[0].wage === 0, 'the crews do not get dearer and quicker, or the first is not free');
  check(TRACKS.every((t) => LEAGUES.filter((l) => l.tracks.includes(t.id)).length <= 1 && Season.trackLeague(t.id)), 'a track belongs to no league, or to two');

  const whole = (s) => s.leagues.length === 5 && s.leagues.every((l) => l.length === LEAGUE_SIZE) && new Set(s.leagues.flat()).size === 60
    && s.leagues[Season.leagueOf(s)].includes(YOU) && s.field.length === 5 && !s.field.includes(YOU) && s.field.every((id) => s.leagues[Season.leagueOf(s)].includes(id));
  /** Races the next event, always finishing in this place. */
  const raceEvent = (c, place, rand = Math.random) => {
    Season.startEvent(skipOpens(c).season);
    for (;;) {
      const order = [...c.season.field];
      order.splice(place - 1, 0, YOU);
      const done = Career.scoreLeagueRace(c, order.map((id) => ({ key: id, name: id, human: id === YOU, dnf: null })), rand);
      if (done) return done;
    }
  };
  // A strong driver always has a race on: every grid has a front runner, flat out, and each league has learners or slower pods too.
  for (let i = 0; i < 60; i++) {
    const s = Season.newSeason(), grid = s.field.map((id) => Season.lineUp(s, id));
    const drawn = [grid, Season.drawField(s).map((id) => Season.lineUp(s, id))];
    check(drawn.every((g) => new Set(g.map((r) => r.id)).size === 5 && g.some((r) => r.level === 'hard') && g.some((r) => r.level !== 'hard')), 'a Yard League grid has no front runner, or nobody else');
  }
  const same = (c, what) => check(JSON.stringify(Career.sanitizeCareer(json(c))) === JSON.stringify(c), `a season does not load the same: ${what}`);

  // Winning everything: 60th to first in the world in five seasons, with every title won.
  // The luck is fixed: once in about 1,500 seasons someone in the other grid also wins all they enter, and level on points they lead.
  let c = Career.newCareer(3);
  const luck = seededRandom(3);
  c.season = Season.newSeason(luck);
  check(whole(c.season) && Season.standingOf(c.season).rank === 60 && Season.TITLES.every((t) => racerDef(c.season.holders[t.key])), 'a new career does not start 60th with every title held');
  same(c, 'new');
  const creditsBefore = c.credits, titles = [];
  let paid = 0;
  for (let league = 0; league < 5; league++) {
    let done;
    const events = skipOpens(c).season.calendar.filter((e) => !Season.isOpen(e)), cups = events.flatMap((e) => e.cup ?? []);
    paid += LEAGUES[league].bonus + cups.reduce((n, id) => n + cupDef(id).prize[0], 0);
    titles.push(...cups, LEAGUES[league].id);
    for (const [i, { cup = null }] of events.entries()) {
      check(!done?.season, 'a season ended early');
      done = raceEvent(c, 1, luck);
      check(done.place === 1 && done.points === (cup ? Season.cupPoints(cup)[0] : 25) && done.title === cup, `a win in ${LEAGUES[league].name} paid ${done.points} points, title ${done.title}`);
      check(whole(c.season), 'the leagues do not add up');
      same(c, `${LEAGUES[league].name}, event ${i + 1}`);
    }
    check(done.season?.place === 1 && done.season.to === Math.min(4, league + 1) && c.season.holders[LEAGUES[league].id] === YOU, `winning the ${LEAGUES[league].name} did not move you up`);
    check(c.season.at === 0 && Object.keys(c.season.points).length === 0 && c.season.n === league + 2, 'the next season did not start clean');
  }
  check(c.season.won.map((w) => w.title).join() === titles.join(), `not every title came with it (${c.season.won.length} of ${titles.length})`);
  check(c.credits - creditsBefore === paid, `five seasons of wins paid ${c.credits - creditsBefore} cr, not ${paid}`);
  check(c.season.worn === titles[0] && Season.wearTitle(c.season, 'grand') && Season.titleOf(c.season, YOU) === 'Champion of the World' && !Season.wearTitle(c.season, 'nothing'), 'titles are not worn as picked');

  // First wins bring their prizes, once: parts, a choice of part, whole pods.
  const wonCups = titles.filter(isCupId), picks = wonCups.filter((id) => cupDef(id).first.pick);
  check(c.prizes.given.join() === wonCups.join() && c.prizes.owed.join() === picks.join() && picks.includes('canyon-cup') && picks.includes('basin-endurance'), `the first wins paid out wrong (${c.prizes.given.length}, ${c.prizes.owed.join()})`);
  check(c.items.some((it) => it.part === 'strada') && c.items.some((it) => it.part === 'frankenjet' && it.roll > 1), 'a prize part is not on the rack');
  check(!Career.choosePrize(c, 'canyon-cup', 'engines', 'strada').ok && Career.choosePrize(c, 'canyon-cup', 'engines', 'haulmaster').ok && !Career.choosePrize(c, 'canyon-cup', 'engines', 'haulmaster').ok
    && Career.choosePrize(c, 'basin-endurance', 'engines', 'strada').ok && c.prizes.owed.length === picks.length - 2, 'a prize could be taken wrongly, or twice');
  same(c, 'prizes');
  const items = c.items.length;
  const { prizes: _, ...unpaid } = json(c);
  check(Career.sanitizeCareer(unpaid).prizes.given.length === wonCups.length, 'titles won before there were prizes did not pay out');
  c.season.won.push({ title: 'dash-trophy', season: 9 });
  check(Career.sanitizeCareer(json(c)).items.length === items, 'a second win paid the prize again');
  c.season.won.pop();

  const plain = () => { const v = Career.newCareer(3); v.season.calendar = plainCalendar(0); return v; };
  // A win pays the league's rate, and a ranked event win now and then brings a part.
  check(LEAGUES.every((l) => Garage.prizeFor(1, false, 'easy', l.win) === l.win) && Garage.prizeFor(2, false, 'hard', 180) === 130, 'a league race does not pay its own rate');
  for (const [luck, gift] of [[0, true], [0.99, false]]) {
    const g = plain(), had = g.items.length;
    Season.startEvent(skipOpens(g).season);
    const won = Career.scoreLeagueRace(g, [YOU, ...g.season.field].map((id) => ({ key: id, name: id, human: id === YOU, dnf: null })), () => luck);
    check(!!won.gift === gift && g.items.length === had + (gift ? 1 : 0), 'a ranked event win gave a part when it should not, or the other way round');
  }

  // A bad season drops you, and nobody falls out of the Yard League.
  for (let league = 4; league >= 0; league--) {
    let last;
    do last = skipScoring(c); while (!last.season);
    check(last.season.place === LEAGUE_SIZE && last.season.to === Math.max(0, league - 1) && last.prize === 0 && whole(c.season), `skipping a season in the ${LEAGUES[league].name} went wrong (${JSON.stringify(last.season)})`);
  }
  check(c.season.holders['grand'] !== YOU && c.season.won.length === titles.length, 'a title was not lost, or the record of it was');

  // Exactly three go each way.
  const was = json(c.season.leagues);
  while (!skipScoring(c).season);
  for (let k = 0; k < 4; k++) check(was[k].filter((id) => c.season.leagues[k + 1].includes(id)).length === MOVERS && was[k + 1].filter((id) => c.season.leagues[k].includes(id)).length === MOVERS, `not ${MOVERS} each way between leagues ${k} and ${k + 1}`);

  // Part way through a championship: saved after each race, in the loaner it pays half, out of every race scores nothing.
  c = plain();
  raceEvent(c, 2);
  const run = Season.startEvent(skipOpens(c).season);
  run.loaner = true;
  const out = () => [...c.season.field.map((id) => ({ key: id, name: racerDef(id).name, human: false, dnf: null })), { key: YOU, name: 'You', human: true, dnf: 'Retired' }];
  check(Career.scoreLeagueRace(c, out()) === null, 'a championship was over after one race');
  const back = Career.sanitizeCareer(json(c));
  check(back.season.run?.t.round === 1 && back.season.run.loaner && JSON.stringify(back.season.run.t.entries) === JSON.stringify(c.season.run.t.entries), 'a championship under way was not saved');
  check(Season.startEvent(back.season) === back.season.run, 'a championship under way started again');
  Career.scoreLeagueRace(c, out());
  const nothing = Career.scoreLeagueRace(c, out());
  check(nothing.place === 6 && nothing.points === 0, `out of every race still paid ${nothing.points} points`);
  c = plain();
  skipScoring(c);
  Season.startEvent(skipOpens(c).season).loaner = true;
  check(raceEvent(c, 1).prize === cupDef('scrap-derby').prize[0] / 2, 'the loaner did not halve the championship prize');

  // Damaged or older saves: no season joins in 60th, a broken one is put right without losing its league or titles.
  const { season, ...older } = json(Career.newCareer(3));
  check(Season.standingOf(Career.sanitizeCareer({ ...older, credits: 77 }).season).rank === 60 && Career.sanitizeCareer({ ...older, credits: 77 }).credits === 77, 'a career from before seasons did not join the ranking');
  const broken = json(c);
  broken.season.leagues[2][4] = 'nobody';
  broken.season.leagues[3][0] = broken.season.leagues[3][1];
  broken.season.calendar = [{ track: 'nowhere' }];
  broken.season.worn = 'nothing';
  const mended = Career.sanitizeCareer(broken);
  check(whole(mended.season) && mended.season.won.length === c.season.won.length && mended.season.worn === null && mended.season.at === 0, 'a broken season was not put right');
  for (const junk of [null, [], 5, { leagues: 'x' }, { leagues: [[YOU, YOU]], run: { t: 5 }, points: 3, holders: 2, won: [null], last: {} }]) check(whole(Season.sanitizeSeason(junk)), 'junk did not become a season');
  console.log(`Seasons: 60 racers, ${Season.TITLES.length} titles, five seasons of wins pay ${paid} cr in prizes and bonuses`);
  return errors.map((e) => `season: ${e}`);
}

/** The calendar: open races among the ones that score, what they pay, and saves from before there were any. */
function calendarChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const { YOU, LEAGUES, isOpen } = Season;
  // An open race pays, moves the calendar on and changes nothing else. Skipping it costs nothing.
  const c = Career.newCareer(3), order = () => ['legend-heron', YOU, ...c.season.field].map((id) => ({ key: id, name: id, human: id === YOU, dnf: null })), fee = c.credits;
  const run = Career.enterEvent(c), points = json(c.season.points);
  const paid = Career.settleRace(c, { place: 1, out: false, win: 180, season: true, track: run.t.tracks[0], end: { engineL: 1, engineR: 1, cockpit: 1 } }, { shopSeed: 5 });
  const done = Career.scoreLeagueRace(c, order());
  check(!paid.held && c.credits === fee + 180 && done.open && done.place === 1 && done.points === 0 && done.season === null && !done.gift, 'an open race did not pay, or did more than that');
  check(c.season.at === c.season.results.length && c.season.results.slice(1).every((x) => x === null) && c.season.calendar[c.season.at].day > c.season.calendar[0].day && c.season.run === null && JSON.stringify(c.season.points) === JSON.stringify(points) && c.season.results[0].place === 1, 'an open race did not move the calendar on, or scored points');
  check(JSON.stringify(Career.sanitizeCareer(json(c))) === JSON.stringify(c), 'a season with an open race behind it does not load the same');

  // A season begun before v0.92 keeps its results, points and race under way, and gets the open races still ahead of it.
  const old = (at, round) => {
    const v = Career.newCareer(3), s = v.season;
    s.calendar = plainCalendar(0).filter((e) => !isOpen(e));
    delete s.elsewhere;
    Object.assign(s, { at, results: Array.from({ length: at }, () => ({ place: 2, points: 20 })), points: { [YOU]: 20 * at } });
    if (round) Season.racedIn(Season.startEvent(s) && s, false), Season.scoreSeasonRace(s, [YOU, ...s.field].map((id) => ({ key: id, name: id, human: id === YOU, dnf: null })));
    const raw = json(v);
    delete raw.season.pack; delete raw.tab;
    if (raw.season.run) { raw.season.run.own = true; delete raw.season.run.purse; delete raw.season.run.spared; }
    return Career.sanitizeCareer(raw).season;
  };
  const fresh = old(0), middle = old(2), under = old(1, true);
  const left = middle.calendar.slice(2), opens = left.filter(isOpen).length;
  check(fresh.calendar.length > 9 && middle.at === 2 && middle.points[YOU] === 40 && middle.results.length === 2, 'an older season lost something');
  check(left.length === opens + 3 && opens > 3 && isOpen(left[0]) && !isOpen(left.at(-1)) && middle.elsewhere.filter((l) => l.length).length === 4, `an older season has these events left: ${JSON.stringify(middle.calendar.slice(2))}`);
  check(under.run?.t.round === 1 && under.calendar[under.at].cup === 'scrap-derby' && isOpen(under.calendar[under.at + 1]), 'a championship under way was lost with the new calendar');
  return errors.map((e) => `calendar: ${e}`);
}

/** The shape of each league's season: how many events of each kind, what changes from year to year, and that the save keeps it. */
function seasonShapeChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const { YOU, LEAGUES, isOpen } = Season, rand = seededRandom(11);
  const planned = [0, 500, 750, 1100, 1500], shapes = [];
  /** Lets a season go by without racing in it. held: with third place's points before each event, which mostly keeps you in the league. */
  const nextSeason = (s, held = false) => {
    const { n } = s;
    while (s.n === n) {
      if (held) s.points[YOU] = Season.leagueTable(s, Season.leagueOf(s))[2].points;
      Season.skipEvent(s, rand);
    }
  };
  for (const [league, { name, tracks, cups, fees, season }] of LEAGUES.entries()) {
    const seen = new Set(), ran = new Set(), all = [];
    for (let i = 0; i < 60; i++) {
      const raw = json(Season.newSeason(rand)), [from, to] = [raw.leagues[0], raw.leagues[league]];
      if (league) [from[from.indexOf(YOU)], to[0]] = [to[0], YOU];
      delete raw.calendar;
      const s = Season.sanitizeSeason(raw, rand), { calendar } = s, opens = calendar.filter(isOpen), ranked = calendar.filter((e) => e.track), held = calendar.flatMap((e) => e.cup ?? []);
      const within = (n, count) => (Array.isArray(count) ? n >= count[0] && n <= count[1] : n === count);
      check(opens.length >= 2 * (Array.isArray(season.opens) ? season.opens[0] : season.opens) && within(ranked.length, season.ranked), `${name}: a season has the wrong number of events (${JSON.stringify(calendar)})`);
      check(isOpen(calendar[0]) && !isOpen(calendar.at(-1)) && calendar.every((e, k) => !e.cup || k === calendar.length - 1 || calendar.slice(k + 1).find((x) => x.day > e.day + Season.eventInfo(e).tracks.length - 1).open), `${name}: no open race at the start or after a championship, or one at the end`);
      check(season.cups.every(({ of, chance }) => { const n = of.filter((id) => held.includes(id)).length; return n === 1 || (chance && n === 0); }) && season.cups.every(({ of, last }) => !last || of.includes(calendar.at(-1).cup)), `${name}: the wrong championships run (${held.join(', ')})`);
      check(!tracks.length || ranked.every((e) => [...tracks, ...season.borrows ?? []].includes(e.track)), `${name}: a ranked event is on another league's track`);
      check(JSON.stringify(Season.sanitizeSeason(json(s), rand)) === JSON.stringify(s), `${name}: loading a season draws it again`);
      check(s.elsewhere.every((events, k) => (k === league ? !events.length : events.length && events.every((e) => !isOpen(e) && (!e.cup || LEAGUES[k].cups.includes(e.cup))))), `${name}: another league has the wrong events`);
      seen.add(JSON.stringify(calendar.filter((e) => !isOpen(e))));
      held.forEach((id) => ran.add(id));
      all.push({ events: calendar.length, held: held.length, fee: ranked.length * fees[0] + held.length * fees[1], best: calendar.reduce((n, e) => n + (Season.eventInfo(e).points[0] ?? 0), 0) });
    }
    const mean = (key) => all.reduce((n, a) => n + a[key], 0) / all.length;
    check(seen.size >= 4 && cups.every((id) => ran.has(id)), `${name}: seasons are all alike (${seen.size} of them), or a championship never runs`);
    check(Math.abs(mean('fee') - planned[league]) <= planned[league] * 0.1, `${name}: a season's entry fees come to ${mean('fee')} cr, not about ${planned[league]}`);
    shapes.push(`${name} ${Math.min(...all.map((a) => a.events))} to ${Math.max(...all.map((a) => a.events))}`);
  }
  check(new Set(LEAGUES.map((l) => JSON.stringify([l.season.ranked, l.season.opens, l.season.cups.map(({ chance, last }) => [chance, last])]))).size === LEAGUES.length, 'two leagues have the same shape');

  // Championships that share a place take turns, also in the leagues you are not in.
  const s = Season.newSeason(rand), final = (events) => events.at(-1).cup;
  for (let i = 0, was = final(s.elsewhere[2]); i < 6; i++, was = final(s.elsewhere[2])) { nextSeason(s); check(final(s.elsewhere[2]) !== was, 'the same final came twice running'); }
  let stayed = 0;
  for (let i = 0; i < 12; i++) {
    const raw = json(Season.newSeason(rand)), [from, to] = [raw.leagues[0], raw.leagues[2]];
    [from[from.indexOf(YOU)], to[5]] = [to[5], YOU];
    raw.calendar = null;
    const mine = Season.sanitizeSeason(raw, rand), was = final(mine.calendar);
    nextSeason(mine, true);
    if (Season.leagueOf(mine) !== 2) continue;
    stayed++;
    check(final(mine.calendar) !== was, 'the same final came twice running in your own league');
  }
  check(stayed > 3, 'no season was followed by another in the same league');

  // Every league gets through all of its own season, whatever yours is like: the points add up, and a title nobody raced for stays where it is.
  for (let i = 0; i < 20; i++) {
    const v = Season.newSeason(rand), elsewhere = json(v.elsewhere), holders = { ...v.holders };
    let before;
    while (v.n === 1) { before = { points: { ...v.points }, leagues: json(v.leagues) }; if (v.at === v.calendar.length - 1) break; Season.skipEvent(v, rand); }
    const spare = json(v);
    Season.skipEvent(v, rand);
    check(v.last?.n === 1, 'the season did not end with its last event');
    for (const { key, league } of Season.TITLES.filter((x) => isCupId(x.key) && x.league)) {
      if (!Season.isContested(spare, key)) check(v.holders[key] === holders[key], `${key} changed hands without a race`);
      check(Season.isContested(spare, key) === elsewhere[league].some((e) => e.cup === key), `${key} is said to run when it does not, or the other way round`);
    }
    // All but the last events are in: twelve racers in two grids share out each one.
    const worth = (e) => 2 * (e.cup ? Season.cupPoints(e.cup) : Season.EVENT_POINTS).reduce((n, p) => n + p, 0), done = spare.calendar.slice(0, -1).filter((e) => !isOpen(e)).length, total = done + 1;
    for (let k = 1; k < 5; k++) {
      const scored = before.leagues[k].reduce((n, id) => n + (before.points[id] ?? 0), 0), due = elsewhere[k].slice(0, Math.floor((elsewhere[k].length * done) / total)).reduce((n, e) => n + worth(e), 0);
      check(scored === due, `${LEAGUES[k].name} has shared out ${scored} points, not ${due}`);
    }
  }

  // Level on points, you lead. Before anyone has any, the order the season began in stands.
  const tie = Season.newSeason(rand), [rival] = tie.leagues[0];
  check(Season.standingOf(tie).place === 12, 'a new season does not start in last season\'s order');
  Object.assign(tie.points, { [rival]: 50, [YOU]: 50 });
  check(Season.standingOf(tie).place === 1, 'level on points, you do not lead');

  // The calendar of an older version stands until its season is over, and one from another league doesn't.
  const older = json(Season.newSeason(rand));
  older.calendar = plainCalendar(0);
  delete older.elsewhere;
  const kept = Season.sanitizeSeason(older, rand);
  check(JSON.stringify(kept.calendar.map(({ day, ...e }) => e)) === JSON.stringify(older.calendar) && kept.calendar.every((e, i) => e.day > (kept.calendar[i - 1]?.day ?? -1)) && kept.elsewhere.slice(1).every((l) => l.length), 'a season under way from an older version was drawn again');
  older.calendar = plainCalendar(3);
  check(JSON.stringify(Season.sanitizeSeason(older, rand).calendar) !== JSON.stringify(older.calendar), 'another league\'s championships were let in');
  console.log(`Season shapes, events: ${shapes.join(', ')}. ${Season.TITLES.length} titles`);
  return errors.map((e) => `season shape: ${e}`);
}

/** At a championship: the winnings held to the end, the crew's tab, what was packed and the spare pod. */
function roadChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const { YOU, LEAGUES } = Season, perfect = { engineL: 1, engineR: 1, cockpit: 1 };
  /** A career in this league, with its first championship next. */
  const atCup = (league, credits = 1000) => {
    const c = Career.newCareer(3), from = c.season.leagues[0], to = c.season.leagues[league];
    if (league) [from[from.indexOf(YOU)], to[0]] = [to[0], YOU];
    c.season.calendar = plainCalendar(league);
    const out = Career.sanitizeCareer(json(c));
    while (!out.season.calendar[out.season.at].cup) Career.skipLeagueEvent(out);
    out.credits = credits;
    return out;
  };
  /** One race of it, as the client runs it. */
  const race = (c, place, how = {}) => {
    const run = Career.enterEvent(c), order = [...c.season.field];
    const paid = Career.settleRace(c, { place, out: false, win: LEAGUES[Season.leagueOf(c.season)].win, season: true, track: run.t.tracks[run.t.round], end: perfect, ...how }, { rand: () => 1, shopSeed: 5 });
    if (how.wrecked && !how.loaner) run.wrecked = true;
    order.splice(place - 1, 0, YOU);
    Season.racedIn(c.season, !!how.loaner);
    return { paid, done: Career.scoreLeagueRace(c, order.map((id) => ({ key: id, name: racerDef(id)?.name ?? 'You', human: id === YOU, dnf: null })), () => 0.99) };
  };
  // The latest race's own table is only for the screen straight after it, and isn't kept.
  const same = (c, what) => { if (c.season.run) c.season.run.t.lastRound = null; check(JSON.stringify(Career.sanitizeCareer(json(c))) === JSON.stringify(c), `${what} does not load the same`); };

  // Nothing is paid until it is over, and then all of it.
  const c = atCup(0), had = c.credits;
  check(race(c, 1).paid.held && c.credits === had && c.season.run.purse === 180 && Season.onRoad(c.season), 'a championship race was paid on the spot');
  same(c, 'a career on the road');
  race(c, 2);
  const { done } = race(c, 1);
  check(done.purse === 180 + 130 + 180 && done.prize === cupDef('scrap-derby').prize[0] && c.credits === had + done.purse + done.prize && !Season.onRoad(c.season), `a championship paid ${c.credits - had} cr`);

  // The tab: only at a championship, up to a limit, your own credits first, and out of the winnings.
  const d = atCup(0, 100);
  check(Career.tabLimit(d) === 0 && Career.budget(d) === 100, 'the crew runs a tab at home');
  race(d, 3, { end: { engineL: 0.1, engineR: 0.1, cockpit: 0.1 } });
  const limit = Career.tabLimit(d), cost = Garage.fixCost(d);
  check(limit === 375 && Career.budget(d) === 475, `the tab goes to ${limit} cr`);
  const fixed = Career.fixPod(d);
  check(fixed.ok && d.credits === 0 && d.tab === Math.min(cost, 475) - 100 && d.tab <= limit && fixed.text.includes('on the tab'), `repairs of ${cost} cr put ${d.tab} on the tab`);
  same(d, 'a career with a tab');
  const owed = d.tab;
  race(d, 6);
  const end = race(d, 6).done;
  check(end.tab === Math.min(owed, end.purse) && d.tab === owed - end.tab && d.credits === end.purse - end.tab, 'the tab did not come out of the winnings');
  // What the winnings don't cover is paid out of half of every prize after that.
  d.tab = 100; d.credits = 0;
  Career.enterEvent(d);
  const later = Career.settleRace(d, { place: 1, out: false, win: 180, season: true, track: 'desert', end: perfect }, { rand: () => 1, shopSeed: 5 });
  check(later.tab === 90 && d.tab === 10 && d.credits === 90, 'a tab was not paid off from the next prize');
  // The crew and the home track go on it too, so nobody loses them for winnings they haven't had yet.
  const e = atCup(1, 0);
  Career.hireCrew(e, 'mechanics');
  race(e, 1);
  check(e.crew === 'mechanics' && e.tab === 25 && e.credits === 0, 'a crew left in the middle of a championship');

  // Packing: a few parts from the rack, those only, and what comes off comes along.
  const p = atCup(1), spares = Array.from({ length: 4 }, () => Garage.addItem(p, { slot: 'fins', part: 'delta', cond: 0.9 }));
  check(spares.map((it) => Career.packPart(p, it.id).ok).join() === 'true,true,true,false' && Career.packPart(p, spares[0].id).ok && Career.packedItems(p).length === 2, 'the wrong number of parts can be packed');
  const old = p.fitted.fins;
  race(p, 3);
  check(!Career.packPart(p, spares[3].id).ok && !Career.fitPart(p, 'fins', spares[3].id) && Career.fitPart(p, 'fins', spares[1].id) && Career.packedItems(p).some((it) => it.id === old) && Career.fitPart(p, 'fins', old), 'the packed parts are not what can be fitted');
  same(p, 'a career with a packed part');
  // A crash that scraps a part takes the next one from what was packed, never from the rack at home.
  const bare = atCup(0);
  for (const slot of SLOT_KEYS.filter((k) => k !== 'hull')) Garage.addItem(bare, { slot, part: Garage.fittedItem(bare, slot)?.part ?? BASE_PARTS[slot], cond: 1 });
  const crash = race(bare, 6, { out: true, end: { engineL: 0, engineR: 0, cockpit: 0 }, wrecked: 'engineL' });
  check(crash.paid.damage.scrapped.length > 0 && !crash.paid.damage.refitted.length && !Career.canRace(bare), 'a part turned up from home');

  // A spare pod: from the second league up, only one that may enter, and only once the first is destroyed.
  const parkOne = (k) => { k.bays = 2; return Bays.addPod(k, { name: 'Old Reliable', spec: Garage.garageSpec(k) }); };
  const yard = atCup(0), y = atCup(1), id = parkOne(y);
  check(!Career.packPod(yard, parkOne(yard)).ok && Career.packPod(y, id).ok && y.season.pack.spare === id, 'a spare pod goes to the wrong league');
  const fast = Bays.addPod(y, { name: 'Too quick', spec: WORKS_PODS['Works Strada'] });
  check(!Career.packPod(y, fast).ok, 'a spare pod over the limit was let in');
  const first = y.pod.id;
  race(y, 2);
  check(!Career.switchToSpare(y).ok && !Bays.switchPod(y, id).ok, 'pods can be swapped freely at a championship');
  race(y, 6, { out: true, end: { engineL: 0, engineR: 0.3, cockpit: 0.3 }, wrecked: 'engineL' });
  same(y, 'a career with a destroyed pod and a spare');
  const entry = Season.eventEntry(y.season), up = () => Career.cupPod(y, { wrecked: y.season.run.wrecked, entry });
  check(up() === 'loaner' && Career.switchToSpare(y).ok && y.pod.id === id && up() === 'garage' && !Career.switchToSpare(y).ok, 'the spare pod did not take over');
  same(y, 'a career in its spare pod');
  const last = race(y, 1).done;
  check(last.cup && !last.loaner && y.pod.id === first && y.parked.some((k) => k.id === id) && last.prize === cupDef(last.cup).prize[last.place - 1], 'the spare pod cost half the prize, or stayed on the stands');
  const lent = atCup(2, 20000);
  Deals.signDeal(lent, 'garrison', 'buy');
  check(!Career.packPod(lent, parkOne(lent)).ok, 'a spare pod came along on a parts deal');

  // The worst start there is: destroyed in the first race with nothing in the bank, and never better than 4th after it.
  // Racing what the calendar has puts it right, whatever season was drawn: in about 29 races, and in 32 at most (23 and 32
  // before the year had more open races, as the championships' prizes now come later).
  let bill = 0;
  const took = Array.from({ length: 40 }, () => {
    const w = Career.newCareer(3);
    let races = 0;
    w.credits = 0;
    Career.applyDamage(w, { end: { engineL: 0, engineR: 0.3, cockpit: 0.3 }, wrecked: 'engineL' }, () => 1);
    bill = Garage.fixCost(w);
    while (Garage.fixCost(w) > 60 && races < 100) {
      const loaner = !Career.canRace(w);
      race(w, loaner ? 5 : 4, { loaner });
      races++;
      Career.fixPod(w);
    }
    return races;
  }).sort((x, y) => x - y), races = took[20];
  check(races <= 32 && took.at(-1) <= 34, `the worst start took ${races} races to put right, and ${took.at(-1)} in the worst season for it`);
  console.log(`On the road: a tab of ${LEAGUES.map((_, l) => { const k = atCup(l); Career.enterEvent(k); return Career.tabLimit(k); }).join(', ')} cr by league. The worst crash of a new career costs ${bill} cr, and 4th and 5th places in ${races} races of the calendar pay for it`);
  return errors.map((e) => `road: ${e}`);
}

/** Entry rules (shared/entry.js): league limits, championship rules, the locked build, and that rivals keep to them. */
function entryRuleChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const { LEAGUES, YOU } = Season;
  const pod = (parts, cond = {}) => sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...BASE_PARTS, ...parts }, cond });
  const open = { limit: null, rule: null }, limited = (limit) => ({ limit, rule: null });

  // The limit goes by the pod as new, so wear never gets a pod in and a repair never puts it out.
  const quick = pod({ compressor: 'high' }), rating = ratingAsNew(quick), tired = pod({ compressor: 'high' }, Object.fromEntries(SLOT_KEYS.map((s) => [s, 0.5])));
  check(podRating(tired) < rating - 80 && ratingAsNew(tired) === rating, 'wear changed the rating a pod enters on, or did not change how it races');
  check(!entryProblems(tired, limited(rating)).length && entryProblems(tired, limited(rating - 1)).length === 1 && !entryProblems(tired, open).length, 'the rating limit is not kept to');

  // Worn engines cost pace: about 77 points at 70%, which is what they cost on the track.
  const worn = podRating(pod({}, Object.fromEntries(SLOT_KEYS.map((s) => [s, 0.7]))));
  check(worn > 410 && worn < 435, `a stock pod at 70% rates ${worn}`);

  // Every rival gets into every event of their league, and the championships' rules are there to be met.
  let rules = 0;
  LEAGUES.forEach(({ name, limit, cups }, league) => {
    for (const r of RACERS) for (const part of PARTS_OF_FIELD) check(!limit || ratingAsNew(racerPod(r, league, part).spec) <= limit, `${r.name} is over the ${name}'s limit`);
    for (const id of cups) {
      const { rule } = cupDef(id);
      if (!rule) continue;
      rules++;
      for (const r of RACERS) for (const part of PARTS_OF_FIELD) {
        const spec = meetRule(racerPod(r, league, part).spec, rule), problems = entryProblems(spec, { limit, rule });
        check(!problems.length && JSON.stringify(sanitizeSpec(spec)) === JSON.stringify(spec), `${r.name} can't enter the ${id}: ${problems.join(' ')}`);
      }
    }
  });
  check(rules === 4 && entryProblems(pod({ compressor: 'high' }), { limit: null, rule: cupDef('surplus-series').rule }).length === 1
    && !entryProblems(pod({}), { limit: null, rule: cupDef('surplus-series').rule }).length && entryProblems(pod({}), { limit: null, rule: cupDef('dash-trophy').rule }).length === 1, 'a championship rule let the wrong pod in');

  // A new career: a worn, heavy pod that gets into the Yard League, a little quicker than the loaner.
  const c = Career.newCareer(3), mine = Garage.garageSpec(c), yard = c.season.leagues[0].filter((id) => id !== YOU).map((id) => podRating(Season.lineUp(c.season, id).spec)).sort((a, b) => a - b);
  check(podRating(mine) > podRating(Career.LOANER_SPEC) && podRating(mine) > yard[0] && podRating(mine) < yard[5], `the starting pod rates ${podRating(mine)}, the loaner ${podRating(Career.LOANER_SPEC)}, the Yard League ${yard[0]} to ${yard.at(-1)}`);
  c.season.calendar = plainCalendar(0);
  check(!entryProblems(mine, Season.eventEntry(c.season)).length, 'the starting pod is not let into its own league');

  // On the road only what was packed can go on, in an empty slot too. Too good a pod means the loaner.
  const spare = Garage.addItem(c, { slot: 'compressor', part: 'high', cond: 1 });
  const lap = (loaner = false) => { Season.racedIn(c.season, loaner); return score(); };
  const score = () => Career.scoreLeagueRace(c, [YOU, ...c.season.field].map((id) => ({ key: id, name: id, human: id === YOU, dnf: null })), () => 0.99);
  Season.startEvent(skipOpens(c).season);
  lap();
  Season.startEvent(skipOpens(c).season);
  lap();
  check(Season.onRoad(c.season) && !Career.fitPart(c, 'compressor', spare.id), 'a part from home was fitted on the road');
  c.season.pack.parts = [spare.id];
  c.fitted.compressor = null;
  check(Career.fitPart(c, 'compressor', spare.id), 'an empty slot could not be filled during a championship');
  for (let i = 0; i < 2; i++) lap();
  check(!Season.onRoad(c.season) && Career.fitPart(c, 'compressor', 'none') === false && Career.fitPart(c, 'fins', 'none'), 'the rack was still out of reach after the championship');
  check(Career.cupPod(c, { entry: limited(400) }) === 'loaner' && Career.cupPod(c, { entry: open }) === 'garage', 'a pod over the limit was let in');

  // The Dash Trophy, as it was played: a pod with air brakes is kept out and told why, taking them off lets it in, also
  // on the road, after a first race in the loaner.
  const d = Career.newCareer(3), s = d.season;
  s.leagues[1][0] = YOU; s.leagues[0] = s.leagues[0].map((id) => (id === YOU ? 'swapped' : id));
  s.calendar[s.at] = { cup: 'dash-trophy' };
  const entry = Season.eventEntry(s), pick = () => Career.cupPod(d, { entry }), faults = entryFaults(Garage.garageSpec(d), entry);
  check(entry.limit === 535 && pick() === 'loaner' && faults.length === 1 && faults[0].slots[0] === 'airBrakes' && faults[0].part === 'none' && /must come off/.test(faults[0].text), 'the Dash Trophy does not say what is wrong');
  Season.startEvent(s).t.round = 1;
  Season.racedIn(s, true);
  check(Season.onRoad(s) && Career.fitPart(d, 'airBrakes', 'none') && pick() === 'garage', 'a pod with its air brakes off is not let into the Dash Trophy');
  const petals = Garage.addItem(d, { slot: 'airBrakes', part: 'petals', cond: 1 }), delta = Garage.addItem(d, { slot: 'fins', part: 'delta', cond: 1 });
  s.pack.parts = [petals.id, delta.id];
  const fins = d.fitted.fins;
  check(!Career.fitPart(d, 'airBrakes', petals.id) && Career.fitPart(d, 'fins', delta.id) && Career.fitPart(d, 'fins', fins), 'the entry rules do not hold on the road, or a packed part could not be swapped and back');
  // At home a hull that a championship asks for can be traded in. There is nobody to trade with on the road.
  s.calendar[s.at] = { cup: 'iron-cup' };
  d.credits = 5000;
  check(!Career.tradeHull(d, 'new:hull:digger').ok, 'a hull was traded in on the road');
  s.run = null;
  check(Career.tradeHull(d, 'new:hull:digger').ok && !entryProblems(Garage.garageSpec(d), Season.eventEntry(s)).length, 'the hull a championship asks for could not be had');
  const kettle = legendDriver('kettle').spec, heron = legendDriver('heron').spec, tough = { limit: null, rule: cupDef('iron-cup').rule };
  check(!entryFaults(kettle, tough).length && entryFaults(heron, tough).length === 1 && entryFaults(meetRule(pod({}), tough.rule), tough).length === 0 && meetRule(pod({ hull: 'tug' }), tough.rule).parts.hull === 'tug', 'the Iron Cup lets the wrong hulls in');
  // Every rule reads as a tick when it is met and a cross when it isn't.
  check(entryChecks(pod({}), { limit: 535, rule: cupDef('surplus-series').rule }).every((e) => e.ok && e.rule && e.yours) && entryChecks(pod({}), { limit: 400, rule: cupDef('iron-cup').rule }).every((e) => !e.ok && e.text), 'the entry checks do not add up');

  // Prices: racing parts are dear, what a stock pod comes with is not, and a gem costs more than a dud.
  const price = Garage.newPrice, byRating = (roll) => podRating(sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...BASE_PARTS, engines: 'frankenjet' }, rolls: { engines: roll } })),
    rolls = Array.from({ length: 200 }, (_, i) => i * 40 + 1).sort((a, b) => byRating(a) - byRating(b));
  // In every slot but the air brakes, where it is a matter of feel, and the water, which is an extra, there are steps up from a stock pod's part: the first of them
  // cheap, and none more than about three times the price of the one before it.
  for (const slot of SLOT_KEYS.filter((k) => !['hull', 'airBrakes', 'water'].includes(k))) {
    const better = Object.keys(PARTS[slot]).filter((id) => isSold(slot, id) && !PARTS[slot][id].roll
      && podRating(sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...BASE_PARTS, [slot]: id } })) > podRating(PRESETS['Redline Special'])).map((id) => price(slot, id)).sort((a, b) => a - b);
    check(better[0] <= 700 && better.length >= 5, `${slot}: the first step up costs ${better[0]} cr, of ${better.length}`);
    check(better.every((p, i) => !i || p <= better[i - 1] * 3.2), `${slot}: a gap in the prices (${better})`);
  }
  check(price('engines', 'strada') === 5600 && price('airBrakes', 'petals') < 300 && price('engines', 'warden') < price('engines', 'strada') / 3, 'the makers are not priced as planned');
  check(price('engines', 'frankenjet', rolls.at(-1)) > 3 * price('engines', 'frankenjet', rolls[0]) && price('engines', 'frankenjet', rolls[0]) === price('engines', 'frankenjet'), 'a lucky roll is not priced');
  return errors.map((e) => `entry: ${e}`);
}

function buildChecks() {
  const errors = [];
  const ref = PRESETS['Redline Special'];
  // The reference pod with some parts swapped (and trims or Backyard rolls set), made safe like a saved pod.
  const fit = (parts, extra = {}) => sanitizeSpec({ ...clone(ref), ...extra, parts: { ...ref.parts, ...parts } });
  const turnRate = (spec) => holdLevers(1, 0.4, false, 3, spec).angVel;
  const slide = (spec) => {
    // Sideways speed left after a short slide: lower means more grip.
    const pod = new Pod({ id: 0, name: 'test', spec, color: 0, ai: {} });
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    pod.vx = -fy * 30; pod.vy = fx * 30;
    for (let t = 0; t < 0.3; t += FIXED_DT) stepPodPhysics(pod, { left: 0, right: 0, boost: false }, FIXED_DT);
    return Math.abs(pod.vx * -fy + pod.vy * fx);
  };
  const b = podBuild(ref);
  if (Object.values(b).some((v) => Math.abs(v - 1) > 1e-9)) errors.push(`Redline Special is not neutral (${JSON.stringify(b)})`);
  const allOne = Object.values(PRESETS).every((s) => Object.values(podBuild(s, 0)).every((v) => v === 1));
  if (!allOne) errors.push('build effect 0 still changes handling');
  // Every part names a known maker and stat, and every slot has a stock (neutral) part on the reference pod.
  for (const [slot, table] of Object.entries(PARTS)) {
    const sold = Object.values(table).filter((part) => !part.special && !part.made).length;
    // A water kit is an extra: there is no need for a shelf full of them.
    if (slot !== 'water' && (sold < 8 || sold > 14)) errors.push(`${slot} has ${sold} parts, not 8 to 14`);
    for (const [id, part] of Object.entries(table)) {
      if (!MAKERS[part.maker]) errors.push(`${slot} ${id}: unknown maker ${part.maker}`);
      for (const key of [...Object.keys(part.stats), ...Object.keys(part.roll ?? {})]) if (!STAT_WORDS[key]) errors.push(`${slot} ${id}: unknown stat ${key}`);
    }
  }
  // Hulls: one on a short, light rig turns faster than the stock one, one on long struts slower; the rigging trim moves it a little.
  const base = turnRate(ref);
  const short = turnRate(fit({ hull: 'bubble' })), long = turnRate(fit({ hull: 'faithful' }));
  if (!(short > base && base > long)) errors.push(`the hull doesn't change turning (${short.toFixed(3)} / ${base.toFixed(3)} / ${long.toFixed(3)})`);
  const trimmedLong = turnRate(fit({}, { trim: { fins: 0, rigging: 0.1 } }));
  if (!(trimmedLong < base && trimmedLong > long)) errors.push(`rigging trim isn't a small step (${trimmedLong.toFixed(3)})`);
  if (fit({}, { trim: { fins: 0, rigging: 0.1 } }).cockpit.distance <= ref.cockpit.distance) errors.push('longer rigging trim does not move the cockpit back');
  // Fins: more grip, less top speed.
  const finless = fit({ fins: 'none' }), finned = fit({ fins: 'quad' });
  if (!(slide(finned) < slide(ref) && slide(ref) < slide(finless))) errors.push('more fins do not grip harder');
  const top = (spec) => holdLevers(1, 1, false, 20, spec).speed;
  if (!(top(finless) > top(ref) && top(ref) > top(finned))) errors.push('more fins do not cost top speed');
  // Engines: the sprint engine is faster but hot, with a low red line and fast wear; the Deepcut one cool and slow.
  const sprint = fit({ engines: 'strada' }), hauler = fit({ engines: 'haulmaster' });
  if (!(top(sprint) > top(ref) && top(ref) > top(hauler))) errors.push('sprint engines are not faster than stock, or the Haulmaster not slower');
  const sprintStats = podStats(sprint), haulStats = podStats(hauler);
  if (!(sprintStats.redLineHeat < 0.85 && sprintStats.durability < 1 && sprintStats.cooling < 1)) errors.push('the sprint engine should run hot with a low red line');
  if (!(haulStats.cooling > 1 && haulStats.response < 1)) errors.push('the Haulmaster should run cool and spool slowly');
  // A sprint engine with its vents jammed shut cooks itself; the stock engine wears far less in the same time.
  const cook = (spec) => withVentsJammed(0, (jam) => {
    const pod = jam(new Pod({ id: 0, name: 'test', spec, color: 0, ai: {} }));
    pod.state = 'racing';
    for (let t = 0; t < 40; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: false }, FIXED_DT);
    return 1 - Math.min(pod.components.engineL.integrity, pod.components.engineR.integrity);
  });
  const cookedSprint = cook(sprint), cookedStock = cook(ref), cookedGarrison = cook(fit({ engines: 'warden' }));
  if (!(cookedSprint > cookedStock * 1.5 && cookedStock > cookedGarrison)) errors.push(`engine wear past the red line doesn't follow the parts (sprint ${cookedSprint.toFixed(3)}, stock ${cookedStock.toFixed(3)}, Garrison ${cookedGarrison.toFixed(3)})`);
  // Thick air: hardly there on modest engines, and it wastes good ones. So the hulls are close on modest parts,
  // and on the best ones the blunt are left behind step by step: that is what makes a machine go out of date.
  const modest = { engines: 'pitpony', compressor: 'low', nozzle: 'plain' }, strong = { engines: 'straight8', compressor: 'high', intakes: 'ram', nozzle: 'vortex', fins: 'none' };
  const steps = [['faithful', 'digger'], ['tug', 'turret'], ['chopper', 'bubble', 'tractor'], ['redline', 'tourer'], ['teardrop'], ['stiletto', 'swallow']];
  const ratesOn = (parts) => steps.map((hulls) => hulls.map((hull) => podRating(fit({ ...parts, hull }))));
  const spread = (parts) => { const all = ratesOn(parts).slice(0, 5).flat(); return Math.max(...all) - Math.min(...all); };
  if (!ratesOn(strong).every((step, i, all) => !i || Math.min(...step) > Math.max(...all[i - 1]) + 5)) errors.push(`on the best parts the hulls aren't a step apart by shape (${ratesOn(strong).map((step) => step.join(' ')).join(' / ')})`);
  if (!(spread(strong) > 2 * spread(modest))) errors.push(`the hulls are ${spread(modest)} points apart on modest parts and ${spread(strong)} on the best`);
  // It never switches on: flat out on the afterburner, a little more speed costs a little more push, not several times as much
  // as it does on dry thrust. (A drag that starts at one speed had it at up to 6 times, and felt like code saying no.)
  for (const hull of ['faithful', 'redline', 'stiletto']) {
    const build = podBuild(fit({ ...strong, hull })), T = TUNING_DEFAULTS;
    const push = (v) => v * (T.linearDrag + T.quadDrag * v + thickAirDrag(build, v, T)), steep = (v) => push(v + 0.5) - push(v - 0.5);
    const dry = topSpeed(build), lit = topSpeed({ ...build, thrust: build.thrust * T.afterburnerThrust });
    if (!(steep(lit) < 2 * steep(dry))) errors.push(`the ${hull} hits a wall on the afterburner: drag climbs ${(steep(lit) / steep(dry)).toFixed(1)} times as steeply as on dry thrust`);
  }
  // Intakes, nozzles, hulls and fuel tanks each trade one thing for another.
  const statOf = (parts) => podStats(fit(parts));
  const cone = statOf({ intakes: 'cone' }), screen = statOf({ intakes: 'screen' }), scoop = statOf({ intakes: 'scoop' });
  if (!(cone.response < 1 && cone.speed > 1)) errors.push('a shock cone should push harder but spool slower');
  if (!(screen.armour > 1 && screen.speed < 1 && screen.cooling < 1)) errors.push('a debris screen should shield the engines but cost push and cooling');
  if (!(scoop.cooling > 1 && scoop.speed < 1)) errors.push('a scoop should cool better but drag more');
  const plain = statOf({ nozzle: 'plain' });
  if (!(plain.reheat < 1 && plain.range > 1 && plain.cooling > 1)) errors.push('a plain nozzle should trade afterburner push for fuel and heat');
  const heavy = statOf({ hull: 'digger' }), light = statOf({ hull: 'teardrop' });
  if (!(heavy.toughness > 1 && heavy.armour > 1 && heavy.accel < 1)) errors.push('a digger cab should be tougher but slower');
  if (!(light.toughness < 1 && light.accel > 1)) errors.push('a teardrop should be quicker but weaker');
  const longTank = statOf({ tank: 'long' }), smallTank = statOf({ tank: 'small' });
  if (!(longTank.range > 1 && longTank.accel < 1 && smallTank.range < 1 && smallTank.accel > 1)) errors.push('tank size should trade afterburner fuel for weight');
  const fuelled = (spec) => new Pod({ id: 0, name: 'test', spec, color: 0, ai: {} }).fuel;
  if (!(fuelled(fit({ tank: 'long' })) > fuelled(ref))) errors.push('a long-range tank does not start with more fuel');
  // Air brakes: none means no braking drag at all; slabs brake harder than petals.
  if (podBuild(fit({ airBrakes: 'none' })).airBrake !== 0) errors.push('no air brakes still brake');
  if (!(podBuild(fit({ airBrakes: 'slab' })).airBrake > 1)) errors.push('slab brakes are not stronger than petals');
  // A screen takes less engine damage from the same hit; a tough hull survives a harder crash.
  const hitOnEngine = (spec) => {
    const pod = new Pod({ id: 0, name: 'test', spec, color: 0, ai: {} });
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    hitPod(pod, pod.x + fx * 2 - fy * 2, pod.y + fy * 2 + fx * 2, 40, 'test', true);
    return 1 - Math.min(pod.components.engineL.integrity, pod.components.engineR.integrity);
  };
  if (!(hitOnEngine(fit({ intakes: 'screen' })) < hitOnEngine(ref))) errors.push('a debris screen does not cut engine damage');
  const wreckAt = (spec) => wreckSpeed(new Pod({ id: 0, name: 'test', spec, color: 0, ai: {} }));
  if (!(wreckAt(fit({ hull: 'digger' })) > wreckAt(ref))) errors.push('a digger cab does not raise the wreck speed');
  // Backyard parts: the same seed always rolls the same stats, inside the part's range; different seeds differ.
  const junk = PARTS.engines.frankenjet;
  const rollA = rolledStats(junk, 1234), rollB = rolledStats(junk, 1234), rollC = rolledStats(junk, 98765);
  if (JSON.stringify(rollA) !== JSON.stringify(rollB)) errors.push('a Backyard roll is not repeatable');
  if (JSON.stringify(rollA) === JSON.stringify(rollC)) errors.push('different Backyard seeds roll the same stats');
  for (const [key, [lo, hi]] of Object.entries(junk.roll)) if (!(rollA[key] >= lo - 1e-9 && rollA[key] <= hi + 1e-9)) errors.push(`Backyard roll ${key} out of range`);
  const rolled = fit({ engines: 'frankenjet' }, { rolls: { engines: 1234 } });
  if (rolled.rolls.engines !== 1234 || JSON.stringify(podBuild(rolled)) === JSON.stringify(podBuild(fit({ engines: 'frankenjet' }, { rolls: { engines: 98765 } })))) errors.push('a pod does not keep its Backyard roll');
  // A spec saved before the catalogue (shape fields, no parts) gets the nearest parts.
  const old = { engine: { length: 6.2, bodyRadius: 0.56, intakeRadius: 0.7, bulge: 0.1, intake: 'shock cone', nozzle: 'plain', nozzleLength: 0.8, spacing: 1.9 },
    fins: { layout: 'none', shape: 'swept', size: 1 }, cockpit: { shape: 'needle', length: 4, width: 0.85, distance: 7, armour: 'heavy', tank: 'small' },
    links: { tether: 'cables', coupling: 'cable' }, flaps: { system: 'normally closed', target: 0.6 }, livery: ref.livery };
  const mapped = sanitizeSpec(old).parts;
  const want = { engines: 'strada', intakes: 'cone', nozzle: 'plain', fins: 'none', hull: 'teardrop', tank: 'small', flaps: 'shutters' };
  for (const [slot, id] of Object.entries(want)) if (mapped[slot] !== id) errors.push(`an old spec maps ${slot} to ${mapped[slot]}, not ${id}`);
  // No preset beats every other on every stat.
  const keys = ['speed', 'accel', 'turning', 'stability', 'grip', 'toughness', 'armour', 'response', 'cooling', 'reheat', 'range', 'redLine', 'durability'];
  const stats = Object.entries(PRESETS).map(([name, s]) => [name, podStats(s)]);
  for (const [name, st] of stats) {
    const dominates = stats.some(([other, o]) => other !== name && keys.every((k) => o[k] >= st[k] - 1e-9) && keys.some((k) => o[k] > st[k] + 1e-9));
    if (dominates) console.log(`  note: ${name} is beaten on every stat by another preset`);
  }
  const best = stats.filter(([name, st]) => stats.every(([other, o]) => other === name || keys.every((k) => st[k] >= o[k])));
  if (best.length) errors.push(`${best[0][0]} is best at everything`);
  console.log(`\n=== Pod build ===\n  turn rate: glass bubble ${short.toFixed(3)}, stock ${base.toFixed(3)}, +10% rigging ${trimmedLong.toFixed(3)}, Old Faithful ${long.toFixed(3)}`);
  console.log(`  top speed: no fins ${top(finless).toFixed(1)}, stock ${top(ref).toFixed(1)}, square quad ${top(finned).toFixed(1)}, Strada ${top(sprint).toFixed(1)}, Haulmaster ${top(hauler).toFixed(1)}`);
  console.log(`  engine wear, 40 s flat out with the vents shut: Strada ${cookedSprint.toFixed(3)}, stock ${cookedStock.toFixed(3)}, Warden ${cookedGarrison.toFixed(3)}`);
  for (const [name, st] of stats) console.log(`  ${name.padEnd(16)} ${keys.map((k) => `${k} ${st[k].toFixed(2)}`).join(' ')}`);
  return errors.map((e) => `pod build: ${e}`);
}

/** Parts that change how a pod drives rather than how much it has of something: each does what its blurb says, and only that. */
function partEffectChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const fit = (parts, rolls = {}) => sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...BASE_PARTS, ...parts }, rolls });
  const make = (parts, rolls) => { const pod = new Pod({ id: 0, name: 'test', spec: fit(parts, rolls), color: 0, ai: {} }); pod.state = 'racing'; return pod; };
  const drive = (pod, seconds, controls = {}) => { for (let t = 0; t < seconds; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: false, ...controls }, FIXED_DT); return pod; };
  const atSpeed = (parts, speed, rolls) => { const pod = make(parts, rolls); pod.vx = Math.cos(pod.heading) * speed; pod.vy = Math.sin(pod.heading) * speed; pod.components.engineL.spool = pod.components.engineR.spool = 1; return pod; };
  // Ram: a Pit Pony is ahead at first, a Mistral on top; at a standstill neither goes backwards.
  const early = (engines) => drive(make({ engines }), 2.5).speed, late = (engines) => drive(make({ engines }), 25).speed;
  check(early('pitpony') > early('kestrel') && early('kestrel') > early('mistral'), 'the Pit Pony is not the quickest away, or the Mistral not the slowest');
  check(late('mistral') > late('kestrel') && late('kestrel') > late('pitpony'), 'the Mistral is not the fastest flat out, or the Pit Pony not the slowest');
  // Damage and flameouts.
  const hurt = (engines) => { const pod = make({ engines }); pod.components.engineL.integrity = 0.3; return drive(pod, 15).speed / late(engines); };
  check(hurt('veteran') > hurt('kestrel') + 0.02, 'a damaged Veteran slows as much as a damaged stock engine');
  const out = (compressor) => {
    const pod = make({ compressor });
    Object.assign(pod.components.engineL, { heat: 1, flapPos: 0, spool: 1 });
    drive(pod, FIXED_DT);
    let t = 0;
    for (; pod.components.engineL.flameout > 0 && t < 5; t += FIXED_DT) drive(pod, FIXED_DT);
    return { t, heat: pod.components.engineL.heat };
  };
  const shell = out('cartridge'), stock = out('stock');
  check(stock.t > 1 && shell.t < stock.t * 0.4 && Math.abs(shell.heat - stock.heat) < 0.05, `a cartridge starter relights in ${shell.t.toFixed(2)} s at ${shell.heat.toFixed(2)} heat, stock ${stock.t.toFixed(2)} s at ${stock.heat.toFixed(2)}`);
  // Reheat and brakes.
  const lit = (nozzle) => drive(atSpeed({ nozzle }, 60), 0.1, { boost: true }).components.engineL.afterburner;
  check(lit('snap') > 0.95 && lit('standard') < 0.6, 'snap-light reheat does not light at once');
  const braked = (nozzle) => drive(atSpeed({ nozzle }, 80), 1, { left: -1, right: -1 }).speed;
  check(braked('buckets') < braked('standard') - 2, 'heavy reversers do not brake harder');
  // Turning, the air and bumps.
  const turned = (fins) => { const pod = atSpeed({ fins }, 80); for (let t = 0; t < 2; t += FIXED_DT) { pod.angVel = 1.4; drive(pod, FIXED_DT); } return pod.speed; };
  check(turned('blades') > turned('swept') + 0.5, 'canted blades do not carry speed through a turn');
  const flying = (fins) => { const pod = atSpeed({ fins }, 60); pod.z = 50; pod.heading += 0.4; drive(pod, 1); return Math.abs(wrapAngle(Math.atan2(pod.vy, pod.vx) - pod.heading)); };
  check(flying('planes') < flying('swept') * 0.8, 'jump planes do not grip in the air');
  const bump = (parts) => {
    const a = make(parts), b = make({});
    b.id = 1; a.x = 0; a.y = 0; b.x = 0; b.y = 2.5; a.heading = b.heading = 0; a.vx = b.vx = 50; a.vy = 8; b.vy = -8;
    collidePods(a, b);
    for (let t = 0; t < 2; t += FIXED_DT) { stepGive(a, FIXED_DT); stepGive(b, FIXED_DT); }      // the engine that was hit has pulled the pod along
    return { mine: Math.abs(a.vy - 8), theirs: Math.abs(b.vy + 8) };
  };
  const bars = bump({ hull: 'turret' }), even = bump({});
  check(even.theirs > 0 && Math.abs(even.mine - even.theirs) < 1e-2 && bars.theirs > bars.mine * 1.5, 'a gun turret does not shove the other pod harder');
  // The wash: a dirty flare leaves more of it, a snorkel swallows less heat from it, a grand tourer gets a bigger tow.
  const follow = (lead, mine, rolls) => {
    const a = atSpeed(lead, 80, rolls), b = atSpeed(mine, 80);
    b.id = 1; a.x = a.y = b.y = 0; b.x = -14; a.heading = b.heading = 0;
    for (const e of [a.components.engineL, a.components.engineR]) e.power = 1;
    updateAero([a, b], FIXED_DT, false);
    return { wash: b.components.engineL.wash, heat: washHeat(b, b.components.engineL), drag: draftDrag(b) };
  };
  const clean = follow({}, {});
  check(clean.wash > 0 && follow({ nozzle: 'flare' }, {}, { nozzle: 5 }).wash > clean.wash * 1.2, 'a dirty flare leaves no more wash than stock');
  check(follow({}, { intakes: 'snorkel' }).heat < clean.heat * 0.6, 'a snorkel swallows as much hot wash as stock');
  check(follow({}, { hull: 'tourer' }).drag < clean.drag - 0.02, 'a grand tourer gets no more of a tow');
  // Drop tanks: more fuel, drag until half of it is gone, then away, once.
  const tanks = make({ tank: 'drop' }), full = tanks.fuel;
  drainEvents();
  check(full > make({}).fuel * 1.25 && tanksOn(tanks), 'drop tanks do not hold more, or are not on at the start');
  tanks.fuel = fuelCapacity(tanks) * 0.5 + 0.05;
  drive(tanks, 3);
  check(!tanksOn(tanks) && drainEvents().filter((e) => e.type === 'tanksAway').length === 1, 'drop tanks do not fall away once at half fuel');
  // The smoothest pod there is would still leave some of the rough.
  check(roughFelt(podBuild(fit({ hull: 'tug', compressor: 'bleed' }))) >= 0.3, 'rough ground can be bought off entirely');
  // Ratings: the engines a stock pod could swap for are worth about what they do on the track.
  check(podRating(fit({ engines: 'mistral' })) > STOCK_RATING + 10 && podRating(fit({ engines: 'pitpony' })) < STOCK_RATING, 'ram is not in the pod rating');
  return errors.map((e) => `part effects: ${e}`);
}

/** Water injection (shared/water.js): only with the afterburner lit, more push and less heat, once, and never a turn. */
/** A broken window keeps only the glass the frame holds: nothing afloat, and no shard fatter than its root. */
function looseGlassChecks() {
  const errors = [], w = 60, h = 40;
  /** The glass left of a shape, given by its width at each row down from the frame: row 0 is against it. */
  const left = (widths, from = 0) => {
    const glass = new Uint8Array(w * h);
    widths.forEach((wide, k) => { for (let x = 0; x < wide; x++) glass[(from + k) * w + Math.round(30 - wide / 2) + x] = 1; });
    dropLoose(glass, w, h);
    return widths.map((_, k) => glass.subarray((from + k) * w, (from + k + 1) * w).reduce((a, b) => a + b, 0));
  };
  const rows = (n, wide) => Array.from({ length: n }, (_, k) => wide(k)), sum = (list) => list.reduce((a, b) => a + b, 0);
  const sharp = rows(24, (k) => 24 - k), square = rows(20, () => 14), fat = rows(24, (k) => (k < 8 ? 5 : 20));
  if (sum(left(sharp)) !== sum(sharp)) errors.push('a sharp shard should stand');
  if (sum(left(square)) !== sum(square)) errors.push('a square one should stand');
  if (sum(left(square, 10)) !== 0) errors.push('floating glass should fall');
  if (left(fat).slice(8).some((n) => n > 0)) errors.push('a shard with a thin root should snap off there');
  return errors;
}

function waterChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const fit = (water) => sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...BASE_PARTS, water } });
  /** Flat out on the spot from 60; reheat and water: true, false or a function of the time. */
  const run = (kit, seconds, { boost = true, water = true, steer = 0 } = {}) => {
    const pod = new Pod({ id: 0, name: 'test', spec: fit(kit), color: 0, ai: {} });
    pod.vx = Math.cos(pod.heading) * 60; pod.vy = Math.sin(pod.heading) * 60;
    for (const e of [pod.components.engineL, pod.components.engineR]) { e.spool = 1; e.heat = 0.2; }
    const at = (v, t) => (typeof v === 'function' ? v(t) : v);
    let distance = 0;
    drainEvents();
    for (let t = 0; t < seconds; t += FIXED_DT) {
      stepPodPhysics(pod, { left: 1, right: 1 - steer, boost: at(boost, t), water: at(water, t) }, FIXED_DT);
      distance += pod.speed * FIXED_DT;
      pod.x = pod.y = 0;
    }
    return { pod, distance, speed: pod.speed, heat: pod.components.engineL.heat, empties: drainEvents().filter((e) => e.type === 'waterOut').length };
  };
  for (const id of ['wet', 'methanol']) {
    const dry = run(id, 2, { water: false }), wet = run(id, 2), full = dry.pod.water;
    check(full > 1 && dry.pod.waterFlow === 0, `${id}: the water flows without being asked`);
    check(wet.speed > dry.speed + 5 && wet.heat < dry.heat - 0.05, `${id}: no more push, or no cooler, on water (${wet.speed.toFixed(1)} at ${wet.heat.toFixed(2)}, ${dry.speed.toFixed(1)} at ${dry.heat.toFixed(2)})`);
    check(Math.abs(wet.pod.angVel) < 1e-9, `${id}: the water turns the pod`);
    check(run(id, 2, { boost: false }).pod.water === full, `${id}: water is spent with the afterburner out`);
    // Once: it runs dry, says so once, stops flowing, and a respawn does not refill it.
    const spent = run(id, full + 3, { boost: (t) => t % 2 < 1.99 });
    spent.pod.water = Math.min(spent.pod.water, FIXED_DT / 2);
    spent.pod.respawn(false);
    check(spent.pod.water < 0.1 && spent.pod.waterFlow === 0, `${id}: water comes back`);
    const empty = run(id, 1.5 + full * 3, { boost: true });
    check(empty.pod.water > 0 || empty.empties === 1, `${id}: running dry was said ${empty.empties} times`);
    // When to spend it: early covers more ground, late is faster at the end.
    const reheat = (t) => t < 1.5 || t > 6.5;
    const early = run(id, 8, { boost: reheat, water: (t) => t < 1.5 }), late = run(id, 8, { boost: reheat, water: (t) => t > 6.5 });
    check(early.distance > late.distance && late.speed > early.speed + 3, `${id}: no choice between a launch (${early.distance.toFixed(0)}, ${early.speed.toFixed(1)}) and a trap speed (${late.distance.toFixed(0)}, ${late.speed.toFixed(1)})`);
    console.log(`  ${id}: 2 s of reheat from 60 ends at ${wet.speed.toFixed(1)} on water, ${dry.speed.toFixed(1)} dry; rated ${podRating(fit(id))}`);
    // The kit is weight until it is spent, and counts towards the rating.
    check(podMass(dry.pod) > podMass(wet.pod) + 0.01, `${id}: the water weighs nothing`);
    check(podRating(fit(id)) > STOCK_RATING + 4, `${id}: not in the pod rating`);
  }
  const none = run('none', 2);
  check(none.pod.water === 0 && none.pod.waterFlow === 0 && none.speed === run('none', 2, { water: false }).speed, 'a pod without a kit gains from the water key');
  // The slot: a kit goes with any compressor. One saved in the compressor's place, as before v0.128, moves over.
  const both = sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...BASE_PARTS, compressor: 'high', water: 'methanol' } }).parts;
  check(both.compressor === 'high' && both.water === 'methanol', 'a water kit takes the place of the compressor');
  const { water: _, ...before } = BASE_PARTS, moved = sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...before, compressor: 'wet' } }).parts;
  check(moved.compressor === 'stock' && moved.water === 'wet', 'a saved build lost its water kit');
  check(sanitizeSpec({ ...PRESETS['Redline Special'], parts: before }).parts.water === 'none', 'a saved build without water has some');
  // Over the network: the key, and what is left.
  check(sanitizeInput({ water: true }).water === true && sanitizeInput({ water: 1 }).water === false, 'the water key does not reach the host');
  const { pod } = run('wet', 1), copy = new Pod({ id: 0, name: 'copy', spec: fit('wet'), color: 0, ai: {} });
  unpackPod(copy, packPod(pod));
  check(Math.abs(copy.water - pod.water) < 0.001 && copy.waterFlow === pod.waterFlow && pod.waterFlow === 1, 'the water does not reach the other players');
  return errors.map((e) => `water injection: ${e}`);
}

/** Engines built from two (shared/engineBuild.js, the bench in garage.js): what the pieces add up to, airflow, settings, wrecks and rules. */
function engineChecks() {
  ENGINE_BENCH.open = true;
  const errors = [], check = (ok, what) => { if (!ok) errors.push(what); };
  const stock = PRESETS['Redline Special'], none = { burner: 0, turbine: 0, compressor: 0 };
  const built = (burner, turbine, { set = {}, compressor = 'stock', cond = {} } = {}) => sanitizeSpec({ ...clone(stock), cond,
    parts: { ...BASE_PARTS, engines: burner, compressor }, build: { burner: { part: burner }, turbine: { part: turbine }, set: { ...none, ...set } } });
  const shop = (engines, extra = {}) => sanitizeSpec({ ...clone(stock), parts: { ...BASE_PARTS, engines }, ...extra });
  const same = (a, b) => Object.keys(a).every((k) => Math.abs(a[k] - b[k]) < 1e-9);
  // Both pieces of one engine are that engine, new or worn, with any compressor.
  for (const id of Object.keys(PARTS.engines)) {
    check(same(podBuild(built(id, id)), podBuild(shop(id))), `the two halves of a ${id} are not a ${id}`);
    check(same(podBuild(built(id, id, { cond: { engines: 0.5, burner: 0.5, turbine: 0.5 } })), podBuild(shop(id, { cond: { engines: 0.5 } }))), `a worn ${id} changes when it comes apart`);
  }
  check(!engineAir(built('strada', 'strada', { compressor: 'low' })) && !engineAir(shop('strada')), 'an engine as sold is fussy about its compressor');
  // Airflow: a big burner starves on a small compressor, a small one surges on a big one, and close is close enough.
  const starved = built('strada', 'warden', { compressor: 'low' }), fed = built('strada', 'warden', { compressor: 'high' }), surging = built('pitpony', 'warden', { compressor: 'high' });
  check(engineAir(starved).state === 'starved' && engineAir(fed).state === 'balanced' && engineAir(surging).state === 'surging', 'airflow is judged wrongly');
  const flat = (b, c) => podBuild({ ...b, build: undefined, parts: { ...b.parts, compressor: c } });
  check(podBuild(starved).thrust < flat(starved, 'low').thrust - 0.05 && podBuild(starved).heat > flat(starved, 'low').heat + 0.1, 'a starved burner does not lose push and run hot');
  check(podBuild(surging).stall > flat(surging, 'high').stall + 0.3 && podBuild(surging).damping < 1, 'a compressor that is too big does not surge');
  // Settings: worth a point or so each, and enough to talk a near miss into balance.
  const near = built('warden', 'circuito'), nudged = built('warden', 'circuito', { set: { compressor: 2 } });
  check(engineAir(near).state === 'starved' && engineAir(nudged).state === 'balanced' && podRating(nudged) > podRating(near), 'settings do not bring a near miss into balance');
  const step = podRating(built('kestrel', 'circuito', { set: { burner: 2 } })) - podRating(built('kestrel', 'circuito'));
  check(step >= 1 && step <= 4, `two steps on the burner are worth ${step} points`);
  check(sanitizeSpec({ ...near, build: { ...near.build, set: { burner: 99, turbine: 1.5 } } }).build.set.burner === 3, 'settings are not kept within reach');
  // The build goes when another engine is fitted, or with nonsense in it, and the look follows the pieces.
  check(!sanitizeSpec({ ...near, parts: { ...near.parts, engines: 'strada' } }).build && !sanitizeSpec({ ...near, build: { burner: { part: 'x' } } }).build, 'a build outlives its engine');
  check(near.engine.bodyRadius === PARTS.engines.warden.look.bodyRadius && near.engine.length === PARTS.engines.circuito.look.length, 'a built engine does not look like its pieces');
  // Rules look inside: a barred maker's turbine is still barred.
  check(entryFaults(near, { limit: null, rule: { text: 'No Vellani.', bar: 'vellani' } })[0]?.text.includes('Circuito'), 'a barred turbine gets past the rules');
  check(ratingAsNew(built('warden', 'circuito', { cond: { engines: 0.5, burner: 0.2, turbine: 0.8 } })) === podRating(near), 'wear in the pieces counts against a limit');

  // The junk yard's wrecks: one good piece each, cheap, never worth buying just to sell in halves.
  for (let seed = 1; seed <= 60; seed++) {
    const wrecks = Garage.stockShop(seed).filter((l) => l.build);
    check(wrecks.length === Garage.SHOP_WRECKS && wrecks.every((l) => l.build[l.wreck].cond >= 0.7 && Math.min(l.build.burner.cond, l.build.turbine.cond) < 0.25), `the wrecks of yard ${seed} are wrong`);
    for (const w of wrecks) check(w.price > ['burner', 'turbine'].reduce((sum, kind) => sum + Garage.sellPrice({ kind, ...w.build[kind] }), 0) && w.price < Garage.priceAt('engines', w.part, w.build[w.wreck].cond, true, w.roll), `a wreck is priced at ${w.price}`);
  }
  const g = Career.newCareer(42), wreck = g.shop.stock.find((l) => l.build);
  g.credits = 20000;
  const w = Shops.orderParts(g, [wreck.id]).items[0], own = Garage.fittedItem(g, 'engines'), before = own.part;
  check(w?.build && Garage.itemPrice(w) > 0, 'a wreck did not arrive in two pieces');
  // Its good piece goes into the engine on the pod, which stays on the pod. The leftovers go on the shelf.
  const good = wreck.wreck, plan = { into: own.id, burner: own.id, turbine: own.id, [good]: w.id, set: { ...none, burner: -1 }, name: '  <b>Old "Smokey"  ' };
  const wanted = Garage.draftEngine(g, plan), rating = podRating(Garage.specWith(g, 'engines', wanted));
  check(Garage.buildEngine(g, plan).ok && g.fitted.engines === own.id && own.build[good].part === wreck.part && own.name === 'bOld Smokey', `the bench did not build the plan (${own.name})`);
  check(podRating(Garage.garageSpec(g)) === rating && !g.items.includes(w) && g.pieces.length === 2, 'the engine is not what the bench said, or the leftovers are gone');
  check(g.pieces.some((p) => p.kind === good && p.part === before) && g.pieces.some((p) => p.kind !== good && p.part === wreck.part), 'the wrong pieces are on the shelf');
  check(JSON.stringify(Career.sanitizeCareer(JSON.parse(JSON.stringify(g)))) === JSON.stringify(g), 'a career with a built engine does not load the same');
  // The leftovers make an engine as well, and repairs, wear and sales all know the pieces.
  const [burner, turbine] = ['burner', 'turbine'].map((kind) => g.pieces.find((p) => p.kind === kind));
  const spare = Garage.buildEngine(g, { into: null, burner: burner.id, turbine: turbine.id, set: none }).item;
  check(spare && g.pieces.length === 0 && Garage.spareItems(g, 'engines').includes(spare), 'two loose pieces do not make an engine');
  check(Garage.repairItem(g, spare.id).ok && spare.cond === 1 && spare.build.burner.cond === 1 && Garage.repairCost(spare) === 0, 'a built engine is not repaired whole');
  Garage.repairItem(g, own.id);
  Career.applyDamage(g, { end: { engineL: 0.7, engineR: 0.7, cockpit: 1 } }, () => 0.5);
  check(own.build.turbine.cond < own.build.burner.cond && Math.abs(own.cond - (own.build.turbine.cond + own.build.burner.cond) / 2) < 0.002, 'the pieces do not wear on their own');
  Garage.setCond(own, 0.5);
  const engines = g.items.length, value = Garage.sellPrice(spare);
  check(Garage.sellItem(g, spare.id).ok && value > 0 && g.items.length === engines - 1, 'a built engine does not sell');
  check(!Garage.buildEngine(g, { into: own.id, burner: 'q999', turbine: own.id, set: none }).ok && !Garage.draftEngine(g, { into: null, burner: own.id, turbine: own.id, set: none }), 'the bench used a piece that is not there, or on the pod');
  // Putting an engine back as it was sold leaves a plain engine.
  const h = Garage.newGarage(3), e = Garage.fittedItem(h, 'engines');
  Garage.buildEngine(h, { into: e.id, burner: e.id, turbine: e.id, set: { ...none, turbine: 2 } });
  check(!!e.build, 'a setting did not take');
  Garage.buildEngine(h, { into: e.id, burner: e.id, turbine: e.id, set: none });
  check(!e.build && h.pieces.length === 0 && JSON.stringify(Garage.garageSpec(h)) === JSON.stringify(Garage.garageSpec(Garage.newGarage(3))), 'an engine put back as sold is not the one that was sold');
  // A save from before the wrecks gets them once; after that a bought one stays gone.
  const old = JSON.parse(JSON.stringify(Garage.newGarage(42)));
  old.shop.stock = old.shop.stock.filter((l) => !l.build); delete old.shop.wrecks; delete old.pieces;
  const upgraded = Garage.sanitizeGarage(old);
  check(upgraded.shop.stock.length === Garage.SHOP_SIZE + Garage.SHOP_WRECKS && upgraded.pieces.length === 0, 'an old save does not get the wrecks');
  upgraded.shop.stock = upgraded.shop.stock.filter((l) => !l.build);
  check(Garage.sanitizeGarage(upgraded).shop.stock.length === Garage.SHOP_SIZE, 'a wreck that was bought came back');
  // Shut again, the yard has no wrecks, also in a career that had some, and new ones come once it opens. What was built stays.
  const kept = JSON.parse(JSON.stringify(g));
  kept.shop = Garage.newGarage(42).shop;
  const mine = kept.items.filter((it) => it.build).length;
  ENGINE_BENCH.open = false;
  const shut = Garage.sanitizeGarage(kept), spec = JSON.stringify(Garage.garageSpec(shut));
  check(kept.shop.stock.length === Garage.SHOP_SIZE + Garage.SHOP_WRECKS && shut.shop.stock.length === Garage.SHOP_SIZE && !shut.shop.stock.some((l) => l.build), 'the yard still has wrecks with the bench shut');
  check(mine > 0 && shut.items.filter((it) => it.build).length === mine && shut.pieces.length === kept.pieces.length && spec === JSON.stringify(Garage.garageSpec(g)), 'a built engine changed with the bench shut');
  ENGINE_BENCH.open = true;
  check(Garage.sanitizeGarage(JSON.parse(JSON.stringify(shut))).shop.stock.length === Garage.SHOP_SIZE + Garage.SHOP_WRECKS, 'the wrecks do not come back with the bench');
  ENGINE_BENCH.open = false;
  return errors.map((error) => `engine building: ${error}`);
}
const YARD_ADS = Garage.SHOP_SIZE;

/** Parts on a new career's frame: something in every slot but the water's. */
const FITTED_AT_FIRST = SLOT_KEYS.length - 1;

/** Credits, owned parts and the junk shop (shared/garage.js), and worn parts (parts.js WEAR). */
function garageChecks() {
  const errors = [];
  const g = Garage.newGarage(42);
  // A new garage is a worn, heavy pod: tougher and slower than the Redline Special.
  if (g.credits !== Garage.STARTING_CREDITS || g.items.length !== FITTED_AT_FIRST || g.fitted.water !== 'none') errors.push('a new garage is not the starting credits and the stock parts');
  const starter = podStats(Garage.garageSpec(g));
  if (g.items.some((it) => it.cond !== Garage.STARTER_COND) || !(starter.speed < 0.97 && starter.toughness > 1)) errors.push('a new garage pod is not worn, slow and tough');
  // The junk yard: a full page of ads with something for every slot, the same from the same seed, all used, from every maker.
  const stock = g.shop.stock;
  if (stock.length !== YARD_ADS || new Set(stock.map((l) => l.slot)).size !== SLOT_KEYS.length) errors.push('the junk yard does not have something for every slot');
  if (JSON.stringify(Garage.stockShop(42)) !== JSON.stringify(stock)) errors.push('the shop stock does not follow from its seed');
  const makers = new Set();
  for (let seed = 1; seed <= 50; seed++) for (const l of Garage.stockShop(seed)) { if (!(l.cond >= 0.35 && l.cond <= 0.9)) errors.push(`the junk yard sells a part at ${l.cond}`); makers.add(PARTS[l.slot][l.part].maker); }
  for (const m of ['stock', 'garrison', 'vellani', 'deepcut', 'backyard']) if (!makers.has(m)) errors.push(`the junk yard never stocks ${m}`);
  // Prices: used is cheaper than new, Vellani dearer than Garrison, Backyard cheapest.
  if (!(Garage.priceAt('engines', 'warden', 0.6) < Garage.newPrice('engines', 'warden'))) errors.push('a used part is not cheaper than new');
  if (!(Garage.newPrice('engines', 'strada') > Garage.newPrice('engines', 'warden') && Garage.newPrice('engines', 'warden') > Garage.newPrice('engines', 'frankenjet'))) errors.push('engine prices do not follow the makers');
  // Worn parts are a little off their best: a 50% engine has less push and makes more heat.
  const worn = sanitizeSpec({ ...clone(PRESETS['Redline Special']), cond: { engines: 0.5 } });
  const bw = podBuild(worn);
  if (!(bw.thrust < 1 && bw.thrust > 0.9 && bw.heat > 1)) errors.push(`a worn engine has thrust ${bw.thrust.toFixed(3)}, heat ${bw.heat.toFixed(3)}`);
  if (sanitizeSpec({ ...clone(PRESETS['Redline Special']), cond: { engines: -5, fins: 'x' } }).cond.engines !== COND_MIN) errors.push('condition is not clamped');
  // Buying: credits go down, the part is yours with its condition and roll, and it fits.
  const cheap = [...g.shop.stock].sort((a, b) => a.price - b.price)[0];
  const before = g.credits;
  const bought = Garage.buyListing(g, cheap.id);
  if (!bought.ok || g.credits !== before - cheap.price || g.shop.stock.some((l) => l.id === cheap.id)) errors.push('buying a part did not take the credits or leave the shelf');
  if (!Garage.fitItem(g, cheap.slot, bought.item.id)) errors.push('could not fit a bought part');
  const spec = Garage.garageSpec(g);
  if (spec.parts[cheap.slot] !== cheap.part || (cheap.cond < 1 && spec.cond[cheap.slot] !== cheap.cond) || (cheap.roll && spec.rolls[cheap.slot] !== cheap.roll)) errors.push('the garage pod does not race the bought part as it was sold');
  if (Garage.fitItem(g, 'engines', bought.item.id) && cheap.slot !== 'engines') errors.push('a part fitted in the wrong slot');
  if (Garage.buyListing(Garage.newGarage(7), Garage.stockShop(7).find((l) => l.price > Garage.STARTING_CREDITS)?.id ?? 'x').ok) errors.push('bought a part with too few credits');
  // Selling: a fitted part can't go; a spare one can, for less than it cost.
  if (Garage.sellItem(g, g.fitted.engines).ok) errors.push('sold a fitted part');
  const spare = g.items.find((it) => g.fitted[it.slot] !== it.id);
  const credits = g.credits;
  if (!Garage.sellItem(g, spare.id).ok || !(g.credits > credits) || g.items.includes(spare)) errors.push('could not sell a spare part');
  // Prize money: better places pay more, harder AI pays more, out pays a little; restock every few races.
  if (!(Garage.prizeFor(1, false, 'normal') > Garage.prizeFor(2, false, 'normal') && Garage.prizeFor(6, false, 'normal') > Garage.prizeFor(1, true, 'normal'))) errors.push('prizes do not follow the places');
  if (!(Garage.prizeFor(1, false, 'hard') > Garage.prizeFor(1, false, 'normal') && Garage.prizeFor(1, false, 'normal') > Garage.prizeFor(1, false, 'easy'))) errors.push('prizes do not follow the difficulty');
  const seedBefore = g.shop.seed;
  let restocks = 0;
  for (let i = 0; i < Garage.SHOP_RESTOCK_RACES; i++) if (Garage.awardRace(g, { place: 1, out: false, difficulty: 'normal' }, 999).restocked) restocks++;
  if (restocks !== 1 || g.shop.seed === seedBefore || g.shop.stock.length !== YARD_ADS) errors.push('the shop did not restock after its races');
  // Saving and loading changes nothing; junk is made safe, and every slot keeps a part.
  if (JSON.stringify(Garage.sanitizeGarage(JSON.parse(JSON.stringify(g)))) !== JSON.stringify(g)) errors.push('a saved garage does not load the same');
  const hacked = JSON.parse(JSON.stringify(g));
  hacked.credits = -50; hacked.items.push({ id: 'p99', slot: 'engines', part: 'nope', cond: 1 }); hacked.fitted.engines = 'p99';
  hacked.shop.stock[0].price = 1;
  const safe = Garage.sanitizeGarage(hacked);
  if (safe.credits !== 0 || safe.items.some((it) => it.part === 'nope') || !Garage.fittedItem(safe, 'engines') || safe.shop.stock[0].price === 1) errors.push('a tampered garage is not made safe');
  if (Garage.sanitizeGarage(null).items.length !== FITTED_AT_FIRST) errors.push('no garage does not start a new one');
  // A garage pod survives the trip to the LAN host as it is.
  const sent = sanitizeSavedPod(JSON.parse(JSON.stringify({ name: 'Garage pod', spec: Garage.garageSpec(g) })));
  if (JSON.stringify(sent.spec) !== JSON.stringify(Garage.garageSpec(g))) errors.push('the garage pod changes on the way to the LAN host');
  console.log(`
Garage: shop ${stock.map((l) => `${l.part} ${l.cond < 1 ? Math.round(l.cond * 100) + '%' : 'new'} ${l.price}`).join(', ')}; worn 50% engine push ${bw.thrust.toFixed(3)}`);
  return errors.map((e) => `garage: ${e}`);
}

/** Hulls in a career: traded in, never on a rack or on the scrap heap, and what saves from before them turn into. */
function hullChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const hullOf = (c) => Garage.fittedItem(c, 'hull'), hulls = (c) => c.items.filter((it) => it.slot === 'hull').length;
  const c = Career.newCareer(3), mine = json(c.fitted), had = hullOf(c);
  check(!Career.tradeHull(c, 'new:hull:teardrop').ok && !Career.tradeHull(c, 'new:hull:mole').ok && !Career.tradeHull(c, 'new:fins:delta').ok && hullOf(c) === had, 'a hull was had for too little, or one that is not for sale');
  c.credits = 9000;
  const price = Garage.newPrice('hull', 'tug') - Garage.sellPrice(had);
  check(!Shops.orderParts(c, ['new:hull:tug']).ok && c.credits === 9000, 'a hull was ordered for the rack');
  check(Career.tradeHull(c, 'new:hull:tug').ok && c.credits === 9000 - price && hullOf(c).part === 'tug' && hulls(c) === 1, 'a trade-in costs the wrong amount, or left the old hull behind');
  check(SLOT_KEYS.every((slot) => slot === 'hull' || c.fitted[slot] === mine[slot]) && c.pod.name === Garage.FIRST_POD, 'a trade-in changed more than the hull');
  const ad = { id: 'y9-9', slot: 'hull', part: 'tractor', cond: 0.6, price: 200, used: true, roll: 77 };
  c.shop.stock.push(ad);
  check(!Garage.buyListing(c, ad.id).ok && Career.tradeHull(c, ad.id).ok && hullOf(c).roll === 77 && hullOf(c).cond === 0.6 && !c.shop.stock.includes(ad) && hulls(c) === 1, 'a used hull is not traded for like a new one');
  for (let k = 0; k < 30; k++) Career.applyDamage(c, { end: { engineL: 1, engineR: 1, cockpit: 0 }, wrecked: 'cockpit' }, () => 0);
  check(hullOf(c)?.cond === COND_MIN, 'a hull was scrapped, or does not wear');
  const loose = json(c);
  Garage.addItem(loose, { slot: 'hull', part: 'redline', cond: 1 });
  loose.fitted.hull = null;
  const mended = Career.sanitizeCareer(loose);
  check(hullOf(mended) && hulls(mended) === 1, 'a pod loads with no hull, or a spare one on the rack');

  // A save from before hulls: the first pod keeps its feel, a dearer build is paid out, spares too, and it only happens once.
  const before = (fitted, spares = [], credits = 1000) => {
    const old = json(Career.newCareer(3)), add = (slot, part, cond, more = {}) => { const id = `p${old.nextId++}`; old.items.push({ id, slot, part, cond, used: cond < 1, ...more }); return id; };
    old.v = 2;
    old.credits = credits;
    old.items = old.items.filter((it) => it.slot !== 'hull');
    delete old.fitted.hull;
    for (const [slot, [part, cond]] of Object.entries(fitted)) old.fitted[slot] = part ? add(slot, part, cond) : null;
    for (const [slot, part, cond, more] of spares) add(slot, part, cond, more);
    return old;
  };
  const first = before({ cockpit: ['tub', 0.85], plating: ['service', 0.85], rigging: ['struts', 0.85] }), kept = json(first), start = Career.sanitizeCareer(first), fresh = Career.newCareer(3);
  check(hullOf(start).part === 'faithful' && hullOf(start).cond === 0.85 && JSON.stringify(podBuild(Garage.garageSpec(start))) === JSON.stringify(podBuild(Garage.garageSpec(fresh))), 'the first pod of an old save does not fly like a new one');
  check(start.credits >= 1000 && Career.isCareerSave(kept) && JSON.stringify(first) === JSON.stringify(kept), 'an old save lost credits, or was changed by loading it');
  check(JSON.stringify(Career.sanitizeCareer(json(start))) === JSON.stringify(start) && start.v === Career.CAREER_VERSION, 'an old save does not load the same twice');
  // The hull that comes for the old parts costs less than they did (the 1450): the rest is paid back, with what the spares were worth.
  const racy = Career.sanitizeCareer(before({ cockpit: ['needle', 1], plating: ['bare', 1], rigging: ['short', 1] }, [['plating', 'mine', 1], ['rigging', 'wide', 0.5], ['cockpit', 'remora', 1, { loan: true }]]));
  check(hullOf(racy).part === 'teardrop' && racy.credits === 1000 + 700 + 300 + 1450, `old parts became a ${hullOf(racy).part} and ${racy.credits} cr`);
  check(racy.items.every((it) => PARTS[it.slot]) && hulls(racy) === 1, 'an old part is still on the rack');
  const crashed = Career.sanitizeCareer(before({ cockpit: [null], plating: ['mine', 0.4], rigging: [null] }));
  check(hullOf(crashed).part === 'digger' && hullOf(crashed).cond === 0.4 && Career.canRace(crashed), 'an old save with empty slots has no pod');
  check(Object.values(crashed.fitted).every((id) => id === 'none' || crashed.items.some((it) => it.id === id)), 'an old save has a slot with somebody else\'s part');
  return errors.map((e) => `hulls: ${e}`);
}

/** The mail order shops, orders and the junk yard's ads (shared/shops.js). */
function shopChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  // Every part there is can be bought new from its maker, at the list price, except Backyard scrap, the makers' specials and the free "None"s.
  const range = Object.keys(Shops.SHOPS).flatMap(Shops.catalogue);
  const all = SLOT_KEYS.flatMap((slot) => Object.keys(PARTS[slot]).filter((id) => id !== 'none' && !PARTS[slot][id].special && !PARTS[slot][id].made && PARTS[slot][id].maker !== 'backyard').map((id) => `new:${slot}:${id}`));
  check(JSON.stringify(range.map((o) => o.id).sort()) === JSON.stringify(all.sort()), 'the makers do not sell every new part once');
  check(range.every((o) => o.price > 0 && o.price === Garage.newPrice(o.slot, o.part)), 'a catalogue price is not the list price');
  const g = Garage.newGarage(42), ad = g.shop.stock.find((l) => !['hull', 'engines', 'tank'].includes(l.slot));
  check(Shops.findOffer(g, ad.id) === ad && ['new:engines:frankenjet', 'new:fins:none', 'new:engines:toString', 'new:nope:x', 'y1-1', ''].every((id) => Shops.findOffer(g, id) === null), 'something is for sale that should not be');
  check(SLOT_KEYS.every((slot) => { const found = Shops.offersFor(g, slot); return found.length > 1 && found.every((o, i) => o.slot === slot && (!i || o.price >= found[i - 1].price)); }), 'the parts index is not by slot and price');
  // An order: all or nothing, new parts and ads together, paid once.
  g.credits = 5000;
  const ids = ['new:engines:warden', ad.id, 'new:tank:long', ad.id], cost = Shops.totalPrice(ids.slice(0, 3).map((id) => Shops.findOffer(g, id)));
  const owned = g.items.length, preview = JSON.stringify(Garage.specWithAll(g, ids.slice(0, 3).map((id) => Shops.findOffer(g, id))));
  const order = Shops.orderParts(g, ids);
  check(order.ok && order.items.length === 3 && g.credits === 5000 - cost && g.items.length === owned + 3 && !g.shop.stock.includes(ad), 'an order was not paid or delivered once');
  for (const it of order.items) Garage.fitItem(g, it.slot, it.id);
  check(JSON.stringify(Garage.garageSpec(g)) === preview, 'the pod with the order on is not the one the basket showed');
  g.credits = 1000;
  const before = JSON.stringify(g);
  check(![['new:fins:quad', 'new:engines:strada'], ['new:fins:quad', ad.id], []].some((list) => Shops.orderParts(g, list).ok) && JSON.stringify(g) === before, 'an order that cannot be met took something');
  // A career from the junk shop days gets the yard's ads; one that bought everything does not get them back.
  const old = JSON.parse(JSON.stringify(g));
  old.shop.stock = [{ id: `s${old.shop.seed}-0` }, { id: `s${old.shop.seed}-3` }];
  check(Garage.sanitizeGarage(old).shop.stock.length === YARD_ADS, 'an old junk shop did not become a full junk yard');
  old.shop.stock = [];
  check(Garage.sanitizeGarage(old).shop.stock.length === 0, 'a sold out junk yard restocks on a reload');
  // Ads: always the same words for the same ad.
  check(JSON.stringify(Shops.adText(ad)) === JSON.stringify(Shops.adText({ ...ad })) && new Set(Garage.stockShop(9).map((l) => Shops.adText(l).text)).size > 5, 'the ads do not read right');
  return errors.map((e) => `shops: ${e}`);
}

/** The career save, damage that stays, repairs, towing and the loaner (shared/career.js), and the cup and track data. */
function careerChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const perfect = { engineL: 1, engineR: 1, cockpit: 1 };
  const mid = () => 0.5;
  const grid = (c) => new Pod({ id: 0, name: 'test', spec: Garage.garageSpec(c), color: 0, ai: {} });
  const cond = (c, slot) => Garage.fittedItem(c, slot).cond;

  // Data: every track is tagged, every cup is made of real tracks and pays someone.
  check(TRACKS.every((t) => t.kinds?.length >= 1 && t.kinds.length <= 2 && t.kinds.every((k) => KINDS[k]) && STYLES[t.style]), 'a track has no valid kind or style');
  check(CUPS.every((cup) => cup.tracks.length && cup.tracks.every(isTrackId) && cup.prize[0] > 0), 'a cup has an unknown track or no prize');
  check(Object.values(ZONES).every((z) => Math.abs(Object.values(z).reduce((a, b) => a + b, 0) - 1) < 1e-9), 'zone shares do not add up to 1');

  // A save from v0.23 (the garage on its own) keeps everything it had.
  const old = json(Garage.newGarage(42));
  Object.assign(old, { v: 1, credits: 1234, races: 9, earned: 2000 });
  old.items.forEach((it) => { delete it.used; });
  old.items.push({ id: 'p50', slot: 'engines', part: 'strada', cond: 0.6 });
  old.fitted.engines = 'p50';
  const up = Career.sanitizeCareer(json(old));
  check(up.v === Career.CAREER_VERSION && up.credits === 1234 && up.races === 9 && up.earned === 2000 && up.items.length === FITTED_AT_FIRST + 1
    && up.fitted.engines === 'p50' && cond(up, 'engines') === 0.6 && JSON.stringify(up.shop) === JSON.stringify(old.shop), 'an old garage save lost something');
  check(up.record.races === 0 && up.home === Career.FREE_TRACK && up.crew === 'droids', 'an upgraded save has no record, home track or crew');
  check(!Career.isCareerSave({ ...old, v: 99 }) && !Career.isCareerSave(null), 'a save from a newer version counts as readable');

  // A save from before water had its own slot (v0.128): fitted, spare and parked kits all move over, and no frame is left short of a compressor.
  const soaked = json(Career.newCareer(42)), kit = (id, part, more = {}) => ({ id, slot: 'compressor', part, cond: 0.6, used: true, ...more });
  delete soaked.fitted.water;
  const parkedOn = Object.fromEntries(SLOT_KEYS.filter((slot) => slot !== 'water').map((slot, i) => [slot, `p${70 + i}`]));
  soaked.items.push(kit('p60', 'wet'), kit('p61', 'methanol'), ...Object.entries(parkedOn).map(([slot, id]) => (slot === 'compressor' ? kit(id, 'methanol') : { id, slot, part: BASE_PARTS[slot], cond: 1 })));
  soaked.fitted.compressor = 'p60';
  soaked.parked = [{ id: 'k90', name: 'Other', body: null, works: null, fitted: parkedOn, look: soaked.look }];
  const dried = Career.sanitizeCareer(json(soaked)), owned = (id) => dried.items.find((it) => it.id === id);
  check(dried.fitted.water === 'p60' && owned('p60').slot === 'water' && owned('p60').cond === 0.6, 'a fitted water kit was lost');
  check(Garage.fittedItem(dried, 'compressor')?.part === 'stock' && cond(dried, 'compressor') === 0.6 && Career.canRace(dried), 'a frame that had a water kit has no compressor');
  check(owned('p61')?.slot === 'water' && Garage.spareItems(dried, 'water').length === 1, 'a spare water kit was lost');
  check(dried.parked[0].fitted.water === parkedOn.compressor && owned(dried.parked[0].fitted.compressor)?.part === 'stock', 'a parked frame lost its water kit or has no compressor');
  check(JSON.stringify(Career.sanitizeCareer(json(dried))) === JSON.stringify(dried), 'a moved water kit does not load the same twice');
  // A wrecked kit is no reason to stay home: the slot is just without one.
  const smashed = json(dried);
  for (let i = 0; i < 40 && smashed.fitted.water !== 'none'; i++) {
    for (const it of smashed.items) it.cond = it.slot === 'water' ? 0.1 : 1;
    smashed.items = smashed.items.filter((it) => it.slot !== 'water' || it.id === smashed.fitted.water);
    Career.applyDamage(smashed, { end: { ...perfect, engineL: 0, engineR: 0 }, wrecked: 'engineL' }, () => 0.9);
  }
  check(smashed.fitted.water === 'none' && !Career.missingSlots(smashed).includes('water'), 'a wrecked water kit leaves a slot to fill');

  // Damage stays: what the race took off is there on the next grid, and nothing else changes it.
  let c = Career.newCareer(42);
  check(Math.abs(grid(c).components.engineL.integrity - Garage.STARTER_COND) < 1e-9, 'a new career\'s pod does not start as worn as it should');
  for (const it of c.items) Object.assign(it, { cond: 1, used: false });
  check(grid(c).components.engineL.integrity === 1, 'a pod with new parts starts damaged');
  Career.settleRace(c, { place: 2, out: false, difficulty: 'normal', track: 'foundry', end: { engineL: 0.6, engineR: 0.8, cockpit: 0.9 } }, { rand: mid, shopSeed: 5 });
  const next = grid(c).components;
  check(Math.abs(next.engineL.integrity - (0.7 - Career.RACE_WEAR)) < 0.011 && next.engineL.integrity === next.engineR.integrity
    && Math.abs(next.cockpit.integrity - (0.9 - Career.RACE_WEAR)) < 0.011, `damage did not carry over (${next.engineL.integrity}, ${next.cockpit.integrity})`);
  check(c.credits === Garage.STARTING_CREDITS + 220 && c.record.podiums === 1 && c.record.wins === 0 && c.record.kinds.technical?.podiums === 1 && c.record.kinds.heat?.races === 1, 'the race was not paid or recorded');
  check(JSON.stringify(Career.sanitizeCareer(json(c))) === JSON.stringify(c), 'a saved career does not load the same');
  // A pit crew can't send it home better than it came, and quitting keeps the damage but pays nothing.
  const before = cond(c, 'engines'), credits = c.credits;
  Career.settleRace(c, { abandoned: true, track: 'basin', end: perfect }, { rand: mid });
  check(cond(c, 'engines') <= before && c.credits === credits && c.record.races === 1, 'an abandoned race repaired, paid or counted');

  // Repairs cost credits, in full or as far as they go, and a repaired part doesn't sell as new.
  const engine = Garage.fittedItem(c, 'engines'), cost = Garage.repairCost(engine);
  check(cost > 0 && Garage.repairItem(c, engine.id).ok && engine.cond === 1 && c.credits === credits - cost, 'a repair did not work');
  check(Garage.sellPrice(engine) < Garage.newPrice('engines', engine.part) * 0.5, 'a repaired part sells as new');
  engine.cond = 0.3; c.credits = 50;
  check(Garage.repairItem(c, engine.id).ok && engine.cond > 0.3 && engine.cond < 1 && c.credits === 0, 'a part repair with the last credits did not work');
  check(!Garage.repairItem(c, engine.id).ok, 'repaired with no credits');
  c.credits = 5000;
  const all = Garage.fixCost(c);
  check(Garage.fixEverything(c).ok && c.credits === 5000 - all && Garage.fixCost(c) === 0 && grid(c).components.cockpit.integrity === 1, 'fixing everything did not');
  // Buying used, repairing and selling can never make money.
  for (let seed = 1; seed <= 60; seed++) for (const l of Garage.stockShop(seed)) {
    const fixed = { ...l, used: l.cond < 1, cond: 1 };
    if (Garage.sellPrice(fixed) >= l.price + Garage.repairCost(l)) errors.push(`flipping a ${l.part} makes money`);
  }

  // Destroyed: towed home, some parts of the zone that was hit scrapped, most of the pod recoverable.
  let scrapped = 0, fix = 0;
  const RUNS = 300;
  for (let i = 0; i < RUNS; i++) {
    const t = Career.newCareer(i + 1);
    const report = Career.applyDamage(t, { end: { engineL: 0.7, engineR: 0.8, cockpit: 0.9 }, wrecked: 'engineL' });
    scrapped += report.scrapped.length;
    fix += Garage.fixCost(t);
    if (report.scrapped.length > Career.TOW_SCRAP_MAX || report.scrapped.some((p) => !ZONES.engine[p.slot])) errors.push('scrapped too much, or parts away from the crash');
    if (Career.missingSlots(t).length !== report.scrapped.length || t.items.some((it) => it.cond < COND_MIN)) errors.push('the tow left the pod in a bad state');
  }
  check(scrapped / RUNS > 0.5 && scrapped / RUNS < 3, `a crash scraps ${(scrapped / RUNS).toFixed(1)} parts on average`);

  // The worst case, with nothing in the bank: the pod can't race, the save remembers it, and the loaner earns a way back.
  c = Career.newCareer(3);
  c.credits = 0;
  const tow = Career.applyDamage(c, { end: { engineL: 0, engineR: 0.3, cockpit: 0.3 }, wrecked: 'engineL' }, () => 1);
  check(tow.scrapped.length === Career.TOW_SCRAP_MAX && !Career.canRace(c), 'the worst crash did not ground the pod');
  const reloaded = Career.sanitizeCareer(json(c));
  check(Career.missingSlots(reloaded).join() === Career.missingSlots(c).join(), 'an empty slot is filled for free by a reload');
  const parts = JSON.stringify(c.items);
  const paid = Career.settleRace(c, { loaner: true, place: 1, out: false, difficulty: 'normal', track: 'desert', end: { engineL: 0, engineR: 0, cockpit: 0 }, wrecked: 'cockpit' }, { shopSeed: 5 });
  check(paid.prize === 150 && paid.damage === null && JSON.stringify(c.items) === parts, 'the loaner did not pay half, or damaged your own parts');
  let races = 0;
  while (Garage.fixCost(c) > 0 && races < 100) { races++; Career.settleRace(c, { loaner: true, place: 4, out: false, difficulty: 'normal', track: 'desert', end: perfect }, { shopSeed: 5 }); Garage.fixEverything(c); }
  check(Career.canRace(c) && races < 100, 'loaner races never got the pod fixed');
  check(JSON.stringify(sanitizeSpec(Career.LOANER_SPEC)) === JSON.stringify(Career.LOANER_SPEC), 'the loaner spec is not valid');

  // Destroyed in a cup but still in one piece: the loaner, until everything on the pod is fixed.
  c = Career.newCareer(3);
  Career.applyDamage(c, { end: { engineL: 0.9, engineR: 0.9, cockpit: 0.9 }, wrecked: 'engineL' }, () => 0);
  check(Career.canRace(c) && Career.cupPod(c, { wrecked: true }) === 'loaner', 'a destroyed pod came back for the next cup race');
  check(Career.cupPod(c) === 'garage' && Career.cupPod(c, { picked: 'loaner' }) === 'loaner', 'a damaged pod that was not destroyed lost its place in the cup, or the picked loaner did');
  c.credits = 50;
  Garage.fixEverything(c);
  check(Career.cupPod(c, { wrecked: true }) === 'loaner', 'a half fixed pod was let back into the cup');
  c.credits = 5000;
  Garage.fixEverything(c);
  check(Career.cupPod(c, { wrecked: true }) === 'garage', 'a fully fixed pod was not let back into the cup');

  // A spare on the rack goes on in place of a scrapped part.
  c = Career.newCareer(3);
  const spare = { id: 'p90', slot: 'engines', part: 'warden', cond: 0.8, used: true };
  c.items.push(spare);
  Garage.fittedItem(c, 'engines').cond = 0.1;
  Career.applyDamage(c, { end: { engineL: 0, engineR: 0.5, cockpit: 1 }, wrecked: 'engineL' }, () => 1);
  check(c.fitted.engines === 'p90', 'a spare engine was not fitted after the crash');

  // Cups pay their prize and are recorded.
  c = Career.newCareer(3);
  check(Career.settleCup(c, 'canyon-cup', 1) === CUPS[0].prize[0] && Career.settleCup(c, 'canyon-cup', 5) === 0 && c.record.cups['canyon-cup'].wins === 1 && c.record.cups['canyon-cup'].races === 2, 'the cup prize or record is wrong');

  // The crash tells the career which part took it.
  const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
  drainEvents();
  hitPod(pod, pod.x - Math.cos(pod.heading) * 4.4, pod.y - Math.sin(pod.heading) * 4.4, 500, 'test', true);
  check(drainEvents().find((e) => e.type === 'out')?.part === 'cockpit', 'a crash does not say what it hit');

  console.log(`Career: a crash scraps ${(scrapped / RUNS).toFixed(1)} parts and costs ${Math.round(fix / RUNS)} cr to fix fully on average; the worst one took ${races} loaner races at 4th`);
  // Home track and test times: any real track, and a tampered save is made safe.
  const h = Career.newCareer(5);
  check(h.home === Career.FREE_TRACK && !Career.setHome(h, 'nowhere') && h.home === Career.FREE_TRACK, 'a home track that does not exist was accepted');
  check(Career.setHome(h, 'mesa') && h.home === 'mesa', 'a track could not be made home');
  check(Career.recordTest(h, h.home, 40) === null && Career.recordTest(h, h.home, 42).best === 40
    && h.times[h.home].best === 40 && h.times[h.home].last === 42, 'test times are not kept as best and latest');
  check(JSON.stringify(Career.sanitizeCareer(json(h))) === JSON.stringify(h), 'a home track and test times do not load the same');
  const bad = Career.sanitizeCareer({ ...json(h), home: 'nowhere', times: { nowhere: { best: 1, last: 1 }, [h.home]: { best: -3, last: 'x' } } });
  check(bad.home === Career.FREE_TRACK && Object.keys(bad.times).length === 0, 'a tampered home track or test time is not made safe');

  // A test run is you alone; an ordinary race still has a full field.
  const solo = setupRace([{ name: 'You', spec: Garage.garageSpec(h) }], h.home, undefined, { alone: true });
  check(solo.length === 1 && pods.length === 1, 'a test run is not alone on the track');
  setupRace([{ name: 'You', spec: Garage.garageSpec(h) }], h.home);
  check(pods.length > 1, 'an ordinary race lost its AI drivers');

  // What a part would change: comparing leaves the garage alone, and matches the pod once it is fitted.
  const now = Garage.garageSpec(h), same = compareBuilds(now, now);
  check(!same.better.length && !same.worse.length, 'a build differs from itself');
  const rack = { id: 'spare', slot: 'engines', part: 'strada', cond: 0.6 };
  h.items.push(rack);
  const kept = JSON.stringify(h), would = Garage.specWith(h, 'engines', rack);
  check(JSON.stringify(h) === kept, 'comparing a part changed the garage');
  check(Garage.spareItems(h).length === 1 && Garage.spareItems(h, 'fins').length === 0, 'the racks do not hold just the spares');
  Garage.fitItem(h, 'engines', 'spare');
  check(JSON.stringify(podBuild(Garage.garageSpec(h))) === JSON.stringify(podBuild(would)), 'the comparison is not the pod you get');
  const gain = compareBuilds(now, would), back = compareBuilds(would, now);
  check(gain.better.length + gain.worse.length > 0 && gain.better.every((r) => back.worse.some((q) => q.key === r.key)), 'swapping back does not undo the gains');
  return errors.map((e) => `career: ${e}`);
}

/** Entry fees, the crew and the home track: what they take, that nobody gets stuck, and what a crew is worth. */
function runningCostChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const { YOU } = Season, perfect = { engineL: 1, engineR: 1, cockpit: 1 };
  /** A career in this league, with this much money. */
  const inLeague = (league, credits) => {
    const c = Career.newCareer(3), from = c.season.leagues[0], to = c.season.leagues[league];
    if (league) [from[from.indexOf(YOU)], to[0]] = [to[0], YOU];
    c.season.calendar = plainCalendar(league);
    return skipOpens(Object.assign(Career.sanitizeCareer(json(c)), { credits }));
  };
  const race = (c, how = {}) => Career.settleRace(c, { place: 4, out: false, win: 300, track: 'desert', end: perfect, ...how }, { rand: () => 0.5, shopSeed: 5 });
  const score = (c, place) => { const order = [...c.season.field]; order.splice(place - 1, 0, YOU); return Career.scoreLeagueRace(c, order.map((id) => ({ key: id, name: id, human: id === YOU, dnf: null })), () => 0.99); };

  // The Yard League is free to enter. Above it the fee is paid once, however many races the event has.
  const yard = inLeague(0, 100);
  Career.enterEvent(yard);
  check(yard.credits === 100 && yard.season.run.owes === 0, 'the Yard League charged an entry fee');
  const c = inLeague(1, 1000);
  Career.enterEvent(c);
  check(c.credits === 950, `a ranked event took ${1000 - c.credits} cr, not 50`);
  score(c, 1);
  skipOpens(c);
  const before = c.credits;
  Career.enterEvent(c); Career.enterEvent(c);
  check(before - c.credits === 130, `a championship took ${before - c.credits} cr, not 130 once`);
  check(JSON.stringify(Career.sanitizeCareer(json(c))) === JSON.stringify(c), 'an event that is paid for does not load the same');

  // With too little money the rest comes out of the winnings, once, and what is never earned is let go.
  const poor = inLeague(1, 20);
  Career.enterEvent(poor);
  check(poor.credits === 0 && Career.sanitizeCareer(json(poor)).season.run.owes === 30, 'an entry fee that could not be paid was forgotten');
  const first = race(poor, { season: true }), second = race(poor, { season: true });
  check(first.fee === 30 && poor.credits === first.prize + second.prize - 30 && second.fee === 0, 'an entry fee was not taken from the winnings once');
  const broke = inLeague(1, 0);
  Career.enterEvent(broke);
  const other = race(broke);
  check(other.fee === 0 && broke.credits === other.prize, 'another race paid the entry fee');
  broke.credits = 0;
  check(score(broke, 6).fee === 0 && broke.season.run === null && broke.credits === 0, 'a poor event left a debt');

  // The crew and the home track are paid after a race, whichever pod it was in, but not after one you quit.
  const h = inLeague(1, 1000);
  check(!Career.hireCrew(h, 'nobody') && Career.hireCrew(h, 'mechanics') && Career.setHome(h, 'flats'), 'a crew could not be hired');
  const paid = race(h, { loaner: true });
  check(paid.costs.crew === 25 && paid.costs.home === 20 && h.credits === 1000 + paid.prize - 45, 'the running costs were not paid');
  const had = h.credits;
  check(race(h, { abandoned: true }).costs === null && h.credits === had, 'a race you quit had running costs');
  h.credits = 0;
  const lost = race(h, { out: true, win: 100 });
  check(lost.costs.lost.length === 2 && h.crew === 'droids' && h.home === Career.FREE_TRACK && h.credits === lost.prize, 'running out of money did not go back to what is free');

  // Visits: free at home and at the test track, a fee elsewhere, and none you can't pay.
  h.credits = 25;
  Career.setHome(h, 'flats');
  check(Career.payVisit(h, 'flats') && Career.payVisit(h, 'mirror') && h.credits === 25 && Career.payVisit(h, 'foundry') && h.credits === 5 && !Career.payVisit(h, 'desert') && h.credits === 5, 'a practice visit was charged wrongly');

  // A better crew brings the pod home in a better state, never better than it left, and works quicker in the pits.
  const after = CREWS.map(({ id }) => {
    const w = inLeague(0, 5000);
    Career.hireCrew(w, id);
    race(w, { end: { engineL: 0.6, engineR: 0.6, cockpit: 0.6 } });
    check(w.items.every((it) => it.cond < Garage.STARTER_COND), `${id} sent the pod home better than it came`);
    return Garage.fittedItem(w, 'engines').cond;
  });
  check(after.every((v, i) => !i || v > after[i - 1]), `a better crew does not mend more (${after.join(', ')})`);
  loadTrack('basin');
  const stops = CREWS.map(({ id }) => serviceTime(Object.assign(new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {}, crew: id }), { fuel: 20 })));
  check(stops.every((v, i) => !i || v < stops[i - 1]), `a better crew is not quicker in the pits (${stops.map((v) => v.toFixed(1)).join(', ')})`);
  console.log(`Running costs: after a race that takes 25% off the pod, engines at ${after.map((v) => `${Math.round(v * 100)}%`).join(', ')} by crew; a pit stop takes ${stops.map((v) => v.toFixed(1)).join(', ')} s`);

  // A test run on a track with a pit lane pulls out of the garage and gets round; a race there still starts on the grid.
  for (const id of ['mirror', 'basin']) {
    const [me] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], id, undefined, { alone: true });
    check(me.route === pitLane.id && me.progress < 0, `${id}: a test run does not start in the pits, before the line`);
    me.autodrive = true;
    for (let t = 0; t < 220 && !me.lapTimes.length; t += FIXED_DT) simStep(FIXED_DT);
    check(me.lapTimes.length === 1 && me.crashCount === 0 && !me.pitStops, `${id}: the pod did not get from the garage round a lap`);
    const [racer] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], id);
    check(racer.route === 0 && !racer.pit, `${id}: a race starts in the pits`);
  }
  drainEvents();
  return errors.map((e) => `running costs: ${e}`);
}

/** Every preset must already be a valid spec: sanitising it changes nothing. */
/** Flying for a maker, and the small sponsors (shared/deals.js). */
function dealChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const { YOU } = Season, perfect = { engineL: 1, engineR: 1, cockpit: 1 }, broken = { engineL: 0.5, engineR: 0.5, cockpit: 0.5 };
  /** A career in this league, with last season's place there. */
  const inLeague = (league, { place = 5, last = league, credits = 20000 } = {}) => {
    const c = Career.newCareer(3), from = c.season.leagues[0], to = c.season.leagues[league];
    if (league) [from[from.indexOf(YOU)], to[0]] = [to[0], YOU];
    Object.assign(c.season, { n: 2, calendar: plainCalendar(league), last: { n: 1, league: last, place, to: league, bonus: 0 } });
    return skipOpens(Object.assign(Career.sanitizeCareer(json(c)), { credits }));
  };
  const same = (c, what) => check(JSON.stringify(Career.sanitizeCareer(json(c))) === JSON.stringify(c), `${what} does not load the same`);
  const race = (c, how = {}) => Career.settleRace(c, { place: 4, out: false, win: 300, track: 'desert', end: perfect, ...how }, { rand: () => 0.5, shopSeed: 5 });
  /** Runs the next event to its end, with this place in every race, or out of them all. */
  const event = (c, place, dnf = null) => {
    const { at, n } = skipOpens(c).season;
    for (let races = 0; races < 9; races++) {
      Career.enterEvent(c);
      const order = [...c.season.field];
      order.splice(place - 1, 0, YOU);
      const done = Career.scoreLeagueRace(c, order.map((id) => ({ key: id, name: id, human: id === YOU, dnf: id === YOU ? dnf : null })), () => 0.99);
      if (c.season.at !== at || c.season.n !== n) return done;
    }
    return null;
  };
  const offer = (c, maker) => Deals.makerOffers(c).find((o) => o.maker === maker);

  // The specials: a maker's own, never sold, each lent by one deal.
  const specials = SLOT_KEYS.flatMap((slot) => Object.keys(PARTS[slot]).filter((id) => PARTS[slot][id].special).map((id) => `${slot}:${id}`));
  const lent = Object.entries(Deals.MAKER_DEALS).flatMap(([maker, { parts }]) => Object.entries(parts).map(([slot, id]) => {
    check(PARTS[slot][id].maker === maker, `${maker} lends another maker's part`);
    return `${slot}:${id}`;
  }));
  check(JSON.stringify(specials.sort()) === JSON.stringify(lent.sort()), 'the special parts are not those the deals lend');

  // Who writes: nobody in the Yard League, Vellani from the Homeworld up. Cash needs a fair season, parts a good one or money.
  check(Deals.makerOffers(inLeague(0)).every((o) => o.closed) && !Deals.signDeal(inLeague(0), 'garrison', 'cash').ok, 'a maker signs pilots in the Yard League');
  check(offer(inLeague(1), 'vellani').closed && !offer(inLeague(2), 'vellani').closed, 'Vellani signs from the wrong league');
  const fair = offer(inLeague(2), 'deepcut'), good = offer(inLeague(2, { place: 3 }), 'deepcut'), bad = offer(inLeague(2, { place: 10 }), 'deepcut');
  check(fair.cash && !fair.parts && good.cash && good.parts && !bad.cash && !bad.parts, 'the makers\' offers do not follow last season\'s place');
  check(!offer(inLeague(1, { place: 1, last: 0 }), 'deepcut').parts, 'winning the Yard League brings special parts');
  const climber = inLeague(1);
  event(climber, 5);
  check(!offer(climber, 'garrison').parts, 'special parts are on offer before a podium');
  event(climber, 2);
  check(offer(climber, 'garrison').parts, 'a championship podium brings no special parts');
  check(!Deals.signDeal(inLeague(2, { credits: 100 }), 'garrison', 'buy').ok, 'a deal was bought with no money');

  // Parts on loan: fitted, kept as new, never for sale, and the engine can't be taken off or worked on.
  const c = inLeague(2), had = c.fitted.engines, stage = c.fitted.compressor, count = c.items.length;
  check(Deals.signDeal(c, 'garrison', 'buy').ok && c.credits === 20000 - Deals.BUY_IN[2], 'buying in costs the wrong amount');
  check(!Deals.signDeal(c, 'deepcut', 'cash').ok, 'two makers signed the same pilot');
  const spec = Garage.garageSpec(c);
  check(spec.parts.engines === 'guards' && spec.parts.compressor === 'depot' && spec.livery.brand === 'garrison' && spec.livery.banner === true, 'the maker\'s parts and name are not on the pod');
  same(c, 'a parts deal');
  race(c, { end: broken });
  const engine = Garage.fittedItem(c, 'engines');
  check(engine?.loan && engine.cond === 1 && Garage.fittedItem(c, 'hull').cond < Garage.STARTER_COND, 'a loaned part was damaged, or the rest was not');
  const money = c.credits;
  Garage.sellItem(c, engine.id);
  check(c.credits === money && c.items.includes(engine), 'a loaned part was sold');
  check(!Career.fitPart(c, 'engines', had) && Career.fitPart(c, 'compressor', stage), 'the wrong loaned part is sealed');
  check(!Garage.pieceSources(c, 'burner').some((s) => s.id === engine.id) && !Garage.draftEngine(c, { into: engine.id, burner: engine.id, turbine: engine.id, set: {}, name: '' }), 'a sealed engine can be opened at the bench');
  check(Deals.leaveDeal(c).ok && c.fitted.engines === had && c.fitted.compressor === stage && c.items.length === count && c.items.every((it) => !it.loan), 'leaving a deal did not put the old parts back');
  check(offer(c, 'garrison').cold && !offer(c, 'garrison').cash && offer(c, 'deepcut').cash, 'walking out has no price, or upset every maker');
  same(c, 'a deal that is over');

  // With what it replaced sold, a returned engine leaves another behind: a pod is never left without one.
  const bare = inLeague(2);
  Deals.signDeal(bare, 'deepcut', 'buy');
  for (const it of Garage.spareItems(bare, 'engines')) Garage.sellItem(bare, it.id);
  Deals.leaveDeal(bare);
  check(Career.canRace(bare), 'a deal that ended left the pod without an engine');

  // The podium it asked for: paid once, a win keeps the part that isn't sealed, and all of it is settled at the season's end.
  const winner = inLeague(2, { place: 1 });
  check(Deals.signDeal(winner, 'vellani', 'parts').ok, 'the winner of a league was turned away');
  event(winner, 6);
  const won = event(winner, 1);
  check(won.deal.length === 2 && winner.deal.met && winner.items.some((it) => it.part === 'aria' && !it.loan) && Garage.fittedItem(winner, 'engines').loan, 'winning the championship did not earn the part');
  same(winner, 'a part won from a maker');
  while (winner.season.n === 2) event(winner, 4);
  check(winner.deal === null && winner.dealt.vellani.ok && winner.items.some((it) => it.part === 'aria') && !winner.items.some((it) => it.part === 'corsa') && Career.canRace(winner), 'the season\'s end did not settle the deal');
  check(offer(winner, 'vellani').parts, 'a maker that got its podium does not want you back');
  const loser = inLeague(2, { place: 1 }), buyer = inLeague(2);
  Deals.signDeal(loser, 'vellani', 'parts');
  Deals.signDeal(buyer, 'vellani', 'buy');
  for (const x of [loser, buyer]) while (x.season.n === 2) event(x, 7);
  check(offer(loser, 'vellani').cold && !offer(buyer, 'vellani').cold, 'missing the podium upset the wrong pilots');

  // Cash: Deepcut pays fees, Garrison the crew and the home track, and both drop a pilot who doesn't finish.
  const dug = inLeague(2);
  Deals.signDeal(dug, 'deepcut', 'cash');
  Career.enterEvent(dug);
  check(dug.credits === 20000 && dug.season.run.owes === 0, 'Deepcut did not pay the entry fee');
  same(dug, 'a cash deal');
  const works = inLeague(1);
  Deals.signDeal(works, 'garrison', 'cash');
  Career.setHome(works, 'flats');
  Career.hireCrew(works, CREWS[1].id);
  const free = race(works).costs;
  Career.hireCrew(works, CREWS[2].id);
  const dear = race(works).costs;
  check(free.crew === 0 && free.home === 0 && dear.crew === CREWS[2].wage - CREWS[1].wage, 'Garrison does not pay the bills it said it would');
  event(works, 12, 'crashed');
  check(works.deal?.misses === 1, `one race not finished counts as ${works.deal?.misses}`);
  skipOpens(works);
  check(works.deal?.misses === 1, 'a skipped open race is a miss');
  skipScoring(works, () => 0.99);
  check(works.deal?.misses === 2, 'a skipped event is not a miss');
  const dropped = skipScoring(works, () => 0.99);
  check(works.deal === null && dropped.deal.length === 1 && works.dealt.garrison.ok === false, 'a third miss did not end the deal');

  // Small sponsors: room by league, paid by result, in your own pod only, for so many races.
  check(new Set(SPONSORS.map((s) => s.id)).size === SPONSORS.length && SPONSORS.every((s) => Deals.SPONSOR_PAY[s.pays] && s.says && !(s.id in BRANDS)), 'a small sponsor is not filled in');
  const seen = new Set();
  for (let league = 0; league < 5; league++) {
    const s = inLeague(league), first = s.shop.seed;
    for (let seed = 1; seed < 60; seed++) {
      s.shop.seed = seed;
      s.sponsors = [];
      const letters = Deals.sponsorLetters(s);
      letters.forEach((id) => seen.add(id));
      check(letters.length === 4 && (league || letters.every((id) => sponsorDef(id).pays !== 'fee')), 'the wrong small sponsors wrote');
      for (const id of letters) Deals.signSponsor(s, id);
      check(s.sponsors.length === Math.min(4, Deals.SPOTS[league]), 'the letters could not all be signed');
    }
    // The rest of the room fills up from the next letters.
    s.shop.seed = first;
    for (const { id } of SPONSORS) if (Deals.freeSpots(s) && !s.sponsors.some((on) => on.id === id)) s.sponsors.push({ id, races: 3 });
    check(!Deals.sponsorLetters(s).some((id) => Deals.signSponsor(s, id).ok), 'a full pod took another sticker');
    check(s.sponsors.length === Deals.SPOTS[league] && Deals.freeSpots(s) === 0 && Garage.garageSpec(s).livery.ads.length === Deals.SPOTS[league], `league ${league} has room for ${s.sponsors.length} stickers`);
    same(s, 'a pod full of stickers');
  }
  check(seen.size === SPONSORS.length, 'some small sponsors never write');
  const paidFor = (pays, how) => {
    const s = inLeague(2);
    s.sponsors = [{ id: SPONSORS.find((x) => x.pays === pays).id, races: 2 }];
    const before = s.credits, out = race(s, how);
    return { s, cr: (out.sponsors?.paid ?? []).reduce((sum, p) => sum + p.cr, 0), left: s.credits - before - out.prize };
  };
  const pays = (kind, how) => paidFor(kind, how).cr > 0;
  check(pays('finish', { place: 9 }) && !pays('finish', { out: true }) && pays('win', { place: 1 }) && !pays('win', { place: 2 }) && pays('podium', { place: 3 }) && !pays('podium', { place: 4 })
    && pays('back', { place: 4 }) && !pays('back', { place: 3 }) && pays('wreck', { out: true, wrecked: 'left' }) && !pays('wreck', {}), 'a small sponsor pays for the wrong thing');
  check(!pays('finish', { loaner: true }) && !pays('finish', { abandoned: true }), 'a small sponsor paid for a race their name was not in');
  const { s: short, cr, left } = paidFor('finish', {});
  check(cr === left, 'what a small sponsor paid is not in the purse');
  check(race(short).sponsors.done.length === 1 && short.sponsors.length === 0, 'a contract did not run out');
  const { s: gate } = paidFor('fee', {});
  event(gate, 5);
  check(gate.sponsors.length === 1, 'a small sponsor paid for a ranked event');
  const purse = gate.credits;
  Career.enterEvent(skipOpens(gate));
  check(gate.credits === purse && gate.sponsors.length === 0, 'a small sponsor did not pay the championship\'s fee, once');

  // Saves from before deals, and ones that were tampered with.
  const old = json(Career.newCareer(3));
  for (const key of ['deal', 'dealt', 'sponsors']) delete old[key];
  check(Career.sanitizeCareer(old).deal === null, 'an older save does not load');
  const cheat = inLeague(2);
  Deals.signDeal(cheat, 'garrison', 'buy');
  for (const change of [{ deal: null }, { deal: { ...cheat.deal, maker: 'vellani' } }, { deal: { ...cheat.deal, n: 1 } }, { deal: { ...cheat.deal, cup: 'nothing' } }, { deal: 'x', dealt: 4, sponsors: [{ id: 'nobody', races: 3 }, null] }]) {
    const safe = Career.sanitizeCareer({ ...json(cheat), ...change });
    check(safe.deal === null && safe.items.every((it) => !it.loan) && Career.canRace(safe) && !safe.sponsors.length, 'a deal that does not fit was kept');
  }

  // The rivals carry adverts too, more of them higher up, and a maker's colours only from the Homeworld up.
  const top = Season.LEAGUES.map((_, league) => RACERS.map((r) => racerPod(r, league, MIDDLE).spec.livery));
  check(top.every((all, league) => all.every((l) => l.ads.length === league + 1 && l.ads.every(sponsorDef) && (!l.brand || (league >= 2 && l.brand in BRANDS)))), 'the rivals\' adverts are wrong');
  check(top[4].filter((l) => l.brand).length > top[2].filter((l) => l.brand).length, 'the Grand Circuit is not full of makers\' pods');
  return errors.map((e) => `deals: ${e}`);
}

/** Whole pods (shared/podBays.js), works drives (deals.js), and the legendary pods and their races (legends.js, career.js). */
function podChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v));
  const same = (c, what) => check(JSON.stringify(Career.sanitizeCareer(json(c))) === JSON.stringify(c), `${what} does not load the same`);
  const { YOU } = Season, ids = Object.keys(LEGENDS), broken = { engineL: 0.5, engineR: 0.5, cockpit: 0.5 };
  const rich = (credits = 100000) => Object.assign(Career.newCareer(3), { credits });
  const parked = (c, name) => c.parked.find((p) => p.name === name);
  /** Every part is on one pod at most, and the rack has none of those. */
  const tidy = (c) => {
    const on = Bays.allPods(c).flatMap(({ id }) => Object.values(Bays.viewOf(c, id).fitted)).filter((id) => id && id !== 'none');
    return new Set(on).size === on.length && on.every((id) => c.items.some((it) => it.id === id)) && Garage.spareItems(c).length === c.items.length - on.length;
  };

  // Bays: one to start with, each dearer than the last, up to a limit.
  const c = rich();
  same(c, 'a new career');
  check(!Bays.buyFactory(c, 'redline').ok && Bays.freeBays(c) === 0, 'a pod was bought with no bay for it');
  let paid = 0;
  while (Bays.bayPrice(c) !== null) { const price = Bays.bayPrice(c); check(price > paid, 'a later bay is no dearer'); paid = price; Bays.buyBay(c); }
  check(c.bays === Garage.BAYS_MAX && !Bays.buyBay(c).ok, 'there is no limit to the bays');
  check(!Bays.buyBay(rich(10)).ok, 'a bay was bought with no money');

  // Factory pods: every preset, complete and new, for less than its parts but more than they would sell for.
  check(Bays.FACTORY.every(({ pod, maker }) => PRESETS[pod] && maker in Shops.SHOPS), 'a factory pod is not a preset, or its maker has no shop');
  for (const offer of Bays.FACTORY) {
    const g = rich(), price = Bays.factoryPrice(offer);
    g.bays = 2;
    check(Bays.buyFactory(g, offer.id).ok && g.credits === 100000 - price && g.pod.name === Garage.FIRST_POD, `${offer.pod} costs the wrong amount, or went straight on the stands`);
    const view = Bays.viewOf(g, g.parked[0].id);
    check(ratingAsNew(Garage.garageSpec(view)) === ratingAsNew(PRESETS[offer.pod]) && Career.canRace(view), `${offer.pod} is not the pod in the brochure`);
    check(Bays.podSellPrice(g, g.parked[0].id) < price, `${offer.pod} sells for more than it cost`);
  }

  // Formula frames: only from the Sector Tour up, whole, inside its limit, and their hull is never sold without the rest.
  check(Bays.FORMULA_FRAMES.length === Object.keys(FORMULA).length && [...Object.keys(FORMULA), ...Object.keys(PROTOTYPES)].every((id) => PARTS.hull[id] && !isSold('hull', id) && Shops.findOffer(c, `new:hull:${id}`) === null), 'a formula frame or a prototype has no hull, or its hull is for sale');
  for (const offer of Bays.FORMULA_FRAMES) {
    const g = rich(), price = Bays.factoryPrice(offer), { stats } = PARTS.hull[offer.id];
    g.bays = 2;
    check(!Bays.buyFactory(g, offer.id).ok && g.credits === 100000, `the ${offer.pod} was sold in the Yard League`);
    const { leagues } = g.season, at = leagues[0].indexOf(Season.YOU);
    const move = () => { [leagues[0][at], leagues[3][0]] = [leagues[3][0], leagues[0][at]]; };
    move();
    check(Bays.buyFactory(g, offer.id).ok && g.credits === 100000 - price, `the ${offer.pod} is not for sale in the Sector Tour, or not at its price`);
    const view = Bays.viewOf(g, g.parked[0].id), spec = Garage.garageSpec(view);
    check(spec.parts.hull === offer.id && Career.canRace(view) && ratingAsNew(spec) <= Season.LEAGUES[3].limit && ratingAsNew(spec) > Season.LEAGUES[3].limit - 20 && Bays.podSellPrice(g, g.parked[0].id) < price, `the ${offer.pod} can't race in the Sector Tour, or sells for more than it cost`);
    const slipOf = (hull) => shapeStats(sanitizeSpec({ parts: { ...BASE_PARTS, hull } })).slip;
    check(slipOf(offer.id) > slipOf('tourer') && stats.cockpitDamage >= 1.3 && stats.toughness < 0, `the ${offer.pod} is in thick air too soon, or is too tough`);
    move();                                          // back home: its season is the Yard League's
    same(g, `a career with the ${offer.pod}`);
  }

  // Swapping: each pod keeps its parts and paint, and the rack is shared.
  Bays.buyFactory(c, 'sharktooth');
  check(tidy(c) && !Garage.spareItems(c).length, 'a parked pod\'s parts are on the rack');
  const mine = json(c.fitted), shark = parked(c, 'Sharktooth');
  check(!Garage.fitItem(c, 'engines', shark.fitted.engines) && !Garage.sellItem(c, shark.fitted.engines).ok, 'a part came off a parked pod');
  check(Bays.switchPod(c, shark.id).ok && c.pod.name === 'Sharktooth' && c.look.livery.base === PRESETS.Sharktooth.livery.base, 'the other pod is not on the stands');
  check(JSON.stringify(parked(c, Garage.FIRST_POD).fitted) === JSON.stringify(mine) && tidy(c), 'the first pod lost its parts');
  same(c, 'a career with two pods');
  const run = json(c);
  while (!run.season.calendar[run.season.at].cup) Career.skipLeagueEvent(run);
  Career.enterEvent(run);
  run.season.run.t.round = 1;
  check(!Bays.switchPod(run, run.parked[0].id).ok, 'pods were swapped in a championship');

  // Selling and stripping, but never the pod on the stands.
  const count = c.items.length, old = parked(c, Garage.FIRST_POD);
  check(!Bays.sellPod(c, c.pod.id).ok && !Bays.stripPod(c, c.pod.id).ok, 'the pod on the stands was sold');
  const strip = json(c), parts = Object.values(old.fitted).filter((id) => id !== 'none').length, scrap = Garage.sellPrice(strip.items.find((it) => it.id === old.fitted.hull));
  check(Bays.stripPod(strip, old.id).ok && Garage.spareItems(strip).length === parts - 1 && strip.credits === c.credits + scrap && !strip.parked.length, 'a stripped pod is not on the rack');
  const worth = Bays.podSellPrice(c, old.id), purse = c.credits;
  check(Bays.sellPod(c, old.id).ok && c.credits === purse + worth && c.items.length === count - parts && tidy(c), 'a pod was sold for the wrong amount, or left parts behind');

  // Wrecks: a few parts short, never worth buying just to sell on, and one for each set of ads.
  for (let seed = 1; seed <= 200; seed++) {
    const w = Object.assign(Career.newCareer(seed), { credits: 100000, bays: 2 }), ad = Bays.wreckAd(w);
    check(ad.missing.length === 3 && !ad.missing.includes('hull') && ad.price > 0, `wreck ${seed} is wrong`);
    check(Bays.buyWreck(w).ok && Bays.wreckAd(w) === null && !Bays.buyWreck(w).ok, `wreck ${seed} was sold twice, or not at all`);
    check(Career.missingSlots(Bays.viewOf(w, w.parked[0].id)).length === 3 && Bays.podSellPrice(w, w.parked[0].id) < ad.price, `wreck ${seed} is whole, or pays for itself`);
    if (seed === 1) same(w, 'a career with a wreck');
  }

  // The legendary pods: whole, valid, and fixed where they are not yours to change.
  for (const id of ids) {
    const { name, parts: own, stats, challenge, guest, livery } = LEGENDS[id];
    check(SLOT_KEYS.every((slot) => PARTS[slot][own[slot]] && (!PARTS[slot][own[slot]].special || !LEGEND_SLOTS.includes(slot))) && [...guest, ...(challenge ? [challenge.track] : [])].every(isTrackId), `${name} has an unknown part or track`);
    check(Object.keys(stats).every((k) => STAT_WORDS[k]), `${name} changes a stat there is no word for`);
    const plain = sanitizeSpec({ parts: own, body: id }), odd = sanitizeSpec({ parts: { ...own, hull: 'tug', engines: 'warden' }, body: id, trim: { fins: 0.1, rigging: 0.1 }, livery: { base: '#ff00ff' } });
    check(odd.parts.hull === own.hull && odd.parts.engines === 'warden' && odd.livery.base === livery.base && Object.values(odd.trim).every((t) => t === 0), `${name} can be changed where it should not be`);
    check(specStats(plain).includes(stats), `${name} has none of its own stats`);
    check(legendDriver(id).spec.body === id && legendDriver(id).guest === true, `${name} has no pilot`);
  }

  // Yours once: it brings its own bay, never leaves, and only LEGEND_SLOTS come off.
  const w = rich();
  check(ids.every((id) => Bays.giveLegend(w, id)) && !Bays.giveLegend(w, 'heron') && w.bays === 1 && w.parked.length === ids.length && tidy(w), 'the legendary pods did not all move in, once');
  same(w, 'a career with every legendary pod');
  for (const { id, body } of json(w.parked)) {
    check(!Bays.sellPod(w, id).ok && !Bays.stripPod(w, id).ok, `${body} was sold or stripped`);
    Bays.switchPod(w, id);
    for (const slot of SLOT_KEYS) {
      const spare = Garage.addItem(w, { slot, part: slot === 'water' ? 'wet' : BASE_PARTS[slot], cond: 1 }), open = LEGEND_SLOTS.includes(slot);
      check(Career.canFit(w, slot, spare) === open && Career.fitPart(w, slot, spare.id) === open, `${body}: ${slot} is ${open ? 'stuck' : 'loose'}`);
      if (slot === 'hull') w.items.pop();              // there is no such thing as a loose one
    }
    check(!Garage.spareItems(w).some((it) => it.bound), `${body}: a piece of it is on the rack`);
  }
  same(w, 'a career with changed legendary pods');
  const thief = json(w);
  for (const p of [thief, ...thief.parked]) p.fitted.hull = 'p1';
  const caught = Career.sanitizeCareer(thief);
  check(tidy(caught) && Bays.allPods(caught).every(({ id, body }) => !body || Garage.fittedItem(Bays.viewOf(caught, id), 'hull').part === LEGENDS[body].parts.hull), 'a tampered legendary pod lost its own hull');
  // A crash wears its body out, but never scraps it.
  for (let k = 0; k < 12; k++) Career.applyDamage(w, { end: broken, wrecked: 'cockpit' }, () => 0.99);
  check(Garage.fittedItem(w, 'hull'), 'a crash scrapped part of a legendary pod');

  // Racing for one: the fee, the damage, no prize money, and the pod if you win.
  const r = rich(1000);
  check(Career.openChallenges(r).length === ids.filter((id) => LEGENDS[id].challenge).length && !Career.enterChallenge(r, 'meridian').ok, 'the wrong pods will race you');
  check(!Career.enterChallenge(r, 'nightglass').ok && r.credits === 1000, 'a try was had for too little');
  check(Career.enterChallenge(r, 'kettle').ok && r.credits === 1000 - LEGENDS.kettle.challenge.fee, 'a try costs the wrong amount');
  const lost = Career.settleChallenge(r, 'kettle', { won: false, end: broken }, () => 0.5);
  check(!lost.won && lost.damage.worn.length && !r.parked.length && r.races === 0, 'losing brought the pod, or no damage');
  const won = Career.settleChallenge(r, 'kettle', { won: true, end: broken }, () => 0.5);
  check(won.won && Bays.hasLegend(r, 'kettle') && !Career.openChallenges(r).includes('kettle') && r.credits === 1000 - LEGENDS.kettle.challenge.fee, 'winning did not bring the pod, or brought money');
  // Guests: only where they like it, one race in five, and never one you have.
  let came = 0;
  for (let k = 0; k < 2000; k++) came += Number(!!Career.legendGuest(r, 'desert'));
  check(came > 300 && came < 500, `a guest came to ${came} races of 2000`);
  check(!Career.legendGuest(w, 'desert', () => 0) && Career.legendGuest(r, 'leapfrog', () => 0) === null && Career.legendGuest(rich(), 'leapfrog', () => 0)?.name === LEGENDS.kettle.name, 'the wrong guest came');

  // Prizes that are whole pods: the Meridian also for a career that won the Grand Championship before it was the prize.
  const champion = json(rich(0));
  champion.season.won = [{ season: 1, title: 'grand-championship' }, { season: 1, title: 'long-road' }];
  champion.prizes = { given: ['grand-championship'], owed: [] };
  const crowned = Career.sanitizeCareer(champion);
  check(Bays.hasLegend(crowned, 'meridian') && parked(crowned, 'Grey Ghost') && crowned.bays === 2 && Garage.spareItems(crowned).length === 0, 'a whole pod prize did not come whole');
  same(crowned, 'a champion\'s career');

  // Works drives: top leagues only, earned, inside the limit and every championship's rule, and handed back.
  const inLeague = (league, place = 2) => {
    const k = Career.newCareer(3), from = k.season.leagues[0], to = k.season.leagues[league];
    [from[from.indexOf(YOU)], to[0]] = [to[0], YOU];
    Object.assign(k.season, { n: 2, calendar: plainCalendar(league), last: { n: 1, league, place, to: league, bonus: 0 } });
    return Object.assign(Career.sanitizeCareer(json(k)), { credits: 20000 });
  };
  const offers = (k) => Deals.makerOffers(k).map((o) => o.works);
  check(offers(inLeague(2)).every((o) => o === null) && offers(inLeague(3, 9)).every((o) => o === false) && offers(inLeague(3)).every((o) => o === true), 'works drives are on offer to the wrong pilots');
  check(!Deals.signDeal(inLeague(2), 'garrison', 'works').ok && !Deals.signDeal(inLeague(3, 9), 'garrison', 'works').ok, 'a works drive was had without earning it');
  const limit = Season.LEAGUES[3].limit;
  for (const maker of Object.keys(Deals.WORKS_DRIVES)) {
    for (const rule of [null, ...CUPS.map((cup) => cup.rule).filter(Boolean)]) {
      const spec = Deals.worksSpec(maker, rule), rating = ratingAsNew(spec);
      check(rating <= limit && (rule || rating >= limit - 10), `${maker}'s works pod rates ${rating} against a limit of ${limit}${rule ? ` with: ${rule.text}` : ''}`);
      check(!entryFaults(spec, { rule, limit }).length, `${maker}'s works pod may not enter with: ${rule?.text}`);
    }
    const k = inLeague(3), before = json({ fitted: k.fitted, items: k.items });
    check(Deals.signDeal(k, maker, 'works').ok && k.pod.works === maker && k.parked[0].name === Garage.FIRST_POD && tidy(k), `${maker}'s works pod is not on the stands`);
    same(k, `a career with ${maker}'s works pod`);
    check(!Bays.switchPod(k, k.parked[0].id).ok && !Bays.sellPod(k, k.pod.id).ok && SLOT_KEYS.every((slot) => Deals.isSealed(k, slot)), `${maker}'s works pod can be swapped or taken apart`);
    Career.settleRace(k, { place: 4, out: false, win: 300, track: 'desert', end: broken }, { rand: () => 0.5, shopSeed: 5 });
    check(Garage.fixCost(k) === 0 && podRating(Garage.garageSpec(k)) === ratingAsNew(Garage.garageSpec(k)), `${maker} does not put its pod right`);
    check(Deals.leaveDeal(k).ok && k.pod.name === Garage.FIRST_POD && !k.parked.length && JSON.stringify({ fitted: k.fitted, items: k.items }) === JSON.stringify(before), `${maker}'s works pod did not go back`);
  }
  const lender = inLeague(3);
  Deals.signDeal(lender, 'vellani', 'works');
  const kept = Career.sanitizeCareer({ ...json(lender), deal: null });
  check(!kept.pod.works && !kept.parked.length && kept.items.every((it) => !it.loan), 'a works pod was kept with no deal');
  const flies = inLeague(3);
  Bays.giveLegend(flies, 'heron');
  Bays.switchPod(flies, flies.parked[0].id);
  check(!Deals.signDeal(flies, 'garrison', 'parts').ok && Deals.signDeal(flies, 'garrison', 'cash').ok, 'a legendary pod got a maker\'s parts, or no cash');

  // Saves from before there were pods.
  const before = json(Career.newCareer(3));
  for (const key of ['pod', 'parked', 'bays']) delete before[key];
  delete before.shop.podGone;
  const now = Career.sanitizeCareer(before);
  check(now.pod.name === Garage.FIRST_POD && now.bays === 1 && !now.parked.length && Career.canRace(now), 'an older save does not load');
  return errors.map((e) => `pods: ${e}`);
}

/** One-off machines (shared/kitMash.js) and the used lot that sells them (usedLot.js). */
function lotChecks() {
  const errors = [];
  const check = (ok, what) => { if (!ok) errors.push(what); };
  const json = (v) => JSON.parse(JSON.stringify(v)), text = JSON.stringify;
  const limits = Season.LEAGUES.map((l) => l.limit ?? 610);

  // Any seed: a sound machine at its rating, whose cockpit is the hull it has, from three makers. The same one every time.
  for (let seed = 1; seed <= 60; seed++) {
    const league = seed % 5, target = limits[league] - seed % 40, racer = seed % 3 ? null : RACERS[seed % RACERS.length];
    const from = racer && { kit: KITBASHES[racer.kit], paint: racer.paint }, { name, spec, makers } = mash(seed, { target, league, from }), { kit, parts } = spec;
    const reach = Math.min(target, sensibleRating(PARTS.hull[parts.hull].maker));      // a hull that is out of date in its league only goes so high
    check(Math.abs(ratingAsNew(spec) - reach) <= 4, `machine ${seed} rates ${ratingAsNew(spec)}, not ${reach}`);
    check(new Set(makers).size === 3 && PARTS.hull[parts.hull].maker === makerOfBody(kit.body) && kit.engines[0].intake !== kit.engines[1].intake, `machine ${seed} is not a mix, or has a cockpit that isn't its hull`);
    check(SLOT_KEYS.every((slot) => parts[slot] === 'none' || isSold(slot, parts[slot])) && text(sanitizeSpec(json(spec))) === text(spec), `machine ${seed} is not safe to race`);
    check(name.length <= 24 && (!racer || (kit.body === from.kit.body && spec.livery.number === racer.number)), `machine ${seed} has too long a name, or isn't the racer's`);
    if (seed < 4) check(text(mash(seed, { target, league, from })) === text({ name, spec, makers }), `machine ${seed} is different the second time`);
  }
  check([null, 'posy', {}, { body: 'nope', engines: [{}, {}] }, { body: 'lorry', engines: [{ intake: 'hen' }, null] }].every((raw) => cleanRecipe(raw) === null), 'nonsense was taken for a recipe');
  const wild = cleanRecipe({ ...json(mash(1, { target: 500 }).spec.kit), paint: 'url(x)', bits: [['gnome', 99, 1e9, 50, null], ['x']] });
  check(/^#/.test(wild.paint) && wild.bits.every(([, spot, turn, size]) => spot === 0 && turn <= 360 && size <= 1.1), 'a wild recipe was not made safe');

  // On the lot: whole, worn, inside the league's limit, and never worth buying only to fix and sell.
  for (let seed = 1; seed <= 25; seed++) {
    const c = Career.newCareer(seed);
    check(c.lot.length === Lot.LOT_SIZE && new Set(c.lot.map((m) => m.id)).size === Lot.LOT_SIZE, `lot ${seed} is not full`);
    const cards = c.lot.map(Lot.lotMachine), own = (what) => new Set(cards.map(what)).size === cards.length;
    check(own((m) => m.name.split(' ')[0]) && own((m) => m.seller) && own((m) => makerOfBody(m.spec.kit.body)), `lot ${seed} has two of a kind: ${cards.map((m) => `${m.name}, ${m.seller}`).join('; ')}`);
    for (const entry of c.lot) {
      entry.league = seed % 5;
      const g = Object.assign(json(c), { credits: 100000, bays: 2 }), { name, spec, conds, story, price, fix } = Lot.lotMachine(entry);
      check(ratingAsNew(spec) <= limits[entry.league] && podRating(spec) < ratingAsNew(spec), `${name} may not race in its league, or is as new`);
      check(Lot.buyUsed(g, entry.id).ok && g.credits === 100000 - price && g.lot.length === 2 && !Lot.buyUsed(g, entry.id).ok, `${name} was sold twice, or for the wrong price`);
      const id = g.parked[0].id, view = Bays.viewOf(g, id), mine = Garage.garageSpec(view);
      check(Career.canRace(view) && text(mine.kit) === text(spec.kit) && text(mine.parts) === text(spec.parts) && podRating(mine) === podRating(sanitizeSpec(spec)) && g.parked[0].story === story, `${name} is not what was on the lot`);
      check(Garage.fixCost(view) === fix, `fixing ${name} costs ${Garage.fixCost(view)}, not ${fix}`);
      const before = Bays.podSellPrice(g, id);
      for (const it of g.items) if (Object.values(g.parked[0].fitted).includes(it.id)) it.cond = 1;
      check(before < price && Bays.podSellPrice(g, id) < price + fix && Object.values(conds).every((k) => k >= 0.45 && k < 1), `${name} sells at a profit`);
    }
  }

  // Through the season: one goes and one comes with each new set of ads, and none is back after loading.
  const c = Object.assign(Career.newCareer(5), { credits: 100000, bays: 3 });
  const same = (what) => check(text(Career.sanitizeCareer(json(c))) === text(c), `${what} does not load the same`);
  const seen = new Set(c.lot.map((m) => m.id));
  for (let turn = 0; turn < 8; turn++) {
    const [first] = c.lot, was = c.lot.length, left = Lot.racesLeft(c, first);
    check(left === Garage.SHOP_RESTOCK_RACES, `the next to go is here for ${left} races`);
    for (let k = 0; k < Garage.SHOP_RESTOCK_RACES; k++) Career.settleRace(c, { loaner: true, place: 6, out: false, win: 100, track: 'desert' }, { shopSeed: 100 + turn });
    check(c.lot.length === was && !c.lot.includes(first) && !c.lot.some((m) => m.id === first.id), 'the oldest machine is still on the lot');
    for (const m of c.lot) seen.add(m.id);
    const sellers = c.lot.map((m) => m.from).filter(Boolean);
    check(new Set(sellers).size === sellers.length && sellers.every((id) => Season.leagueOf(c.season, id) === 0), 'a rival sells two, or is from another league');
  }
  check(seen.size === Lot.LOT_SIZE + 8, `${seen.size} machines were ever on the lot`);
  same('a career with a lot');
  Lot.buyUsed(c, c.lot[1].id);
  Bays.switchPod(c, c.parked[0].id);
  same('a career with a machine off the lot');
  check(c.lot.length === 2 && Garage.garageSpec(c).kit, 'the machine lost its looks on the stands');
  Lot.turnLot(c);
  check(c.lot.length === 2, 'the gap was filled by more than one');
  Lot.turnLot(c);
  const { lot, ...before } = json(c);
  check(Career.sanitizeCareer(before).lot.length === Lot.LOT_SIZE, 'an older career has no lot');
  check(Career.sanitizeCareer({ ...before, lot: [null, { seed: 'x' }, { ...lot[0], from: 'nobody' }, { ...lot[0], league: 9 }] }).lot.length === 0, 'nonsense was put on the lot');
  return errors.map((e) => `used lot: ${e}`);
}

function presetChecks() {
  const bad = Object.entries(PRESETS).filter(([, spec]) => JSON.stringify(sanitizeSpec(spec)) !== JSON.stringify(spec));
  console.log(`\nPresets: ${Object.keys(PRESETS).length}, ${bad.length ? 'invalid: ' + bad.map(([n]) => n).join(', ') : 'all valid'}`);
  return bad.map(([name]) => `preset ${name} is not a valid spec`);
}

/**
 * AI drivers: the racing line stays on the road and clear of the rocks, and each difficulty is quicker
 * than the one below it. Each pod races alone (a time trial), so pods getting in each other's way
 * don't blur the order.
 */
function aiChecks() {
  const errors = [];
  /** How far past the road's edge the line is at a sample (less than 0: inside). The mouth of a shortcut is as wide as the main track it opens into. */
  const pastEdge = (route, i, o) => {
    const past = (road, at) => Math.max(at - road.hi, road.lo - at), own = past(roadAt(route.id, i), o);
    const s = shortcuts.find((r) => r.id === route.id), p = route.pts[i];
    if (!s) return own;
    const q = nearestOnRoute(track, p.x + p.nx * o, p.y + p.ny * o, i < route.count / 2 ? s.entry : s.exit, 60);
    return Math.min(own, past(roadAt(0, q.index), q.lateral));
  };
  for (const route of routes) {
    const line = lineOf(route.id);
    // Inside the road at every sample: wall to wall, or an open course's marked course (roadAt).
    let worst = -Infinity, at = 0;
    line.offset.forEach((o, i) => { const over = pastEdge(route, i, o); if (over > worst) { worst = over; at = i; } });
    if (worst > -2) errors.push(`${route.name}: racing line within ${(-worst).toFixed(1)} of the road's edge at sample ${at}`);
    for (const o of [...obstacles, ...rockfalls].filter((r) => r.route === route.id && !r.jumpable)) {
      if (Math.abs(line.offset[o.index] - o.lateral) < o.radius + 3) errors.push(`${route.name}: racing line runs into a rock`);
    }
  }
  const times = {};
  for (const difficulty of Object.keys(DIFFICULTIES)) {
    const [pod] = setupRace([{ name: 'Solo', spec: PRESETS['Redline Special'] }], trackInfo.id, difficulty);
    pods.splice(0, pods.length, pod);
    pod.ai = { ...pod.ai, difficulty };
    pod.autodrive = true;
    while (pod.active && race.time < 800) simStep(FIXED_DT);
    drainEvents();
    times[difficulty] = pod.finishTime;
    if (!pod.finished) errors.push(`${difficulty} AI didn't finish alone (${pod.dnf ?? 'timed out'})`);
  }
  console.log(`
${trackInfo.name}, AI alone: ${Object.entries(times).map(([d, t]) => `${d} ${formatTime(t)}`).join(', ')}`);
  if (!(times.hard < times.normal && times.normal < times.easy)) errors.push('difficulties not in order of pace');
  return errors.map((e) => `${trackInfo.name} AI: ${e}`);
}

/**
 * Pods keep clear of each other: two locked together come apart, a pod goes round a slower one without
 * touching it (or waits behind on Easy), a whole race has little contact, and shoves are left to rough drivers.
 */
function contactChecks() {
  const was = trackInfo.id;
  const errors = [];
  const gapOf = (a, b) => Math.min(...podBars(a).flatMap((p) => podBars(b).filter((q) => p.part !== 'coupling' && q.part !== 'coupling').map((q) => barGap(p, q))));
  const touching = (a, b) => gapOf(a, b) < 0.1;
  /** Two pods racing on the straight, the second placed relative to the first. human: the first is a player holding this throttle. */
  const pair = (back, side, seconds, { speed = 70, lead = speed, difficulty = 'normal', human = null } = {}) => {
    setupRace([{ name: 'A', spec: PRESETS['Redline Special'] }, { name: 'B', spec: PRESETS['Redline Special'] }], 'flats', difficulty);
    pods.splice(0, pods.length, ...pods.filter((p) => p.human));
    race.phase = 'racing'; race.countdown = 0; race.time = 1;
    const at = startIndex, p = track.pts[at];
    pods.forEach((pod, i) => {
      const v = i ? speed : lead;
      Object.assign(pod, { autodrive: i > 0 || human == null, x: p.x - p.tx * back * i + p.nx * side * i, y: p.y - p.ty * back * i + p.ny * side * i, heading: p.angle, vx: p.tx * v, vy: p.ty * v, trackIndex: at, routeIndex: at, progress: 0 });
      pod.ai = { ...pod.ai, difficulty };
      pod.levers.left = pod.levers.right = pod.levers.base = i || human == null ? 0.9 : human;
      pod.components.engineL.spool = pod.components.engineR.spool = 0.9;
    });
    let touch = 0, last = 0, hardest = 0;
    for (let t = 0; t < seconds; t += FIXED_DT) {
      simStep(FIXED_DT, new Map([[pods[0].id, IDLE_INPUT]]));
      for (const e of drainEvents()) if (e.type === 'impact' && e.kind === 'pod') hardest = Math.max(hardest, e.strength);
      if (touching(pods[0], pods[1])) { touch += FIXED_DT; last = t; }
    }
    return { touch, last, hardest, gained: pods[1].progress - pods[0].progress };
  };
  // Locked: the second one's nose in the gap between the first one's engines and cockpit, either side.
  let longest = 0;
  for (const side of [-3.6, 3.6]) for (const speed of [40, 70, 90]) longest = Math.max(longest, pair(4, side, 5, { speed }).last);
  if (longest > 3) errors.push(`two pods locked together were still touching after ${longest.toFixed(1)} s`);
  // A slower player dead ahead: round it, no contact.
  const round = pair(40, 0.5, 5, { speed: 90, lead: 60, human: 0.45 });
  if (round.touch > 0) errors.push(`ran into a slower player ahead (${round.touch.toFixed(2)} s of contact)`);
  // And past them. How soon hangs on a hair (which side it picks), so from several starts and not one.
  const starts = [30, 40, 50].flatMap((back) => [-1.5, 0.5, 3].map((side) => pair(back, side, 8, { speed: 90, lead: 60, human: 0.45 }).gained));
  if (starts.filter((gained) => gained > 0).length < starts.length - 1) errors.push(`got past a slower player from only ${starts.filter((gained) => gained > 0).length} of ${starts.length} starts`);
  const easy = pair(40, 0.5, 5, { speed: 75, lead: 60, human: 0.45, difficulty: 'easy' });
  if (easy.touch > 0) errors.push(`Easy: ran into a slower player ahead (${easy.touch.toFixed(2)} s of contact)`);
  // Leaning on each other, held there by both drivers: nothing goes deeper than a scrape.
  const straight = (place) => {
    setupRace([{ name: 'A', spec: PRESETS['Redline Special'] }, { name: 'B', spec: PRESETS['Hazard Pay'] }], 'salt-mile');
    pods.splice(0, pods.length, ...pods.filter((p) => p.human));
    race.phase = 'racing'; race.countdown = 0; race.time = 1;
    const p = track.pts[40];
    pods.forEach((pod, i) => {
      const { ahead = 0, side = 0, z = 0, heading = 0 } = i ? place : {};
      Object.assign(pod, { x: p.x + p.tx * ahead + p.nx * side, y: p.y + p.ty * ahead + p.ny * side, z, heading: p.angle + heading, vx: p.tx * 70, vy: p.ty * 70, trackIndex: 40, routeIndex: 40, progress: 0 });
    });
    return pods;
  };
  let deepest = 0;
  for (const heading of [-0.15, 0.15, 0.4, -0.4]) for (const ahead of [-7, 0, 7]) {
    const [a, b] = straight({ side: -9 * Math.sign(heading), ahead, heading });
    for (let t = 0; t < 3; t += FIXED_DT) {
      for (const pod of [a, b]) { pod.x += pod.vx * FIXED_DT; pod.y += pod.vy * FIXED_DT; }
      const lean = 20 * Math.sign(heading) * FIXED_DT, { nx, ny } = track.pts[40];
      b.vx += nx * lean; b.vy += ny * lean;
      collidePods(a, b);
      deepest = Math.max(deepest, -gapOf(a, b));
    }
    drainEvents();
  }
  // Touching never adds spin or speed: two pods already in contact, moving and turning any way at all.
  for (let i = 0; i < 400; i++) {
    const any = (most) => (Math.random() * 2 - 1) * most;
    const [a, b] = straight({ ahead: any(9), side: any(6), heading: any(0.8) });
    collidePods(a, b);                                       // they meet: this one may bounce and twist them
    for (const pod of [a, b]) { pod.vx += any(15); pod.vy += any(15); pod.angVel = any(2); }
    // The speed of the parts shoved out of place counts too (podGive.js).
    const energy = () => [a, b].reduce((sum, pod) => {
      const across = pod.vy * Math.cos(pod.heading) - pod.vx * Math.sin(pod.heading);
      const parts = ['engineL', 'engineR', 'cockpit'].reduce((s, part) => s + shareOf(part) * pod.give[part].v * (pod.give[part].v + 2 * across), 0);
      return sum + podMass(pod) * (pod.vx ** 2 + pod.vy ** 2 + parts);
    }, 0);
    const before = energy() + 16 * (podMass(a) * a.angVel ** 2 + podMass(b) * b.angVel ** 2), spins = [Math.abs(a.angVel), Math.abs(b.angVel)];
    collidePods(a, b);
    if (energy() > before * 1.0001) errors.push(`touching added speed (${before.toFixed(0)} to ${energy().toFixed(0)})`);
    if (Math.abs(a.angVel) > spins[0] + 1e-9 || Math.abs(b.angVel) > spins[1] + 1e-9) errors.push('touching made a pod spin faster');
  }
  drainEvents();
  // Shoved sideways, the part that was hit goes first and the pod after it, no further than its cable lets it, and then it comes back.
  {
    const [a, b] = straight({ side: 6.2 });
    a.vy += track.pts[40].ny * 12; a.vx += track.pts[40].nx * 12;
    let most = 0;
    for (let t = 0; t < 4; t += FIXED_DT) {
      simStep(FIXED_DT);
      most = Math.max(most, Math.abs(b.give.engineL.y));
    }
    if (most < 0.1 || most > mostGive()) errors.push(`an engine shoved by another pod went ${most.toFixed(2)} out of its place`);
    for (let t = 0; t < 2; t += FIXED_DT) stepGive(b, FIXED_DT);      // on its own now
    if (Math.abs(b.give.engineL.y) > 0.02) errors.push('a shoved engine never came back into place');
  }
  // The three tangles: their cockpit between your engines, yours between theirs, an engine beside a cockpit. One tap on slide
  // catch and you are out, for some heat, and not again straight away. Rivals work it out for themselves. If nobody does anything they still come apart.
  for (const [ahead, side] of [[-6.4, 0], [6.4, 0], [-4.6, 2.4]]) for (const who of ['tap', 'rival', 'nobody']) {
    let slow = 0, tries = 10;
    for (let i = 0; i < tries; i++) {
      const [a, b] = straight({ ahead, side: side + (Math.random() - 0.5) * 0.4 });
      b.ai.difficulty = 'normal';
      b.human = who !== 'rival';
      let kicks = 0, free = 0, heat = 0, tapped = false;
      for (let t = 0; t < 5; t += FIXED_DT) {
        // Both flat out and shoving against each other, as two people wanting the same bit of road do.
        const shove = Math.sign(side || 1) * 0.3, held = who === 'tap' && t > 0.4 && t < 0.5;
        const drive = (balance, slideCatch = false) => ({ ...IDLE_INPUT, mode: 'sticks', leverL: 1, leverR: 1, balance, slideCatch });
        if (held && !tapped) { tapped = true; heat = b.components.engineL.heat; }
        simStep(FIXED_DT, new Map([[a.id, drive(shove * (t < 1 ? 1 : 0))], [b.id, drive(-shove * (t < 1 ? 1 : 0), held)]]));
        for (const e of drainEvents()) if (e.type === 'kick') {
          kicks++;
          if (who === 'tap' && !(b.components.engineL.heat > heat + tuning.kickHeat * 0.8 && b.kick.rest > tuning.kickRest * 0.9)) errors.push('kicking free cost nothing');
        }
        if (tangled(a, b)) free = t;
      }
      if (who === 'tap' && kicks !== 1) errors.push(`one tap in a tangle kicked ${kicks} times`);
      if (free > (who === 'tap' ? 1.6 : 4)) slow++;
    }
    if (slow > tries * 0.2) errors.push(`tangled ${ahead}, ${side} (${who}): ${slow} of ${tries} took too long to come apart`);
  }
  // Tucked in close but touching nothing, a rival keeps its place there.
  {
    const [, b] = straight({ ahead: -6.8 });
    b.human = false;
    updateTangles(pods, 1); updateTangles(pods, 1);
    if (aiKicks(b, 0.4)) errors.push('a rival tucked in behind, touching nobody, wants to kick');
  }
  // Tucked in behind a pod at race speed with the throttles held and nobody steering, its engines stalling as they will:
  // it may twitch, but isn't swung right round with its engines in the other's (over a third were).
  let swung = 0;
  const TUCKED = 60;
  for (let i = 0; i < TUCKED; i++) {
    const [a, b] = straight({ ahead: -6.5, side: [-3.6, 0, 3.6][i % 3] + (Math.random() - 0.5) * 0.8 });
    const line = track.pts[40].angle;
    for (const pod of [a, b]) {
      pod.vx *= 110 / 70; pod.vy *= 110 / 70;
      pod.levers.base = pod.levers.left = pod.levers.right = pod === a ? 0.9 : 1;
      for (const e of [pod.components.engineL, pod.components.engineR]) e.spool = e.power = 0.9;
    }
    let most = 0;
    for (let t = 0; t < 4; t += FIXED_DT) {
      simStep(FIXED_DT, new Map([[a.id, { ...IDLE_INPUT, mode: 'assisted' }], [b.id, { ...IDLE_INPUT, mode: 'sticksRaw', leverL: 1, leverR: 1 }]]));
      most = Math.max(most, Math.abs(wrapAngle(b.heading - line)));
    }
    if (most > Math.PI / 4) swung++;
  }
  drainEvents();
  if (swung > TUCKED * 0.12) errors.push(`${swung} of ${TUCKED} pods stalling behind another were swung past 45 degrees`);
  if (deepest > 0.3) errors.push(`pods leaning on each other went ${deepest.toFixed(2)} into each other`);
  // Room to tuck in: engines behind the other's, beside its cockpit, and one either side of it.
  for (const [ahead, side] of [[-6.8, 5.2], [-6.8, 0]]) {
    const [a, b] = straight({ ahead, side });
    if (touching(a, b)) errors.push(`no room to tuck in ${-ahead} behind, ${side} to the side`);
  }
  // Coming down on a pod: it bounces off to the side with no jump sideways, both feel it, and the one below stays down.
  // Many times each: the engines' shaking makes every landing a little different. Never left sitting on top.
  for (const [ahead, side] of [[0, 2.35], [0, 0], [-6.4, 0.4], [-3.2, 1.9], [3, -1]].flatMap((at) => Array(20).fill(at))) {
    const [a, b] = straight({ ahead, side, z: 8 });
    let jumped = 0, hit = 0;
    for (let t = 0; t < 6; t += FIXED_DT) {
      const was = [b.x - a.x, b.y - a.y];
      simStep(FIXED_DT);
      jumped = Math.max(jumped, Math.hypot(b.x - a.x - was[0], b.y - a.y - was[1]));
      for (const e of drainEvents()) if (e.type === 'impact' && e.kind === 'pod') hit = Math.max(hit, e.strength);
    }
    if (jumped > 0.6) errors.push(`landing on a pod at ${ahead}, ${side} moved it ${jumped.toFixed(1)} in one step`);
    if (hit < 6 && ahead === 0) errors.push(`landing on a pod at ${ahead}, ${side} was not felt`);
    if (a.z !== 0 || b.z !== 0) errors.push(`landing on a pod at ${ahead}, ${side} left one up in the air`);
  }
  // With their engines off they knock into each other wherever they lie, are never left in one another, and never move faster for it.
  for (const [ahead, side, speed] of [[-30, 1, 70], [-14, 3, 60], [-20, -2, 40]]) {
    const [a, b] = straight({ ahead, side });
    a.vx = a.vy = 0;
    b.vx *= speed / 70; b.vy *= speed / 70;
    a.shutDown(); b.shutDown();
    let knocks = 0, deep = 0;
    for (let t = 0; t < 5; t += FIXED_DT) {
      simStep(FIXED_DT);
      for (const e of drainEvents()) if (e.type === 'impact' && e.kind === 'pod') knocks++;
      deep = Math.max(deep, -gapOf(a, b));
      if (Math.max(a.speed, b.speed) > speed + 1) errors.push('two sliding pods knocked each other faster');
    }
    if (!knocks || deep > 0.8) errors.push(`a pod sliding into one on the ground at ${speed}: ${knocks} knocks, ${deep.toFixed(2)} into it`);
    if (Number.isFinite(b.touchSpeed)) errors.push('a pod stopped by another never came down');
  }
  // Flying over one: one hop, clear of it, a soft landing, whatever the speed, turning or not. The one below stays put.
  for (const [speed, turn] of [[110, 0], [110, 1.2], [40, 0], [8, 0]]) {
    const [a, b] = straight({ ahead: -20 });
    a.vx = a.vy = 0; a.shutDown();
    b.vx *= speed / 70; b.vy *= speed / 70; b.angVel = turn;
    const whole = podCondition(b);
    let hops = 0, high = 0, down = false;
    for (let t = 0; t < 4 && !down; t += FIXED_DT) {
      b.vx += Math.cos(b.heading) * Math.max(0, speed - b.speed); b.vy += Math.sin(b.heading) * Math.max(0, speed - b.speed);
      simStep(FIXED_DT);
      high = Math.max(high, b.z);
      for (const e of drainEvents()) { if (e.type === 'hop') hops++; if (e.type === 'land') down = true; }
    }
    if (hops !== 1 || !down || high < 0.5 || high > 2) errors.push(`over a downed pod at ${speed}: ${hops} hops, ${high.toFixed(1)} high, ${down ? 'came down' : 'never came down'}`);
    if (podCondition(b) < whole || a.speed > 0.1) errors.push(`hopping over a downed pod at ${speed} hurt or moved somebody`);
  }
  // Clear over it: nothing.
  const [under, over] = straight({ z: 2.5 });
  collidePods(under, over);
  if (drainEvents().length || under.vx !== over.vx) errors.push('a pod flying over another touched it');
  // Every starting grid has room for the widest pods.
  for (const { id } of TRACKS) {
    setupRace([{ name: 'You', spec: PRESETS['Hazard Pay'] }], id, 'normal', { drivers: AI_DRIVERS.map((d) => ({ ...d, spec: PRESETS['Hazard Pay'] })) });
    const least = Math.min(...pods.flatMap((a, i) => pods.slice(i + 1).map((b) => gapOf(a, b))));
    if (least < 1) errors.push(`${id}: pods ${least.toFixed(1)} apart on the grid`);
  }
  // A whole race: seconds each pair of AI pods spends touching, added up.
  setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], 'flats');
  for (const pod of pods) pod.autodrive = true;
  let contact = 0;
  for (; race.time < 60;) {
    simStep(FIXED_DT);
    if (race.phase === 'countdown') continue;
    pods.forEach((a, i) => pods.slice(i + 1).forEach((b) => { if (a.state === 'racing' && b.state === 'racing' && Math.abs(a.z - b.z) < 2 && touching(a, b)) contact += FIXED_DT; }));
  }
  drainEvents();
  if (contact > 5) errors.push(`${contact.toFixed(1)} s of contact in the first minute of a race`);
  console.log(`\n=== Contact ===\n  locked pair apart after ${longest.toFixed(1)} s at most, first minute of a race ${contact.toFixed(1)} s touching`);
  loadTrack(was);
  return errors.map((e) => `contact: ${e}`);
}

/**
 * The left hand's systems: fuel map and the cooler's live target heat. Rich must be a little faster,
 * hotter and thirstier than normal, lean the reverse, the effect must stay modest, and it must never turn
 * the pod. The settings arrive in a human's input (also over the LAN) and the AI picks maps itself.
 */
function systemsChecks() {
  const errors = [];
  // Vents jammed open (little heat, so little heat bonus) for the map's own push; shut for its heat.
  const run = (map, vents = 1) => withVentsJammed(vents, (jam) => {
    const pod = jam(new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} }));
    pod.fuelMap = map;
    const fuel0 = pod.fuel;
    for (let t = 0; t < 20; t += FIXED_DT) stepPodPhysics(pod, { left: 1, right: 1, boost: false }, FIXED_DT);
    return { speed: pod.speed, heat: pod.components.engineL.heat, burn: fuel0 - pod.fuel, spin: Math.abs(pod.angVel) };
  });
  const r = Object.fromEntries(FUEL_MAPS.map((m) => [m, { ...run(m), heat: run(m, 0).heat }]));
  console.log(`
=== Fuel map ===
${FUEL_MAPS.map((m) => `  ${m}: 20 s full dry speed ${r[m].speed.toFixed(1)} (vents open), heat ${r[m].heat.toFixed(3)} (vents shut), burn ${r[m].burn.toFixed(2)}`).join('\n')}`);
  if (!(r.rich.speed > r.normal.speed && r.normal.speed > r.lean.speed)) errors.push('fuel map: rich should be fastest, lean slowest');
  if (!(r.rich.heat > r.normal.heat && r.normal.heat > r.lean.heat)) errors.push('fuel map: rich should run hottest, lean coolest');
  if (!(r.rich.burn > r.normal.burn && r.normal.burn > r.lean.burn)) errors.push('fuel map: rich should burn most, lean least');
  if (r.rich.speed / r.lean.speed > 1.06) errors.push(`fuel map: rich vs lean speed gap ${(r.rich.speed / r.lean.speed).toFixed(3)} is more than modest`);
  if (Math.max(r.rich.spin, r.lean.spin) > 1e-9) errors.push('fuel map turns the pod');

  // Input: settings are applied as sent, kept when not sent, and cleaned up from the network.
  const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
  const built = heatTargetOf(pod);
  applySystemsInput(pod, sanitizeInput({ fuelMap: 'rich', heatTarget: 0.45 }));
  if (pod.fuelMap !== 'rich' || heatTargetOf(pod) !== 0.45) errors.push('systems input not applied');
  applySystemsInput(pod, IDLE_INPUT);
  if (pod.fuelMap !== 'rich' || heatTargetOf(pod) !== 0.45) errors.push('idle input reset the systems');
  const lan = sanitizeInput({ fuelMap: 'nitro', heatTarget: 5 });
  if (lan.fuelMap !== null || lan.heatTarget !== 0.85) errors.push('LAN input does not clean the fuel map / heat target');
  if (sanitizeInput({ heatTarget: 'x' }).heatTarget !== null) errors.push('LAN input accepts a non-number heat target');
  pod.reset(0, 0);
  if (pod.fuelMap !== 'normal' || heatTargetOf(pod) !== built) errors.push('a new race does not reset the systems');
  return errors;
}

/** Every step of the AI's skill is quicker than the one below on a twisty track, and only those good enough turn on the inside engine's air brakes. */
function aiSkillChecks() {
  const errors = [], laps = [], turned = {};
  for (const level of ['easy', 'club', 'normal', 'pro', 'hard', 'expert', 'ace']) {
    const [pod] = setupRace([{ name: 'Solo', spec: PRESETS['Redline Special'] }], 'foundry', level);
    pods.splice(0, pods.length, pod);
    pod.ai = { ...pod.ai, difficulty: level };
    pod.autodrive = true;
    let wide = 0;
    while (pod.active && race.time < 400) { simStep(FIXED_DT); wide = Math.max(wide, Math.abs(pod.components.engineL.airBrake - pod.components.engineR.airBrake)); }
    drainEvents();
    if (!pod.finished) errors.push(`${level} AI didn't finish alone (${pod.dnf ?? 'timed out'})`);
    laps.push([level, pod.finishTime]); turned[level] = wide;
  }
  console.log(`  AI skill, Foundry alone: ${laps.map(([level, t]) => `${level} ${t?.toFixed(1)}`).join(', ')}`);
  for (let i = 1; i < laps.length; i++) if (!(laps[i][1] < laps[i - 1][1])) errors.push(`${laps[i][0]} AI is no quicker than ${laps[i - 1][0]}`);
  if (turned.easy > 0.05 || !(turned.hard > 0.5 && turned.ace > turned.hard)) errors.push(`AI turns on its air brakes wrongly: easy ${turned.easy.toFixed(2)}, hard ${turned.hard.toFixed(2)}, ace ${turned.ace.toFixed(2)}`);
  return errors;
}

/** AI fuel maps: with fuel to spare (Desert Canyon) the best run rich some of the way; Easy never does. */
function aiFuelMapChecks() {
  const errors = [];
  const share = {};
  for (const difficulty of ['easy', 'ace']) {
    const [pod] = setupRace([{ name: 'Solo', spec: PRESETS['Redline Special'] }], 'desert', difficulty);
    pods.splice(0, pods.length, pod);
    pod.ai = { ...pod.ai, difficulty };
    pod.autodrive = true;
    let rich = 0;
    while (pod.active && race.time < 400) { simStep(FIXED_DT); if (pod.fuelMap === 'rich') rich += FIXED_DT; }
    drainEvents();
    share[difficulty] = rich / race.time;
    if (!pod.finished) errors.push(`${difficulty} AI didn't finish alone with fuel maps (${pod.dnf ?? 'timed out'})`);
  }
  console.log(`  AI time on rich, Desert Canyon alone: easy ${(share.easy * 100).toFixed(0)}%, the best ${(share.ace * 100).toFixed(0)}%`);
  if (share.easy > 0) errors.push('Easy AI ran rich');
  if (share.ace < 0.2) errors.push('the best AI hardly runs rich with fuel to spare');
  return errors;
}

// Named on the command line, only those parts run (track ids, 'general', 'tournament', 'racers', 'reset', 'replay', 'school', 'setup'), so they can run side by side.
const only = process.argv.slice(2);
for (const name of only) if (!isTrackId(name) && !['general', 'tournament', 'racers', 'reset', 'replay', 'school', 'reversed', 'setup'].includes(name)) { console.error(`Unknown part: ${name}`); process.exit(1); }
const wanted = (part) => !only.length || only.includes(part);
const general = wanted('general');

const LAN_FIELD = ['P1', 'P2', 'P3', 'P4'];
const failures = !general ? [] : [
  ...contactChecks(),
  ...systemsChecks(),
  ...aiSkillChecks(),
  ...aiFuelMapChecks(),
  ...presetChecks(),
  ...garageChecks(), ...engineChecks(),
  ...hullChecks(),
  ...shopChecks(),
  ...careerChecks(),
  ...runningCostChecks(),
  ...dealChecks(), ...podChecks(), ...lotChecks(),
  ...seasonChecks(), ...calendarChecks(), ...seasonShapeChecks(), ...roadChecks(),
  ...entryRuleChecks(),
  ...buildChecks(),
  ...partEffectChecks(),
  ...waterChecks(),
  ...looseGlassChecks(),
  ...afterburnerChecks(),
  ...fuelChecks(),
  ...damageChecks(),
  ...aeroChecks(),
  ...wallWidthChecks(), ...hotZoneChecks(),
  ...coolerChecks(),
  ...steeringChecks(),
];
/**
 * Sprints: point to point, one run. The grid is abreast behind the start line, the finish records a
 * speed trap, and everyone stops in the run-off without reaching the barrier at the end.
 */
function sprintChecks() {
  const errors = [];
  if (!trackInfo.kinds.includes('sprint')) return errors;
  if (track.closed || raceLaps !== 1) errors.push('not an open, one-run track');
  setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }]);
  if (!pods.every((p) => p.progress < 0 && p.progress > -12)) errors.push('grid is not just behind the start line');
  const lanes = pods.map((p) => Math.round(p.y * 10)).sort();
  if (new Set(lanes).size !== pods.length) errors.push('two pods share a lane on the grid');
  for (const p of pods) p.autodrive = true;
  let t = 0;
  while (pods.some((p) => p.state === 'racing' || p.state === 'crashed') && t < 120) { simStep(FIXED_DT); t += FIXED_DT; }
  drainEvents();
  for (const p of pods) {
    if (!p.finished) { errors.push(`${p.name} did not finish`); continue; }
    if (!(p.trapSpeed > 70)) errors.push(`${p.name}: trap speed ${p.trapSpeed?.toFixed(0)} too low`);
    if (!(p.topSpeed >= p.trapSpeed)) errors.push(`${p.name}: top speed below trap speed`);
    if (p.state !== 'dead') errors.push(`${p.name} never stopped after the finish (${p.state})`);
    if (p.trackIndex > track.count - 15) errors.push(`${p.name} ran into the barrier at the end`);
  }
  const fastest = Math.max(...pods.map((p) => p.trapSpeed ?? 0));
  console.log(`  ${trackInfo.name}: everyone stopped after ${t.toFixed(1)} s, best trap ${fastest.toFixed(0)} u/s`);
  // A pod driven at the end barrier is stopped by it.
  const pod = pods[0];
  pod.reset(track.count - 3, 0);
  pod.vx = Math.cos(pod.heading) * 20; pod.vy = Math.sin(pod.heading) * 20;
  for (let k = 0; k < 120; k++) { stepPodPhysics(pod, { left: 0, right: 0 }, FIXED_DT); collideWithTrack(pod, true); }
  const end = track.pts[track.count - 1];
  if ((pod.x - end.x) * end.tx + (pod.y - end.y) * end.ty > 3) errors.push('the barrier at the end lets a pod through');
  drainEvents();
  return errors.map((e) => `sprint: ${e}`);
}

/** Where a pod can run straight on for 40 samples: no bend, rock, jump, fault or hazard on the main track. */
function clearStraight() {
  const things = [...obstacles, ...ramps, ...rockfalls].filter((o) => o.route === 0).map((o) => o.index)
    .concat(faults.filter((f) => f.route === 0).map((f) => f.index), [...gardens, ...vents].flatMap((g) => [g.from, g.to]));
  let best = 0, least = Infinity;
  for (let i = 0; i < N; i += 2) {
    if (things.some((k) => { const d = indexDelta(i, k); return d > -4 && d < 42; })) continue;
    // On an open course, the marked course and the ground beside it must run straight on too.
    if ([0, 10, 20, 30, 40].some((d) => Math.abs(courseHi[wrapIndex(i + d)] - courseHi[i]) > 1 || wallAt(track, wrapIndex(i + d), 1) < courseHi[i] + 17)) continue;
    const bend = Math.abs(wrapAngle(track.pts[wrapIndex(i + 40)].angle - track.pts[i].angle)) + Math.abs(wrapAngle(track.pts[wrapIndex(i + 20)].angle - track.pts[i].angle));
    if (bend < least - 1e-3) { least = bend; best = i; }
  }
  return best;
}

/**
 * Course hazards (hazards.js): a rock garden slows and wears a pod and there is clean road beside it, a vent
 * heats only while it blasts and only a pod on the ground, a falling rock wears a healthy pod without
 * destroying it, and the rock it leaves is solid until it crumbles.
 */
function hazardChecks() {
  if (!gardens.length && !vents.length && !rockfalls.length) return [];
  console.log(`\n=== Hazards: ${trackInfo.name} ===`);
  const fails = [];
  const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(`hazards (${trackInfo.name}): ${what}`); };
  const podAt = (index, lateral, speed = 0) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    const p = track.pts[index];
    Object.assign(pod, { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, heading: p.angle, vx: p.tx * speed, vy: p.ty * speed, trackIndex: index, routeIndex: index });
    pod.components.engineL.spool = pod.components.engineR.spool = 1;
    return pod;
  };
  const worst = (pod) => Math.min(...['engineL', 'engineR', 'cockpit'].map((k) => pod.components[k].integrity));

  for (const g of gardens) {
    const clean = roadAt(0, g.from + 2);
    const run = (lateral) => {
      const pod = podAt(g.from, lateral, 75);
      for (let t = 0; t < 0.8; t += FIXED_DT) { stepPodPhysics(pod, { left: 1, right: 1, boost: false }, FIXED_DT); collideWithTrack(pod, true); }
      drainEvents();
      return pod;
    };
    const through = run((g.lo + g.hi) / 2), round = run((clean.lo + clean.hi) / 2);
    check(through.speed < round.speed - 3 && worst(through) < 1 && worst(round) === 1 && !through.dnf,
      `garden at ${(g.from / N).toFixed(2)}: ${through.speed.toFixed(0)} and ${((1 - worst(through)) * 100).toFixed(1)}% wear through it, ${round.speed.toFixed(0)} and none round it`);
    check(clean.hi - clean.lo >= 16, `${(clean.hi - clean.lo).toFixed(0)} units of clean road beside it`);
  }

  for (const v of vents) {
    const middle = Math.round(v.from + indexDelta(v.from, v.to) / 2), pod = podAt(middle, (v.lo + v.hi) / 2);
    const on = [], off = [];
    for (let t = 0; t < v.period; t += 0.1) (ventAt(v, t).on ? on : off).push(inVent(pod, t));
    pod.z = 5;
    const flying = [0, 1, 2, 3, 4, 5, 6].some((t) => inVent(pod, t));
    pod.z = 0;
    check(on.length && off.length && on.every(Boolean) && !off.some(Boolean) && !flying, `vent at ${(v.from / N).toFixed(2)} blasts ${v.on} s in ${v.period}, and only a pod on the ground`);
    const heat = (vent) => {
      const p = podAt(middle, 0);
      for (let t = 0; t < 1; t += FIXED_DT) { p.vent = vent; stepPodPhysics(p, { left: 1, right: 1, boost: false }, FIXED_DT); }
      return p.components.engineL.heat;
    };
    check(heat(1) > heat(0) + 0.1, 'a blast heats the engines');
    const road = roadAt(0, middle);
    check(Math.max(road.hi - v.hi, v.lo - road.lo) >= 14, 'room to drive round it');
  }

  for (const r of rockfalls) {
    check(rockfallAt(r, 0).state === 'clear', `rockfall at ${(r.index / N).toFixed(2)}: clear on the grid`);
    // The moment it lands, on a healthy pod parked under it.
    let land = 1;
    while (!(rockfallAt(r, land).state === 'down' && rockfallAt(r, land - FIXED_DT).state === 'falling')) land += FIXED_DT;
    const under = podAt(r.index, r.lateral);
    under.state = 'racing';
    updateHazards([under], land, FIXED_DT);
    const landed = drainEvents().filter((e) => e.type === 'rockfall' && e.x === r.x && e.y === r.y).length;
    check(landed === 1 && worst(under) < 1 && !under.dnf, `a direct hit wears a healthy pod to ${(worst(under) * 100).toFixed(0)}%, never destroys it`);
    const into = (time) => {
      const pod = podAt(wrapIndex(r.index - 6), r.lateral, 40);
      let hits = 0;
      for (let t = 0; t < 0.5; t += FIXED_DT) {
        stepPodPhysics(pod, { left: 0.5, right: 0.5, boost: false }, FIXED_DT);
        collideWithObstacles(pod, true, time);
        hits += drainEvents().filter((e) => e.type === 'impact').length;
      }
      return hits;
    };
    check(into(land + 0.1) > 0 && into(land - FALL_TIME - 0.1) === 0, 'solid once it is down, nothing there before it falls');
    const road = roadAt(0, r.index);
    check(Math.max(road.hi - r.lateral, r.lateral - road.lo) - r.radius >= 18, 'room to get past it');
  }
  return fails;
}

/**
 * Open courses (Wreckers Basin): the walls never fold over another part of the course, rough ground
 * slows a pod and its stones wear the engines (only at speed), a missed gate holds the engines back,
 * the pit crew refuels and repairs, the pit lane limiter holds, the ravine shortcut pays, and the
 * new state survives a LAN snapshot.
 */
function openCourseChecks() {
  if (!openCourse) return [];
  console.log(`\n=== Open course: ${trackInfo.name} ===`);
  const fails = [];
  const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(`open course (${trackInfo.name}): ${what}`); };

  // Walls: a point on one wall must not be inside the corridor of another part of the course.
  let overlaps = 0;
  for (let i = 0; i < N; i += 3) for (const side of [-1, 1]) {
    const p = track.pts[i], w = wallAt(track, i, side) * side, x = p.x + p.nx * w, y = p.y + p.ny * w;
    for (let j = 0; j < N; j += 2) {
      if (Math.abs(indexDelta(i, j)) < 40) continue;
      const q = nearestOnRoute(track, x, y, j, 0);
      if (Math.abs(q.along) < 2.5 && insideRoute(track, q, -1)) { overlaps++; break; }
    }
  }
  check(overlaps === 0, `walls clear of the rest of the course (${overlaps} overlaps)`);
  // A stadium with a grass edge (Plinth Park) is rough beside the course too, but it has no open country and no gates.
  const country = gates.length > 0;
  if (country) check(Math.max(...track.edgeN, ...track.edgeP) > 3 * Math.max(...Array.from(courseHi, (h, i) => (h - courseLo[i]) / 2)), 'the open ground is several times wider than the marked course');

  /** A pod on a straight bit, at a lateral offset, at speed, flat out for some seconds. */
  const straight = clearStraight();
  const run = (lateral, speed, seconds = 2, lever = 1) => {
    const pod = new Pod({ id: 0, name: 'test', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    const p = track.pts[straight];
    Object.assign(pod, { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, heading: p.angle, vx: p.tx * speed, vy: p.ty * speed, trackIndex: straight, routeIndex: straight });
    pod.components.engineL.spool = pod.components.engineR.spool = 0.3 + 0.7 * lever;
    for (let t = 0; t < seconds; t += FIXED_DT) {
      stepPodPhysics(pod, { left: lever, right: lever, boost: false }, FIXED_DT);
      collideWithTrack(pod, true);
    }
    drainEvents();
    return pod;
  };
  const roughLat = (courseHi[straight] + wallAt(track, straight, 1)) / 2;   // well out on the rough, clear of the wall
  const onCourse = run(0, 70), onRough = run(roughLat, 70);
  check(onRough.speed < onCourse.speed * 0.9 && onRough.rough > 0.9, `rough ground slows a pod (${onCourse.speed.toFixed(0)} on the course, ${onRough.speed.toFixed(0)} on the rough)`);
  const wear = (pod) => 1 - pod.components.engineL.integrity;
  const slowRough = run(roughLat, 20, 2, 0.2);
  // (A sliver of wear on the course is the engines running hot flat out, not stones.)
  check(wear(onRough) > 0.005 && wear(onCourse) < 0.001, `stones wear the engines at speed on the rough (${(wear(onRough) * 100).toFixed(1)}% in 2 s), not on the course`);
  check(wear(slowRough) === 0, `a slow pod picks its way over the rough unharmed (${slowRough.speed.toFixed(0)} units/s)`);

  // Gates: driving past one outside its posts holds the engines back; through it, nothing happens.
  const gate = gates[0];
  const pastGate = (lateral) => {
    const [pod] = setupRace([{ name: 'Gate', spec: PRESETS['Redline Special'] }]);
    pods.splice(0, pods.length, pod);
    race.phase = 'racing'; race.countdown = 0;
    const start = wrapIndex(gate.index - 12), p = track.pts[start];
    Object.assign(pod, { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, heading: p.angle, vx: p.tx * 60, vy: p.ty * 60, trackIndex: start, routeIndex: start, progress: start });
    pod.levers.left = pod.levers.right = 1;
    for (let t = 0; t < 1.5; t += FIXED_DT) simStep(FIXED_DT, new Map([[pod.id, { ...IDLE_INPUT, mode: 'manual', left: 1, right: 1 }]]));
    const events = drainEvents().filter((e) => e.type === 'gate').length;
    return { pod, events };
  };
  if (country) {
    const through = pastGate((gate.lo + gate.hi) / 2), missed = pastGate(gate.hi + 15);
    check(through.events === 0 && through.pod.penalty === 0, 'through the gate: no penalty');
    check(missed.events === 1 && missed.pod.penalty > 0 && missed.pod.gatesMissed === 1, `round the gate: missed, engines held back (${missed.pod.penalty.toFixed(1)} s left)`);
  }

  // The ravine shortcut is quicker for good drivers on their racing line.
  for (const s of shortcuts.filter((r) => !r.pit)) {
    const gain = (d) => shortcutGain(s, DIFFICULTIES[d].corner, DIFFICULTIES[d].brake, 90);
    check(gain('normal') > 1 && gain('hard') > 1, `${s.name} saves time on a good line (Normal ${gain('normal').toFixed(1)} s, Hard ${gain('hard').toFixed(1)} s)`);
  }

  // Pit stop: a thirsty, battered pod comes in, the limiter holds, the crew fills it and fixes it.
  if (pitLane) {
    const [pod] = setupRace([{ name: 'Pit', spec: PRESETS['Redline Special'] }], trackInfo.id, 'hard');
    pods.splice(0, pods.length, pod);
    pod.autodrive = true;
    pod.fuel = 30;
    pod.components.engineL.integrity = 0.55; pod.components.cockpit.integrity = 0.7;
    let limiterTop = 0, served = null;
    for (let t = 0; t < 150 && !served; t += FIXED_DT) {
      simStep(FIXED_DT);
      if (pod.route === pitLane.id && pod.routeIndex > pitLimiter[0] + 8 && pod.routeIndex < pitBox[0]) limiterTop = Math.max(limiterTop, pod.speed);
      for (const e of drainEvents()) if (e.type === 'pitOut') served = e;
    }
    check(!!served && pod.pitStops === 1, `came in for fuel and repairs (stop of ${served?.total.toFixed(1)} s)`);
    check(pod.fuel > 60 && Math.min(pod.components.engineL.integrity, pod.components.cockpit.integrity) === 1, `refuelled to ${pod.fuel.toFixed(0)} and repaired`);
    check(limiterTop > 0 && limiterTop <= tuning.pitSpeed + 0.5, `pit lane limiter holds (${limiterTop.toFixed(1)} against ${tuning.pitSpeed})`);
    // Two pods locked side by side at the pit entry, the one in front coming in: it must still get in.
    let madeIt = 0;
    const tries = 6;
    for (let k = 0; k < tries; k++) {
      setupRace([{ name: 'In', spec: PRESETS['Redline Special'] }, { name: 'By', spec: PRESETS['Redline Special'] }]);
      const pair = pods.filter((p) => p.human);
      pods.splice(0, pods.length, ...pair);
      race.phase = 'racing'; race.countdown = 0;
      const at = wrapIndex(pitLane.entry - 38), p = track.pts[at], speed = 70 + 3 * k;
      pair.forEach((pod, i) => {
        const back = i * -4.2, side = 8 - i * 3.2;   // the second one's nose tucked in behind the first one's
        Object.assign(pod, { autodrive: true, x: p.x + p.tx * back + p.nx * side, y: p.y + p.ty * back + p.ny * side, heading: p.angle, vx: p.tx * speed, vy: p.ty * speed, trackIndex: at, routeIndex: at, progress: at });
        pod.levers.left = pod.levers.right = pod.levers.base = 0.9;
        pod.components.engineL.spool = pod.components.engineR.spool = 0.9;
        pod.ai.pitLap = i === 0 ? 1 : null;          // held from here on: inside 40 samples the plan is fixed
      });
      for (let t = 0; t < 20 && !pair[0].pitStops; t += FIXED_DT) simStep(FIXED_DT);
      if (pair[0].pitStops) madeIt++;
      drainEvents();
    }
    check(madeIt === tries, `a pod with another locked alongside still makes the pit lane (${madeIt} of ${tries})`);
    // The new state goes over the LAN.
    pod.pit = { phase: 'service', time: 1.5, total: 6 }; pod.penalty = 2; pod.rough = 0.5; pod.gatesMissed = 2;
    const copy = new Pod({ id: pod.id, name: 'copy', spec: PRESETS['Redline Special'], color: 0, ai: {} });
    unpackPod(copy, JSON.parse(JSON.stringify(packPod(pod))));
    check(copy.pit?.phase === 'service' && copy.pit.total === 6 && copy.penalty === 2 && copy.rough === 0.5 && copy.gatesMissed === 2 && copy.pitStops === 1, 'pit stop, penalty and rough ground survive a LAN snapshot');
  }
  drainEvents();
  return fails;
}

for (const def of TRACKS.filter((t) => wanted(t.id))) {
  loadTrack(def.id);
  failures.push(...sprintChecks());
  failures.push(...jumpChecks(), ...shortcutChecks(), ...crossingChecks(), ...bigJumpChecks(), ...aiChecks(), ...openCourseChecks(), ...hazardChecks());
  failures.push(...runRace('1 human + 5 AI', [{ name: 'You', spec: PRESETS['Redline Special'] }]));
  if (def.id === 'desert') failures.push(...runRace('4 humans + 2 AI', LAN_FIELD.map((name, i) => ({ name, spec: Object.values(PRESETS)[i] }))));
  failures.push(...runRace('4 humans on salvage-yard pods', LAN_FIELD.map((name, i) => ({ name, spec: Object.values(PRESETS)[6 + i] }))));
}

/** What stands beside a track (landmarks.js) is only there to be seen, so nobody may ever reach it. */
function landmarkChecks() {
  const fails = [];
  for (const def of TRACKS.filter((t) => t.landmarks)) {
    loadTrack(def.id);
    for (const mark of def.landmarks) {
      const where = `${def.name}: the ${mark.kind} at ${mark.at}`;
      if (!LANDMARKS[mark.kind]) { fails.push(`${where} is not a kind there is`); continue; }
      // Walk round the ground it stands on, as big as it is drawn.
      const { min, max } = new Box3().setFromObject(buildLandmark(mark)), { x, z, angle } = placeOf(mark), c = Math.cos(angle), s = Math.sin(angle), spots = [];
      for (let k = 0; k <= 20; k++) {
        const u = min.x + (max.x - min.x) * k / 20, v = min.z + (max.z - min.z) * k / 20;
        for (const [a, b] of [[u, min.z], [u, max.z], [min.x, v], [max.x, v]]) spots.push([x + a * c - b * s, z + a * s + b * c]);
      }
      let clear = Infinity;
      for (const route of routes) route.pts.forEach((p, i) => { for (const [a, b] of spots) clear = Math.min(clear, Math.hypot(a - p.x, b - p.y) - Math.max(wallAt(route, i, -1), wallAt(route, i, 1))); });
      if (clear < 2) fails.push(`${where} is ${clear.toFixed(1)} from the wall`);
    }
    // Turned round, everything stands where it stood.
    const stood = def.landmarks.map(placeOf), back = reversed(def, { id: 'x' });
    TRACKS.push(back);
    loadTrack('x');
    back.landmarks.forEach((m, k) => {
      const a = stood[k], b = placeOf(m);
      if (Math.hypot(a.x - b.x, a.z - b.z) > 6 || Math.cos(a.angle - b.angle) < 0.99) fails.push(`${def.name} turned round: the ${m.kind} at ${m.at.toFixed(3)} has moved`);
    });
    TRACKS.pop();
    console.log(`  ${def.name}: ${def.landmarks.length} landmarks${fails.length ? '' : ', all clear of the road, either way round'}`);
  }
  return fails;
}

/**
 * A reversed track is the same place driven the other way (reverse.js): what stands there stands where it did, but for
 * what its own data changes, and you come at everything from the far side.
 */
function reversedChecks() {
  console.log('\n=== Reversed tracks ===');
  const fails = [];
  const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(`reversed: ${what}`); };
  const now = () => ({ n: N, pts: track.pts, neg: track.edgeN, pos: track.edgeP, heat: heatAt, rocks: obstacles.filter((o) => o.kind !== 'rubble'), rubble: obstacles.filter((o) => o.kind === 'rubble'),
    rockfalls, gardens,
    cracks: faults.map((f) => { const p = routes[f.route].pts[f.index]; return { near: p, far: { x: p.x + p.tx * f.span, y: p.y + p.ty * f.span } }; }), open: !track.closed });
  const near = (list, o, within) => list.some((q) => Math.hypot(q.x - o.x, q.y - o.y) < within);
  for (const def of TRACKS.filter((t) => t.reverseOf)) {
    loadTrack(def.reverseOf);
    const was = now();
    loadTrack(def.id);
    const is = now();
    const back = (i) => (was.open ? was.n - 1 - i : (was.n - i) % was.n);
    let off = 0, walls = 0, turned = -1, heat = 0;
    // (The Switchback Dash runs on a little past where the Canyon Dash starts.)
    for (let i = 0; i < Math.min(is.n, was.n); i++) {
      const a = is.pts[i], j = back(i), b = was.pts[j];
      off = Math.max(off, Math.min(...[-2, -1, 0, 1, 2].map((k) => was.pts[j + k]).filter(Boolean).map((q) => Math.hypot(a.x - q.x, a.y - q.y))));
      turned = Math.max(turned, a.tx * b.tx + a.ty * b.ty);
      walls = Math.max(walls, Math.abs(is.neg[i] - was.pos[j]), Math.abs(is.pos[i] - was.neg[j]));
      if (is.heat[i] !== was.heat[j]) heat++;
    }
    check(is.n >= was.n && off < 2.5 && turned < -0.99, `${def.name}: the road of ${trackDef(def.reverseOf).name}, the other way`);
    // The Switchback Dash has walls of its own, for its grid.
    check(def.id === 'switchback' || walls < 0.5, `${def.name}: the walls stand where they stood`);
    check(heat <= def.hotZones.length * 2, `${def.name}: the hot air is where it was`);
    const put = is.rocks.filter((o) => !near(was.rocks, o, 0.5));
    check(put.length <= 1 && was.rocks.length - is.rocks.length <= 4, `${def.name}: the rocks stand where they stood (${put.length} moved, ${was.rocks.length - is.rocks.length} cleared)`);
    check(is.rockfalls.length === was.rockfalls.length && is.rockfalls.every((o) => near(was.rockfalls, o, 0.5)), `${def.name}: rocks fall where they fell`);
    check(is.gardens.length === was.gardens.length && is.gardens.every((g) => was.gardens.some((w) => Math.abs(back(w.to) - g.from) <= 1 && w.lo + g.hi === 0 && w.hi + g.lo === 0)), `${def.name}: the rock gardens lie where they lay`);
check(is.cracks.length === was.cracks.length && is.cracks.every((c) => near(was.cracks.map((w) => w.far), c.near, 6)), `${def.name}: the cracks run where they ran, and are jumped from the other edge`);
    // Nothing in the way of the grid, which is behind the line where the far side of it used to be.
    if (track.closed) check(![...ramps.filter((r) => r.route === 0), ...obstacles.filter((o) => o.route === 0 && Math.abs(o.lateral) < 20)].some((o) => indexDelta(o.index, 0) > -2 && indexDelta(o.index, 0) < 40), `${def.name}: the grid is clear`);
    else check(def.grid.every(([behind, lateral]) => insideRoute(track, { index: startIndex + behind, lateral, along: 0 }, 5)), `${def.name}: the grid fits between the walls`);
  }
  const twice = reversed(reversed(trackDef('rockfall'), { id: 'a' }), { id: 'b' }), once = trackDef('rockfall');
  const same = (a, b) => JSON.stringify(a, (_, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)) === JSON.stringify(b, (_, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v));
  check(['controlPoints', 'obstacles', 'gardens', 'rockfalls', 'hotZones'].every((k) => same(twice[k], once[k])), 'turned round twice, a track is itself again');
  return fails;
}

/** The flying school: not in the game's list of tracks, slow rivals that all get round, and crashes that don't count. */
function schoolChecks() {
  console.log('\n=== Flying school ===');
  const fails = [];
  const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(`Flying school: ${what}`); };
  check(!isTrackId(SCHOOL_TRACK.id), 'no menu, cup or season can pick it');
  const [me] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], SCHOOL_TRACK.id, 'easy', { drivers: AI_DRIVERS.map((d) => ({ ...d, level: 'school' })) });
  check(trackInfo === SCHOOL_TRACK, 'it loads');
  me.autodrive = true;
  let lit = false;
  while (pods.some((p) => p.active) && race.time < 200) {
    simStep(FIXED_DT);
    lit ||= pods.some((p) => p !== me && p.components.engineL.afterburner > 0);
  }
  const rivals = pods.filter((p) => p !== me).map((p) => p.finishTime);
  check(pods.every((p) => p.finished && !p.crashCount), 'the whole field finishes without a crash');
  // Against the same pod with the track to itself: in the race it can lose ten seconds getting past them.
  const [solo] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], SCHOOL_TRACK.id, 'easy', { alone: true });
  solo.autodrive = true;
  while (solo.active && race.time < 200) simStep(FIXED_DT);
  check(!lit && Math.min(...rivals) > solo.finishTime * 1.2, `the rivals stay off the afterburner and well off the pace (${rivals.map((t) => t?.toFixed(0)).join(', ')} s, against ${solo.finishTime?.toFixed(0)})`);
  const [pupil] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], SCHOOL_TRACK.id, 'easy', { alone: true });
  pupil.training = true;
  while (race.phase === 'countdown') simStep(FIXED_DT);
  hitPod(pupil, pupil.x, pupil.y, 500, 'Hit a wall', true);
  check(pupil.state === 'crashed' && !pupil.dnf, 'a crash on the lesson wrecks the pod but not the race');
  for (let t = 0; t < 3; t += FIXED_DT) simStep(FIXED_DT);
  check(pupil.state === 'racing' && pupil.components.cockpit.integrity === 1, 'and it comes back as new');
  drainEvents();
  return fails;
}
if (wanted('general')) failures.push(...landmarkChecks());
if (wanted('reversed')) failures.push(...reversedChecks());
if (wanted('school')) failures.push(...schoolChecks());

/**
 * A full solo tournament the way the client plays it: each race runs until the human is done, the
 * rest of the field is raced to the line, then it's scored. Plus the points and tie-break rules.
 */
function tournamentChecks() {
  console.log('\n=== Tournament ===');
  const fails = [];
  const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };

  // Rules on made-up results: points by place, nothing for a pod that's out, ties to more wins.
  const t0 = newTournament();
  const row = (key, dnf = null) => ({ key, name: key, human: key === 'me', dnf });
  scoreRace(t0, [row('a'), row('b'), row('c'), row('me'), row('d'), row('e', 'Wrecked')]);
  scoreRace(t0, [row('b'), row('a'), row('me'), row('c'), row('d', 'Out of fuel'), row('e')]);
  const pts = Object.fromEntries(t0.entries.map((e) => [e.key, e.points]));
  check(pts.a === 18 && pts.b === 18 && pts.me === 11 && pts.e === 3 && pts.d === 4, `points per place, none when out (${JSON.stringify(pts)})`);
  check(table(t0)[0].key === 'b', 'tie on points goes to the better latest result when wins are level');
  scoreRace(t0, [row('late'), row('a'), row('b'), row('c'), row('me'), row('d')]);
  const v0 = standingsView(t0);
  check(v0.over && v0.table.find((e) => e.key === 'late').results.filter(Boolean).length === 1, 'late joiner scored from their first race');
  check(v0.table[0].key === 'a', `leader after three: ${v0.table[0].name} ${v0.table[0].points}`);

  // A real series on the three tracks.
  const t = newTournament();
  const startTime = performance.now();
  while (!isOver(t)) {
    const [me] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], nextTrack(t));
    me.autodrive = true;
    while (race.phase !== 'finished' && race.time < 400) simStep(FIXED_DT);
    const before = performance.now(), from = race.time;
    finishField(FINISH_FIELD_LIMIT);
    const ms = performance.now() - before;
    drainEvents();
    const order = standings();
    // Destroyed early on, the others can need longer than the limit: then they are placed by how far they got.
    const going = order.filter((p) => p.active), cutOff = !!me.dnf && race.time - from >= FINISH_FIELD_LIMIT - FIXED_DT;
    check(!going.length || (cutOff && going.every((p, i) => !i || p.progress <= going[i - 1].progress)),
      `${trackInfo.name}: field raced to the line${going.length ? ' or the time limit' : ''} in ${ms.toFixed(0)} ms`);
    scoreRace(t, order.map((p) => ({ key: p.human ? 'you' : `ai:${p.name}`, name: p.name, human: p.human, dnf: p.dnf })));
  }
  const v = standingsView(t);
  console.log('  ' + v.table.map((e) => `${e.name} ${e.points} (${e.results.map((r) => (r.dnf ? 'out' : r.pos)).join('/')})`).join(', '));
  check(v.table.length === 6 && v.table.every((e) => e.results.every(Boolean)), 'six drivers, three results each');
  const maxTotal = 3 * POINTS.reduce((a, b) => a + b, 0);
  check(v.table.reduce((n, e) => n + e.points, 0) <= maxTotal && v.table[0].points > 0, 'points add up');

  // Every cup in the list runs from start to finish, and somebody always scores.
  for (const cup of CUPS.slice(1)) {
    const series = newTournament(cup);
    while (!isOver(series)) {
      const [me] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], nextTrack(series));
      me.autodrive = true;
      finishField(400);
      drainEvents();
      scoreRace(series, standings().map((p) => ({ key: p.human ? 'you' : `ai:${p.name}`, name: p.name, human: p.human, dnf: p.dnf })));
    }
    const view = standingsView(series);
    console.log(`  ${cup.name}: ${view.table.map((e) => `${e.name} ${e.points}`).join(', ')}`);
    check(view.tracks.length === cup.tracks.length && view.table.length === 6 && view.table[0].points > 0, `${cup.name} runs all ${cup.tracks.length} rounds`);
  }
  return fails;
}
if (wanted('tournament')) failures.push(...tournamentChecks());

/** Starting the career again: everything goes, and neither save can bring the old credits back. */
function resetChecks() {
  const fails = [];
  const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
  console.log('\nStart career again');
  const kept = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } };
  const use = (s) => Object.defineProperty(globalThis, 'localStorage', { value: s, configurable: true, writable: true });
  use(storage);
  try {
    // A career that began as an old garage save, now rich and up a league.
    const { credits: start } = Career.newCareer(3);
    const { v, record, home, crew, times, season, ...garage } = Career.newCareer(3);
    storage.setItem('pod-proto.garage.v1', JSON.stringify({ ...garage, v: 1, credits: 90000 }));
    storage.setItem('pod-proto.hud-test', 'big');
    const rich = CareerStore.loadCareer();
    check(rich.credits === 90000, 'the old garage save starts the career');
    rich.record.wins = rich.record.races = 9;
    Career.setHome(rich, 'smelter');
    Career.hireCrew(rich, 'top');
    Career.recordTest(rich, 'desert', 50);
    rich.season.won.push({ title: Season.TITLES[0].key, season: 1 });
    CareerStore.saveCareer(rich);

    use({ ...storage, setItem: () => { throw new Error('full'); } });
    check(!CareerStore.resetCareer() && CareerStore.loadCareer().credits === 90000, 'a browser that will not save keeps the old career');
    use(storage);

    check(CareerStore.resetCareer(), 'the reset is saved');
    const fresh = CareerStore.loadCareer(), blank = Career.newCareer(3);
    check(fresh.credits === start && fresh.earned === blank.earned && fresh.items.length === blank.items.length, `back to ${start} cr and the first pod`);
    check(['record', 'home', 'crew', 'times'].every((k) => JSON.stringify(fresh[k]) === JSON.stringify(blank[k])), 'home track, crew, results and times are gone');
    check(Season.standingOf(fresh.season).rank === 60 && !fresh.season.won.length, 'back in 60th with no titles');
    storage.removeItem(CareerStore.CAREER_KEY);
    check(CareerStore.loadCareer().credits === start, 'the old garage save does not come back');
    check(storage.getItem('pod-proto.hud-test') === 'big', 'settings stay');
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage;
  }
  return fails;
}
if (wanted('reset')) failures.push(...resetChecks());

/** The racers' pods get round: each league's own racers, on the tracks it opens. A wreck is a fair result. */
function racerChecks() {
  const fails = [];
  const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
  console.log('\nLeague racers');
  let raced = 0, lost = 0;
  Season.LEAGUES.forEach((league, k) => {
    const season = Season.newSeason(), members = season.leagues[k].filter((id) => id !== Season.YOU).map((id) => Season.lineUp(season, id));
    const ids = league.tracks.length ? league.tracks : ['smelter', 'mirror', 'mesa'];
    ids.slice(0, 3).forEach((id, i) => {
      const drivers = Array.from({ length: 5 }, (_, j) => members[(i * 5 + j) % members.length]);
      const [me] = setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], id, undefined, { drivers });
      me.autodrive = true;
      check(pods.length === 6 && drivers.every((d, j) => pods[j].name === d.name && pods[j].ai.id === d.id && pods[j].ai.difficulty === d.level), `${id}: the grid is the racers asked for`);
      finishField(900);
      drainEvents();
      raced += 6;
      { const mine = standings().indexOf(me) + 1; console.log(`  ${league.name}, ${id}: a stock pod on Normal came ${mine}`); }
      lost += pods.filter((p) => p.dnf === 'Destroyed').length;
      const stuck = pods.filter((p) => !p.finished && p.dnf !== 'Destroyed');
      check(!stuck.length, `${id}: ${stuck.map((p) => `${p.name} (${p.ai.pod}) ${p.dnf ?? 'still going'}`).join(', ') || 'everyone home'}`);
    });
  });
  // Front runners set up for sprints spend their water in the race.
  {
    const season = Season.newSeason(), drivers = season.leagues[2].map((id) => Season.lineUp(season, id, null, true)).filter((d) => d.spec.parts.water === 'methanol');
    setupRace([{ name: 'You', spec: PRESETS['Redline Special'] }], 'salt-dash', undefined, { drivers });
    pods[0].autodrive = true;
    const kitted = pods.filter((p) => p.water > 0), full = kitted.map((p) => p.water);
    finishField(200);
    drainEvents();
    check(kitted.length === 2 && kitted.every((p, i) => p.finished && p.water < full[i] * 0.7), `salt-dash: both water kits get used (${kitted.map((p, i) => `${(full[i] - p.water).toFixed(1)} of ${full[i].toFixed(1)} s`).join(', ')})`);
  }
  console.log(`  League racers: ${raced - lost} of ${raced} finished, the rest were destroyed`);
  return fails;
}
if (wanted('racers')) failures.push(...racerChecks());

/** The tape a replay plays from, and the trackside cameras it is seen through. */
function replayChecks() {
  const fails = [];
  const check = (ok, text) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) fails.push(text); };
  const near = (a, b, by) => Math.abs(a - b) <= by;
  const [me] = setupRace([{ name: 'You', spec: PRESETS.Rustbucket }], 'foundry');
  me.autodrive = true;
  drainEvents();
  const tape = new ReplayTape(), seen = [], crashes = [];
  for (let i = 0; i < 120 * 60; i++) {
    if (i === 120 * 30) pods[2].crash();
    simStep(FIXED_DT);
    const events = drainEvents();
    crashes.push(...events.filter((e) => e.type === 'crash'));
    tape.record(race, pods, events);
    if (i % 480 === 0) seen.push({ at: i / 120, race: { ...race }, pods: pods.map((p) => ({ x: p.x, y: p.y, heading: p.heading, state: p.state, progress: p.progress, dnf: p.dnf, heat: p.components.engineL.heat })) });
  }
  const cast = pods.map((p) => new Pod({ ...p })), clock = { ...race }, byId = new Map(cast.map((p) => [p.id, p]));
  const right = [...seen].reverse().every((s) => {
    tape.show(s.at, clock, cast);
    return near(clock.time, s.race.time, 0.002) && clock.phase === s.race.phase && cast.every((p, i) => {
      const was = s.pods[i];
      return near(p.x, was.x, 0.01) && near(p.y, was.y, 0.01) && near(p.heading, was.heading, 0.002) && p.state === was.state && near(p.progress, was.progress, 0.01) && p.dnf === was.dnf && near(p.components.engineL.heat, was.heat, 0.002);
    });
  });
  check(right, `a tape shows ${seen.length} moments of a race as they were, in any order`);
  tape.show(20, clock, cast); const a = cast[0].x;
  tape.show(20 + ROW_DT, clock, cast); const b = cast[0].x;
  tape.show(20 + ROW_DT / 2, clock, cast);
  check(near(cast[0].x, (a + b) / 2, 0.01) && a !== b, 'and slides the pods between them');
  const all = tape.eventsBetween(-1, tape.rows, byId), split = [...tape.eventsBetween(-1, 700, byId), ...tape.eventsBetween(700, tape.rows, byId)];
  check(all.length > 0 && split.length === all.length && all.filter((e) => e.type === 'crash').length === crashes.length && all.every((e) => !e.pod || cast.includes(e.pod)), `with everything that happened once each, to the stand-ins (${all.length} events)`);
  check(tape.lastCrash(pods[2].id, tape.rows)?.type === 'crash' && !tape.lastCrash(pods[2].id, 10), 'and it knows who had crashed by when');
  const perMinute = tape.chunks.reduce((sum, c) => sum + c.byteLength, 0) / 1e6;
  check(perMinute < 5, `a minute takes ${perMinute.toFixed(1)} MB`);

  for (const { id } of [...TRACKS, SCHOOL_TRACK]) {
    loadTrack(id);
    const cams = placeCameras();
    const whole = cams.every((list, r) => list[0].from === 0 && list[list.length - 1].to === routes[r].count && list.every((c, i) => c.to > c.from && (!i || c.from === list[i - 1].to)));
    const clear = cams.every((list, r) => list.every((c) => insideRoute(routes[r], nearestOnRoute(routes[r], c.x, c.y, c.index === routes[r].count ? (routes[r].closed ? 0 : c.index - 1) : c.index), 1)));
    check(whole && clear, `${id}: ${cams.flat().length} trackside cameras cover all of it, none in a wall`);
    // A camera on the ground, put down for a pod on its way down the middle of the road, from all along it.
    let placed = 0, missed = 0;
    const bad = [];
    for (const route of routes) {
      const at = (i) => {
        const k = route.closed ? i % route.count : Math.min(i, route.count - 1), p = route.pts[k];
        return { x: p.x, y: p.y, vx: p.tx * 90, vy: p.ty * 90, heading: Math.atan2(p.ty, p.tx), route: route.id, routeIndex: k, trackIndex: k };
      };
      for (let i = 0; i < route.count - 60; i += 40) {
        const pod = at(i);
        if (obstacles.some((r) => Math.hypot(r.x - pod.x, r.y - pod.y) < r.radius + 2)) continue;      // no pod is ever in a rock
        const cam = placeBeside(pod, (s) => at(i + Math.round(s * 90 / SAMPLE_SPACING)), 10, 130, 1);
        const k = route.closed ? cam.index % route.count : cam.index;
        placed++;
        if (!insideRoute(route, nearestOnRoute(route, cam.x, cam.y, k), 1) || !stillSees(cam, pod)) bad.push(`${route.id}:${i}`);
        if (Math.hypot(cam.x - pod.x, cam.y - pod.y) < 20) missed++;
      }
    }
    check(!bad.length && missed < placed * 0.1, `and a camera on the ground sees the pod coming from ${placed - missed} of ${placed} places (${bad.join(' ')})`);
  }
  return fails;
}
if (wanted('replay')) failures.push(...replayChecks());

/** What a frame carries into a race (raceSetup.js), and that fins are a real choice. */
function setupChecks() {
  const errors = [], check = (ok, what) => { if (!ok) errors.push(`setup: ${what}`); };
  const spec = (parts) => sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...PRESETS['Redline Special'].parts, ...parts } });
  const enter = (track, parts = {}) => setupRace([{ name: 'You', spec: spec(parts) }], track, 'hard')[0];
  // On a sprint no more than the race allows, whatever is asked for.
  const dash = enter('salt-dash'), most = dash.fuel;
  check(loadSetup(dash, { fuel: 7, map: 'nitro', water: -3 }) && dash.fuel === most && dash.fuelMap === 'normal' && dash.water === 0, 'a silly setup got in');
  // It goes in on the grid, stays through a restart, and can't be changed once the race is on.
  const pod = enter('flats', { water: 'wet' });
  check(pod.fuel === fuelCapacity(pod) && pod.water === 7, 'a frame does not start full unless told to');
  loadSetup(pod, { fuel: 0.6, map: 'lean', water: 0.5 });
  resetRace();
  check(Math.abs(pod.fuel - fuelCapacity(pod) * 0.6) < 1e-9 && pod.fuelMap === 'lean' && pod.water === 3.5, 'a restart loses the setup');
  while (race.phase === 'countdown') simStep(FIXED_DT);
  check(!loadSetup(pod, { fuel: 1 }) && pod.fuel < fuelCapacity(pod) * 0.6, 'a frame can be filled up during the race');
  drainEvents();
  // The estimate: less fuel is less boost, a leaner map more range, a small load falls short, a kit's water is counted.
  const far = (raw) => forecast(pod, cleanSetup(raw));
  check(far({ fuel: 0.8 }).boost < far({}).boost && far({ map: 'lean' }).laps > far({}).laps && far({ map: 'rich' }).boost < far({}).boost && far({ fuel: 0.4 }).boost < 0 && far({ water: 0.5 }).water === 3.5, 'the estimate does not follow the setup');
  // The crew fills up unless there is no use for it all, and rivals take what their crew says.
  const share = (track, parts) => crewSetup(enter(track, parts)).fuel;
  check(share('flats') === 1 && share('desert') === 0.85 && share('desert', { tank: 'long' }) < 0.85 && share('gully') === 0.85, 'the crew loads the wrong amount');
  enter('desert');
  check(pods.filter((p) => !p.human).every((p) => p.setup.fuel === crewSetup(p).fuel) && pods.some((p) => !p.human && p.setup.fuel < 1), 'rivals do not set up');
  // Fins: big ones win where it twists, none where it is flat out.
  const lap = (track, fins) => {
    setupRace([], track, 'hard', { drivers: [{ name: 'Alone', spec: spec({ fins }), lane: 0, pace: 1, level: 'hard' }] });
    for (let t = 0; t < 300 && !pods[0].finished; t += FIXED_DT) simStep(FIXED_DT);
    drainEvents();
    return pods[0].finishTime ?? Infinity;
  };
  const [bare, quad, oval, ovalQuad] = [lap('foundry', 'none'), lap('foundry', 'quad'), lap('salt-dash', 'none'), lap('salt-dash', 'quad')];
  console.log(`  fins: Foundry ${bare.toFixed(1)} s bare, ${quad.toFixed(1)} on the square quad. Salt Dash ${oval.toFixed(1)} and ${ovalQuad.toFixed(1)}`);
  check(quad < bare && oval < ovalQuad, 'the same fins are best everywhere');
  return errors;
}
if (wanted('setup')) failures.push(...setupChecks());

if (failures.length) {
  console.error(`\nFAIL: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nPASS');

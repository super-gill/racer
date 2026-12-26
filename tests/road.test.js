/**
 * Road machines: from the showroom to a class of their own (roadMachines.js, roadWork.js), and the events they open
 * (specials.js). Run by npm test, in a second or two.
 */
import { PARTS, SLOT_KEYS } from '../src/shared/parts.js';
import { MODELS, STEPS, CLASSES, classOf, cleanPrep } from '../src/shared/roadMachines.js';
import { roadMachines, stepsFor, doStep, restore, restorePrice, stepPrice } from '../src/shared/roadWork.js';
import { SPECIALS, specialField, openedBy } from '../src/shared/specials.js';
import { ROAD_FRAMES, factorySpec, factoryPrice, buyFactory, switchPod, sellPod, podSellPrice } from '../src/shared/podBays.js';
import { garageSpec, addItem, fitItem, fittedItem, fixCost, replacementPart } from '../src/shared/garage.js';
import { newCareer, sanitizeCareer, joinSpecial, specialTrouble, enterEvent, scoreLeagueRace, settleRace, skipLeagueEvent, tabLimit, tradeHull, cupPod, settleCup } from '../src/shared/career.js';
import { YOU, eventEntry, eventInfo, isOpen, isAway, onRoad, rivals, specialState } from '../src/shared/season.js';
import { entryFaults, entryProblems } from '../src/shared/entry.js';
import { podBuild, ratingAsNew } from '../src/shared/podBuild.js';
import { sanitizeSpec, PRESETS } from '../src/shared/podPresets.js';
import { isTrackId } from '../src/shared/tracks.js';

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } };
const saved = (c) => sanitizeCareer(JSON.parse(JSON.stringify(c)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A career with money, and this model on the stands. */
function owner(model) {
  const c = newCareer(7);
  Object.assign(c, { credits: 60000, bays: 5 });
  check(buyFactory(c, model).ok, `can't buy a ${model}`);
  switchPod(c, c.parked[0].id);
  return c;
}
const END = { engineL: 1, engineR: 1, cockpit: 1 };
/** Races the event under way to its end, first each time. Returns what it came to. */
function win(c) {
  const { tracks } = eventInfo(c.season.calendar[c.season.at]);
  let done = null;
  for (const track of tracks) {
    enterEvent(c);
    const order = [{ key: YOU, name: 'You', human: true }, ...rivals(c.season).map((r) => ({ key: r.id, name: r.name }))];
    settleRace(c, { season: true, place: 1, out: false, win: 100, track, end: END });
    done = scoreLeagueRace(c, order);
    c = done ? c : saved(c);
  }
  return [c, done];
}

/* ---------- The data ---------- */

for (const [id, model] of Object.entries(MODELS)) {
  check(model.hulls.every((hull) => PARTS.hull[hull]?.made && PARTS.hull[hull].maker === model.maker), `${id} has a hull that isn't its maker's, or that a shop sells`);
  check(SLOT_KEYS.every((slot) => slot === 'hull' || PARTS[slot][model.parts[slot]]), `${id} isn't sold with a part in every slot`);
  check(Object.keys(model.steps).every((step) => STEPS[step] && STEPS[step].needs.every((need) => Object.hasOwn(model.steps, need))), `${id} has a step that can't be done`);
  check(CLASSES[model.races] && openedBy(id).length > 0, `${id} has no class, or opens nothing`);
}
for (const e of SPECIALS) {
  check(e.opens.every((id) => MODELS[id]) && e.tracks.length > 1 && e.tracks.every(isTrackId) && e.prize.length === 3, `${e.id} is not an event`);
  for (let n = 1; n <= 8; n++) {
    const field = specialField(e, n);
    check(field.length === 5 && new Set(field.map((r) => r.id)).size === 5, `${e.id}: not five pilots in season ${n}`);
    check(field.every((r) => !entryProblems(r.spec, e).length), `${e.id}: a rival breaks its rule in season ${n}`);
    check(field.every((r) => same(sanitizeSpec(JSON.parse(JSON.stringify(r.spec))), r.spec)), `${e.id}: a rival's machine doesn't survive a trip over the wire`);
  }
}
check(same(cleanPrep('weekender', ['papers', 'strip', 'nonsense']), ['strip']) && cleanPrep('redline', ['strip']) === null && same(cleanPrep('concours', []), ['strip', 'shell']) && same(cleanPrep('weekender', ['strip', 'shell', 'systems']), ['strip']), 'a list of steps that can\'t be is kept');

/* ---------- From the road to a racer ---------- */

for (const { id } of ROAD_FRAMES) {
  let c = owner(id);
  const me = () => c.pod.id, spec = () => garageSpec(c), rates = [ratingAsNew(spec())], masses = [podBuild(spec(), 1).mass];
  const step = (name) => stepsFor(c, me()).find((s) => s.id === name);
  check(classOf(spec()) === 'road' && same(spec().parts, factorySpec({ id, pod: '' }).parts), `a new ${id} isn't a road machine`);
  check(!restorePrice(c, me()) && !restore(c, me()).ok, `a new ${id} can be put back`);
  check(!tradeHull(c, 'new:hull:teardrop').ok, `a ${id} trades its hull in`);
  // Out of order, nothing happens and nothing is paid.
  const before = c.credits;
  check(['shell', 'systems', 'papers'].every((name) => !doStep(c, me(), name).ok) && c.credits === before, `a ${id} skips a step`);
  // Stripped and back, at a loss.
  check(doStep(c, me(), 'strip').ok && classOf(spec()) === null && before - c.credits === stepPrice(id, 'strip'), `stripping a ${id}`);
  rates.push(ratingAsNew(spec())); masses.push(podBuild(spec(), 1).mass);
  check(same(garageSpec(saved(c)), spec()), `a stripped ${id} doesn't survive a save`);
  fitItem(c, 'engines', addItem(c, { slot: 'engines', part: 'kestrel', cond: 1 }).id);
  c.fitted.nozzle = null;
  check(replacementPart(c, 'nozzle') === MODELS[id].parts.nozzle, `a ${id} mends with somebody else's nozzle`);
  check(restore(c, me()).ok && classOf(spec()) === 'road' && c.items.some((it) => it.part === 'kestrel' && it.id !== c.fitted.engines), `a ${id} doesn't go back to the road, or loses what was on it`);
  check(c.credits < before - stepPrice(id, 'strip'), `putting a ${id} back is free`);
  // All the way.
  doStep(c, me(), 'strip');
  check(doStep(c, me(), 'shell').ok && fittedItem(c, 'hull').part === MODELS[id].hulls[1] && restorePrice(c, me()) === null && step('strip').undo === null, `race bodywork on a ${id} can be undone`);
  check(c.items.filter((it) => it.slot === 'hull' && it.part === MODELS[id].hulls[0]).length === 0, `the old panels of a ${id} are still about`);
  rates.push(ratingAsNew(spec())); masses.push(podBuild(spec(), 1).mass);
  check(doStep(c, me(), 'systems').ok, `racing systems on a ${id}`);
  rates.push(ratingAsNew(spec()));
  check(/engines/i.test(step('papers').why ?? '') && !doStep(c, me(), 'papers').ok, `the stewards pass a ${id} on its road engines`);
  fitItem(c, 'engines', c.items.find((it) => it.part === 'kestrel').id);
  check(doStep(c, me(), 'papers').ok && classOf(spec()) === MODELS[id].races && !doStep(c, me(), 'papers').ok, `papers for a ${id}`);
  c = saved(c);
  check(classOf(spec()) === MODELS[id].races, `a ${id} loses its papers in a save`);
  check(rates.every((r, i) => !i || r > rates[i - 1]) && masses.every((m, i) => !i || m < masses[i - 1]), `a step makes a ${id} slower or heavier: ${rates}, ${masses}`);
  // Parked it is the same machine, and selling it never pays for itself.
  switchPod(c, c.parked[0].id);
  check(classOf(garageSpec({ ...c, ...c.parked.find((p) => p.name === MODELS[id].racer), pod: c.parked.find((p) => p.name === MODELS[id].racer) })) === MODELS[id].races, `a parked ${id} loses its papers`);
}
{
  const c = newCareer(3), offer = ROAD_FRAMES[0];
  Object.assign(c, { credits: 20000, bays: 5 });
  buyFactory(c, offer.id);
  const { id } = c.parked[0], sold = podSellPrice(c, id), spent = factoryPrice(offer);
  doStep(c, id, 'strip');
  check(podSellPrice(c, id) < sold && sold < spent, 'stripping a machine makes it worth more, or it sells for what it cost');
  check(sellPod(c, id).ok && c.credits < 20000, 'buying, stripping and selling pays');
}
check(!roadMachines(newCareer(5)).length && classOf(PRESETS['Redline Special']) === null, 'an ordinary frame is a road machine');

/* ---------- The events ---------- */

{
  const c = newCareer(9);
  check(SPECIALS.every(({ id }) => specialTrouble(c, id) && !joinSpecial(c, id).ok), 'an event is open without its machine');
}
for (const e of SPECIALS) {
  let c = owner(e.opens[0]), done;
  const events = c.season.calendar.length, league = JSON.stringify(c.season.leagues), next = JSON.stringify(c.season.calendar[0]);
  check(joinSpecial(c, e.id).ok && c.season.calendar.length === events + 1 && c.season.calendar[0].special === e.id, `${e.id}: not next once entered`);
  check(!joinSpecial(c, e.id).ok && same(eventEntry(c.season), { limit: e.limit, rule: e.rule }), `${e.id}: entered twice, or by the league's rules`);
  // Changed your mind: it is off the calendar and can be entered again.
  check(skipLeagueEvent(c) === null && c.season.calendar.length === events && specialState(c.season, e.id) === 'open', `${e.id}: can't be put off`);
  joinSpecial(c, e.id);
  c = saved(c);
  check(c.season.calendar[0].special === e.id, `${e.id}: lost in a save`);
  const credits = c.credits;
  enterEvent(c);
  check(c.credits === credits - e.fee && isAway(c.season) && tabLimit(c) > 0 && !onRoad(c.season), `${e.id}: fee or tab`);
  [c, done] = win(c);
  check(done.special === e.id && done.open && done.place === 1 && done.prize === e.prize[0] && done.points === 0 && done.purse > 0, `${e.id}: winning it came to ${JSON.stringify(done)}`);
  check(c.record.cups[e.id]?.wins === 1 && saved(c).record.cups[e.id]?.wins === 1, `${e.id}: not on your record`);
  check(!Object.keys(c.season.points).length && JSON.stringify(c.season.leagues) === league && JSON.stringify(c.season.calendar[c.season.at]) === next, `${e.id}: the season moved`);
  check(!joinSpecial(c, e.id).ok && specialState(saved(c).season, e.id) === 'done', `${e.id}: held twice in a season`);
  // The season still ends as it should, and the event comes round again.
  while (c.season.n === 1) skipLeagueEvent(c);
  check(specialState(c.season, e.id) === 'open' && c.season.calendar.every((x) => !x.special) && !isOpen(c.season.calendar.at(-1)), `${e.id}: not held again`);
}
{
  // What gets in where: a tuned Weekender leaves the Sunday Cup, stays in its own cup up to the limit, and needs papers for the Trophy.
  const c = owner('weekender'), [sunday, own, gt] = SPECIALS, into = (e) => entryFaults(garageSpec(c), e);
  check(!into(sunday).length && !into(own).length && into(gt)[0]?.road === 'papers', 'a new Weekender');
  fitItem(c, 'engines', addItem(c, { slot: 'engines', part: 'straight8', cond: 1 }).id);
  check(into(sunday)[0]?.road === 'restore' && !into(own).length, 'a tuned Weekender');
  joinSpecial(c, 'sunday-cup');
  check(cupPod(c, { entry: eventEntry(c.season) }) === 'loaner', 'a tuned Weekender races on Sunday');
  for (const [slot, part] of [['intakes', 'grille'], ['compressor', 'roots'], ['nozzle', 'twin']]) fitItem(c, slot, addItem(c, { slot, part, cond: 1 }).id);
  check(into(own).length === 1, 'the Weekender Cup has no limit');
  doStep(c, c.pod.id, 'strip'); doStep(c, c.pod.id, 'shell');
  check(into(sunday)[0]?.road === 'model', 'the way back to the road is still offered after race bodywork');
  check(entryFaults(PRESETS['Redline Special'], own)[0]?.road === 'model' && entryFaults(PRESETS['Redline Special'], sunday)[0]?.road === 'model', 'an ordinary frame in a road cup');
}
{
  const c = owner('weekender');
  joinSpecial(c, 'weekender-cup');
  enterEvent(c);
  settleRace(c, { season: true, place: 6, out: true, win: 100, track: 'crossroads', end: { engineL: 0, engineR: 0, cockpit: 0 }, wrecked: 'engineL' });
  c.season.run.t.round = 1;
  check(onRoad(c.season) && fixCost(c) > 0 && stepsFor(c, c.pod.id).every((s) => s.why) && !doStep(c, c.pod.id, 'strip').ok, 'work is done on the road');
  check(settleCup(c, 'sunday-cup', 2) === SPECIALS[0].prize[1], 'second in the Sunday Cup');
}

console.log(bad ? `${bad} failed` : `ok   ${Object.keys(MODELS).length} road machine${Object.keys(MODELS).length === 1 ? '' : 's'}, ${SPECIALS.length} events: from the showroom to the papers`);
process.exit(bad ? 1 : 0);

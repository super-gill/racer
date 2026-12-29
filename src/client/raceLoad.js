/**
 * What your frame carries into this race, on the setup page: fuel, the fuel map it sets off on, and water if there is a
 * kit for it, with how far that goes written out underneath. The rules and the reckoning are shared/raceSetup.js. What you
 * pick is remembered for each track; until you pick something it is what the crew would take.
 */
import { FUEL_LOADS, WATER_LOADS, cleanSetup, crewSetup, forecast } from '../shared/raceSetup.js';
import { FUEL_MAPS, FUEL_MAP_NAMES } from '../shared/fuelMap.js';
import { waterCapacity } from '../shared/water.js';
import { loadSetup } from '../shared/race.js';
import { pitLane, trackInfo } from '../shared/track.js';
import { settingRow, stepRow } from './settingsPanel.js';
import { systems } from './input.js';
import { storage } from './storage.js';
import { $, focused } from './dom.js';
import { client } from './state.js';

const KEY = 'pod-proto.race-setup.v1';

/** Every track's saved setup, by its id. */
function saved() {
  try { const all = JSON.parse(storage.getItem(KEY) ?? ''); return all && typeof all === 'object' ? all : {}; } catch { return {}; }
}
function save(setup) {
  try { storage.setItem(KEY, JSON.stringify({ ...saved(), [trackInfo.id]: setup })); } catch { /* storage unavailable */ }
}

/** Loads your frame as you had it last time on this track, or as the crew would. */
export function loadUp() {
  const pod = client.localPod, mine = client.lesson ? null : saved()[trackInfo.id];
  carry(mine ? cleanSetup(mine) : crewSetup(pod));
}
function carry(setup) {
  loadSetup(client.localPod, setup);
  systems.fuelMap = client.localPod.setup.map;
}

const percent = (v) => `${Math.round(v * 100)}%`;
const seconds = (v) => `${Math.round(v * 10) / 10} s`;
const line = (name, setting, options, now, note) => `<div class="set-line"><span>${name}</span><div class="setting-row">${settingRow(setting, options, now)}</div><div class="sub" hidden>${note}</div></div>`;

/** How far it goes, in a sentence or two. */
function outlook(pod) {
  const { laps, of, boost, water } = forecast(pod, pod.setup), sprint = of === 1, lit = Math.round(boost);
  const spare = `${lit > 0 ? `about ${lit} second${lit === 1 ? '' : 's'}` : 'no'}${lit > 0 ? ' of' : ''} afterburner to spend`, wet = water > 0 ? `, and ${seconds(water)} of water` : '';
  if (boost >= 0) return `${sprint ? 'Enough to finish' : `Enough for ${laps.toFixed(1)} laps, and the race is ${of}`}. That leaves ${spare}${wet}.`;
  const far = sprint ? `${percent(laps)} of the way` : `${laps.toFixed(1)} laps of the ${of}`;
  return `Enough for ${far}${pitLane ? ', so plan a stop in the pit lane. The crew fuels you to the finish' : ', even without the afterburner. You will run dry before the finish'}.`;
}

export function renderLoad() {
  const pod = client.localPod, { setup } = pod, crew = crewSetup(pod), on = $('ready-load').contains(focused()) ? focused().dataset.setting : null;
  const why = crew.fuel < 1 ? `The crew would take ${percent(crew.fuel)}. There is little room to light the afterburner here, so the rest is only weight.`
    : 'The crew would fill it up. Less is lighter, but what you don\'t need to get home is afterburner.';
  const tank = waterCapacity(pod);
  $('ready-load').innerHTML = line('Fuel', 'load-fuel', FUEL_LOADS.map((v) => [v, v === crew.fuel ? `${percent(v)}, crew's pick` : percent(v)]), setup.fuel, `${why} 100% is all this race allows.`)
    + line('Fuel map at the start', 'load-map', FUEL_MAPS.map((m) => [m, FUEL_MAP_NAMES[m]]), setup.map, 'Rich pushes harder, runs hotter and drinks more. Lean is the other way round. You can change it as you race.')
    + (tank > 0 ? line('Water', 'load-water', WATER_LOADS.map((v) => [v, v ? seconds(tank * v) : 'None']), setup.water, 'Sprayed into the lit afterburner while you hold its button, for more push and cooler engines. It is weight until you spend it.') : '');
  const text = outlook(pod);
  $('ready-outlook').textContent = text;
  $('ready-outlook').classList.toggle('short', forecast(pod, setup).boost < 0);
  if (on) focusLoad(on);
  showNote();
}

const focusLoad = (setting) => $('ready-load').querySelector(`[data-setting="${setting}"].on`)?.focus();
/** What the lit line means. It takes the place of the settings' own note while one of these is lit. */
function showNote() { $('ready-load-note').textContent = $('ready-load').contains(focused()) ? focused().closest('.set-line').querySelector('.sub').textContent : ''; }

const PICK = { 'load-fuel': (v) => ({ fuel: Number(v) }), 'load-map': (v) => ({ map: v }), 'load-water': (v) => ({ water: Number(v) }) };

/** Wires the lines, once. */
export function initLoad() {
  $('ready-load').addEventListener('click', (e) => {
    const picked = stepRow(e.target.closest('button'));
    if (!picked) return;
    carry(cleanSetup({ ...client.localPod.setup, ...PICK[picked.setting](picked.value) }));
    save(client.localPod.setup);
    renderLoad();
    focusLoad(picked.setting);
  });
  $('ready-screen').addEventListener('focusin', showNote);
}

/**
 * Tuning panel (T). Built automatically from TUNING_META. Changes apply live to every pod
 * and are saved in this browser.
 *
 * In a LAN race the host owns the handling: moving a handling slider sends the value to the host,
 * which changes it for everyone. Visual and camera sliders stay this player's own.
 */
import { TUNING_META, TUNING_DEFAULTS, tuning, applyTuning, resetTuning } from '../shared/tuning.js';
import { LOCAL_TUNING_KEYS } from '../shared/netState.js';
import { toast } from './hud.js';
import { $ } from './dom.js';
import { storage } from './storage.js';

/** Set by setHostTuning: send(key, value) passes a handling change to the LAN host. */
let hostSend = null;
const rows = new Map();     // key -> { input, val, decimals }

/** In a LAN race: handling changes go to the host through send(key, value). */
export function setHostTuning(send) { hostSend = send; }

/** Moves the sliders to the current values (after the host changes something). */
export function refreshTuningPanel() {
  for (const [key, { input, val, decimals }] of rows) {
    if (document.activeElement === input) continue;
    input.value = tuning[key];
    val.textContent = Number(tuning[key]).toFixed(decimals);
  }
}

const TUNING_STORAGE_KEY = 'pod-proto.tuning.v2';

/**
 * Only values you changed are saved, so a new version's defaults still reach you for everything else.
 * Saves from before v0.3.2 held every value, so they would pin old defaults forever. For those, the
 * groups that have been rebalanced since (fuel, crashes, damage) are dropped and go back to the new
 * defaults; anything else you changed is kept.
 */
const LEGACY_DROPPED_GROUPS = new Set(['Fuel', 'Crashes', 'Damage']);

function readSaved() {
  const saved = JSON.parse(storage.getItem(TUNING_STORAGE_KEY) || '{}');
  if (saved && saved.changed && typeof saved.changed === 'object') return saved.changed;
  const values = {};
  for (const [group, key] of TUNING_META) {
    if (!LEGACY_DROPPED_GROUPS.has(group) && key in (saved || {})) values[key] = saved[key];
  }
  return values;
}

/** Loads tuning saved in this browser, if any. */
export function loadSavedTuning() {
  try { applyTuning(readSaved()); } catch { /* storage unavailable */ }
}

/** Saves the changed tuning in this browser. In a LAN race only the visual and camera values: the rest is the host's. */
function saveTuning() {
  try {
    const changed = hostSend ? readSaved() : {};
    for (const key of Object.keys(TUNING_DEFAULTS)) {
      if (hostSend && !LOCAL_TUNING_KEYS.has(key)) continue;
      if (tuning[key] !== TUNING_DEFAULTS[key]) changed[key] = tuning[key];
      else delete changed[key];
    }
    storage.setItem(TUNING_STORAGE_KEY, JSON.stringify({ changed }));
  } catch { /* storage unavailable */ }
}

/** Sets one of your own values from outside the panel (the Settings page), and saves it. */
export function setOwnTuning(key, value) {
  tuning[key] = value;
  saveTuning();
  refreshTuningPanel();
}

export function buildTuningPanel() {
  const panel = $('tuning');
  panel.innerHTML = '';
  rows.clear();
  if (hostSend) {
    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = 'LAN race: handling changes apply for everyone. Visual and camera are yours.';
    panel.appendChild(note);
  }
  let group = '';
  for (const [g, key, label, min, max, step] of TUNING_META) {
    if (g !== group) {
      group = g;
      const h = document.createElement('h3');
      h.textContent = g;
      panel.appendChild(h);
    }
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}"><span class="val"></span>`;
    const input = row.querySelector('input');
    const val = row.querySelector('.val');
    const decimals = Math.max(0, (String(step).split('.')[1] || '').length);
    input.value = tuning[key];
    val.textContent = Number(tuning[key]).toFixed(decimals);
    rows.set(key, { input, val, decimals });
    input.addEventListener('input', () => {
      const value = parseFloat(input.value);
      val.textContent = value.toFixed(decimals);
      if (hostSend && !LOCAL_TUNING_KEYS.has(key)) { hostSend(key, value); return; }
      tuning[key] = value;
      saveTuning();
    });
    input.addEventListener('change', () => input.blur());   // hand the keyboard back to the game
    panel.appendChild(row);
  }
  const copy = document.createElement('button');
  copy.textContent = 'Copy JSON';
  copy.onclick = async () => {
    const json = JSON.stringify(tuning, null, 2);
    try { await navigator.clipboard.writeText(json); toast('Tuning copied'); }
    catch { console.log(json); toast('Clipboard blocked, tuning logged to console'); }
    copy.blur();
  };
  const reset = document.createElement('button');
  reset.textContent = 'Reset defaults';
  reset.onclick = () => {
    if (hostSend) {
      for (const key of Object.keys(TUNING_DEFAULTS)) {
        if (LOCAL_TUNING_KEYS.has(key)) tuning[key] = TUNING_DEFAULTS[key];
        else hostSend(key, TUNING_DEFAULTS[key]);
      }
    } else resetTuning();
    saveTuning();
    buildTuningPanel();
    toast('Tuning reset');
  };
  panel.append(copy, reset);
}

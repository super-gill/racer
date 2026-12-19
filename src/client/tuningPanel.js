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
const $ = (id) => document.getElementById(id);

/** Loads tuning saved in this browser, if any. */
export function loadSavedTuning() {
  try { applyTuning(JSON.parse(localStorage.getItem(TUNING_STORAGE_KEY) || '{}')); } catch { /* storage unavailable */ }
}

/** Saves the tuning in this browser. In a LAN race only the visual and camera values: the rest is the host's. */
function saveTuning() {
  try {
    let values = tuning;
    if (hostSend) {
      values = JSON.parse(localStorage.getItem(TUNING_STORAGE_KEY) || '{}');
      for (const key of LOCAL_TUNING_KEYS) values[key] = tuning[key];
    }
    localStorage.setItem(TUNING_STORAGE_KEY, JSON.stringify(values));
  } catch { /* storage unavailable */ }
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

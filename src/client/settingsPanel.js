/**
 * The settings panel: control scheme, dead zones and sensitivities, steering amount, camera, display and sound, each a
 * row of buttons, all saved as they are picked. There is one of it (#settings-panel in index.html), and it moves to
 * whichever screen is showing it: the Settings page, the setup page before a race and the pause screen. So a new
 * setting added here is in all three.
 */
import { tuning } from '../shared/tuning.js';
import { trackInfo } from '../shared/track.js';
import { setCameraView, view, CHASE_VIEWS } from './camera.js';
import { HUD_SIZES, hudSizeIndex, setHudSize } from './hud.js';
import { alarms, ALARM_VOLUMES } from './alarms.js';
import { music, VOLUME_STEPS } from './music.js';
import { setControlMode } from './input.js';
import { padConnected, PAD_LAYOUTS, PAD_LAYOUT_NAMES, PAD_LAYOUT_NOTES, padLayout, setPadLayout, ventsChoice, setVents, TRIGGER_JOBS, TRIGGER_JOB_NOTES, setTriggers, chooseTriggers } from './gamepad.js';
import { STEER_RATES, steerKind, steerRate, steerRateName, setSteerRate } from './steerRate.js';
import { setOwnTuning } from './tuningPanel.js';
import { $, focused } from './dom.js';
import { CONTROL_MODE_NAMES, CONTROL_MODE_NOTES, client, usesMouse } from './state.js';

const percent = (v) => `${Math.round(v * 100)}%`;
const onPad = () => client.controlMode === 'pad';
/** Does one side's lever ever move on its own? Not on a set throttle with only air brakes on the triggers. */
const split = () => onPad() && !(padLayout() === 'set' && setTriggers() === 'brake');
const steadied = () => split() && padLayout() !== 'raw';

/**
 * The tuning values about how the controls feel, and when each one does anything. The tuning panel (T) has the same
 * ones as sliders.
 * @type {{ key: string, name: string, values: number[], label: (v: number) => string, used: () => boolean }[]}
 */
const FEEL = [
  { key: 'mouseSensitivity', name: 'Mouse sensitivity', values: [0.5, 0.75, 1, 1.25, 1.5, 2, 3], label: percent, used: () => usesMouse(client.controlMode) },
  { key: 'mouseDeadZone', name: 'Dead zone in the middle of the wheel', values: [0, 0.05, 0.1, 0.15, 0.2, 0.3], label: percent, used: () => client.controlMode === 'mouse' },
  { key: 'mouseSelfCentre', name: 'Wheel goes back to the middle', values: [0, 0.5, 1, 2, 3], label: (v) => ({ 0: 'Off', 0.5: 'Slowly', 1: 'Gently', 2: 'Quickly', 3: 'Fast' })[v] ?? String(v), used: () => client.controlMode === 'mouse' },
  { key: 'padDeadZone', name: 'Stick dead zone', values: [0, 0.05, 0.1, 0.15, 0.2, 0.3], label: percent, used: () => onPad() && !['triggers', 'set'].includes(padLayout()) },
  { key: 'padThrottleRate', name: 'Throttle from idle to full', values: [0.5, 0.75, 1.25, 2.5, 8], label: (v) => `${Math.round(10 / v) / 10} s`, used: () => onPad() && padLayout() === 'set' },
  { key: 'padTriggerDead', name: 'Trigger dead zone', values: [0, 0.04, 0.1, 0.15, 0.2, 0.3], label: percent, used: onPad },
  { key: 'padMatchBand', name: 'Straight-on zone: how uneven your hands can be', values: [0, 0.04, 0.08, 0.12, 0.2, 0.3], label: percent, used: steadied },
  { key: 'padIdleTurn', name: 'Turning strength with one engine eased to idle', values: [0.3, 0.45, 0.6, 0.75, 0.9, 1], label: percent, used: steadied },
  { key: 'padRawTurn', name: 'Turning strength with one engine eased to idle', values: [0.2, 0.3, 0.45, 0.6, 0.8, 1], label: percent, used: () => onPad() && padLayout() === 'raw' },
  { key: 'padCurve', name: 'Gentler small turns', values: [1, 1.15, 1.3, 1.5, 2], label: (v) => (v === 1 ? 'Off' : `+${Math.round((v - 1) * 100)}%`), used: steadied },
];

/** Head movement in the cockpit view. The tuning panel's slider goes in between. @type {[number, string][]} */
const HEAD_MOVEMENT = [[0, 'Off'], [0.5, 'Half'], [1, 'Normal'], [1.5, 'Strong']];

/** What picking a button in each row does. */
const PICK = {
  control: setControlMode,
  'pad-layout': setPadLayout,
  'pad-vents': setVents,
  'pad-triggers': chooseTriggers,
  'steer-circuit': (v) => setSteerRate('circuit', Number(v)),
  'steer-sprint': (v) => setSteerRate('sprint', Number(v)),
  camera: setCameraView,
  head: (v) => setOwnTuning('headMovement', Number(v)),
  hud: setHudSize,
  music: (v) => music.setVolume(Number(v)),
  alarms: (v) => alarms.setVolume(v),
  ...Object.fromEntries(FEEL.map(({ key }) => [key, (v) => setOwnTuning(key, Number(v))])),
};

/** A row of setting buttons: [value, label] pairs, the one in use lit. */
const settingRow = (setting, options, current) => options.map(([value, label]) =>
  `<button data-setting="${setting}" data-value="${value}"${String(value) === String(current) ? ' class="on"' : ''}>${label}</button>`).join('');

/** A tuning value's row. One set in between with the tuning panel gets a button of its own, so the lit one is always the truth. */
function feelRow({ key, name, values, label }) {
  const now = tuning[key], all = values.includes(now) ? values : [...values, now].sort((a, b) => a - b);
  return `<h2>${name}</h2><div class="menu-tabs setting-row">${settingRow(key, all.map((v) => [v, label(v)]), now)}</div>`;
}

let forRace = false;
let changed = () => {};

/**
 * Moves the panel into a screen and fills it in. race: it is for the race on now or about to start, so it only shows the
 * steering amount this track uses. onChange: called after anything is picked.
 */
export function showSettings(slot, { race = false, onChange = () => {} } = {}) {
  forRace = race;
  changed = onChange;
  $(slot).append($('settings-panel'));
  renderSettings();
}

/** Fills the panel in again, if it is on the screen: a key or the controller changed something. */
export function refreshSettings() { if ($('settings-panel').offsetParent) renderSettings(); }

function renderSettings() {
  const panel = $('settings-panel'), on = panel.contains(focused()) ? focused().dataset.setting : null, mode = client.controlMode;
  $('set-control').innerHTML = settingRow('control', Object.entries(CONTROL_MODE_NAMES), mode);
  $('set-control-note').textContent = CONTROL_MODE_NOTES[mode] + (onPad() && !padConnected() ? ' No controller found yet: press any button on it.' : '');
  $('set-pad').style.display = onPad() ? '' : 'none';
  $('set-pad-layout').innerHTML = settingRow('pad-layout', PAD_LAYOUTS.map((l) => [l, PAD_LAYOUT_NAMES[l]]), padLayout());
  $('set-pad-vents-row').style.display = padLayout() === 'hands' ? '' : 'none';
  $('set-pad-vents').innerHTML = settingRow('pad-vents', [['hand', 'By hand'], ['auto', 'Automatic']], ventsChoice());
  $('set-pad-note').textContent = PAD_LAYOUT_NOTES[padLayout()];
  $('set-pad-triggers-row').style.display = padLayout() === 'set' ? '' : 'none';
  $('set-pad-triggers').innerHTML = settingRow('pad-triggers', Object.entries(TRIGGER_JOBS), setTriggers());
  $('set-pad-triggers-note').textContent = TRIGGER_JOB_NOTES[setTriggers()];
  $('set-feel').innerHTML = FEEL.filter((f) => f.used()).map(feelRow).join('');
  const steerOptions = STEER_RATES.map((r) => [r, steerRateName(r)]);
  $('set-steer').style.display = ['point', 'mouse', 'steady'].includes(mode) || steadied() ? '' : 'none';
  for (const kind of ['circuit', 'sprint']) {
    $(`set-steer-${kind}-row`).style.display = forRace && kind !== steerKind(trackInfo) ? 'none' : '';
    $(`set-steer-${kind}`).innerHTML = settingRow(`steer-${kind}`, steerOptions, steerRate(kind));
  }
  $('set-camera').innerHTML = settingRow('camera',
    [...CHASE_VIEWS.map((v, i) => [i, v.cockpit ? v.name : `Chase ${v.name.toLowerCase()}`]), ['north', 'North-up']],
    view.cameraMode === 'north' ? 'north' : view.chaseView);
  const amount = HEAD_MOVEMENT.reduce((a, b) => (Math.abs(b[0] - tuning.headMovement) < Math.abs(a[0] - tuning.headMovement) ? b : a))[0];
  $('set-head').innerHTML = settingRow('head', HEAD_MOVEMENT, amount);
  $('set-hud').innerHTML = settingRow('hud', HUD_SIZES.map((h, i) => [i, h.name]), hudSizeIndex());
  const volume = VOLUME_STEPS.reduce((a, b) => (Math.abs(b - music.volume) < Math.abs(a - music.volume) ? b : a));
  $('set-alarms').innerHTML = settingRow('alarms', ALARM_VOLUMES.map((a, i) => [i, a.name]), alarms.volumeIndex());
  $('set-music').innerHTML = settingRow('music', VOLUME_STEPS.map((v) => [v, v ? percent(v) : 'Off']), volume);
  // Rebuilding the buttons drops the keyboard focus: put it back on the row it was on.
  if (on) focusSetting(on);
}

/** Puts the keyboard on a row's picked button. */
export const focusSetting = (setting) => $('settings-panel').querySelector(`[data-setting="${setting}"].on`)?.focus();

/** Wires the panel's buttons, once. */
export function initSettings() {
  $('settings-panel').addEventListener('click', (e) => {
    const { setting, value } = e.target.closest('button')?.dataset ?? {};
    if (!setting) return;
    PICK[setting](value);
    renderSettings();
    focusSetting(setting);
    changed();
  });
}

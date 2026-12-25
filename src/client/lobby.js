/**
 * LAN lobby screen: your name and pod, who else is in, which AI drivers fill the grid, and the
 * ready button. Pure display and form handling; lanPlay.js wires it to the connection.
 */
import { MY_POD_STORAGE_KEY, POD_CHOICE_KEY, WORKSHOP_CHOICE as MY_POD, sanitizeSavedPod } from '../shared/podPresets.js';
import { FRAMES, FRAME_GROUPS } from '../shared/tryOuts.js';
import { TRACKS, DEFAULT_TRACK, isTrackId, trackDef, trackTags, isSprint } from '../shared/tracks.js';
import { DEFAULT_DIFFICULTY, sanitizeDifficulty } from '../shared/ai.js';
import { standingsTableHtml, standingsSummary } from './standings.js';
import { GARAGE_CHOICE, LOANER_CHOICE, loadCareer, loadGaragePod, loanerPod } from './careerStore.js';
import { canRace } from '../shared/career.js';
import { CUPS } from '../shared/cups.js';
import { $, escapeHtml } from './dom.js';
import { storage } from './storage.js';

const NAME_KEY = 'pod-proto.player-name';
const TRACK_KEY = 'pod-proto.track';
const DIFFICULTY_KEY = 'pod-proto.difficulty';

const load = (key, fallback) => { try { return storage.getItem(key) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { storage.setItem(key, value); } catch { /* storage unavailable */ } };

/** The pod saved from the Pod Workshop ("Race this pod"), or the default pod. */
export function loadWorkshopPod() {
  try { return sanitizeSavedPod(JSON.parse(storage.getItem(MY_POD_STORAGE_KEY) || 'null')); }
  catch { return sanitizeSavedPod(null); }
}

/** Every frame there is to try, in its groups, as <option>s. */
export const frameOptions = () => Object.entries(FRAME_GROUPS).map(([group, frames]) => `<optgroup label="${escapeHtml(group)}">`
  + `${Object.keys(frames).map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('')}</optgroup>`).join('');

/**
 * Fills a pod <select>: your garage pod and the loaner (the ones that earn credits), your free-build
 * workshop pod, then every frame there is to try. Shows the saved choice; with parts missing from the garage pod that is
 * the loaner. withGarage false leaves the career pods out (the menu's Practice setup).
 */
export function fillPodSelect(select, withGarage = true) {
  const workshop = loadWorkshopPod();
  const ready = withGarage && canRace(loadCareer());
  select.innerHTML = (withGarage ? `<option value="${GARAGE_CHOICE}"${ready ? '' : ' disabled'}>My garage frame (${ready ? 'earns credits' : 'parts missing'})</option>`
    + `<option value="${LOANER_CHOICE}">Scrap dealer's loaner (earns half)</option>` : '')
    + `<option value="${MY_POD}">Free build (${escapeHtml(workshop.name)})</option>`
    + frameOptions();
  let saved = load(POD_CHOICE_KEY, MY_POD);
  if (saved === GARAGE_CHOICE && !ready) saved = LOANER_CHOICE;
  select.value = saved === MY_POD || (withGarage && [GARAGE_CHOICE, LOANER_CHOICE].includes(saved)) || FRAMES[saved] ? saved : MY_POD;
}

/**
 * The pod for a pod <select> value: { name, spec, garage, loaner }. garage is true for the garage pod and
 * loaner for the scrap dealer's, the only two that earn credits. Remembers the choice for next time (solo and LAN share it).
 */
export function choosePod(choice) {
  save(POD_CHOICE_KEY, choice);
  if (choice === GARAGE_CHOICE) return loadGaragePod();
  if (choice === LOANER_CHOICE) return loanerPod();
  return choice === MY_POD || !FRAMES[choice] ? loadWorkshopPod() : { name: choice, spec: FRAMES[choice] };
}

/** The pod picked last time on the title screen or in the lobby, or the workshop pod. */
export const savedPod = () => choosePod(load(POD_CHOICE_KEY, MY_POD));

/** Fills a track <select> with every track, showing value (a track id). */
export function fillTrackSelect(select, value) {
  select.innerHTML = TRACKS.map((t) => `<option value="${t.id}">${isSprint(t) ? 'Sprint: ' : ''}${escapeHtml(t.name)}</option>`).join('');
  select.value = trackDef(value).id;
}

/** The track picked last time for a solo race. */
export function savedTrack() {
  const id = load(TRACK_KEY, DEFAULT_TRACK);
  return isTrackId(id) ? id : DEFAULT_TRACK;
}
export const saveTrack = (id) => save(TRACK_KEY, id);

/** The AI difficulty picked last time for a solo race ('easy' | 'normal' | 'hard'). */
export const savedDifficulty = () => sanitizeDifficulty(load(DIFFICULTY_KEY, DEFAULT_DIFFICULTY));
export const saveDifficulty = (d) => save(DIFFICULTY_KEY, sanitizeDifficulty(d));

let onChange = () => {};
/** @type {(ready: boolean) => void} */
let onReady = () => {};
let myReady = false;

/**
 * Sets up the form. changed(): name or pod edited. readyToggled(ready): ready button.
 * trackPicked(id): track changed. modePicked(mode, cup): single race ('race') or a cup ('tournament', cup id).
 * difficultyPicked(difficulty): how well the AI drives.
 */
export function initLobby({ changed, readyToggled, trackPicked, modePicked, difficultyPicked }) {
  // Race type: Single race, then a button per cup. The host's choice lights one up (renderLobby).
  $('lobby-mode').insertAdjacentHTML('beforeend', CUPS.map((c) =>
    `<button data-mode="tournament" data-cup="${c.id}">${escapeHtml(c.name)}: ${c.tracks.length} races</button>`).join(''));
  for (const b of $('lobby-mode').querySelectorAll('button')) {
    b.addEventListener('click', () => { b.blur(); if (!b.classList.contains('on')) modePicked(b.dataset.mode, b.dataset.cup); });
  }
  for (const b of $('lobby-difficulty').querySelectorAll('button')) {
    b.addEventListener('click', () => { b.blur(); if (!b.classList.contains('on')) difficultyPicked(b.dataset.difficulty); });
  }
  onChange = changed;
  onReady = readyToggled;
  const trackSelect = $('lobby-track');
  fillTrackSelect(trackSelect, DEFAULT_TRACK);
  trackSelect.addEventListener('change', () => { trackSelect.blur(); trackPicked(trackSelect.value); });
  const select = $('lobby-pod');
  fillPodSelect(select);
  $('lobby-name').value = load(NAME_KEY, '');
  $('lobby-name').addEventListener('change', () => { save(NAME_KEY, $('lobby-name').value.trim()); onChange(); });
  select.addEventListener('change', () => { choosePod(select.value); select.blur(); onChange(); });
  $('lobby-ready').addEventListener('click', () => { toggleReady(); $('lobby-ready').blur(); });
}

export function toggleReady() { onReady(!myReady); }

/** What to send the host: { name, pod: { name, spec } }. */
export function lobbyChoice() {
  return { name: $('lobby-name').value.trim() || 'Player', pod: choosePod($('lobby-pod').value) };
}

/** After a LAN race: the garage pod may be more worn, or have parts missing. */
export const refreshLobbyPods = () => fillPodSelect($('lobby-pod'));

export function showLobby(show) { $('lobby-screen').classList.toggle('show', show); }

/** Shows a problem (can't connect, host gone) in place of the player list. */
export function lobbyError(text) {
  $('lobby-status').textContent = text;
  $('lobby-status').classList.add('error');
}

/** Redraws the lobby from the host's lobby message. */
export function renderLobby(msg, myId, joinAt) {
  const me = msg.players.find((p) => p.id === myId);
  myReady = !!me?.ready;
  const rows = msg.players.map((p) => {
    const status = !p.connected ? 'Away (AI driving)' : !p.seated ? 'Next race' : msg.state === 'race' ? 'Racing' : p.ready ? 'Ready' : 'Not ready';
    const cls = [p.id === myId && 'me', p.ready && 'ready'].filter(Boolean).join(' ');
    return `<tr class="${cls}"><td>${escapeHtml(p.name)}${p.id === myId ? ' (you)' : ''}</td><td>${escapeHtml(p.pod)}</td><td>${status}</td></tr>`;
  });
  for (const ai of msg.aiFill) rows.push(`<tr class="ai"><td>${escapeHtml(ai.name)}</td><td>${escapeHtml(ai.pod)}</td><td>AI</td></tr>`);
  $('lobby-table').innerHTML = rows.join('');

  const status = $('lobby-status');
  status.classList.remove('error');
  if (msg.state === 'race') status.textContent = 'Race in progress. You join the next one.';
  else if (msg.state === 'starting') status.textContent = `Starting in ${Math.max(1, Math.ceil(msg.startIn))}...`;
  else if (me && !me.seated) status.textContent = 'The grid is full. You join the next race.';
  else status.textContent = 'The race starts when everyone is ready. AI fills the empty places.';

  // The host's track for the next race. Any seated player can change it, which un-readies everyone.
  // In a tournament the series sets it.
  const t = msg.tournament;
  const track = trackDef(msg.track);
  if (document.activeElement !== $('lobby-track')) $('lobby-track').value = track.id;
  $('lobby-track-blurb').textContent = t && !t.over ? `Race ${t.round + 1} of ${t.tracks.length}. ${trackTags(track)}. ${track.blurb}` : `${trackTags(track)}. ${track.blurb}`;
  $('lobby-track').disabled = msg.state === 'race' || !me?.seated || !!t;
  for (const b of $('lobby-mode').querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.mode === (msg.mode ?? 'race') && (!t || b.dataset.cup === t.cup));
    b.disabled = msg.state === 'race' || !me?.seated;
  }
  // AI difficulty, picked like the track. Fixed once a tournament is under way.
  for (const b of $('lobby-difficulty').querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.difficulty === sanitizeDifficulty(msg.difficulty));
    b.disabled = msg.state === 'race' || !me?.seated || (!!t && t.round > 0 && !t.over);
  }

  // Tournament standings between races.
  $('lobby-title').textContent = t ? t.name : 'LAN race';
  $('lobby-standings-box').classList.toggle('show', !!t);
  if (t) {
    $('lobby-standings-summary').textContent = standingsSummary(t)
      + (t.over && msg.state !== 'race' ? '. Ready up to start a new one.' : '');
    $('lobby-standings').innerHTML = standingsTableHtml(t, me ? `p:${me.name}` : null);
  }

  const button = $('lobby-ready');
  button.textContent = myReady ? 'Not ready' : 'Ready';
  button.classList.toggle('on', myReady);
  button.disabled = msg.state === 'race' || !me?.seated;
  $('lobby-name').disabled = $('lobby-pod').disabled = msg.state === 'race' && !!me?.seated;
  $('lobby-join').textContent = joinAt.length ? `Others join at ${joinAt.join('  or  ')}` : `Others join at ${location.origin}/`;
}

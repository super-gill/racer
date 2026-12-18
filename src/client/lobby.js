/**
 * LAN lobby screen: your name and pod, who else is in, which AI drivers fill the grid, and the
 * ready button. Pure display and form handling; main.js wires it to the connection.
 */
import { PRESETS, MY_POD_STORAGE_KEY, sanitizeSavedPod } from '../shared/podPresets.js';

const $ = (id) => document.getElementById(id);
const NAME_KEY = 'pod-proto.player-name';
const POD_CHOICE_KEY = 'pod-proto.lobby-pod';
const MY_POD = '__workshop';

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const load = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } };

/** The pod saved from the Pod Workshop ("Race this pod"), or the default pod. */
export function loadWorkshopPod() {
  try { return sanitizeSavedPod(JSON.parse(localStorage.getItem(MY_POD_STORAGE_KEY) || 'null')); }
  catch { return sanitizeSavedPod(null); }
}

let onChange = () => {};
let onReady = () => {};
let myReady = false;

/** Sets up the form. changed(): name or pod edited. readyToggled(ready): ready button. */
export function initLobby({ changed, readyToggled }) {
  onChange = changed;
  onReady = readyToggled;
  const workshop = loadWorkshopPod();
  const select = $('lobby-pod');
  select.innerHTML = `<option value="${MY_POD}">My workshop pod (${escapeHtml(workshop.name)})</option>`
    + Object.keys(PRESETS).map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  const saved = load(POD_CHOICE_KEY, MY_POD);
  select.value = saved === MY_POD || PRESETS[saved] ? saved : MY_POD;
  $('lobby-name').value = load(NAME_KEY, '');
  $('lobby-name').addEventListener('change', () => { save(NAME_KEY, $('lobby-name').value.trim()); onChange(); });
  select.addEventListener('change', () => { save(POD_CHOICE_KEY, select.value); select.blur(); onChange(); });
  $('lobby-ready').addEventListener('click', () => { toggleReady(); $('lobby-ready').blur(); });
}

export function toggleReady() { onReady(!myReady); }

/** What to send the host: { name, pod: { name, spec } }. */
export function lobbyChoice() {
  const choice = $('lobby-pod').value;
  const pod = choice === MY_POD ? loadWorkshopPod() : { name: choice, spec: PRESETS[choice] };
  return { name: $('lobby-name').value.trim() || 'Player', pod };
}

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

  const button = $('lobby-ready');
  button.textContent = myReady ? 'Not ready' : 'Ready';
  button.classList.toggle('on', myReady);
  button.disabled = msg.state === 'race' || !me?.seated;
  $('lobby-name').disabled = $('lobby-pod').disabled = msg.state === 'race' && !!me?.seated;
  $('lobby-join').textContent = joinAt.length ? `Others join at ${joinAt.join('  or  ')}` : `Others join at ${location.origin}/`;
}

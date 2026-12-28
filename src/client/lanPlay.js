/**
 * LAN races, this browser's side: joining the lobby, sending input and playing back the host's race.
 * The connection itself is net.js, the lobby page lobby.js.
 */
import { setupRaceFromRoster, pods, standings, IDLE_INPUT } from '../shared/race.js';
import { drainEvents } from '../shared/events.js';
import { applyTuning } from '../shared/tuning.js';
import { clearGroundMarks } from './effects.js';
import { toast } from './hud.js';
import { buildTuningPanel, setHostTuning, refreshTuningPanel } from './tuningPanel.js';
import { readLocalInput, anyKeyDown, resetSystems } from './input.js';
import { centreWheel } from './mouse.js';
import { net, connect, send, sendInput, hostTuning, applySnapshots } from './net.js';
import { initLobby, showLobby, refreshLobbyPods, renderLobby, lobbyChoice, lobbyError, choosePod } from './lobby.js';
import { LOANER_CHOICE } from './careerStore.js';
import { $ } from './dom.js';
import { client, careerPod } from './state.js';
import { showWorld, buildViews, setFollowed } from './raceView.js';

export function startLan() {
  client.mode = 'lan';
  client.screen = 'lobby';
  $('title-screen').classList.remove('show');
  $('results-prompt').dataset.keys = 'Back to the lobby once everyone has finished';
  $('mode-keys').textContent = 'Mute [N]  Music [B]';
  showLobby(true);
  initLobby({
    changed: () => send({ type: 'setup', ...lobbyChoice() }),
    readyToggled: (ready) => send({ type: 'ready', ready }),
    trackPicked: (id) => send({ type: 'track', track: id }),
    difficultyPicked: (difficulty) => send({ type: 'difficulty', difficulty }),
    modePicked: (mode, cup) => send({ type: 'mode', mode, cup }),
  });
  setHostTuning((key, value) => send({ type: 'tuning', key, value }));
  buildTuningPanel();
  connect({
    lobby: (msg) => renderLobby(msg, net.playerId, net.joinAt),
    tuning: (msg) => { applyTuning(hostTuning(msg.values)); refreshTuningPanel(); },
    start: (msg) => {
      applyTuning(hostTuning(msg.tuning));
      refreshTuningPanel();
      setupRaceFromRoster(msg.roster, msg.track);
      $('results-prompt').dataset.keys = net.lobby?.tournament
        ? 'Standings in the lobby once everyone has finished' : 'Back to the lobby once everyone has finished';
      showWorld();
      buildViews();
      clearGroundMarks();
      drainEvents();
      const mine = msg.roster.find((r) => r.playerId === net.playerId);
      client.localPod = mine ? pods.find((p) => p.id === mine.id) : null;
      client.followed = null;
      setFollowed(client.localPod ?? pods[0]);
      client.resultsTimer = 0;
      client.paid = false;
      client.wrecked = null;
      $('results-pay').textContent = '';
      client.recoverRequested = false;
      centreWheel();
      resetSystems();
      $('results-screen').classList.remove('show');
      showLobby(false);
      client.screen = 'race';
      send({ type: 'away', away: isAway() });     // a new race starts with nobody away
    },
    end: () => {
      client.screen = 'lobby';
      // Destroyed in a cup: the next race is in the loaner, unless you pick your own pod again.
      if (client.wrecked && net.lobby?.tournament && careerPod() === 'garage') {
        choosePod(LOANER_CHOICE);
        toast('Your frame was destroyed: you have the loaner for the next race');
      }
      refreshLobbyPods();                          // the race's damage goes to the host with the pod
      send({ type: 'setup', ...lobbyChoice() });
      client.resultsTimer = 0;
      $('results-screen').classList.remove('show');
      showLobby(true);
    },
    close: ({ wasConnected, error }) => {
      client.screen = 'lobby';
      $('results-screen').classList.remove('show');
      showLobby(true);
      lobbyError(error ? error : wasConnected ? 'Lost the connection to the host. Reload the page to rejoin.'
        : 'Could not reach the host. Is it still running? Reload the page to try again.');
    },
  }, lobbyChoice());
  // While this window isn't focused, the AI drives your pod (handy with several windows on one machine).
  // Leaving sends idle input straight away: a hidden tab stops drawing frames, so otherwise the host
  // would keep the last keys held (a held afterburner) for when you come back.
  const leave = () => { net.lastInputText = ''; send({ type: 'input', input: IDLE_INPUT, away: true }); };
  addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
}

/** Away: the tab is hidden or the window isn't focused. A key being held proves you're here. */
const isAway = () => document.hidden || (!document.hasFocus() && !anyKeyDown());

let lastRead = 0;   // when the controls were last read (performance.now)

/** LAN: sends input, plays back the host's race, and keeps the camera on the leader when watching. */
export function stepLan(now) {
  if (client.screen === 'race' && client.localPod) {
    const dt = Math.min(0.1, (now - (lastRead || now)) / 1000);
    lastRead = now;
    sendInput(readLocalInput(client.controlMode, client.recoverRequested, client.localPod, dt), isAway(), now);
    client.recoverRequested = false;
  }
  applySnapshots();
  if (client.screen === 'race' && !client.localPod) setFollowed(standings()[0], false);   // glide to a new leader
  const banner = client.screen !== 'race' ? ''
    : !client.localPod ? `Watching ${client.followed?.name ?? ''}. You join the next race.`
    : client.localPod.autodrive && client.localPod.active ? 'AI driving: click this window to take over' : '';
  $('net-banner').textContent = banner;
  $('net-banner').classList.toggle('show', !!banner);
}

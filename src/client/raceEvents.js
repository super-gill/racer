/**
 * Turns what happened in the simulation (shared/events.js) into effects, sound and messages. A replay (replay.js)
 * sends its events through here too: the same effects and sounds, but no messages, and nothing is won or lost.
 */
import { SPEED_DISPLAY } from '../shared/config.js';
import { drainEvents } from '../shared/events.js';
import { race } from '../shared/race.js';
import { track, trackInfo, raceLaps } from '../shared/track.js';
import { tuning } from '../shared/tuning.js';
import { clamp, formatTime } from '../shared/utils.js';
import { effects } from './effects.js';
import { grit } from './grit.js';
import { showCentre, showWarning, toast, showStall } from './hud.js';
import { audio } from './audio.js';
import { alarms } from './alarms.js';
import { loadCareer } from './careerStore.js';
import { client } from './state.js';
import { thump } from './cockpitHead.js';
import { knockWindow, chipWindow, newWindow } from './windowCracks.js';
import { payRace } from './careerRace.js';
import { overTheLine } from './raceDay.js';
import { snapCamera } from './camera.js';

/** On a test run: how a lap compares with your best on this track. */
function lapGap(time) {
  const best = client.test ? loadCareer().times[trackInfo.id]?.best : null;
  return best ? ` (${time < best ? '-' : '+'}${Math.abs(time - best).toFixed(2)})` : '';
}

/** How many sparks a kick throws, as an impact this strong (units/s). */
const KICK_SPARKS = 30;
const WRECK_BITS_REACH = 45;     // units

/** Which side of a pod a point is on: -1 its left to 1 its right. */
function sideOf(pod, x, y) {
  const dx = x - pod.x, dy = y - pod.y;
  return (dy * Math.cos(pod.heading) - dx * Math.sin(pod.heading)) / Math.max(1, Math.hypot(dx, dy));
}

/** Turns what happened in the simulation into effects, sound and messages. */
export function handleEvents() {
  for (const e of drainEvents()) {
    const mine = !client.replay && !!client.localPod && e.pod === client.localPod;
    const seat = client.followed, heard = mine || (!!client.replay && e.pod === seat);   // heard: as loud as your own
    const aboard = !!seat && (e.pod === seat || e.other === seat);   // it happened to the pod you're in
    switch (e.type) {
      case 'go':
        if (!client.replay && race.session === 'race') showCentre('Go', 0.8);
        newWindow();
        break;
      case 'crash':
        if (e.cause === 'fault') {                 // down into a fault: a cloud of dust, no fireball
          effects.dustBurst(e.pod.x, e.pod.y, 40);
          if (heard) audio.bang(0.6);
          if (mine) showWarning('Into the fault! The crew will lift you out', 2.4);
          break;
        }
        client.views.get(e.pod.id).onCrash(e.vx, e.vy, e.final);
        effects.explosion(e.pod.x, 2, e.pod.y);
        grit.wreck(e.pod, e.vx, e.vy);
        // Somebody else's wreck, close by: bits of it hit your window.
        if (seat && !aboard && Math.hypot(e.pod.x - seat.x, e.pod.y - seat.y) < WRECK_BITS_REACH) { chipWindow(); chipWindow(); }
        // Out of the race (destroyed): it slams into the ground.
        if (e.final) effects.groundSplash(e.pod.x, e.pod.y, e.vx, e.vy);
        if (heard) audio.bang(1);
        else if (e.final && client.followed === e.pod) audio.bang(0.7);
        if (mine && !e.final) showWarning('Wrecked', 1.6);
        break;
      case 'respawn':
        client.views.get(e.pod.id).resetPieces();
        break;
      case 'recovered':
        if (mine) toast('Recovered to track');
        break;
      case 'impact':
        grit.impact(e);
        if (e.onto != null) client.views.get(e.onto)?.rig.press(e.strength / 30);   // landed on: it is pushed down on its cables
        if (aboard) { const from = sideOf(seat, e.x, e.y); thump(0.2 + e.strength / 60, from); knockWindow(from); if (e.strength > 12) chipWindow(); }
        if ((heard || (e.other && e.other === (client.replay ? seat : client.localPod))) && e.strength > 8) {
          const scale = e.kind === 'pod' ? 60 : tuning.crashSpeed;
          audio.bang(clamp(e.strength / scale, 0.1, e.kind === 'pod' ? 0.5 : 0.6));
        }
        break;
      case 'kick':
        // Kicked free of another pod: a crack, sparks between the two and dust from under both.
        grit.impact({ pod: e.pod, other: e.other, x: e.x, y: e.y, strength: KICK_SPARKS, kind: 'pod' });
        effects.dustBurst(e.x, e.y, 24);
        for (const p of [e.pod, e.other]) client.views.get(p.id)?.rig.press(-0.6);        // both hop on their cables
        if (heard || e.other === (client.replay ? seat : client.localPod)) audio.bang(0.45, 0.4, 1400);
        if (aboard || e.other === seat) thump(0.6, 0);
        break;
      case 'hop':
        // Over a pod lying there: scraps and dust off it, and a bump.
        grit.impact({ pod: e.pod, other: e.over, x: e.x, y: e.y, strength: clamp(e.speed / 4, 6, 24), kind: 'pod' });
        effects.dustBurst(e.x, e.y, 10);
        if (heard) audio.bang(clamp(e.speed / 300, 0.1, 0.35));
        if (aboard) thump(0.35, 0);
        break;
      case 'lap':
        if (mine && e.lap < raceLaps) toast(`Lap ${e.lap}: ${formatTime(e.time)}${lapGap(e.time)}`);
        break;
      case 'finish':
        if (mine && race.session === 'qualifying') {
          showCentre('Qualifying over', 2.5);
          client.resultsTimer = 2;
        } else if (mine) {
          // A sprint's finish is a speed trap: show what you crossed it at.
          showCentre(track.closed ? 'Finish' : `Trap ${Math.round(e.pod.trapSpeed * SPEED_DISPLAY)} km/h`, 2.5);
          client.resultsTimer = client.day ? overTheLine() : 1.5;
          payRace(false);
        }
        break;
      case 'run':
        if (mine) toast(e.time == null ? 'That one doesn\'t count' : `${track.closed ? 'Lap' : 'Run'} ${e.run}: ${formatTime(e.time)}`);
        break;
      case 'backToStart':
        client.views.get(e.pod.id)?.resetPieces();
        if (e.pod === seat) snapCamera();
        break;
      case 'dry':
        if (mine) { showWarning('Out of fuel: going down', 3); alarms.powerDown(); }
        break;
      case 'out':
        if (mine && race.session === 'race') {
          client.wrecked = e.part ?? null;
          showWarning(e.reason, 3);
          client.resultsTimer = 1.5;
          payRace(true);
        }
        break;
      case 'jump':
        effects.dustBurst(e.x, e.y, 8);
        break;
      case 'rockfall': {
        // A rock comes down: dust all round it, and a thump if it lands near the pod you're watching.
        effects.dustBurst(e.x, e.y, 26);
        grit.thump(e.x, e.y, 0, 0, 40);
        const near = client.followed ? Math.hypot(client.followed.x - e.x, client.followed.y - e.y) : Infinity;
        if (near < 160) audio.bang(0.4 * (1 - near / 160));
        break;
      }
      case 'stall':
        // A compressor stall: a bang and a belch of flame from that engine (aero.js).
        client.views.get(e.pod.id)?.onStall(e.engine, e.smoke);
        if (heard) audio.bang(0.3);
        if (mine) { showStall(e.engine, e.smoke); alarms.stall(e.engine); }
        else if (!heard && aboard) audio.bang(0.15);
        if (aboard) thump(0.25);
        break;
      case 'clatter':
        // Stones off the rough: a puff of grit (the gravel hiss in audio.js is the sound, not thumps,
        // which sounded like hitting a wall).
        effects.dustBurst(e.x, e.y, 3);
        if (aboard) thump(0.1 + 0.15 * e.strength, Math.random() - 0.5);
        if (aboard && Math.random() < 0.12) chipWindow();
        break;
      case 'gate':
        if (mine) { showWarning('Missed a gate: engines held back', 2); alarms.gate(); }
        break;
      case 'waterOut':
        if (mine) toast('Water tank empty');
        break;
      case 'tanksAway':
        if (mine) toast('Drop tanks away');
        break;
      case 'pitIn':
        if (mine) {
          const work = [e.fuel > 0.01 && `fuel +${Math.round(e.fuel * 100)}%`, e.repair > 0.01 && 'repairs'].filter(Boolean).join(', ');
          toast(`Pit crew: ${work || 'check over'} (${e.total.toFixed(1)} s)`);
        }
        break;
      case 'pitOut':
        if (mine) toast('Go go go');
        break;
      case 'land':
        // A hard or crooked landing throws up more dust and thumps louder.
        effects.dustBurst(e.x, e.y, Math.round(clamp(8 + e.strength + e.slip, 8, 45)));
        grit.thump(e.x, e.y, e.pod.vx, e.pod.vy, clamp(e.strength + e.slip, 8, 45));
        if (heard) audio.bang(clamp((e.strength + e.slip * 2) / 80, 0.08, 0.5));
        if (aboard) thump(0.2 + (e.strength + e.slip) / 50);
        if (mine && e.slip > tuning.impactDamageSpeed) toast('Landed sideways');
        break;
    }
  }
}

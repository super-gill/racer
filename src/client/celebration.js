/**
 * Celebrations: the podium after a race, at the end of a championship and of a season, and when you go up a league. A screen of its own,
 * 'podium', which one press leaves. What there is to celebrate is worked out in shared/occasions.js, and podiumScene.js draws it.
 */
import { clearStage, drawStage, setStage } from './podiumScene.js';
import { audio } from './audio.js';
import { showKeys } from './gamepad.js';
import { pressKey } from './input.js';
import { $, escapeHtml, focused } from './dom.js';
import { client } from './state.js';

let queue = [], specOf = null, after = null, quiet = null;

/**
 * Shows these one after another, then calls then(). Straight there if there is nothing to show.
 * occasions: shared/occasions.js, with nulls for what there wasn't. spec(key): the machine that goes with a step's key.
 */
export function celebrate(occasions, spec, then) {
  queue = occasions.filter(Boolean);
  if (!queue.length) { then(); return; }
  specOf = spec;
  after = then;
  focused()?.blur();
  client.screen = 'podium';
  showNext();
}

const listHtml = ({ way, title, to, names }) => `<section class="${way}"><h2>${title}</h2><p>to the ${escapeHtml(to)}</p><ol>${names.map(({ place, name, mine }) => `<li${mine ? ' class="mine"' : ''}><b>${place}</b>${escapeHtml(name)}</li>`).join('')}</ol></section>`;

function showNext() {
  const { kind, title, line, banner, level, steps, lists = [] } = queue.shift(), page = $('podium-screen');
  setStage({ banner, level, lifted: lists.length > 0, steps: steps.map((s) => ({ ...s, spec: specOf(s.key) })) });
  quiet?.();
  quiet = audio.cheer(0.5 + level * 0.17);
  page.dataset.kind = kind;
  $('podium-title').textContent = title;
  $('podium-line').textContent = line;
  $('podium-lists').innerHTML = lists.map(listHtml).join('');
  showKeys($('podium-keys'), 'Enter: carry on');
  // Out of the dark again for each one.
  page.classList.remove('show');
  void page.offsetWidth;
  page.classList.add('show');
}

/** Any of the buttons for yes or back: the next one, or on to where it was going. */
export function podiumKeys(pressed) {
  if (!['Enter', 'Escape', 'Space', 'Backspace'].some((key) => pressed.has(key))) return;
  if (queue.length) { showNext(); return; }
  $('podium-screen').classList.remove('show');
  clearStage();
  quiet?.();
  quiet = null;
  const then = after;
  after = specOf = null;
  then();
}

/** Every frame while it is up, in place of the race. */
export function drawCelebration(dt) { drawStage(dt, (strength) => audio.bang(0.35 * strength, 1.1, 420)); }

$('podium-screen').addEventListener('click', () => pressKey('Enter'));

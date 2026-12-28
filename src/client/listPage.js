/**
 * A page made of one list: the things to pick from on the left, and only the lit one written out on the right. Every line
 * is one stop for a controller or the arrow keys, and what you can do with the lit one is along the bottom, by button
 * (Cross, Square, Triangle, Circle, or Enter, B, G, Esc), where the mouse can press it too. L1 / R1 turn the pages
 * along the top, and L2 / R2 or Left / Right the kinds under them. "All the numbers" writes everything out and opens
 * your frame's bars beside it, until it is pressed again.
 *
 * A page says what is on it (ListPage) and this draws it: the computer (shopPages.js) and your frames (podPage.js).
 * What the buttons do is hangar.js's business, by their data-do and data-id, like every other button in the hangar.
 *
 * @typedef {{ do: string, id?: string, label: string, off?: boolean }} Act   something to do, and whether it can't be done now
 * @typedef {[label: string, text: string, tone?: 'gain' | 'cost']} Fact
 * @typedef {object} Details          what is said about the lit one
 * @property {string} [picture]       its picture, as HTML
 * @property {string} [name]          if not the item's own
 * @property {string} [slogan]        a maker's, with its name on its own sign
 * @property {string} [says]          a line or two in words
 * @property {Fact[]} [facts]
 * @property {string[]} [warn]        what to watch out for
 * @typedef {object} Item             one line of the list
 * @property {string} id
 * @property {string} name
 * @property {string} [note]          small, under the name
 * @property {string} [picture]
 * @property {string} [group]         the heading it stands under: said once, over the first of them
 * @property {number | null} [gain]   what it would do to your frame's rating
 * @property {string} [mark]          a word instead: 'Done', 'Yours'
 * @property {string} [side]          at the end of the line: mostly the price
 * @property {boolean} [poor]         you can't have it now: the price is greyed
 * @property {string} [preview]       for the bars beside it (hangar.js, preview)
 * @property {string} [look]          a maker's colours for the right-hand side ('site-garrison')
 * @property {boolean} [goes]         it leads to another page, so one click with the mouse is enough
 * @property {(Act | null)[]} [acts]  what Cross and Square do with it
 * @property {string} [why]           why the first of them can't be done, or what it needs
 * @property {(all: boolean) => Details} details   all: with every number
 * @typedef {object} ListPage
 * @property {string} key             the page and kind open: what was lit is remembered for each
 * @property {string} title
 * @property {string} look            the page's colours ('site-yard')
 * @property {{ name: string, slogan: string }} [masthead]
 * @property {[action: string, options: any[], current: string]} tabs      the pages, turned with L1 and R1
 * @property {[action: string, options: any[], current: string]} [kinds]   the kinds on this one, with L2 and R2
 * @property {string} purse           top right
 * @property {Item[]} items
 * @property {string} empty           said when there are none
 * @property {{ text: string, acts: Act[] }} [ask]   a question to answer first. The last answer changes nothing
 * @property {Act} [back]             what Circle does, if not close the panel
 */
import { escapeHtml } from './dom.js';
import { row } from './partCards.js';

/** The page on the screen. @type {ListPage | null} */
let open = null;
let all = false;                         // every number, or the few that matter
/** What was lit on each page, and where in its list. @type {Map<string, { id: string, at: number }>} */
const places = new Map();

/** A button's own sign on the controller, and its key. */
const SIGNS = { main: ['x', '&#10005;', 'Enter'], second: ['s', '&#9633;', 'B'], numbers: ['t', '&#9651;', 'G'], back: ['o', '&#9675;', 'Esc'] };
export const sign = (kind) => { const [colour, shape, key] = SIGNS[kind]; return `<i class="sign ${colour} pad-only">${shape}</i><i class="sign key-only">${key}</i>`; };
/** @param {Act} act @param {string} kind which of SIGNS */
export const button = ({ do: action, id, label, off }, kind) => `<button class="${kind}" data-do="${action}"${id === undefined ? '' : ` data-id="${escapeHtml(id)}"`}${off ? ' disabled' : ''} tabindex="-1">${sign(kind)}${escapeHtml(label)}</button>`;

/** The lit item: the one last lit here, or whatever now stands where it stood. */
function lit() {
  if (!open?.items.length) return null;
  const was = places.get(open.key);
  return open.items.find((it) => it.id === was?.id) ?? open.items[Math.min(was?.at ?? 0, open.items.length - 1)];
}

/** Everything is forgotten: a new career. */
export function resetLists() { places.clear(); all = false; }
export function toggleNumbers() { all = !all; }
/** For the bars: what the lit item would do to your frame. */
export const litPreview = () => (open?.ask ? null : lit()?.preview ?? null);

/* ---------- Drawing it ---------- */

const signboard = ({ name, slogan }) => `<div class="masthead"><div class="name">${escapeHtml(name)}</div><div class="slogan">${escapeHtml(slogan)}</div></div>`;

/** @param {ListPage} page */
export function listPage(page) {
  open = page;
  const [tabs, kinds] = [page.tabs, page.kinds], ends = (left, right, inside) => `<i class="sign pad-only">${left}</i>${inside}<i class="sign pad-only">${right}</i>`;
  let group;
  const rows = page.items.map((it) => {
    const head = it.group && it.group !== group ? `<h2>${escapeHtml(group = it.group)}</h2>` : '';
    return head + line(it, it === lit());
  });
  return `<div class="list-page${all ? ' all' : ''}" data-key="${escapeHtml(page.key)}">
    <div class="list-top"><h1>${escapeHtml(page.title)}</h1>${ends('L1', 'R1', row(...tabs))}<b class="purse">${escapeHtml(page.purse)}</b></div>
    <div class="list-body shop-page ${page.look}">
      ${page.masthead ? signboard(page.masthead) : ''}
      ${kinds && kinds[1].length > 1 ? `<div class="list-kinds">${ends('L2', 'R2', row(...kinds))}</div>` : ''}
      <div class="list-columns"><div class="list-rows">${rows.join('') || `<p class="about">${escapeHtml(page.empty)}</p>`}</div><div class="list-lit">${litHtml()}</div></div>
    </div>
    <div class="list-foot">${footHtml()}</div></div>`;
}

/** @param {Item} item @param {boolean} on */
function line({ id, name, note, picture, gain, mark, side, poor, preview }, on) {
  const middle = mark ? `<span class="mid gain">${escapeHtml(mark)}</span>` : gain ? `<span class="mid ${gain > 0 ? 'gain' : 'cost'}">${gain > 0 ? '+' : ''}${gain}</span>` : '';
  return `<button class="list-row${on ? ' on' : ''}${poor ? ' poor' : ''}" data-do="pick" data-id="${escapeHtml(id)}"${preview ? ` data-preview="${escapeHtml(preview)}"` : ''}>${picture ?? ''}
    <span class="what">${escapeHtml(name)}${note ? `<small>${escapeHtml(note)}</small>` : ''}</span>${middle}${side ? `<span class="side">${escapeHtml(side)}</span>` : ''}</button>`;
}

function litHtml() {
  const it = lit();
  if (!it || !open) return '';
  const { picture = '', name = it.name, slogan, says = '', facts = [], warn = [] } = it.details(all);
  const question = open.ask && `<div class="notice ask"><p>${escapeHtml(open.ask.text)}</p>${open.ask.acts.map(({ do: action, id = '', label, off }) =>
    `<button data-do="${action}" data-id="${escapeHtml(id)}"${off ? ' disabled' : ''}>${escapeHtml(label)}</button>`).join('')}</div>`;
  return `<div class="lit-card shop-page ${it.look ?? open.look}">${slogan ? signboard({ name, slogan }) : ''}${picture}${slogan ? '' : `<div class="part-name">${escapeHtml(name)}</div>`}${question || `${says ? `<p class="says">${escapeHtml(says)}</p>` : ''}
    <dl>${facts.map(([label, text, tone = '']) => `<dt>${escapeHtml(label)}</dt><dd class="${tone}">${escapeHtml(text)}</dd>`).join('')}</dl>
    ${it.why ? `<div class="notice why">${escapeHtml(it.why)}</div>` : ''}${warn.map((text) => `<div class="cost">${escapeHtml(text)}</div>`).join('')}`}</div>`;
}

function footHtml() {
  if (open?.ask) return `<span class="hint">${sign('main')}Choose</span>${button({ ...(open.ask.acts.at(-1) ?? { do: 'close' }), label: 'Back' }, 'back')}`;
  const [main, second] = lit()?.acts ?? [], back = open?.back ?? { do: 'close', label: 'Close' };
  return `${main ? button(main, 'main') : ''}${second ? button(second, 'second') : ''}${lit()?.preview ? button({ do: 'numbers', label: all ? 'Fewer numbers' : 'All the numbers' }, 'numbers') : ''}${button(back, 'back')}`;
}

/* ---------- Getting about in it ---------- */

const page = (panel) => panel.querySelector('.list-page');
/** The part of a panel that scrolls: a list's lines, or the whole of any other panel. */
export const scrollerOf = (panel) => panel.querySelector('.list-rows') ?? panel;
export const isList = (panel) => !!page(panel);

/** Lights a line and writes it out on the right. Returns whether it is one. */
export function lightRow(panel, row_) {
  if (!open || !row_?.matches?.('.list-row') || open.ask) return false;
  const { id } = row_.dataset;
  places.set(open.key, { id, at: open.items.findIndex((it) => it.id === id) });
  if (row_.classList.contains('on')) return true;
  panel.querySelector('.list-row.on')?.classList.remove('on');
  row_.classList.add('on');
  panel.querySelector('.list-lit').innerHTML = litHtml();
  panel.querySelector('.list-lit').scrollTop = 0;
  panel.querySelector('.list-foot').innerHTML = footHtml();
  return true;
}

/** Where a list is scrolled to, to hand to settle once it has been drawn again. */
export const listPlace = (panel) => (isList(panel) ? { key: page(panel).dataset.key, top: scrollerOf(panel).scrollTop } : null);

/** After it is drawn: the lit line has the highlight and is in view, or the answer to a question that changes nothing. */
export function settle(panel, was = null) {
  const rows = scrollerOf(panel), at = lit();
  if (was?.key === page(panel).dataset.key) rows.scrollTop = was.top;
  if (at && open) places.set(open.key, { id: at.id, at: open.items.indexOf(at) });
  const row_ = panel.querySelector('.list-row.on');
  row_?.scrollIntoView({ block: 'nearest' });
  if (row_ === panel.querySelector('.list-row')) rows.scrollTop = 0;      // with the heading over it
  ([...panel.querySelectorAll('.ask button')].at(-1) ?? row_ ?? panel.querySelector('.list-foot .back'))?.focus({ preventScroll: true });
}

/** The lines to move between, or a question's answers. @returns {any[]} */
export const listStops = (panel) => [...panel.querySelectorAll(open?.ask ? '.ask button:not(:disabled)' : '.list-row')];

/** A line was pressed. With the mouse that only lights it, unless it leads somewhere: its buttons are along the bottom. */
export function pressRow(panel, row_, mouse) {
  lightRow(panel, row_);
  if (mouse && !lit()?.goes) return;
  const main = panel.querySelector('.list-foot .main'), why = panel.querySelector('.why');
  if (main && !main.disabled) { main.click(); return; }
  why?.classList.remove('nudge');
  void why?.offsetWidth;                 // starts the shake again
  why?.classList.add('nudge');
}

const FOOT_KEYS = { KeyB: '.second', KeyG: '.numbers', Escape: '.back', Backspace: '.back' };
/** The keys a list has for itself, apart from up and down. Returns whether it used one. */
export function listKeys(panel, pressed) {
  for (const [code, which] of Object.entries(FOOT_KEYS)) if (pressed.has(code)) { panel.querySelector(`.list-foot ${which}:not(:disabled)`)?.click(); return true; }
  const turn = ['ArrowRight', 'BracketRight'].some((k) => pressed.has(k)) ? 1 : ['ArrowLeft', 'BracketLeft'].some((k) => pressed.has(k)) ? -1 : 0;
  if (!turn) return false;
  const kinds = open?.ask ? [] : [...panel.querySelectorAll('.list-kinds button')], k = kinds.findIndex((b) => b.classList.contains('on'));
  kinds[(k + turn + kinds.length) % kinds.length]?.click();
  return true;
}


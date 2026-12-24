/**
 * The engine bench: the hangar's panel for building an engine from two (shared/engineBuild.js says how the pieces
 * work together, garage.js does the work). Nothing here is needed to race: an engine as it was sold suits any
 * compressor.
 *
 * The bench holds a plan: the engine on the stand, where each piece comes from, the settings and a name. Everything
 * shown is what the plan would make. Nothing changes until it is built.
 *
 * The page fills the screen: the engine in three pieces, in the order the air goes through them (it comes in on the
 * right), each with what it is and its setting right under it. The pieces themselves are drawn by benchView.js in the
 * boxes marked data-piece. hangar.js shows the page in its panel and passes on the clicks (benchActions), like the
 * parts shops.
 */
import { PARTS, engineAir, rolledStats, describeStats } from '../shared/parts.js';
import { PIECES, PIECE_KINDS, TUNING, TUNE_MAX, cleanTuning, pieceStats } from '../shared/engineBuild.js';
import { ENGINE_NAME_MAX, garageSpec, specWith, fittedItem, spareItems, pieceSources, draftEngine, changesEngine, repairItem, repairCost, sellPiece, sellPrice, itemTitle } from '../shared/garage.js';
import { benchLocked, buildEngineFor, fitPart } from '../shared/career.js';
import { isSealed } from '../shared/deals.js';
import { ratingAsNew, compareBuilds, podBuild, podStats, topSpeedKmh } from '../shared/podBuild.js';
import { openCooling } from '../shared/flaps.js';
import { TUNING_DEFAULTS } from '../shared/tuning.js';
import { leagueEntry, LEAGUES, leagueOf } from '../shared/season.js';
import { condClass, credits } from './partCards.js';
import { entryWarnings } from './shopPages.js';
import { escapeHtml } from './dom.js';

const percent = (v) => `${Math.round(v * 100)}%`;
/** The stand's choice for an engine made of spares alone. */
const NEW = 'new';

/** @type {{ into: string | null, burner: string | null, turbine: string | null, set: Record<string, number>, name: string }} */
let plan = { into: null, burner: null, turbine: null, set: cleanTuning(null), name: '' };
/** Has this plan's engine been run on the stand? */
let fired = false;
/** Is the list of loose pieces open? */
let shelfOpen = false;

/** Puts an engine on the stand as it is now: one of yours by id, the one on the pod if there is none, or a new one from spares. */
export function openBench(career, id = null) {
  // An engine on loan is sealed: it never goes on the stand.
  const mine = [fittedItem(career, 'engines'), ...spareItems(career, 'engines')].filter((it) => it && !it.loan);
  const own = mine.find((it) => it.id === id) ?? (id === NEW ? null : mine[0] ?? null);
  const first = (kind) => (own ? own.id : pieceSources(career, kind)[0]?.id ?? null);
  plan = { into: own?.id ?? null, burner: first('burner'), turbine: first('turbine'), set: cleanTuning(own?.build?.set), name: own?.name ?? '' };
  // Two halves of the same spare are not a new engine: start from two different ones if there are any.
  if (!own) plan.turbine = pieceSources(career, 'turbine').find((s) => s.item.kind || s.id !== plan.burner)?.id ?? plan.turbine;
  fired = false;
}

/** What the plan would make, or null. Something it needs may have been sold or fitted since: then it starts again. */
export function benchDraft(career) {
  const draft = draftEngine(career, plan);
  if (draft || (!plan.into && !plan.burner)) return draft;
  openBench(career);
  return draftEngine(career, plan);
}

const own = (career) => career.items.find((it) => it.id === plan.into) ?? null;
/** Is there anything to build, if only a new name? */
function canBuild(career) {
  const draft = benchDraft(career);
  return !!draft && !benchLocked(career, plan) && (changesEngine(career, plan) || (own(career)?.name ?? '') !== (draft.name ?? ''));
}

/* ---------- The page ---------- */

/** The models to draw: { turbine, burner, compressor } as ids from parts.js, or null with no engine to work on. */
export function benchPieces(career) {
  const draft = benchDraft(career);
  if (!draft) return null;
  const part = (kind) => draft.build?.[kind].part ?? draft.part;
  return { turbine: part('turbine'), burner: part('burner'), compressor: garageSpec(career).parts.compressor };
}

/** Beside the title: the engine on the stand, its name and the shelf. */
export function benchHead(career) {
  const draft = benchDraft(career), n = career.pieces.length;
  const shelfButton = n ? `<button data-do="shelf" class="small${shelfOpen ? ' on' : ''}" aria-expanded="${shelfOpen}">Loose pieces (${n})</button>` : '';
  if (!draft) return shelfButton;
  const canMake = PIECE_KINDS.every((kind) => pieceSources(career, kind).length);
  const stand = [...career.items.filter((it) => it.slot === 'engines' && !it.loan).map((it) => [it.id, `${itemTitle(it)} (${it.id === career.fitted.engines ? 'on your pod' : `spare, ${percent(it.cond)}`})`]),
    ...(canMake ? [[NEW, 'A new engine from spares']] : [])];
  return `<label for="engine-stand">On the stand</label><select id="engine-stand" data-bench="stand">${stand.map(([id, label]) =>
    `<option value="${escapeHtml(id)}"${id === (plan.into ?? NEW) ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>
    <label for="engine-name">Name</label><input id="engine-name" data-bench="name" type="text" maxlength="${ENGINE_NAME_MAX}" value="${escapeHtml(plan.name)}" placeholder="${escapeHtml(itemTitle({ ...draft, name: '' }))}">${shelfButton}`;
}

export function benchPage(career) {
  const draft = benchDraft(career);
  if (!draft) return `<div class="sub">There is no engine here to work on. The shops have some, and so does the junk yard.</div>${shelf(career)}`;
  const spec = specWith(career, 'engines', draft), changes = changesEngine(career, plan), spare = plan.into !== career.fitted.engines, air = engineAir(spec);
  const compressor = PARTS.compressor[spec.parts.compressor], fitted = fittedItem(career, 'compressor');
  return `${shelf(career)}
    <div class="bench-pieces">
      ${pieceColumn(career, 'turbine')}
      ${flowArrow('heat', 'heat')}
      ${pieceColumn(career, 'burner')}
      ${flowArrow(air ? String(air.gets) : 'air', !air || air.state === 'balanced' ? 'good' : 'poor')}
      ${column('compressor', 'Compressor', 'feeds air to the burner', `<div class="piece-name">${escapeHtml(compressor.name)}${fitted ? ` <span class="cond ${condClass(fitted.cond)}">${percent(fitted.cond)}</span>` : ''}</div>
        <button class="small" data-do="slot" data-id="compressor">Change it</button>`)}
    </div>
    ${verdict(career, spec, air)}
    <div class="bench-foot">${results(career, spec, spare)}
      <div class="bench-buttons">${changes && plan.into ? '<button data-do="benchreset">Put it back</button>' : '<button data-do="open" data-id="home">Test run</button>'}
        <button data-do="fire">Fire it up</button>${spare && !isSealed(career, 'engines') ? '<button data-do="buildfit">Build it and fit it</button>' : ''}<button data-do="buildit" class="primary"${canBuild(career) ? '' : ' disabled'}>Build it</button></div>
    </div>`;
}

/** One piece of the engine: its name, the box it is drawn in, what it is and its setting. */
const column = (kind, name, does, what) => `<div class="bench-col"><h2>${name}</h2><div class="sub">${does}</div><div class="bench-spot" data-piece="${kind}"></div>
  <div class="card-part">${what}${setting(kind)}</div></div>`;

/** A burner or turbine: the arrows go through everywhere one could come from (the engine's own, the shelf, a spare engine). */
function pieceColumn(career, kind) {
  const sources = pieceSources(career, kind, plan.into), k = sources.findIndex((s) => s.id === plan[kind]), { id, item, piece } = sources[k];
  const engine = PARTS.engines[piece.part], from = id === plan.into ? 'its own' : item.kind ? 'loose piece' : 'from a spare engine';
  const { gains, costs } = describeStats(pieceStats(kind, rolledStats(engine, piece.roll)));
  const arrow = (d, mark, label) => `<button data-do="swap" data-id="${kind}:${d}" aria-label="${label} ${kind}"${sources.length > 1 ? '' : ' disabled'}>${mark}</button>`;
  return column(kind, PIECES[kind].name, PIECES[kind].does, `<div class="piece-swap">${arrow(-1, '&#8249;', 'Previous')}
    <div><div class="piece-name">${escapeHtml(engine.name)} <span class="cond ${condClass(piece.cond)}">${percent(piece.cond)}</span></div><div class="sub">${k + 1} of ${sources.length}, ${from}</div></div>${arrow(1, '&#8250;', 'Next')}</div>
    <div class="piece-does">${gains.length || costs.length ? `<span class="gain">${escapeHtml(gains.join(', '))}</span> <span class="cost">${escapeHtml(costs.join(', '))}</span>` : '<span class="even">The baseline.</span>'}</div>`);
}

/** Between two pieces: what goes from one to the next. */
const flowArrow = (label, look) => `<div class="bench-flow ${look}"><svg viewBox="0 0 100 50" aria-hidden="true"><path d="M98 12H34V2L3 25l31 23V38h64z"/></svg><span>${label}</span></div>`;

/** A piece's setting: a step down, where it stands, a step up. */
function setting(key) {
  const { label, down, up } = TUNING[key], v = plan.set[key];
  const step = (d, text) => `<button data-do="tune" data-id="${key}:${d}" aria-label="${label}: ${d < 0 ? down : up}"${Math.abs(v + d) > TUNE_MAX ? ' disabled' : ''}>${text}</button>`;
  const pips = Array.from({ length: TUNE_MAX * 2 + 1 }, (_, i) => i - TUNE_MAX).map((at) => `<i class="${at === v ? 'on' : at === 0 ? 'mid' : ''}"></i>`).join('');
  return `<div class="tune-row">${step(-1, '&#8722;')}<div class="pips" role="img" aria-label="${label} setting ${v} of ${TUNE_MAX}">${pips}</div>${step(1, '+')}</div><div class="tune-ends"><span>${down}</span><span>${up}</span></div>`;
}

const VERDICTS = {
  balanced: ['gain', 'Balanced', 'Both give all they have.'],
  starved: ['cost', 'Starved: runs hot, loses push', 'Turn the compressor up or the burner down, or fit a bigger compressor.'],
  surging: ['cost', 'Surging: stalls easily, twitchy', 'Turn the compressor down or the burner up, or fit a smaller compressor.'],
};

/** Under the pieces: how the burner and the compressor get on, what the stand's dials say, and anything in the way of building. */
function verdict(career, spec, air) {
  const [cls, short, more] = air ? VERDICTS[air.state] : ['gain', 'As it was sold', 'Its maker matched it to every compressor. You never have to change it.'];
  const engines = career.items.filter((it) => it.slot === 'engines' && !it.loan);
  const alone = engines.length === 1 && !career.pieces.length
    ? '<div class="sub">You need a second engine to swap pieces. The junk yard sells wrecks with one good piece, cheap. <button class="small" data-do="open" data-id="shop">Look in the junk yard</button></div>' : '';
  const locked = benchLocked(career, plan) ? '<div class="cost">Your build is locked until this championship ends, so the engine on your pod stays as it is.</div>'
    : isSealed(career, 'engines') ? '<div class="cost">Your pod has a maker\'s sealed engine until the deal ends. What you build here waits in the rack.</div>' : '';
  return `<div class="bench-verdict ${cls}"><div>${air ? `<span class="even">Burner wants <b>${air.wants}</b> air, gets <b>${air.gets}</b></span> ` : ''}<span class="${cls}">${short}</span> <span class="sub">${fired ? readings(spec, air) : more}</span></div>${alone}${locked}${entryWarnings(career, spec, ['engines'])}</div>`;
}

/** What the stand's dials say once it has run. */
function readings(spec, air) {
  const T = TUNING_DEFAULTS, b = podBuild(spec, 1);
  const heat = Math.min(1, T.heatRate * b.heat / (T.coolRate * b.cooling * openCooling(b, T))), red = T.overstressHeat + b.redLine - 1;
  const sound = !air || air.state === 'balanced' ? 'It runs clean.' : air.state === 'starved' ? 'It gasps at full revs.' : 'It coughs when the revs drop.';
  return `${sound} Flat out it holds ${percent(heat)} heat, red line ${percent(red)}.`;
}

/** What the plan's engine does to your pod: the figures that matter most, then whatever else moves. */
const HEADLINES = { cooling: 'Cooling', response: 'Spool-up', redLine: 'Red line', durability: 'Hard wearing' };
function results(career, spec, spare) {
  const before = garageSpec(career), now = podStats(before, 1), then = podStats(spec, 1), { limit } = leagueEntry(career.season);
  const rating = ratingAsNew(spec), left = limit - rating, speed = topSpeedKmh(then) - topSpeedKmh(now);
  const figure = (label, change, text) => `<div class="figure"><label>${label}</label><b class="${change > 0 ? 'gain' : change < 0 ? 'cost' : ''}">${change ? `${change > 0 ? '+' : ''}${text}` : 'same'}</b></div>`;
  const points = (key) => (key === 'redLine' ? Math.round(then.redLineHeat * 100) - Math.round(now.redLineHeat * 100) : Math.round((then[key] / now[key] - 1) * 100));
  const { better, worse } = compareBuilds(before, spec), rest = [...better, ...worse].filter((r) => r.key !== 'speed' && !(r.key in HEADLINES)).map((r) => r.text);
  return `<div class="bench-results"><div class="figures"><div class="figure"><label>Pod rating, as new</label><b>${rating}</b>${limit && left >= 0
    ? ` <span class="sub" title="${escapeHtml(LEAGUES[leagueOf(career.season)].name)}">${left === 0 ? 'right on' : `${left} under`} the limit of ${limit}</span>` : ''}</div>
    ${figure('Top speed', speed, `${speed} km/h`)}${Object.entries(HEADLINES).map(([key, label]) => figure(label, points(key), `${points(key)}%`)).join('')}</div>
    <div class="sub" title="${escapeHtml(rest.join(', '))}">${spare ? 'On your pod, against the engine it has.' : 'Against your pod now.'}${rest.length ? ` Also ${escapeHtml(rest.join(', '))}.` : ''}</div></div>`;
}

/** Loose burners and turbines, while the list is open: repair them or sell them. */
function shelf(career) {
  if (!career.pieces.length || !shelfOpen) return '';
  return `<div class="bench-shelf">${career.pieces.map((p) => `<div class="card-part slim"><div class="part-name">${escapeHtml(itemTitle(p))}</div><div class="cond ${condClass(p.cond)}">${percent(p.cond)}</div>
    ${repairCost(p) ? `<button data-do="piecefix" data-id="${p.id}"${career.credits ? '' : ' disabled'}>Repair &#183; ${credits(repairCost(p))}</button>` : ''}<button data-do="piecesell" data-id="${p.id}">Sell &#183; ${credits(sellPrice(p))}</button></div>`).join('')}</div>`;
}

/* ---------- Clicks ---------- */

/** Typed in the name box. Returns whether there is anything to build now. */
export function nameEngine(career, name) { plan.name = name; return canBuild(career); }

/** How the plan's engine would sound: for the audio and the room. */
export function benchSound(career) {
  const spec = specWith(career, 'engines', benchDraft(career)), b = podBuild(spec, 1);
  return { spool: b.spool, thrust: b.thrust, state: engineAir(spec)?.state ?? 'balanced' };
}

function build(career, fit) {
  const result = buildEngineFor(career, plan);
  if (!result.ok) return result;
  const on = fit && fitPart(career, 'engines', result.item.id);
  openBench(career, result.item.id);
  return { ...result, text: on ? `${itemTitle(result.item)}: on the pod` : result.text };
}

/**
 * What each button does. Returns a result to save and announce ({ ok, text }), or nothing if only the plan changed.
 * @type {Record<string, (career: any, id: string) => any>}
 */
export const benchActions = {
  stand: (career, id) => openBench(career, id),
  swap: (career, id) => {
    const [kind, d] = id.split(':'), ids = pieceSources(career, kind, plan.into).map((s) => s.id);
    plan[kind] = ids[(ids.indexOf(plan[kind]) + Number(d) + ids.length) % ids.length];
    fired = false;
  },
  shelf: () => { shelfOpen = !shelfOpen; },
  tune: (_, id) => { const [key, d] = id.split(':'); plan.set = cleanTuning({ ...plan.set, [key]: plan.set[key] + Number(d) }); fired = false; },
  benchreset: (career) => openBench(career, plan.into),
  fire: () => { fired = true; },
  buildit: (career) => build(career, false),
  buildfit: (career) => build(career, true),
  piecefix: (career, id) => repairItem(career, id),
  piecesell: (career, id) => sellPiece(career, id),
};

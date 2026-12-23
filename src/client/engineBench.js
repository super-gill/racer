/**
 * The engine bench: the hangar's panel for building an engine from two (shared/engineBuild.js says how the pieces
 * work together, garage.js does the work). Nothing here is needed to race: an engine as it was sold suits any
 * compressor.
 *
 * The bench holds a plan: the engine on the stand, where each piece comes from, the settings and a name. Everything
 * shown is what the plan would make. Nothing changes until it is built.
 *
 * hangar.js shows the page in its panel and passes on the clicks (benchActions), like the parts shops.
 */
import { PARTS, engineAir } from '../shared/parts.js';
import { PIECES, PIECE_KINDS, TUNING, TUNE_KEYS, TUNE_MAX, cleanTuning } from '../shared/engineBuild.js';
import { ENGINE_NAME_MAX, garageSpec, specWith, fittedItem, spareItems, pieceSources, draftEngine, changesEngine, repairItem, repairCost, sellPiece, sellPrice, itemTitle } from '../shared/garage.js';
import { benchLocked, buildEngineFor, fitPart } from '../shared/career.js';
import { ratingAsNew, compareBuilds, podBuild } from '../shared/podBuild.js';
import { openCooling } from '../shared/flaps.js';
import { TUNING_DEFAULTS } from '../shared/tuning.js';
import { leagueEntry, LEAGUES, leagueOf } from '../shared/season.js';
import { changeLines, condClass, credits, partHead } from './partCards.js';
import { entryWarnings } from './shopPages.js';
import { escapeHtml } from './dom.js';

const percent = (v) => `${Math.round(v * 100)}%`;
/** The stand's choice for an engine made of spares alone. */
const NEW = 'new';

/** @type {{ into: string | null, burner: string | null, turbine: string | null, set: Record<string, number>, name: string }} */
let plan = { into: null, burner: null, turbine: null, set: cleanTuning(null), name: '' };
/** Has this plan's engine been run on the stand? */
let fired = false;

/** Puts an engine on the stand as it is now: one of yours by id, the one on the pod if there is none, or a new one from spares. */
export function openBench(career, id = null) {
  const own = career.items.find((it) => it.id === id) ?? (id === NEW ? null : fittedItem(career, 'engines') ?? spareItems(career, 'engines')[0] ?? null);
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

/** Your pod with the plan's engine on it, for the stats, or null if that is the engine it has. */
export function benchSpec(career) {
  const draft = benchDraft(career);
  return draft && (plan.into !== career.fitted.engines || changesEngine(career, plan)) ? specWith(career, 'engines', draft) : null;
}

const own = (career) => career.items.find((it) => it.id === plan.into) ?? null;
/** Is there anything to build, if only a new name? */
function canBuild(career) {
  const draft = benchDraft(career);
  return !!draft && !benchLocked(career, plan) && (changesEngine(career, plan) || (own(career)?.name ?? '') !== (draft.name ?? ''));
}

/* ---------- The page ---------- */

export function benchPage(career) {
  const draft = benchDraft(career), engines = career.items.filter((it) => it.slot === 'engines'), canMake = PIECE_KINDS.every((kind) => pieceSources(career, kind).length);
  const intro = '<div class="sub">Build an engine out of two. You never have to: an engine as it was sold suits any compressor.</div>';
  if (!draft) return `${intro}<div class="sub">There is no engine here to work on. The shops have some, and so does the junk yard.</div>${shelf(career)}`;
  const stand = [...engines.map((it) => [it.id, itemTitle(it), it.id === career.fitted.engines ? 'on your pod' : `spare, ${percent(it.cond)}`]),
    ...(canMake ? [[NEW, 'A new engine', 'from spares and the shelf']] : [])];
  const spec = specWith(career, 'engines', draft), locked = benchLocked(career, plan), changes = changesEngine(career, plan);
  const spare = plan.into !== career.fitted.engines, off = canBuild(career) ? '' : ' disabled';
  return `${intro}
    ${engines.length === 1 && !career.pieces.length ? '<div class="sub">You need a second engine to swap pieces. The junk yard sells wrecks with one good piece, cheap.</div><button class="small" data-do="open" data-id="shop">Look in the junk yard</button>' : ''}
    <h2>On the stand</h2><div class="menu-buttons bench-list">${stand.map(([id, label, note]) => pickButton('stand', id, id === (plan.into ?? NEW), label, note)).join('')}</div>
    ${PIECE_KINDS.map((kind) => pieceList(career, kind)).join('')}
    <h2>Airflow</h2>${airflowBars(spec)}
    <h2>Settings</h2><div class="sub">Each step is worth about a point of rating, or moves the airflow.</div>${TUNE_KEYS.map(settingRow).join('')}
    <h2>What it makes</h2><div class="card-part fitted">${partHead(draft)}
      <div class="against">${spare ? 'On your pod, against the engine it has:' : 'On your pod, against now:'}</div>${changeLines(compareBuilds(garageSpec(career), spec), spare || changes ? undefined : 'Nothing changed yet.')}${fired ? readings(spec) : ''}</div>
    <div class="bench-row name-row"><label for="engine-name">Name it</label><input id="engine-name" data-bench="name" type="text" maxlength="${ENGINE_NAME_MAX}" value="${escapeHtml(plan.name)}" placeholder="${escapeHtml(itemTitle({ ...draft, name: '' }))}"></div>
    ${locked ? '<div class="cost">Your build is locked until this championship ends, so the engine on your pod stays as it is.</div>' : ''}
    ${shelf(career)}
    <div class="menu-buttons stay">${limitLine(career, spec)}<button data-do="fire">Fire it up</button><button data-do="buildit" class="primary"${off}>Build it</button>
    ${spare ? '<button data-do="buildfit">Build it and fit it</button>' : ''}${changes && plan.into ? '<button data-do="benchreset" class="back">Put it back as it was</button>' : '<button data-do="open" data-id="home" class="back">Take the pod for a test run</button>'}</div>`;
}

const pickButton = (action, id, on, label, note, warn = '') => `<button data-do="${action}" data-id="${escapeHtml(id)}"${on ? ' class="on"' : ''}>${escapeHtml(label)}<span class="tags ${warn}">${escapeHtml(note)}</span></button>`;

/** Where a kind of piece could come from: the engine's own, the shelf, or a spare engine, which would be opened for it. */
function pieceList(career, kind) {
  const { name, does } = PIECES[kind];
  return `<h2>${name}: ${does}</h2><div class="menu-buttons bench-list">${pieceSources(career, kind, plan.into).map(({ id, item, piece }) => {
    const from = id === plan.into ? 'its own' : item.kind ? 'on the shelf' : 'out of a spare engine';
    const air = kind === 'burner' ? `, wants ${PARTS.engines[piece.part].flow} air` : '';
    return pickButton(`pick${kind}`, id, plan[kind] === id, PARTS.engines[piece.part].name, `${percent(piece.cond)}, ${from}${air}`, condClass(piece.cond));
  }).join('')}</div>`;
}

const VERDICTS = {
  balanced: ['gain', 'Balanced. Both give all they have.'],
  starved: ['cost', 'Starved. The burner wants more air than the compressor has: it runs hot and loses push. Fit a bigger compressor, turn the compressor up or the burner down.'],
  surging: ['cost', 'Surging. The compressor gives more air than the burner can use: the engine stalls easily and the pod twitches. Fit a smaller compressor, turn the compressor down or the burner up.'],
};

/** How much air the burner wants and the compressor gives, side by side. */
function airflowBars(spec) {
  const air = engineAir(spec), compressor = PARTS.compressor[spec.parts.compressor];
  if (!air) return `<div class="sub">As it was sold: its maker matched it to every compressor. Change a piece or a setting and the burner has to suit your ${escapeHtml(compressor.name)}.</div>`;
  const bar = (label, v) => `<div class="air"><label>${escapeHtml(label)}</label><div class="bar"><i style="width:${Math.max(4, Math.min(100, (v - 75) * 1.8))}%"></i></div><span>${v}</span></div>`;
  const [cls, says] = VERDICTS[air.state];
  return `<div class="airflow ${cls}-air">${bar('Burner wants', air.wants)}${bar(`${compressor.name} gives`, air.gets)}</div><div class="${cls}">${says}</div>`;
}

function settingRow(key) {
  const { label, down, up } = TUNING[key], v = plan.set[key];
  const step = (d, text) => `<button data-do="tune" data-id="${key}:${d}" aria-label="${label}: ${d < 0 ? down : up}"${Math.abs(v + d) > TUNE_MAX ? ' disabled' : ''}>${text}</button>`;
  return `<div class="tune-row"><label>${label}</label><span class="tags">${down}</span>${step(-1, '&#8722;')}<b>${v > 0 ? '+' : ''}${v}</b>${step(1, '+')}<span class="tags">${up}</span></div>`;
}

/** The points left under your league's limit, or the warnings if it is over it or breaks your next event's rule. */
function limitLine(career, spec) {
  const { limit } = leagueEntry(career.season), rating = ratingAsNew(spec), left = limit - rating;
  return entryWarnings(career, spec, ['engines']) + (limit && left >= 0
    ? `<div class="limit">Rates <b>${rating}</b> as new: <b>${left === 0 ? 'right on' : `${left} point${left === 1 ? '' : 's'} under`}</b> the ${escapeHtml(LEAGUES[leagueOf(career.season)].name)}'s limit of ${limit}.</div>`
    : '');
}

/** What the stand's dials say once it has run. */
function readings(spec) {
  const T = TUNING_DEFAULTS, b = podBuild(spec, 1), air = engineAir(spec);
  const heat = Math.min(1, T.heatRate * b.heat / (T.coolRate * b.cooling * openCooling(b, T))), red = T.overstressHeat + b.redLine - 1;
  const sound = !air || air.state === 'balanced' ? 'It runs clean.' : air.state === 'starved' ? 'It gasps at full revs.' : 'It coughs when the revs drop.';
  return `<div class="against">On the stand:</div><div>${sound} Flat out with the vents open it holds ${percent(heat)} heat, and its red line is ${percent(red)}.</div>`;
}

/** Loose burners and turbines: repair them or sell them. */
function shelf(career) {
  if (!career.pieces.length) return '';
  return `<h2>On the shelf</h2>${career.pieces.map((p) => `<div class="card-part slim"><div class="part-name">${escapeHtml(itemTitle(p))}</div><div class="cond ${condClass(p.cond)}">${percent(p.cond)}</div>
    ${repairCost(p) ? `<button data-do="piecefix" data-id="${p.id}"${career.credits ? '' : ' disabled'}>Repair &#183; ${credits(repairCost(p))}</button>` : ''}<button data-do="piecesell" data-id="${p.id}">Sell &#183; ${credits(sellPrice(p))}</button></div>`).join('')}`;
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
  pickburner: (_, id) => { plan.burner = id; fired = false; },
  pickturbine: (_, id) => { plan.turbine = id; fired = false; },
  tune: (_, id) => { const [key, d] = id.split(':'); plan.set = cleanTuning({ ...plan.set, [key]: plan.set[key] + Number(d) }); fired = false; },
  benchreset: (career) => openBench(career, plan.into),
  fire: () => { fired = true; },
  buildit: (career) => build(career, false),
  buildfit: (career) => build(career, true),
  piecefix: (career, id) => repairItem(career, id),
  piecesell: (career, id) => sellPiece(career, id),
};

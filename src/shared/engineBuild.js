/**
 * Engine building: an engine is two pieces, and pieces from different engines can be put together.
 *
 *   burner    makes the push, and with it the heat and the fuel burn
 *   turbine   turns those into revs: spool-up, red line, wear, and how the engine takes a beating
 *
 * Splitting an engine's stats between its pieces loses nothing: both pieces of the same engine add up to
 * exactly what the shop sold. The compressor is a part of its own, and it has to feed the burner: each
 * compressor supplies so much air, each burner wants so much (flow in parts.js, 100 on the stock parts).
 * Within FLOW_SLACK they are balanced and give all they have. Further apart it costs:
 *
 *   burner too big for the compressor     starved: less push, more heat
 *   compressor too big for the burner     surging: stalls easily, twitchy
 *
 * Each piece, and the compressor's fit to this engine, can be set up to TUNE_MAX steps either way (TUNING).
 *
 * An engine whose two pieces belong together, set as they left the factory, suits any compressor: its maker
 * saw to that. So nobody has to build one, and airflow only counts once an engine has been changed.
 *
 * Only numbers in and out: parts.js looks the pieces up, garage.js keeps the ones you own.
 */

/**
 * Is the engine bench in the game? Mothballed for v1, to come back in a later expansion: set open to true and it is
 * all there again, with its place in the hangar and the junk yard's wrecked engines. While it is shut nobody can
 * build an engine, but the ones in a career already still race, wear, repair and sell, and loose pieces can be sold
 * at the junk yard. The tests open it, so it keeps working in the meantime.
 */
export const ENGINE_BENCH = { open: false };

/** @type {Record<string, { name: string, does: string }>} */
export const PIECES = {
  burner: { name: 'Burner', does: 'push, heat and fuel burn' },
  turbine: { name: 'Turbine', does: 'spool-up, red line and wear' },
};
export const PIECE_KINDS = Object.keys(PIECES);

/** The engine stats that come from the burner. Weight is half and half, the rest is the turbine's. */
const BURNER_STATS = new Set(['thrust', 'heat', 'fuel', 'relight']);

/** One piece's part of an engine's stats (rolled, not worn). */
export function pieceStats(kind, stats) {
  const out = {};
  for (const [key, v] of Object.entries(stats)) {
    if (key === 'mass') out.mass = v / 2;
    else if (BURNER_STATS.has(key) === (kind === 'burner')) out[key] = v;
  }
  return out;
}

/** What a worn-out piece loses. The two add up to a worn-out engine (WEAR in parts.js). */
export const PIECE_WEAR = { burner: { thrust: -0.05, heat: 0.12 }, turbine: { thrust: -0.03 } };
/** How much of an engine's wear and damage each piece takes: the turbine is the delicate one. */
export const WEAR_SHARE = { burner: 0.7, turbine: 1.3 };

/** How far each setting goes, either way. */
export const TUNE_MAX = 3;
/**
 * What one step up does: to the piece itself, and to the air it wants or gives. A step down does the opposite.
 * A step is worth about one point of rating, or none where all it changes is something the rating leaves out.
 * @type {Record<string, { label: string, down: string, up: string, stats: Record<string, number>, flow: number }>}
 */
export const TUNING = {
  burner: { label: 'Burner', down: 'cooler', up: 'more push', stats: { thrust: 0.0025, heat: 0.02 }, flow: 2 },
  turbine: { label: 'Turbine', down: 'higher red line', up: 'quicker spool', stats: { spool: 0.02, redLine: -0.006, wear: 0.04 }, flow: 0 },
  compressor: { label: 'Compressor', down: 'steadier', up: 'more air', stats: { stall: 0.04 }, flow: 2 },
};
export const TUNE_KEYS = Object.keys(TUNING);
export const noTuning = () => Object.fromEntries(TUNE_KEYS.map((key) => [key, 0]));
/** Safe settings: whole steps within reach. */
export const cleanTuning = (set) => Object.fromEntries(TUNE_KEYS.map((key) =>
  [key, Number.isInteger(set?.[key]) ? Math.max(-TUNE_MAX, Math.min(TUNE_MAX, set[key])) : 0]));

/** The stats of the settings, as amounts to add. */
export const tuningStats = (set) => TUNE_KEYS.filter((key) => set[key]).map((key) =>
  Object.fromEntries(Object.entries(TUNING[key].stats).map(([stat, v]) => [stat, v * set[key]])));

/** Do these two pieces belong together, set as they came? Then it is the engine its maker sold. */
export const asSold = ({ burner, turbine, set }) => burner.part === turbine.part && burner.roll === turbine.roll && TUNE_KEYS.every((key) => !set[key]);

/** Compressor and burner this close in airflow count as balanced. */
export const FLOW_SLACK = 4;
/** What a gap of 100 past the slack would cost: amounts added to the build. */
const STARVED = { thrust: -0.35, heat: 1.2 };
const SURGING = { stall: 4, damping: -0.5 };

/**
 * How a built engine and its compressor get on. burnerFlow, compressorFlow: the parts' own airflow.
 * { wants, gets, state: 'balanced' | 'starved' | 'surging', stats }. stats is what the mismatch costs.
 */
export function airflow(burnerFlow, compressorFlow, set) {
  const wants = burnerFlow + TUNING.burner.flow * set.burner, gets = compressorFlow + TUNING.compressor.flow * set.compressor;
  const over = (Math.abs(gets - wants) - FLOW_SLACK) / 100;
  if (over <= 0) return { wants, gets, state: 'balanced', stats: {} };
  const cost = gets < wants ? STARVED : SURGING;
  return { wants, gets, state: gets < wants ? 'starved' : 'surging', stats: Object.fromEntries(Object.entries(cost).map(([stat, v]) => [stat, v * over])) };
}

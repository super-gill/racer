/**
 * What the rivals race: for each maker, a ladder of pods on its own hull, by what they rate with new parts. A league's
 * field is a rung of it (racers.js). Data only, written by tools/rival-pods.mjs: change that and run it, not this.
 * A pod is its parts in the order of SLOT_KEYS, after the hull.
 */
import { SLOT_KEYS } from './parts.js';
import { MAKER_HULLS } from './kitbash.js';

/** The roll of a rival's Backyard parts. */
export const RIVAL_SEED = 43;

/** @type {Record<string, Record<number, string>>} */
const LADDERS = {
  garrison: {
    472: 'veteran cartridge screen plain gills slab quad standard',
    497: 'warden cartridge screen plain gills slab quad standard',
    507: 'warden cartridge bellmouth plain gills slab quad standard',
    524: 'warden cartridge bellmouth plain gills slab clipped standard',
    530: 'warden cartridge bellmouth plain gills slab none standard',
    550: 'warden matched bellmouth plain gills slab none drop',
    570: 'warden high bellmouth plain gills slab none drop',
    585: 'warden high grille plain gills slab none drop',
    597: 'warden high ram funnel gills slab none drop',
    608: 'warden high ram vortex radiator slab none drop',
  },
  vellani: {
    472: 'pitpony low screen standard thermostat petals swept small',
    497: 'circuito stock screen standard bleed petals swept small',
    507: 'circuito stock polished standard thermostat petals swept small',
    524: 'circuito stock cone standard bleed petals swept small',
    530: 'circuito stock cone trimmed bleed petals swept small',
    550: 'circuito high cone standard bleed petals swept small',
    570: 'kestrels high cone standard bleed petals blades small',
    585: 'kestrels high ram trimmed bleed petals blades small',
    597: 'kestrels high ram trimmed bleed petals none small',
    608: 'kestrels high ram snap bleed petals none drop',
  },
  deepcut: {
    472: 'pitpony matched snorkel cooled spray clamshell delta long',
    497: 'kestrels matched snorkel cooled spray clamshell delta long',
    507: 'kestrels bleed snorkel cooled spray clamshell none long',
    524: 'kestrels twospeed snorkel cooled spray clamshell none long',
    530: 'kestrels roots snorkel cooled spray clamshell none long',
    550: 'kestrels roots nacelle cooled spray clamshell none long',
    570: 'warden roots ram cooled spray clamshell none long',
    585: 'warden roots ram twin spray clamshell none long',
    597: 'warden high ram twin radiator clamshell none long',
    608: 'straight8 high ram twin shutters clamshell none drop',
  },
  backyard: {
    472: 'frankenjet low trumpets flare rattle doors scrap jerry',
    497: 'frankenjet roots trumpets flare rattle doors scrap jerry',
    507: 'frankenjet overboost trumpets flare rattle doors scrap slim',
    524: 'frankenjet overboost trumpets trimmed rattle doors scrap jerry',
    530: 'frankenjet overboost trumpets stovepipe rattle doors clipped jerry',
    550: 'frankenjet overboost polished stovepipe rattle doors clipped jerry',
    570: 'frankenjet overboost cone stovepipe rattle doors none jerry',
    585: 'frankenjet overboost ram stovepipe rattle doors none jerry',
    597: 'frankenjet overboost ram funnel rattle doors none jerry',
    608: 'straight8 overboost ram funnel rattle doors none jerry',
  },
  lab: {
    472: 'pitpony stock screen standard thermostat vanes quad slim',
    497: 'kestrel stock screen standard thermostat vanes quad foam',
    507: 'kestrel stock screen standard coldplate vanes quad foam',
    524: 'kestrel stock polished standard coldplate vanes quad foam',
    530: 'kestrel stock polished standard thermostat vanes clipped foam',
    550: 'kestrel plasma polished standard thermostat vanes clipped foam',
    570: 'kestrel plasma comb standard thermostat vanes clipped foam',
    585: 'kestrel plasma comb vortex thermostat vanes clipped foam',
    597: 'kestrel plasma comb vortex thermostat vanes none foam',
    608: 'kestrel plasma comb vortex coldplate vanes none foam',
  },
  coach: {
    472: 'pitpony stock screen standard thermostat fanbrake rudder slim',
    497: 'pitpony stock screen standard thermostat fanbrake faired pressed',
    507: 'pitpony stock screen standard radiator fanbrake faired pressed',
    524: 'pitpony stock polished standard radiator fanbrake faired pressed',
    530: 'pitpony stock polished twin radiator fanbrake faired pressed',
    550: 'kestrel stock polished twin radiator fanbrake faired pressed',
    570: 'kestrel roots polished twin radiator fanbrake faired pressed',
    585: 'kestrels roots grille twin radiator fanbrake faired pressed',
    597: 'straight8 roots grille twin radiator fanbrake faired pressed',
    608: 'straight8 roots grille twin radiator fanbrake none pressed',
  },
  shipyard: {
    472: 'pitpony stock screen funnel seawater seaanchor rudder small',
    497: 'pitpony bilge ventilator funnel seawater seaanchor rudder small',
    507: 'pitpony bilge ventilator funnel seawater seaanchor rudder slim',
    524: 'kestrel bilge ventilator funnel seawater seaanchor rudder slim',
    530: 'donkey bilge ventilator funnel seawater seaanchor rudder slim',
    550: 'donkey bilge ventilator funnel seawater seaanchor clipped bunker',
    570: 'donkey bilge grille funnel seawater seaanchor none bunker',
    585: 'donkey twospeed ram funnel seawater seaanchor none bunker',
    597: 'donkey high ram funnel cowlflaps seaanchor none bunker',
    608: 'straight8 high ram funnel radiator seaanchor none bunker',
  },
  boneyard: {
    472: 'pitpony stock screen standard thermostat speedbrake quad wing',
    497: 'pitpony stock screen standard cowlflaps speedbrake tailplane wing',
    507: 'kestrel stock screen standard cowlflaps speedbrake tailplane wing',
    524: 'kestrel twospeed screen standard cowlflaps speedbrake tailplane wing',
    530: 'kestrel twospeed screen eyelid cowlflaps speedbrake tailplane wing',
    550: 'kestrel twospeed polished eyelid cowlflaps speedbrake tailplane wing',
    570: 'kestrels twospeed nacelle eyelid cowlflaps speedbrake tailplane wing',
    585: 'airliner twospeed nacelle eyelid cowlflaps speedbrake none wing',
    597: 'airliner high nacelle eyelid cowlflaps speedbrake none wing',
    608: 'airliner high ram eyelid cowlflaps none none wing',
  },
};

/** The parts of a maker's pod at a rung. */
export function rivalParts(maker, rung) {
  const ids = LADDERS[maker][rung].split(' ');
  return Object.fromEntries([['hull', MAKER_HULLS[maker]], ...SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot, i) => [slot, ids[i]])]);
}

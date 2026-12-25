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
    472: 'veteran cartridge bellmouth buckets gills slab quad standard',
    497: 'warden cartridge bellmouth buckets gills slab quad standard',
    507: 'warden cartridge bellmouth buckets gills slab quad drop',
    524: 'warden cartridge bellmouth buckets gills slab none drop',
    530: 'warden cartridge bellmouth buckets gills slab none drop',
    550: 'warden twospeed bellmouth plain gills slab none drop',
    570: 'warden high nacelle plain gills slab none drop',
    585: 'warden high ram eyelid gills slab none drop',
    597: 'straight8 high ram vortex radiator slab none drop',
    608: 'straight8 high ram vortex shutters none none drop',
  },
  vellani: {
    472: 'pitpony stock screen standard thermostat petals quad small',
    497: 'circuito stock screen standard thermostat petals swept small',
    507: 'circuito stock screen standard bleed petals swept small',
    524: 'circuito stock cone standard thermostat petals swept small',
    530: 'circuito stock cone standard bleed petals swept small',
    550: 'kestrels stock cone standard bleed petals swept small',
    570: 'kestrels high cone standard bleed petals swept small',
    585: 'kestrels high ram standard bleed petals swept small',
    597: 'kestrels high ram trimmed bleed petals blades small',
    608: 'kestrels high ram trimmed bleed petals none small',
  },
  deepcut: {
    472: 'pitpony bleed scoop cooled spray clamshell none long',
    497: 'kestrels bleed snorkel cooled spray clamshell none long',
    507: 'kestrels matched snorkel cooled spray clamshell none long',
    524: 'kestrels plasma snorkel cooled spray clamshell none long',
    530: 'kestrels plasma snorkel trimmed spray clamshell none long',
    550: 'kestrels plasma grille trimmed spray clamshell none long',
    570: 'straight8 plasma ram funnel spray clamshell none long',
    585: 'straight8 high ram vortex bleed clamshell none long',
    597: 'straight8 high ram vortex bleed none none drop',
    608: 'straight8 high ram vortex bleed none none drop',
  },
  backyard: {
    472: 'frankenjet stock trumpets flare rattle doors scrap jerry',
    497: 'kestrel overboost trumpets flare rattle doors scrap jerry',
    507: 'frankenjet overboost trumpets flare rattle doors scrap jerry',
    524: 'frankenjet overboost polished flare rattle doors scrap jerry',
    530: 'frankenjet overboost polished stovepipe rattle doors scrap jerry',
    550: 'frankenjet overboost polished stovepipe rattle doors none jerry',
    570: 'frankenjet overboost ram stovepipe rattle doors none jerry',
    585: 'frankenjet overboost ram vortex rattle doors none jerry',
    597: 'straight8 overboost ram vortex rattle doors none jerry',
    608: 'straight8 overboost ram funnel bleed doors none drop',
  },
  lab: {
    472: 'pitpony stock screen standard thermostat vanes quad slim',
    497: 'kestrel stock screen standard thermostat vanes quad foam',
    507: 'kestrel stock screen standard coldplate vanes quad foam',
    524: 'kestrel stock polished standard coldplate vanes quad foam',
    530: 'kestrel stock polished standard coldplate vanes quad foam',
    550: 'kestrels stock polished standard coldplate vanes clipped foam',
    570: 'kestrels plasma polished standard coldplate vanes clipped foam',
    585: 'kestrels plasma polished vortex coldplate vanes clipped foam',
    597: 'kestrel plasma comb vortex coldplate vanes clipped foam',
    608: 'kestrel plasma comb vortex coldplate vanes none foam',
  },
  coach: {
    472: 'pitpony stock screen standard thermostat fanbrake quad slim',
    497: 'pitpony stock screen standard thermostat fanbrake faired pressed',
    507: 'pitpony stock screen standard radiator fanbrake faired pressed',
    524: 'kestrel stock screen standard radiator fanbrake faired pressed',
    530: 'kestrel stock screen trimmed radiator fanbrake faired pressed',
    550: 'kestrel stock polished trimmed radiator fanbrake faired pressed',
    570: 'kestrel stock grille twin radiator fanbrake faired pressed',
    585: 'kestrel roots grille twin radiator fanbrake faired pressed',
    597: 'kestrels roots grille twin radiator fanbrake faired pressed',
    608: 'straight8 roots grille twin radiator fanbrake faired pressed',
  },
  shipyard: {
    472: 'pitpony stock screen funnel seawater seaanchor rudder slim',
    497: 'pitpony bilge ventilator funnel seawater seaanchor rudder slim',
    507: 'veteran bilge ventilator funnel seawater seaanchor rudder slim',
    524: 'donkey bilge ventilator funnel seawater seaanchor rudder standard',
    530: 'donkey bilge ventilator funnel seawater seaanchor rudder bunker',
    550: 'donkey bilge ventilator funnel cowlflaps seaanchor none bunker',
    570: 'donkey roots ram funnel seawater seaanchor none bunker',
    585: 'straight8 high ram funnel seawater seaanchor none bunker',
    597: 'straight8 high ram vortex shutters none none bunker',
    608: 'straight8 high ram vortex shutters none none drop',
  },
  boneyard: {
    472: 'pitpony stock screen standard thermostat speedbrake quad wing',
    497: 'kestrel stock screen standard thermostat speedbrake tailplane wing',
    507: 'kestrel stock screen standard cowlflaps speedbrake tailplane wing',
    524: 'kestrel stock polished standard cowlflaps speedbrake tailplane wing',
    530: 'kestrel stock nacelle standard cowlflaps speedbrake tailplane wing',
    550: 'airliner stock nacelle standard cowlflaps speedbrake tailplane wing',
    570: 'airliner twospeed nacelle eyelid cowlflaps speedbrake tailplane wing',
    585: 'airliner twospeed nacelle eyelid cowlflaps speedbrake none bunker',
    597: 'airliner high nacelle eyelid cowlflaps speedbrake none drop',
    608: 'airliner high ram eyelid cowlflaps none none drop',
  },
};

/** The parts of a maker's pod at a rung. */
export function rivalParts(maker, rung) {
  const ids = LADDERS[maker][rung].split(' ');
  return Object.fromEntries([['hull', MAKER_HULLS[maker]], ...SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot, i) => [slot, ids[i]])]);
}

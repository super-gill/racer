/**
 * What the rivals race: for each maker, a ladder of pods on its own hull, by what they rate with new parts. A league's
 * field is a rung of it (racers.js). Data only, written by tools/rival-pods.mjs: change that and run it, not this.
 * A pod is its parts in the order of SLOT_KEYS, after the hull.
 */
import { SLOT_KEYS } from './parts.js';
import { MAKER_HULLS } from './kitbash.js';

/** The roll of a rival's Backyard parts. */
export const RIVAL_SEED = 43;

/** The top of every ladder. A hull that is out of date before then has the best it can do there. */
export const TOP_RUNG = 608;

/** @type {Record<string, Record<number, string>>} */
const LADDERS = {
  garrison: {
    472: 'veteran cartridge bellmouth buckets gills slab quad standard',
    497: 'warden cartridge bellmouth buckets gills slab quad standard',
    507: 'warden cartridge bellmouth buckets gills slab quad drop',
    524: 'warden cartridge nacelle plain gills slab quad drop',
    530: 'warden high bellmouth plain gills slab quad drop',
    550: 'warden high nacelle vortex gills slab blades drop',
    570: 'straight8 high comb vortex shutters none live drop',
    585: 'straight8 high comb vortex shutters none live drop',
    597: 'straight8 high comb vortex shutters none live drop',
    608: 'straight8 high comb vortex shutters none live drop',
  },
  vellani: {
    472: 'pitpony stock screen snap thermostat petals quad small',
    497: 'circuito stock screen standard thermostat petals swept small',
    507: 'circuito stock screen standard bleed petals swept small',
    524: 'circuito stock cone standard twostage petals swept small',
    530: 'circuito stock cone standard bleed petals swept small',
    550: 'circuito high cone standard bleed petals swept small',
    570: 'kestrels high ram standard bleed petals swept small',
    585: 'kestrels high ram trimmed bleed petals none small',
    597: 'kestrels high ram snap bleed petals none drop',
    608: 'straight8 high ram trimmed bleed petals blades drop',
  },
  deepcut: {
    472: 'pitpony matched scoop cooled spray clamshell delta long',
    497: 'airliner matched scoop cooled spray clamshell delta long',
    507: 'airliner matched scoop cooled spray clamshell none long',
    524: 'airliner matched comb cooled spray clamshell none long',
    530: 'airliner matched comb trimmed spray clamshell none long',
    550: 'airliner high comb vortex spray clamshell blades long',
    570: 'straight8 high comb vortex shutters none blades drop',
    585: 'straight8 high comb vortex shutters none blades drop',
    597: 'straight8 high comb vortex shutters none blades drop',
    608: 'straight8 high comb vortex shutters none blades drop',
  },
  backyard: {
    472: 'frankenjet stock trumpets flare rattle doors scrap jerry',
    497: 'frankenjet overboost trumpets stovepipe rattle doors scrap jerry',
    507: 'frankenjet overboost trumpets stovepipe rattle doors scrap drop',
    524: 'frankenjet overboost comb trimmed rattle doors scrap drop',
    530: 'kestrels overboost comb trimmed rattle doors scrap drop',
    550: 'straight8 overboost comb vortex rattle none blades drop',
    570: 'straight8 overboost comb vortex shutters none blades drop',
    585: 'straight8 overboost comb vortex shutters none blades drop',
    597: 'straight8 overboost comb vortex shutters none blades drop',
    608: 'straight8 overboost comb vortex shutters none blades drop',
  },
  lab: {
    472: 'pitpony stock screen standard thermostat vanes quad small',
    497: 'kestrel stock screen standard thermostat vanes quad slim',
    507: 'kestrel stock screen standard thermostat vanes clipped slim',
    524: 'kestrel stock polished standard thermostat vanes clipped slim',
    530: 'kestrel stock polished standard thermostat vanes clipped foam',
    550: 'kestrel plasma polished standard thermostat vanes clipped foam',
    570: 'kestrel plasma polished vortex thermostat vanes live foam',
    585: 'kestrel plasma comb vortex thermostat vanes live foam',
    597: 'kestrels plasma comb vortex thermostat vanes live foam',
    608: 'warden plasma comb vortex coldplate vanes live foam',
  },
  coach: {
    472: 'pitpony stock screen standard thermostat fanbrake quad slim',
    497: 'kestrel stock screen standard thermostat fanbrake quad pressed',
    507: 'kestrel stock screen standard thermostat fanbrake clipped pressed',
    524: 'kestrel stock screen standard radiator fanbrake faired pressed',
    530: 'kestrel stock screen twin radiator fanbrake faired pressed',
    550: 'kestrel stock polished twin radiator fanbrake faired pressed',
    570: 'kestrel roots grille twin radiator fanbrake faired pressed',
    585: 'straight8 roots grille trimmed radiator fanbrake faired pressed',
    597: 'straight8 high grille twin radiator fanbrake faired pressed',
    608: 'straight8 high grille vortex radiator none live drop',
  },
  shipyard: {
    472: 'kestrel bilge screen cooled seawater seaanchor rudder small',
    497: 'kestrel bilge ventilator funnel seawater seaanchor rudder small',
    507: 'donkey bilge ventilator funnel seawater seaanchor rudder small',
    524: 'donkey bilge ventilator funnel seawater seaanchor none bunker',
    530: 'donkey bilge ventilator funnel seawater none none bunker',
    550: 'donkey high comb funnel seawater none blades drop',
    570: 'straight8 high comb vortex shutters none live drop',
    585: 'straight8 high comb vortex shutters none live drop',
    597: 'straight8 high comb vortex shutters none live drop',
    608: 'straight8 high comb vortex shutters none live drop',
  },
  boneyard: {
    472: 'pitpony stock screen standard cowlflaps speedbrake rudder small',
    497: 'pitpony stock screen standard cowlflaps speedbrake tailplane wing',
    507: 'kestrel stock screen standard cowlflaps speedbrake tailplane wing',
    524: 'kestrel twospeed screen eyelid cowlflaps speedbrake tailplane wing',
    530: 'kestrel twospeed screen eyelid cowlflaps speedbrake tailplane wing',
    550: 'kestrel twospeed nacelle eyelid cowlflaps speedbrake tailplane wing',
    570: 'airliner high nacelle eyelid cowlflaps speedbrake tailplane wing',
    585: 'airliner high nacelle vortex bleed speedbrake live drop',
    597: 'straight8 high comb vortex shutters none live drop',
    608: 'straight8 high comb vortex shutters none live drop',
  },
};

/** The parts of a maker's pod at a rung. */
export function rivalParts(maker, rung) {
  const ids = LADDERS[maker][rung].split(' ');
  return Object.fromEntries([['hull', MAKER_HULLS[maker]], ...SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot, i) => [slot, ids[i]])]);
}

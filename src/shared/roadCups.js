/**
 * What the rivals fly in each road machine's own cup, and each model's racers for its class's trophy (specials.js), as the
 * parts that aren't what it is sold with. Data only, written by tools/new-machines.mjs: change that and run it, not this.
 */

/** Each cup's limit, and its five, the quickest first (CUP_GRID in specials.js). @type {Record<string, { limit: number, grid: Record<string, string>[] }>} */
export const CUPS = {
  errand: { limit: 510, grid: [{ engines: 'kestrels' }, { engines: 'donkey', nozzle: 'standard' }, { engines: 'kestrels' }, { engines: 'veteran' }, { engines: 'veteran' }] },
  ticket: { limit: 515, grid: [{ engines: 'kestrels' }, { engines: 'donkey' }, { engines: 'kestrels' }, { engines: 'veteran', flaps: 'twostage' }, { compressor: 'high' }] },
  halfday: { limit: 505, grid: [{ engines: 'veteran' }, { engines: 'warden' }, { compressor: 'high' }, { engines: 'kestrel', nozzle: 'standard' }, { compressor: 'plasma' }] },
  fidget: { limit: 535, grid: [{ compressor: 'high', nozzle: 'funnel' }, { compressor: 'high', nozzle: 'vortex' }, { engines: 'donkey', compressor: 'high' }, { engines: 'airliner', intakes: 'cone' }, { engines: 'kestrels', compressor: 'high' }] },
  regular: { limit: 510, grid: [{ engines: 'kestrels', flaps: 'twostage' }, { engines: 'mistral' }, { engines: 'kestrels', flaps: 'twostage' }, { engines: 'veteran', flaps: 'twostage' }, { compressor: 'plasma' }] },
  oddjob: { limit: 505, grid: [{ engines: 'kestrels' }, { engines: 'airliner' }, { engines: 'kestrels' }, { engines: 'veteran', flaps: 'twostage' }, { compressor: 'plasma' }] },
  doorstep: { limit: 510, grid: [{ engines: 'donkey' }, { engines: 'straight8' }, { engines: 'airliner' }, { engines: 'warden' }, { engines: 'warden' }] },
  outing: { limit: 500, grid: [{ engines: 'kestrels' }, { engines: 'strada' }, { intakes: 'ram' }, { engines: 'veteran' }, { engines: 'veteran' }] },
  seaside: { limit: 510, grid: [{ engines: 'kestrels', flaps: 'twostage' }, { engines: 'mistral' }, { engines: 'kestrels', flaps: 'twostage' }, { engines: 'veteran', flaps: 'twostage' }, { compressor: 'plasma' }] },
  detour: { limit: 525, grid: [{ compressor: 'high', fins: 'clipped' }, { engines: 'straight8', compressor: 'plasma' }, { engines: 'warden', compressor: 'high' }, { engines: 'mistral', nozzle: 'trimmed' }, { engines: 'kestrel', compressor: 'high' }] },
  weekday: { limit: 490, grid: [{ intakes: 'nacelle' }, { engines: 'pulsejet' }, { engines: 'pitpony' }, { engines: 'circuito', fins: 'rudder' }, { fins: 'clipped' }] },
  quorum: { limit: 510, grid: [{ nozzle: 'funnel' }, { engines: 'kestrel', compressor: 'high', nozzle: 'vortex' }, { engines: 'veteran', nozzle: 'funnel' }, { engines: 'kestrels' }, { compressor: 'matched' }] },
  elope: { limit: 535, grid: [{ engines: 'mistral', nozzle: 'funnel' }, { engines: 'airliner', intakes: 'grille' }, { engines: 'strada', compressor: 'twospeed' }, { engines: 'mistral' }, { engines: 'mistral', nozzle: 'funnel' }] },
  bonus: { limit: 535, grid: [{ compressor: 'high', flaps: 'seawater' }, { engines: 'warden', compressor: 'plasma', intakes: 'ram' }, { engines: 'donkey', compressor: 'plasma' }, { engines: 'mistral', fins: 'clipped' }, { engines: 'kestrel', compressor: 'high', nozzle: 'trimmed' }] },
  verdict: { limit: 545, grid: [{ compressor: 'high', intakes: 'grille' }, { engines: 'warden', compressor: 'plasma', intakes: 'ram' }, { compressor: 'high', nozzle: 'vortex' }, { engines: 'mistral', nozzle: 'eyelid' }, { engines: 'airliner', compressor: 'high' }] },
  alibi: { limit: 550, grid: [{ compressor: 'plasma', nozzle: 'vortex' }, { engines: 'airliner', compressor: 'high', intakes: 'ram' }, { engines: 'kestrels', compressor: 'plasma', intakes: 'ram' }, { engines: 'straight8', compressor: 'plasma' }, { engines: 'donkey', compressor: 'high', nozzle: 'funnel' }] },
  sabbatical: { limit: 515, grid: [{ engines: 'kestrels' }, { engines: 'mistral', compressor: 'roots' }, { engines: 'donkey' }, { engines: 'kestrel' }, { compressor: 'roots' }] },
};

/** Each model with every step done, up to its trophy's limit: the best, one a little off it, and one well off it. @type {Record<string, Record<string, string>[]>} */
export const RACERS = {
  errand: [{ engines: 'mistral', compressor: 'bilge' }, { engines: 'mistral', fins: 'clipped' }, { engines: 'kestrels', flaps: 'twostage' }],
  ticket: [{ engines: 'mistral', flaps: 'twostage' }, { engines: 'airliner' }, { engines: 'kestrel', fins: 'clipped' }],
  halfday: [{ engines: 'mistral', compressor: 'bilge' }, { engines: 'mistral', flaps: 'twostage' }, { engines: 'kestrels' }],
  fidget: [{ engines: 'mistral', nozzle: 'funnel' }, { engines: 'mistral', nozzle: 'trimmed' }, { engines: 'donkey', airBrakes: 'seaanchor' }],
  regular: [{ engines: 'mistral', compressor: 'bilge' }, { engines: 'mistral', compressor: 'matched' }, { engines: 'donkey', nozzle: 'standard' }],
  oddjob: [{ engines: 'straight8', compressor: 'plasma' }, { engines: 'straight8', compressor: 'roots' }, { engines: 'donkey' }],
  doorstep: [{ engines: 'straight8', compressor: 'high' }, { engines: 'airliner', intakes: 'grille' }, { engines: 'straight8' }],
  outing: [{ engines: 'straight8', compressor: 'high', flaps: 'twostage' }, { engines: 'airliner', intakes: 'grille' }, { engines: 'strada' }],
  seaside: [{ engines: 'mistral', compressor: 'bilge' }, { engines: 'mistral', compressor: 'matched' }, { engines: 'donkey', nozzle: 'standard' }],
  detour: [{ engines: 'mistral', compressor: 'twospeed', flaps: 'twostage' }, { engines: 'mistral', nozzle: 'funnel' }, { engines: 'donkey' }],
  weekday: [{ engines: 'airliner', intakes: 'cone' }, { engines: 'mistral', flaps: 'cowlflaps' }, { engines: 'donkey' }],
  quorum: [{ engines: 'mistral', nozzle: 'eyelid' }, { engines: 'mistral', compressor: 'matched' }, { engines: 'donkey' }],
  elope: [{ engines: 'mistral', compressor: 'twospeed' }, { engines: 'mistral', nozzle: 'funnel' }, { engines: 'airliner' }],
  bonus: [{ engines: 'warden', intakes: 'grille' }, { engines: 'warden', intakes: 'cone' }, { engines: 'mistral' }],
  verdict: [{ engines: 'mistral', nozzle: 'vortex' }, { engines: 'mistral', nozzle: 'funnel' }, { engines: 'airliner' }],
  alibi: [{ engines: 'donkey', compressor: 'high' }, { engines: 'kestrels', compressor: 'plasma' }, { engines: 'mistral' }],
  sabbatical: [{ engines: 'airliner', intakes: 'grille' }, { engines: 'mistral', nozzle: 'funnel' }, { engines: 'mistral' }],
  weekender: [{ engines: 'mistral', nozzle: 'vortex' }, { engines: 'mistral', nozzle: 'funnel' }, { engines: 'airliner' }],
};

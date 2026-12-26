/**
 * What the rivals fly in each road machine's own cup, and each model's racers for its class's trophy (specials.js), as the
 * parts that aren't what it is sold with. Data only, written by tools/new-machines.mjs: change that and run it, not this.
 */

/** Each cup's limit, and its five, the quickest first (CUP_GRID in specials.js). @type {Record<string, { limit: number, grid: Record<string, string>[] }>} */
export const CUPS = {
  errand: { limit: 510, grid: [{ engines: 'kestrels' }, { engines: 'donkey', nozzle: 'standard' }, { engines: 'kestrels' }, { engines: 'veteran' }, { engines: 'veteran' }] },
  ticket: { limit: 515, grid: [{ engines: 'kestrels' }, { engines: 'donkey' }, { engines: 'kestrels' }, { engines: 'veteran', flaps: 'twostage' }, { compressor: 'high' }] },
  halfday: { limit: 505, grid: [{ engines: 'veteran' }, { engines: 'warden' }, { compressor: 'high' }, { engines: 'kestrel', tank: 'slim' }, { compressor: 'plasma' }] },
  fidget: { limit: 535, grid: [{ compressor: 'high', tank: 'drop' }, { compressor: 'high', nozzle: 'vortex' }, { engines: 'donkey', compressor: 'high' }, { engines: 'airliner', intakes: 'cone' }, { engines: 'kestrels', compressor: 'high' }] },
  regular: { limit: 510, grid: [{ engines: 'kestrels' }, { engines: 'mistral' }, { engines: 'kestrels', flaps: 'twostage' }, { engines: 'veteran', flaps: 'twostage' }, { compressor: 'plasma' }] },
  oddjob: { limit: 505, grid: [{ engines: 'kestrels' }, { engines: 'airliner' }, { engines: 'kestrels' }, { engines: 'veteran', flaps: 'twostage' }, { compressor: 'plasma' }] },
  doorstep: { limit: 510, grid: [{ engines: 'donkey' }, { engines: 'straight8' }, { engines: 'airliner' }, { engines: 'warden' }, { engines: 'warden' }] },
  outing: { limit: 500, grid: [{ engines: 'kestrels' }, { engines: 'strada' }, { intakes: 'ram' }, { engines: 'veteran' }, { engines: 'veteran' }] },
  seaside: { limit: 510, grid: [{ engines: 'kestrels' }, { engines: 'mistral' }, { engines: 'kestrels', flaps: 'twostage' }, { engines: 'veteran', flaps: 'twostage' }, { compressor: 'plasma' }] },
  detour: { limit: 525, grid: [{ compressor: 'high', fins: 'clipped' }, { engines: 'straight8', compressor: 'plasma' }, { engines: 'warden', compressor: 'high' }, { engines: 'mistral', nozzle: 'trimmed' }, { engines: 'kestrel', compressor: 'high' }] },
  weekday: { limit: 490, grid: [{ tank: 'wing' }, { engines: 'pulsejet' }, { engines: 'pitpony' }, { engines: 'circuito', fins: 'rudder' }, { fins: 'clipped' }] },
  quorum: { limit: 510, grid: [{ tank: 'drop' }, { engines: 'kestrel', compressor: 'high', nozzle: 'vortex' }, { tank: 'drop' }, { engines: 'kestrels' }, { engines: 'veteran', compressor: 'matched' }] },
  elope: { limit: 535, grid: [{ engines: 'warden', tank: 'bunker' }, { engines: 'airliner', intakes: 'grille' }, { engines: 'mistral', tank: 'drop' }, { engines: 'mistral' }, { engines: 'warden', tank: 'bunker' }] },
  bonus: { limit: 535, grid: [{ compressor: 'plasma', tank: 'bunker' }, { engines: 'warden', compressor: 'plasma', intakes: 'ram' }, { engines: 'donkey', compressor: 'plasma' }, { engines: 'mistral', fins: 'clipped' }, { engines: 'kestrel', compressor: 'high', nozzle: 'trimmed' }] },
  verdict: { limit: 545, grid: [{ compressor: 'high', intakes: 'grille' }, { engines: 'warden', compressor: 'plasma', intakes: 'ram' }, { compressor: 'high', nozzle: 'vortex' }, { engines: 'mistral', tank: 'drop' }, { engines: 'airliner', compressor: 'high' }] },
  alibi: { limit: 550, grid: [{ compressor: 'plasma', nozzle: 'vortex' }, { engines: 'airliner', compressor: 'high', intakes: 'ram' }, { engines: 'kestrels', compressor: 'plasma', intakes: 'ram' }, { engines: 'straight8', compressor: 'plasma' }, { compressor: 'high', tank: 'drop' }] },
  sabbatical: { limit: 515, grid: [{ engines: 'kestrels' }, { engines: 'strada', intakes: 'grille' }, { engines: 'donkey' }, { engines: 'kestrel' }, { compressor: 'roots' }] },
};

/** Each model with every step done, up to its trophy's limit: the best, one a little off it, and one well off it. @type {Record<string, Record<string, string>[]>} */
export const RACERS = {
  errand: [{ engines: 'mistral', tank: 'bunker' }, { engines: 'mistral', fins: 'clipped' }, { engines: 'kestrels' }],
  ticket: [{ engines: 'mistral', flaps: 'twostage' }, { engines: 'airliner' }, { engines: 'kestrel', fins: 'clipped' }],
  halfday: [{ engines: 'warden', tank: 'bunker' }, { engines: 'mistral', flaps: 'twostage' }, { engines: 'kestrels' }],
  fidget: [{ engines: 'mistral', tank: 'drop' }, { engines: 'mistral', nozzle: 'trimmed' }, { engines: 'donkey', tank: 'slim' }],
  regular: [{ engines: 'mistral', tank: 'bunker' }, { engines: 'strada', fins: 'clipped' }, { engines: 'kestrels', fins: 'clipped' }],
  oddjob: [{ engines: 'straight8', compressor: 'plasma' }, { engines: 'straight8', tank: 'drop' }, { engines: 'donkey' }],
  doorstep: [{ engines: 'straight8', compressor: 'high' }, { engines: 'pulsejet', tank: 'bunker' }, { engines: 'straight8' }],
  outing: [{ engines: 'straight8', compressor: 'high', flaps: 'twostage' }, { engines: 'pulsejet', tank: 'drop' }, { engines: 'strada' }],
  seaside: [{ engines: 'mistral', tank: 'bunker' }, { engines: 'pulsejet', fins: 'clipped' }, { engines: 'kestrels', fins: 'clipped' }],
  detour: [{ engines: 'mistral', compressor: 'twospeed', flaps: 'twostage' }, { engines: 'mistral', tank: 'wing' }, { engines: 'donkey' }],
  weekday: [{ engines: 'mistral', tank: 'drop' }, { engines: 'mistral', tank: 'long' }, { engines: 'donkey' }],
  quorum: [{ engines: 'mistral', tank: 'drop' }, { engines: 'mistral', compressor: 'matched' }, { engines: 'donkey' }],
  elope: [{ engines: 'mistral', compressor: 'twospeed' }, { engines: 'warden', tank: 'bunker' }, { engines: 'airliner' }],
  bonus: [{ engines: 'warden', intakes: 'grille' }, { engines: 'warden', intakes: 'cone' }, { engines: 'mistral' }],
  verdict: [{ engines: 'airliner', intakes: 'grille' }, { engines: 'mistral', tank: 'drop' }, { engines: 'warden' }],
  alibi: [{ engines: 'donkey', compressor: 'high' }, { engines: 'kestrels', compressor: 'plasma' }, { engines: 'mistral' }],
  sabbatical: [{ engines: 'airliner', intakes: 'grille' }, { engines: 'mistral', tank: 'drop' }, { engines: 'mistral' }],
  weekender: [{ engines: 'airliner', intakes: 'grille' }, { engines: 'mistral', tank: 'drop' }, { engines: 'warden' }],
};

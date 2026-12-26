/** Everyday road machines, as concepts: in no shop and flown by nobody yet. The same kind of list as KITS in kitbash.js. road: what their small engines measure. */
const engines = (/** @type {string} */ intake, more = {}) => ({ intake, tank: 'none', detail: 'none', fat: 0.8, slim: true, ...more });
const small = { engine: { length: 3.7, nozzleLength: 0.42 }, cockpit: {} };
/** @type {Record<string, any>} */
export const ROAD = {
  hatch: { name: 'Hatchback', body: 'hatch', engines: engines('hatch'), road: small,
    livery: { base: '#7fb0cc', accent: '#c81e18', trim: '#1c1d1f', pattern: 'plain', number: 1, font: 'race', metal: 0.2, wear: 0 } },
};

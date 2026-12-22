/**
 * The cups: each is a series of races scored by tournament.js. Data only, so a new cup is one entry here:
 *
 *   id, name, blurb   what the menus and the LAN lobby show (id is also what the career save records)
 *   tracks            track ids (tracks.js), raced in this order
 *   prize             career credits for finishing the cup 1st, 2nd, 3rd... on top of each race's prize money
 */
export const CUPS = [
  { id: 'canyon-cup', name: 'Canyon Cup', blurb: 'An all-round pod wins it: canyon, gorge and open salt.',
    tracks: ['desert', 'foundry', 'flats'], prize: [600, 300, 150] },
  { id: 'salt-week', name: 'Salt Week', blurb: 'Four sprints for a pod with top speed and cool engines: salt, canyon, slag and salt again.',
    tracks: ['salt-dash', 'canyon-dash', 'slag-run', 'salt-mile'], prize: [500, 250, 125] },
];

/** The cup with this id, or the first one. */
export const cupDef = (id) => CUPS.find((c) => c.id === id) ?? CUPS[0];
export const isCupId = (id) => CUPS.some((c) => c.id === id);

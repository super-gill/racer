/**
 * Who puts their name on a pod: the makers that sign pilots, and the small sponsors. Data only. What a deal is
 * worth and how it is won, kept or lost is in deals.js; client/adverts.js paints the names on.
 *
 * On a spec's livery (podPresets.js sanitizeSpec keeps it safe):
 *   brand    the maker whose banner the pod flies, a key of BRANDS, or left out
 *   banner   true for a parts deal: its colours go right round the engines. Otherwise it is only a badge
 *   ads      small sponsors' ids, in the order they were stuck on
 */

/** The makers that sign pilots, in the order the board shows them. ink on paper: their colours. */
export const BRANDS = {
  garrison: { name: 'Garrison Works', word: 'GARRISON', paper: '#4a5230', ink: '#e9e4c4', font: 'stencil' },
  deepcut: { name: 'Deepcut Mining Co.', word: 'DEEPCUT', paper: '#ffc928', ink: '#1a1814', font: 'block' },
  vellani: { name: 'Vellani Corsa', word: 'VELLANI', paper: '#a01420', ink: '#fff6ea', font: 'script' },
};

/**
 * The small sponsors. lines: the sticker's words, one or two lines. pays: when they pay (SPONSOR_PAY in deals.js).
 * says: their letter.
 */
export const SPONSORS = [
  { id: 'sump', name: 'Sump & Sons Oil', lines: ['SUMP', '& SONS'], paper: '#1d2a4a', ink: '#ffb02e', font: 'block', pays: 'finish', says: 'If it leaks, it is ours. Just get it to the finish.' },
  { id: 'pies', name: 'Ma Tully\'s Pies', lines: ['MA TULLY\'S', 'PIES'], paper: '#f6e3b4', ink: '#8a2b12', font: 'script', pays: 'finish', says: 'You look thin. Finish your race, then finish your pie.' },
  { id: 'socks', name: 'Blastproof Socks', lines: ['BLASTPROOF', 'SOCKS'], paper: '#e8e8e8', ink: '#16324f', font: 'block', pays: 'finish', says: 'We only need the feet to arrive.' },
  { id: 'grit', name: 'Grit Toothpaste', lines: ['GRIT', 'toothpaste'], paper: '#3fb6a8', ink: '#ffffff', font: 'block', pays: 'finish', says: 'Now with less sand. Smile as you cross the line.' },
  { id: 'cantina', name: 'The Rusty Nail', lines: ['RUSTY', 'NAIL'], paper: '#5b2a17', ink: '#ffd9a0', font: 'stencil', pays: 'podium', says: 'Every podium is a round on the house. Somebody has to pay for it, so we will.' },
  { id: 'soap', name: 'Moondust Soap', lines: ['MOONDUST', 'soap'], paper: '#cfc4ee', ink: '#3a2470', font: 'script', pays: 'podium', says: 'You will be on the podium, in front of cameras, clean for once.' },
  { id: 'polish', name: 'Glint Trophy Polish', lines: ['GLINT', 'POLISH'], paper: '#101418', ink: '#f0d060', font: 'script', pays: 'podium', says: 'No trophies, no polish. You see our problem.' },
  { id: 'sauce', name: 'Magma Hot Sauce', lines: ['MAGMA', 'HOT SAUCE'], paper: '#d42a12', ink: '#ffe23d', font: 'block', pays: 'win', says: 'Second place is mild. We do not make mild.' },
  { id: 'cola', name: 'Fizzbang Cola', lines: ['FIZZBANG', 'cola'], paper: '#f07818', ink: '#ffffff', font: 'script', pays: 'win', says: 'Winners get sprayed with it. Nobody has drunk one yet.' },
  { id: 'stew', name: 'Slow Boil Stew', lines: ['SLOW BOIL', 'STEW'], paper: '#6a7a3a', ink: '#fff3cf', font: 'stencil', pays: 'back', says: 'Good things take their time. Come fourth or worse and you are one of us.' },
  { id: 'naps', name: 'Dozewell Mattresses', lines: ['DOZEWELL', 'mattresses'], paper: '#9fc4e8', ink: '#1c3350', font: 'script', pays: 'back', says: 'We admire a pilot who is in no hurry.' },
  { id: 'splint', name: 'Dr. Splint, Bonesetter', lines: ['DR. SPLINT', 'BONESETTER'], paper: '#ffffff', ink: '#c01818', font: 'block', pays: 'wreck', says: 'Nothing sells our work like a really good crash. Take your time.' },
  { id: 'scrap', name: 'Bent & Daughters Scrap', lines: ['BENT &', 'DAUGHTERS'], paper: '#8a8f94', ink: '#241a12', font: 'stencil', pays: 'wreck', says: 'We buy what is left. Leave plenty, somewhere people can see it.' },
  { id: 'loans', name: 'Honest Odell\'s Loans', lines: ['HONEST ODELL', 'LOANS'], paper: '#1f5a34', ink: '#f4e8b0', font: 'script', pays: 'fee', says: 'It is not a loan. It says loans on the sign, but this one is a gift. Sign here.' },
  { id: 'mutual', name: 'Third Moon Mutual', lines: ['THIRD MOON', 'MUTUAL'], paper: '#e9e2d0', ink: '#26406a', font: 'block', pays: 'fee', says: 'We insure everybody in that championship except you. Please enter.' },
];

const byId = new Map(SPONSORS.map((s) => [s.id, s]));
/** The small sponsor with this id, or null. */
export const sponsorDef = (id) => byId.get(id) ?? null;

/** The most adverts there is room for on a pod. */
export const ADS_MAX = 6;
/** A safe list of adverts from anything: known ones, once each. */
export const cleanAds = (list) => (Array.isArray(list) ? [...new Set(list)].filter((id) => byId.has(id)).slice(0, ADS_MAX) : []);
/** A rival's adverts: the same ones for the same racer. */
export const adsFor = (number, count) => Array.from({ length: count }, (_, i) => SPONSORS[(number * 7 + i * 4) % SPONSORS.length].id);

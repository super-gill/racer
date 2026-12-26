/**
 * Everyday machines, as concepts: in no shop and flown by nobody yet. The same kind of list as KITS in kitbash.js.
 * drawn: what their small engines measure, in place of the ones their parts would give them.
 */
const engines = (/** @type {string} */ intake, fat = 0.78) => ({ intake, tank: 'none', detail: 'none', fat, slim: true });
const livery = (/** @type {string} */ base, /** @type {string} */ accent, number = 1) => ({ base, accent, trim: '#1c1d1f', pattern: 'plain', number, font: 'race', metal: 0.2, wear: 0 });
const drawn = (/** @type {number} */ length, spacing = null, distance = null) => ({ engine: { length, nozzleLength: 0.42, ...(spacing ? { spacing } : {}) }, cockpit: distance ? { distance } : {} });
/** @type {Record<string, any>} */
export const EVERYDAY = {
  regular: { name: 'Regular', maker: 'Mabbott', body: 'regular', engines: engines('regular'), drawn: drawn(3.7), livery: livery('#5b98ba', '#1c1d1f') },
  bonus: { name: 'Bonus', maker: 'Redline', body: 'bonus', engines: engines('bonus', 0.72), drawn: drawn(4.3), livery: livery('#a9b0b6', '#d01a14') },
  alibi: { name: 'Alibi', maker: 'Redline', body: 'alibi', engines: engines('alibi', 0.74), drawn: drawn(4.9), livery: livery('#25282e', '#d01a14') },
  weekday: { name: 'Weekday', maker: 'Wintermere', body: 'weekday', engines: engines('weekday'), drawn: drawn(4.4), livery: livery('#16264a', '#c9963a') },
  fidget: { name: 'Fidget', maker: 'Nettle', body: 'fidget', engines: engines('fidget', 0.72), drawn: drawn(2.9, 1.15, 5.9), livery: livery('#ee5a1c', '#f6f1e2') },
  elope: { name: 'Elope', maker: 'Nettle', body: 'elope', engines: engines('elope', 0.68), drawn: drawn(3.1, 1.2, 6.2), livery: livery('#f2bd16', '#2a2320') },
  errand: { name: 'Errand', maker: 'Sixpenny', body: 'errand', engines: engines('errand', 0.62), drawn: drawn(2.4, 1.05, 5.2), livery: livery('#6fb7a0', '#f0e6cc') },
  ticket: { name: 'Ticket', maker: 'Sixpenny', body: 'ticket', engines: engines('ticket', 0.54), drawn: drawn(2.8, 0.95, 6.0), livery: livery('#d8808a', '#f0e6cc') },
  doorstep: { name: 'Doorstep', maker: 'Tuckwell & Daughter', body: 'doorstep', engines: engines('tuckwell'), drawn: drawn(3.6), livery: livery('#2f5a44', '#efe5c8') },
  outing: { name: 'Outing', maker: 'Tuckwell & Daughter', body: 'outing', engines: engines('tuckwell'), drawn: drawn(3.6), livery: livery('#8a2f3a', '#efe5c8') },
  // Ready to race.
  regularTouring: { name: 'Regular', maker: 'Mabbott', body: 'regularTouring', engines: engines('regularTouring'), drawn: drawn(3.7), livery: { ...livery('#5b98ba', '#f0c23a', 24) } },
  bonusGt: { name: 'Bonus', maker: 'Redline', body: 'bonusGt', engines: engines('bonusGt', 0.72), drawn: drawn(4.3), livery: { ...livery('#a9b0b6', '#d01a14', 8) } },
};

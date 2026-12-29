/**
 * Careers from before hulls (v0.87), when a pod had a cockpit, plating and rigging in place of one: withHulls turns
 * their saves into ones garage.js can read. Each pod gets the hull nearest its old parts (parts.js hullFor), as worn
 * as they were. Whatever else those parts were worth is paid out, so nobody is a credit worse off.
 * And from before water injection had a slot of its own (v0.128): withWaterSlot. Data only.
 */
import { PARTS, BASE_PARTS, COND_MIN, hullFor } from './parts.js';

/** The old slots and what each part in them cost new. Backyard ones are rounded well up: a lucky one was worth more than its price. */
const OLD_PARTS = {
  cockpit: { teardrop: 270, needle: 2100, tub: 600, bucket: 400, remora: 2100, turret: 540 },
  plating: { service: 320, bare: 2450, mine: 700, scrap: 400, rambars: 630, skids: 700 },
  rigging: { cables: 180, struts: 540, short: 2100, wide: 600, bungee: 400, sprung: 600 },
};
const OLD_SLOTS = Object.keys(OLD_PARTS);
const isOld = (it) => !!it && OLD_SLOTS.includes(it.slot);
const condOf = (it) => (typeof it?.cond === 'number' && it.cond >= COND_MIN && it.cond <= 1 ? it.cond : 1);
/** What a part was worth: garage.js priceAt, for parts that are no longer there. */
const worth = (price, cond, used) => (used || cond < 1 ? price * (0.2 + 0.6 * cond) : price);
const oldWorth = (it) => (it.loan || it.bound ? 0 : worth(OLD_PARTS[it.slot][it.part] ?? 0, condOf(it), it.used));

/** One more than any id in a saved garage. */
const nextId = (raw) => Math.max(0, ...[...raw.items, ...(Array.isArray(raw.pieces) ? raw.pieces : [])].map((it) => parseInt(String(it?.id).slice(1), 10) || 0), Number.isInteger(raw.nextId) ? raw.nextId : 0) + 1;

/** A saved career or garage with hulls: the same one if it has them already. The save itself is left alone. */
export function withHulls(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items) || !raw.items.some(isOld)) return raw;
  const items = raw.items.filter((it) => !isOld(it)), old = new Map(raw.items.filter(isOld).map((it) => [it.id, it]));
  let owed = 0, next = nextId(raw);
  const refit = (/** @type {any} */ fitted, /** @type {any} */ pod) => {
    if (!fitted || typeof fitted !== 'object') return fitted;
    const { cockpit, plating, rigging, ...rest } = fitted;
    if (pod?.body || pod?.works) return rest;                         // these get their own hull back (garage.js, deals.js)
    const on = [cockpit, plating, rigging].map((id) => old.get(id)).filter(Boolean);
    for (const it of on) old.delete(it.id);
    const part = hullFor(Object.fromEntries(on.map((it) => [it.slot, it.part])));
    const cond = on.length ? on.reduce((sum, it) => sum + condOf(it), 0) / on.length : 0.5, used = !on.length || on.some((it) => it.used || condOf(it) < 1);
    owed += Math.max(0, on.reduce((sum, it) => sum + oldWorth(it), 0) - worth(PARTS.hull[part].price, cond, used));
    const hull = { id: `p${next++}`, slot: 'hull', part, cond, used, ...(PARTS.hull[part].roll ? { roll: on.find((it) => it.roll)?.roll ?? 1 } : {}) };
    items.push(hull);
    return { ...rest, hull: hull.id };
  };
  const fitted = refit(raw.fitted, raw.pod), parked = Array.isArray(raw.parked) ? raw.parked.map((p) => (p && typeof p === 'object' ? { ...p, fitted: refit(p.fitted, p) } : p)) : raw.parked;
  for (const it of old.values()) owed += oldWorth(it);                // the spares
  return { ...raw, items, fitted, ...(parked ? { parked } : {}), nextId: next, credits: (Number.isInteger(raw.credits) ? raw.credits : 0) + Math.round(owed / 10) * 10 };
}

const isKit = (it) => it?.slot === 'compressor' && it.part !== 'none' && Object.hasOwn(PARTS.water, String(it.part));

/**
 * A saved career or garage with its water kits in the water slot: the same one if none is anywhere else. A frame that flew
 * with one keeps it, and gets the stock compressor it had to do without, as worn as the kit. The save itself is left alone.
 */
export function withWaterSlot(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items) || !raw.items.some(isKit)) return raw;
  const kits = new Map(raw.items.filter(isKit).map((it) => [it.id, it])), items = raw.items.map((it) => (isKit(it) ? { ...it, slot: 'water' } : it));
  let next = nextId(raw);
  const refit = (/** @type {any} */ fitted) => {
    const kit = kits.get(fitted?.compressor);
    if (!kit) return fitted;
    kits.delete(kit.id);
    const cond = condOf(kit), stage = { id: `p${next++}`, slot: 'compressor', part: BASE_PARTS.compressor, cond, used: cond < 1 };
    items.push(stage);
    return { ...fitted, compressor: stage.id, water: kit.id };
  };
  const fitted = refit(raw.fitted), parked = Array.isArray(raw.parked) ? raw.parked.map((p) => (p && typeof p === 'object' ? { ...p, fitted: refit(p.fitted) } : p)) : raw.parked;
  return { ...raw, items, fitted, ...(parked ? { parked } : {}), nextId: next };
}

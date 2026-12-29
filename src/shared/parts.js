/**
 * Parts catalogue. A pod is a hull with one part in each of eight slots, the same eight for every hull. The hull gives it
 * its character and its parts tune it, and between them they decide both how it looks and how it handles. Livery stays
 * free and cosmetic. In code the hull is a slot like the others, but in a career it is the pod: it is never on the rack,
 * only traded in for another (garage.js), and no crash scraps it.
 *
 * Every part comes from a maker, each with a personality (working names):
 *   Garrison Works      Old Empire surplus. Tough, reliable, forgiving red line, heavy.
 *   Vellani Corsa       racing house. Fast and light, but hot, fragile and pricey.
 *   Deepcut Mining Co.  industrial. Runs cool and shrugs off hits; low top speed, slow to spool.
 *   Backyard            scrap. Stats rolled once within a wide range when you fit the part, so one is
 *                       a gem and the next a dud. No random faults in a race: the roll is the gamble.
 *   The Shipyard        off ships. Cheap, strong and steady, and heavy.
 *   The Airfield        off retired aircraft. Slippery and thrifty, for the middle of a career.
 *   The Coachbuilder    made by hand. Smooth and quick to answer, a step below Vellani's price.
 *   The Lab             experiments. The most of everything, including what goes wrong.
 * Plus a few stock parts (the Redline Special's), which are the baseline every number is measured from.
 *
 * A part carries:
 *   look   spec fields it sets on the model (engine size, fin layout, cockpit shape and so on).
 *   stats  changes to the build multipliers (podBuild.js), as amounts added to 1, except the *Damage
 *          ones, which multiply. Three of them are about heat, for builds that can cook themselves:
 *            heat     how fast the engines make heat
 *            redLine  moves the heat where wear starts (tuning.overstressHeat, 0.85), e.g. -0.1 = 0.75
 *            wear     how fast an engine wears once it is past its red line
 *          Others change how a pod drives rather than how much it has of something: where in the speed
 *          range it pushes (ram), what it does on rough ground, in the air, in a bump or once damaged,
 *          and what it does to whoever is behind it. The full list is in podBuild.js.
 *   roll   Backyard parts only: { stat: [low, high] }, each rolled once from the part's seed (spec.rolls).
 *   flow   engines and compressors only: the air it wants or gives, which matters once an engine has been
 *          built from two (spec.build, engineBuild.js).
 *
 *   special  true for a maker's special parts: lent to the pilots it signs (deals.js), and sold nowhere.
 *
 * Two trims sit on top, plus or minus 10%: fin size (grip against drag) and rigging length (the
 * cockpit's distance behind the engines: steadier against nimbler). They fine-tune a build without
 * undoing its parts.
 *
 * Condition (spec.cond, by slot): a used part from the junk yard (garage.js) is already worn, 0 to 1,
 * and wear takes a little off what the part is for (WEAR below). Free play parts are always new.
 * Shared by the browser and the Node host, so a pod is the same for everyone in a LAN race.
 */

import { SPEED_DISPLAY } from './config.js';
import { TUNING_DEFAULTS } from './tuning.js';
import { legendDef } from './legends.js';
import { prepStats } from './roadMachines.js';
import { ROAD_MAKERS, TAILPIPE, rangeHulls, rangeEngines } from './roadRange.js';
import { PIECE_KINDS, PIECE_WEAR, pieceStats, tuningStats, asSold, airflow } from './engineBuild.js';

export const MAKERS = {
  stock: { name: 'Stock', short: 'Stock' },
  garrison: { name: 'Garrison Works', short: 'Garrison' },
  vellani: { name: 'Vellani Corsa', short: 'Vellani' },
  deepcut: { name: 'Deepcut Mining Co.', short: 'Deepcut' },
  backyard: { name: 'Backyard', short: 'Backyard' },
  // Plain working names.
  shipyard: { name: 'The Shipyard', short: 'Shipyard' },
  boneyard: { name: 'The Airfield', short: 'Airfield' },
  coach: { name: 'The Coachbuilder', short: 'Coachbuilder' },
  lab: { name: 'The Lab', short: 'Lab' },
  // Sells whole road machines (roadMachines.js) and no loose parts, so there is no shop. The id says what sort of maker it is, so that the name is only here.
  luxury: { name: 'Wintermere', short: 'Wintermere' },
  // The same goes for the rest of the road makers, who are with their machines.
  ...ROAD_MAKERS,
  // Builds its own frame and nothing else, so there is no shop.
  team: { name: 'A team of its own', short: 'Independent' },
};

/** The slots in workshop order: [key, label]. */
export const SLOTS = [
  ['hull', 'Hull'],
  ['engines', 'Engines'],
  ['compressor', 'Compressor'],
  ['intakes', 'Intakes'],
  ['nozzle', 'Nozzle and reheat'],
  ['flaps', 'Cooler'],
  ['airBrakes', 'Air brakes'],
  ['fins', 'Fins'],
  ['tank', 'Fuel tank'],
  ['water', 'Water injection'],
];
export const SLOT_KEYS = SLOTS.map(([k]) => k);

/** How the prototypes and the formula frames are put together, whoever built them. */
const PROTOTYPE_LOOK = { spacing: 2.1, distance: 6.0, tether: 'cables', coupling: 'none', shape: 'needle', length: 4.0, width: 0.85 };
const FORMULA_LOOK = { spacing: 2.0, distance: 6.6, tether: 'cables', coupling: 'cable', shape: 'needle', length: 4.4, width: 0.88 };

/**
 * Every part, by slot then id. Engine looks are length and body radius; an intake's radius is a
 * multiple of the body radius (intakeScale), so it fits whatever engine it is on.
 */
export const PARTS = {
  // The hull is the pod: who built it, how tough and heavy it is, how it is tied to its engines, and one thing it does that
  // no other does. How heavy and how slippery it is isn't here: that is worked out from its shape and what it is made of
  // (shapes.js), and so is the drag of engines, intakes and tanks. price, on any part: what it costs new, in place of its maker's going rate (garage.js). made: only ever sold or lent with the pod it is on.
  hull: {
    redline: { name: 'Redline', maker: 'stock', price: 770, blurb: 'The all-round baseline.',
      look: { spacing: 1.9, distance: 7.0, tether: 'cables', coupling: 'cable', shape: 'teardrop', length: 3.4, width: 1.0 }, stats: {} },
    tractor: { name: 'Tractor seat', maker: 'backyard', price: 440, blurb: 'A seat, a roll cage and somebody\'s best intentions. No two are alike.',
      look: { spacing: 2.0, distance: 7.4, tether: 'cables', coupling: 'none', shape: 'tub', length: 2.8, width: 1.1 }, stats: {},
      roll: { mass: [-0.07, 0.02], drag: [-0.03, 0.03], turn: [-0.03, 0.08], damping: [-0.18, 0], toughness: [-0.08, 0.05], cockpitDamage: [0.75, 1.3] } },
    turret: { name: 'Gun turret', maker: 'garrison', price: 1200, blurb: 'The guns are gone, the attitude stayed. You shove rivals; they do not shove you. Heavy.',
      look: { spacing: 1.9, distance: 7.4, tether: 'struts', coupling: 'bar', shape: 'tub', length: 3.6, width: 1.15 },
      stats: { shove: 0.8, damping: 0.05, toughness: 0.06, cockpitDamage: 0.75 } },
    tug: { name: 'Tug wheelhouse', maker: 'shipyard', price: 1000, blurb: 'Built for weather. Rides over rough ground and stones that would stop another frame. As sleek as a shed, which tells once you are going fast.',
      look: { spacing: 2.2, distance: 7.6, tether: 'struts', coupling: 'cable', shape: 'tub', length: 3.6, width: 1.0 },
      stats: { rough: -0.6, damping: 0.05, cockpitDamage: 0.9 } },
    digger: { name: 'Digger cab', maker: 'deepcut', price: 1000, blurb: 'Rated for falling rock. Shrugs off hits that would finish anything else, and shelters the engines too. Slow, and slower still next to the quick ones.',
      look: { spacing: 2.3, distance: 7.2, tether: 'struts', coupling: 'bar', shape: 'tub', length: 3.3, width: 1.05 },
      stats: { cockpitDamage: 0.55, engineDamage: 0.7, toughness: 0.12, damping: 0.05 } },
    chopper: { name: 'Helicopter cabin', maker: 'boneyard', price: 1500, blurb: 'Still thinks it can fly. Steers in the air and sets you down straight. Mostly window.',
      look: { spacing: 2.0, distance: 7.0, tether: 'cables', coupling: 'cable', shape: 'teardrop', length: 3.4, width: 0.9 },
      stats: { air: 3, toughness: -0.02, cockpitDamage: 1.05 } },
    tourer: { name: 'Grand tourer', maker: 'coach', price: 2600, blurb: 'Beaten out by hand over a wooden buck. Sits in another frame\'s slipstream like a guest at dinner.',
      look: { spacing: 1.9, distance: 7.2, tether: 'cables', coupling: 'cable', shape: 'needle', length: 4.4, width: 0.8 },
      stats: { draft: 0.8, toughness: -0.02, cockpitDamage: 1.1 } },
    bubble: { name: 'Glass bubble', maker: 'lab', price: 2600, blurb: 'Turns on a coin, because there is nothing to it. Do not hit anything. Do not let anything hit you.',
      look: { spacing: 2.1, distance: 6.2, tether: 'cables', coupling: 'none', shape: 'teardrop', length: 3.5, width: 0.9 },
      stats: { turn: 0.12, damping: -0.06, toughness: -0.12, cockpitDamage: 1.7 } },
    teardrop: { name: 'Teardrop', maker: 'vellani', price: 5200, blurb: 'Sculpted, polished and not to be leaned on. Slips through the air like nothing else, and the faster you go the more it pays.',
      look: { spacing: 2.0, distance: 6.6, tether: 'cables', coupling: 'cable', shape: 'needle', length: 4.4, width: 0.88 },
      stats: { toughness: -0.08, cockpitDamage: 1.35 } },
    faithful: { name: 'Old Faithful', maker: 'stock', price: 900, made: true, blurb: 'It came with the hangar. Heavy, steady, and it forgives a great deal.',
      look: { spacing: 1.9, distance: 8.2, tether: 'struts', coupling: 'bar', shape: 'tub', length: 3.2, width: 1.25 },
      stats: { turn: -0.05, damping: 0.1, toughness: 0.08, cockpitDamage: 0.85 } },
    // Road machines (roadMachines.js): the hull each is sold with, and its race bodywork.
    weekender: { name: 'Weekender', maker: 'luxury', price: 900, made: true, blurb: 'Steel, walnut and leather, by people who used to build sleeping cars. The clock is the loudest thing in it.',
      look: { spacing: 1.9, distance: 7.2, tether: 'cables', coupling: 'cable', shape: 'needle', length: 4.4, width: 0.8 },
      stats: { draft: 0.3, damping: 0.03 } },
    concours: { name: 'Weekender Concours', maker: 'luxury', price: 3200, made: true, blurb: 'The same line from nose to tail with nobody in the back. Every panel is new, and every panel is thin.',
      look: { spacing: 1.9, distance: 7.0, tether: 'cables', coupling: 'cable', shape: 'needle', length: 4.4, width: 0.8 },
      stats: { draft: 0.6, toughness: -0.06, cockpitDamage: 1.25 } },
    ...rangeHulls(),
    // The prototypes the makers lend (deals.js): their quirk, on something as light as a Teardrop.
    citadel: { name: 'Citadel', maker: 'garrison', price: 6000, made: true, blurb: 'What Garrison builds when nobody is asking for a receipt. All of the shove, none of the weight.',
      look: PROTOTYPE_LOOK,
      stats: { shove: 0.8, turn: 0.08, damping: -0.1, toughness: -0.04, cockpitDamage: 1.15 } },
    mole: { name: 'Mole', maker: 'deepcut', price: 6000, made: true, blurb: 'It digs its own tunnels. A wall is only a suggestion.',
      look: PROTOTYPE_LOOK,
      stats: { engineDamage: 0.7, cockpitDamage: 0.65, turn: 0.08, damping: -0.1, toughness: -0.04 } },
    manta: { name: 'Manta', maker: 'vellani', price: 7000, made: true, blurb: 'A flying wing you sit in. Not for sale at any price, and they do like being asked.',
      look: PROTOTYPE_LOOK,
      stats: { turn: 0.08, damping: -0.1, toughness: -0.04, cockpitDamage: 1.15 } },
    champion: { name: 'Champion', maker: 'backyard', price: 5500, made: true, blurb: 'Somebody\'s whole winter. The welds are straight, the seat is not off a tractor, and nobody can say where the money came from.',
      look: PROTOTYPE_LOOK, stats: { turn: 0.1, damping: -0.1, toughness: -0.05, cockpitDamage: 1.2 } },
    launch: { name: 'Admiral', maker: 'shipyard', price: 6000, made: true, blurb: 'Varnished, brass bound and quick. It takes rough ground the way it used to take a swell.',
      look: PROTOTYPE_LOOK, stats: { rough: -0.6, turn: 0.06, damping: -0.06, toughness: -0.04, cockpitDamage: 1.15 } },
    dart: { name: 'Dart', maker: 'boneyard', price: 6000, made: true, blurb: 'The front of something that was never declared. Goes where you point it, on the ground or off it.',
      look: PROTOTYPE_LOOK, stats: { air: 3, turn: 0.06, damping: -0.1, toughness: -0.05, cockpitDamage: 1.2 } },
    gyro: { name: 'X-9', maker: 'lab', price: 7000, made: true, blurb: 'X-1 to X-8 are not discussed. Turns before you have decided to.',
      look: PROTOTYPE_LOOK, stats: { turn: 0.15, damping: -0.1, toughness: -0.1, cockpitDamage: 1.5 } },
    comet: { name: 'Comet', maker: 'coach', price: 7000, made: true, blurb: 'One was ordered. The customer has not been seen since, but the cheque was good. Rides in a slipstream like a letter in an envelope.',
      look: PROTOTYPE_LOOK, stats: { draft: 0.8, turn: 0.05, damping: -0.06, toughness: -0.05, cockpitDamage: 1.2 } },
    // The formula frames (kitbash.js FORMULA): built for the top league, sleek above all and easily broken, each with a little of what its maker is known for. Sold whole (podBays.js), never loose.
    stiletto: { name: 'Stiletto', maker: 'vellani', price: 21000, made: true, blurb: 'The quickest thing in a straight line that anyone will sell you. Do not touch anything with it.',
      look: FORMULA_LOOK, stats: { turn: 0.04, toughness: -0.09, cockpitDamage: 1.45 } },
    halberd: { name: 'Halberd', maker: 'garrison', price: 19500, made: true, blurb: 'Garrison was asked to build something light. This is as light as Garrison gets, and it still wins an argument.',
      look: FORMULA_LOOK, stats: { shove: 0.3, turn: 0.03, damping: 0.01, toughness: -0.06, cockpitDamage: 1.3 } },
    trapeze: { name: 'Trapeze', maker: 'lab', price: 20500, made: true, blurb: 'Turns inside anything else on the grid. The Lab would like it back in one piece, for once.',
      look: FORMULA_LOOK, stats: { turn: 0.11, damping: -0.01, toughness: -0.1, cockpitDamage: 1.5 } },
    swallow: { name: 'Swallow', maker: 'coach', price: 20500, made: true, blurb: 'Nine months, two hammers. Tucks in behind another frame and stays there until it is time to leave.',
      look: FORMULA_LOOK, stats: { draft: 0.4, turn: 0.04, toughness: -0.08, cockpitDamage: 1.35 } },
    swordfish: { name: 'Swordfish', maker: 'boneyard', price: 20000, made: true, blurb: 'A wing, a seat and a rumour. Steers in the air and does not mind being there.',
      look: FORMULA_LOOK, stats: { air: 2, turn: 0.04, damping: -0.01, toughness: -0.08, cockpitDamage: 1.35 } },
    skimmer: { name: 'Skimmer', maker: 'shipyard', price: 19500, made: true, blurb: 'Skips over rough ground on its floats like a flat stone. Not to be put in water.',
      look: FORMULA_LOOK, stats: { rough: -0.35, turn: 0.03, toughness: -0.07, cockpitDamage: 1.35 } },
    corebit: { name: 'Corebit', maker: 'deepcut', price: 19500, made: true, blurb: 'Deepcut calls it a survey tool. It has surveyed every Grounds there is, at some speed.',
      look: FORMULA_LOOK, stats: { engineDamage: 0.85, turn: 0.03, toughness: -0.06, cockpitDamage: 1.3 } },
    dragonfly: { name: 'Dragonfly', maker: 'backyard', price: 19000, made: true, blurb: 'Spruce, linen and forty evenings. It weighs nothing, and nothing is what is between you and the wall.',
      look: FORMULA_LOOK, stats: { turn: 0.07, damping: -0.01, toughness: -0.1, cockpitDamage: 1.5 } },
    sidecar: { name: 'Sidecar', maker: 'team', price: 19500, made: true, blurb: 'Crooked Mile Racing sat the pilot off to one side to see what would happen. It won, so nobody has moved the seat.',
      look: FORMULA_LOOK, stats: { turn: 0.07, damping: -0.01, toughness: -0.08, cockpitDamage: 1.35 } },
    boxkite: { name: 'Box Kite', maker: 'team', price: 19500, made: true, blurb: 'The Kite Club meets on Thursdays. It holds on in a corner like nothing else and needs a firm hand in a wind.',
      look: FORMULA_LOOK, stats: { turn: 0.09, toughness: -0.09, cockpitDamage: 1.4 } },
    lantern: { name: 'Lantern', maker: 'team', price: 20000, made: true, blurb: 'The Lamplighters only test at night. Calm, steady and very hard to follow.',
      look: FORMULA_LOOK, stats: { turn: 0.02, damping: 0.05, toughness: -0.07, cockpitDamage: 1.35 } },
    hearsay: { name: 'Hearsay', maker: 'team', price: 17000, made: true, blurb: 'Last year\'s Stiletto with an engine off last year\'s Swallow, and no questions asked. Second Hand Racing says it is nearly as good. It is.',
      look: FORMULA_LOOK, stats: { turn: 0.03, toughness: -0.08, cockpitDamage: 1.4 } },
    // A legendary pod's own: all it does is in legends.js.
    legend: { name: 'The frame itself', maker: 'stock', price: 3000, made: true, blurb: 'There is only the one.',
      look: { spacing: 1.9, distance: 7.0, tether: 'cables', coupling: 'cable', shape: 'teardrop', length: 3.4, width: 1.0 }, stats: {} },
  },
  engines: {
    kestrel: { name: 'Kestrel 5', maker: 'stock', blurb: 'The all-round baseline.',
      flow: 100, look: { length: 5.0, bodyRadius: 0.6 }, stats: {} },
    warden: { name: 'Warden J4', maker: 'garrison', blurb: 'Old Dominion workhorse. Hard to hurt, slow to wear, heavy and thirsty.',
      flow: 108, look: { length: 5.6, bodyRadius: 0.66 },
      stats: { thrust: 0.095, spool: -0.05, fuel: 0.1, mass: 0.04, toughness: 0.05, heat: -0.05, redLine: 0.05, wear: -0.5 } },
    strada: { name: 'Strada 9 "sprint"', maker: 'vellani', price: 5600, blurb: 'Built for one thing. Huge push, runs hot, low red line, wears fast once past it.',
      flow: 118, look: { length: 6.2, bodyRadius: 0.56 },
      stats: { thrust: 0.08, spool: 0.03, fuel: 0.15, mass: -0.04, heat: 0.25, redLine: -0.1, wear: 0.8, toughness: -0.04 } },
    circuito: { name: 'Circuito 6', maker: 'vellani', price: 2400, blurb: 'Punchy and quick to spool, cools well, but a lower top speed.',
      flow: 96, look: { length: 4.6, bodyRadius: 0.6 },
      stats: { spool: 0.14, thrust: 0.01, ram: -0.06, mass: -0.03, cooling: 0.08, wear: 0.2 } },
    haulmaster: { name: 'Haulmaster', maker: 'deepcut', blurb: 'Mining-rig turbine. Runs very cool and shrugs off hits; slow to spool, slow on top.',
      flow: 104, look: { length: 5.4, bodyRadius: 0.76 },
      stats: { thrust: 0.1, spool: -0.12, mass: 0.05, heat: -0.25, cooling: 0.1, engineDamage: 0.8, toughness: 0.06, fuel: 0.12 } },
    frankenjet: { name: 'Frankenjet', maker: 'backyard', blurb: 'Bits of three engines. Could be anything.',
      flow: 110, look: { length: 5.2, bodyRadius: 0.68 },
      stats: { mass: 0.03 },
      roll: { thrust: [0, 0.16], spool: [-0.15, 0.1], fuel: [-0.04, 0.14], heat: [-0.1, 0.25], redLine: [-0.08, 0.04], wear: [-0.2, 0.6] } },
    mistral: { name: 'Mistral R', maker: 'vellani', price: 5200, blurb: 'A ramjet with manners. Half asleep out of slow corners, then it wakes up and does not stop.',
      flow: 112, look: { length: 6.0, bodyRadius: 0.5 },
      stats: { ram: 0.12, thrust: -0.02, spool: -0.04, fuel: 0.05, mass: -0.02, toughness: -0.02 } },
    pitpony: { name: 'Pit Pony', maker: 'deepcut', price: 1300, blurb: 'Bred for hauling. Kicks hard out of slow corners and is out of breath by the end of the straight.',
      flow: 92, look: { length: 4.4, bodyRadius: 0.72 },
      stats: { ram: -0.12, thrust: 0.11, spool: 0.12, mass: 0.02, fuel: 0.08, heat: -0.08 } },
    veteran: { name: 'Veteran V2', maker: 'garrison', price: 1100, blurb: 'Shot down four times, flew home five. Hardly slows when damaged and relights almost at once.',
      flow: 98, look: { length: 5.3, bodyRadius: 0.64 },
      stats: { limp: -0.7, relight: -0.5, engineDamage: 0.85, thrust: 0.035, mass: 0.03 } },
    guards: { name: 'Warden J4 Guards', maker: 'garrison', special: true, blurb: 'From the crates marked for the parade squadron. Every Warden was meant to be like this. Hardly wears at all.',
      flow: 108, look: { length: 5.6, bodyRadius: 0.66 },
      stats: { thrust: 0.085, fuel: 0.02, mass: 0.02, toughness: 0.06, heat: -0.15, redLine: 0.07, wear: -0.75, limp: -0.4 } },
    foreman: { name: 'Haulmaster Foreman', maker: 'deepcut', special: true, blurb: 'The company\'s own, with the good bearings. Runs so cool that you can forget the heat gauge.',
      flow: 104, look: { length: 5.4, bodyRadius: 0.74 },
      stats: { thrust: 0.17, spool: -0.04, mass: 0.03, heat: -0.35, cooling: 0.15, engineDamage: 0.75, toughness: 0.06, fuel: 0.06, wear: -0.4 } },
    corsa: { name: 'Strada 9 Corsa', maker: 'vellani', special: true, blurb: 'The one they kept back. All of a Strada\'s push, without the bonfire.',
      flow: 118, look: { length: 6.2, bodyRadius: 0.55 },
      stats: { thrust: 0.08, spool: 0.05, fuel: 0.06, mass: -0.04, heat: 0.08, redLine: -0.03, wear: 0.2 } },
    kestrels: { name: 'Kestrel 5S', maker: 'stock', price: 700, blurb: 'A Kestrel with the limiter taken off. A little more push, a little more heat, and no warranty.',
      flow: 102, look: { length: 5.1, bodyRadius: 0.61 }, stats: { thrust: 0.02, heat: 0.06, wear: 0.15 } },
    donkey: { name: 'Donkey engine', maker: 'shipyard', price: 980, blurb: 'It used to pull up anchors. Hauls hard out of slow corners and drinks like the crew did.',
      flow: 95, look: { length: 4.7, bodyRadius: 0.74 }, stats: { thrust: 0.08, ram: -0.03, mass: 0.03, spool: 0.05, fuel: 0.06 } },
    airliner: { name: 'Airliner fan', maker: 'boneyard', price: 1400, blurb: 'Three hundred passengers never noticed it. Sips fuel, runs cool, and takes its time about everything.',
      flow: 106, look: { length: 5.1, bodyRadius: 0.72 }, stats: { thrust: 0.055, spool: -0.1, fuel: -0.12, heat: -0.08 } },
    straight8: { name: 'Straight Eight', maker: 'coach', price: 2700, blurb: 'Eight cylinders\' worth of manners. Answers the lever at once and pushes evenly all the way.',
      flow: 110, look: { length: 6.2, bodyRadius: 0.58 }, stats: { thrust: 0.048, spool: 0.12, mass: 0.01, fuel: 0.05 } },
    landau: { name: 'Landau Six', maker: 'luxury', price: 450, made: true, blurb: 'Made for arriving, not for hurrying. Quiet enough to hear the clock, and it will outlast the paint.',
      flow: 92, look: { length: 5.4, bodyRadius: 0.58 }, stats: { thrust: -0.05, spool: -0.04, fuel: -0.1, heat: -0.05, wear: -0.4 } },
    ...rangeEngines(),
    pulsejet: { name: 'Pulsejet', maker: 'lab', price: 4200, blurb: 'A row of explosions in a tube. Close to a Strada\'s push for a good deal less, and it eats itself.',
      flow: 120, look: { length: 5.9, bodyRadius: 0.52 }, stats: { thrust: 0.072, heat: 0.18, wear: 1, redLine: -0.04, fuel: 0.1 } },
  },
  compressor: {
    stock: { name: 'Stock stage', maker: 'stock', blurb: 'The baseline.', flow: 100, look: { bulge: 0.12 }, stats: {} },
    low: { name: 'Low-pressure stage', maker: 'garrison', blurb: 'Gentle squeeze. Rarely stalls and runs cooler, less push.',
      flow: 90, look: { bulge: 0.04 }, stats: { thrust: -0.01, heat: -0.1, stall: -0.35, mass: 0.01 } },
    high: { name: 'High-pressure stage', maker: 'vellani', price: 3000, blurb: 'More push, more heat, and it coughs easily in another frame\'s wash.',
      flow: 116, look: { bulge: 0.22 }, stats: { thrust: 0.06, heat: 0.15, stall: 0.5 } },
    overboost: { name: 'Overboost', maker: 'backyard', blurb: 'A home-made blower bolted on. Big push, big heat, touchy in wash.',
      flow: 122, look: { bulge: 0.3 }, stats: { mass: 0.01 },
      roll: { thrust: [0.04, 0.12], heat: [0.12, 0.35], stall: [0.3, 0.9] } },
    cartridge: { name: 'Cartridge starter', maker: 'garrison', blurb: 'A blank shell fired into the turbine. Flames out like any other, but is back before you have finished swearing.',
      flow: 98, look: { bulge: 0.09 }, stats: { relight: -0.7, stall: -0.15, mass: 0.01 } },
    bleed: { name: 'Bleed-air stage', maker: 'deepcut', blurb: 'Spares some air to blow under the frame, so rough ground drags and batters it less. A little less push.',
      flow: 94, look: { bulge: 0.17 }, stats: { rough: -0.25, thrust: -0.015 } },
    depot: { name: 'Depot-tuned stage', maker: 'garrison', special: true, blurb: 'Balanced by hand by somebody with a pension to protect. All but refuses to stall.',
      flow: 100, look: { bulge: 0.1 }, stats: { stall: -0.6, heat: -0.12, fuel: -0.03, relight: -0.3 } },
    matched: { name: 'Matched stage', maker: 'stock', price: 360, blurb: 'A stock stage that somebody measured.',
      flow: 101, look: { bulge: 0.13 }, stats: { thrust: 0.013, heat: 0.03 } },
    bilge: { name: 'Bilge blower', maker: 'shipyard', price: 560, blurb: 'Moves air, water and the odd fish. Hard to choke in a rival\'s wash, and heavy.',
      flow: 97, look: { bulge: 0.25, casing: 'bilge' }, stats: { thrust: 0.025, stall: -0.4, mass: 0.02 } },
    twospeed: { name: 'Two-speed blower', maker: 'boneyard', price: 950, blurb: 'Off a high-altitude bomber. Changes gear and wakes up when you are going quickly.',
      flow: 106, look: { bulge: 0.18, casing: 'twospeed' }, stats: { thrust: 0.015, ram: 0.025, heat: 0.04 } },
    roots: { name: 'Roots blower', maker: 'coach', price: 1700, blurb: 'Two polished rotors and a great deal of whistling. Push at once, and a thirst.',
      flow: 112, look: { bulge: 0.27, casing: 'roots' }, stats: { thrust: 0.055, spool: 0.08, fuel: 0.12 } },
    plasma: { name: 'Plasma stage', maker: 'lab', price: 2900, blurb: 'Do not look into it. Big push, big heat, and it relights itself.',
      flow: 119, look: { bulge: 0.16, casing: 'plasma' }, stats: { thrust: 0.055, heat: 0.2, relight: -0.5 } },
  },
  intakes: {
    bellmouth: { name: 'Bellmouth', maker: 'garrison', blurb: 'Steady airflow. The baseline.',
      look: { intake: 'open', intakeScale: 1.2 }, stats: {} },
    cone: { name: 'Shock cone', maker: 'vellani', price: 900, blurb: 'Packs in more air for more push; slower to spool and stalls more.',
      look: { intake: 'shock cone', intakeScale: 1.2 }, stats: { thrust: 0.04, spool: -0.12, stall: 0.3 } },
    screen: { name: 'Debris screen', maker: 'garrison', blurb: 'Engines take far less damage and stall less; a little less push and cooling.',
      look: { intake: 'screen', intakeScale: 1.25 }, stats: { thrust: -0.03, cooling: -0.08, engineDamage: 0.65, stall: -0.2 } },
    scoop: { name: 'Scoop', maker: 'deepcut', blurb: 'A big mouth. Lots of cooling, but more drag and it swallows more hot wash.',
      look: { intake: 'open', intakeScale: 1.5 }, stats: { cooling: 0.15, washHeat: 0.3, mass: 0.01 } },
    ram: { name: 'Ram duct', maker: 'vellani', price: 2300, blurb: 'Swallows its own bow wave: more push the faster you go, less when you are slow.',
      look: { intake: 'shock cone', intakeScale: 1.05 }, stats: { ram: 0.08, stall: 0.15 } },
    aria: { name: 'Aria intake', maker: 'vellani', special: true, blurb: 'Drawn in one line by a very old man. More push, and none of a shock cone\'s bad habits.',
      look: { intake: 'shock cone', intakeScale: 1.12 }, stats: { thrust: 0.03, spool: 0.02, stall: -0.2 } },
    snorkel: { name: 'Snorkel', maker: 'deepcut', blurb: 'Breathes from above the dirt. Sit right on a rival\'s tail without choking on the wash.',
      look: { intake: 'snorkel', intakeScale: 1.15 }, stats: { washHeat: -0.6, stall: -0.6 } },
    trumpets: { name: 'Trumpet stacks', maker: 'backyard', blurb: 'Brass, off a dance band. Great lungs at low speed, all noise at high speed.',
      look: { intake: 'trumpets', intakeScale: 1.25 }, stats: { mass: -0.01 },
      roll: { ram: [-0.12, -0.03], spool: [0, 0.14], stall: [-0.1, 0.4] } },
    polished: { name: 'Polished bellmouth', maker: 'stock', price: 360, blurb: 'The same thing, smoother.',
      look: { intake: 'polished', intakeScale: 1.22 }, stats: { thrust: 0.01 } },
    ventilator: { name: 'Ventilator cowl', maker: 'shipyard', price: 500, blurb: 'A ship\'s ventilator, pointed forwards. Lets some air at the engines as well, so they run cooler.',
      look: { intake: 'open', intakeScale: 1.2 }, stats: { thrust: 0.018, cooling: 0.08, mass: 0.01 } },
    nacelle: { name: 'Nacelle ring', maker: 'boneyard', price: 950, blurb: 'The lip off an airliner, still shiny. Quick to spool, and thin skinned.',
      look: { intake: 'open', intakeScale: 1.22 }, stats: { thrust: 0.025, spool: 0.08, engineDamage: 1.1 } },
    grille: { name: 'Bullet grille', maker: 'coach', price: 1350, blurb: 'Shaped like a bullet, finished like a wireless. Keeps its breath while you follow somebody.',
      look: { intake: 'open', intakeScale: 1.2 }, stats: { thrust: 0.042, washHeat: -0.3 } },
    comb: { name: 'Comb intake', maker: 'lab', price: 3000, blurb: 'Nine hundred small tubes in a box. Big push at any speed, and it hates a knock.',
      look: { intake: 'open', intakeScale: 1.16 }, stats: { thrust: 0.054, cooling: -0.08, engineDamage: 1.25 } },
  },
  nozzle: {
    standard: { name: 'Standard reheat', maker: 'stock', blurb: 'The baseline afterburner.',
      look: { nozzle: 'afterburner', nozzleLength: 1.0 }, stats: {} },
    tailpipe: TAILPIPE,
    plain: { name: 'Plain nozzle', maker: 'garrison', blurb: 'Light. Its reheat is weak but sips fuel and runs cool.',
      look: { nozzle: 'plain', nozzleLength: 0.8 }, stats: { reheat: -0.25, reheatFuel: -0.3, reheatHeat: -0.2, mass: -0.02 } },
    longburn: { name: 'Long-burn reheat', maker: 'vellani', price: 1200, blurb: 'Big reheat push, at a big cost in fuel and heat.',
      look: { nozzle: 'afterburner', nozzleLength: 1.4 }, stats: { reheat: 0.15, reheatFuel: 0.2, reheatHeat: 0.2, mass: 0.02 } },
    cooled: { name: 'Cooled nozzle', maker: 'deepcut', blurb: 'Reheat makes much less heat; slightly weaker, heavier.',
      look: { nozzle: 'afterburner', nozzleLength: 1.1 }, stats: { reheat: -0.06, reheatHeat: -0.35, mass: 0.02 } },
    stovepipe: { name: 'Stovepipe', maker: 'backyard', blurb: 'A length of pipe and a fuel line. Who knows.',
      look: { nozzle: 'plain', nozzleLength: 1.2 }, stats: {},
      roll: { reheat: [-0.2, 0.1], reheatFuel: [-0.2, 0.2], reheatHeat: [-0.1, 0.3] } },
    snap: { name: 'Snap-light reheat', maker: 'vellani', price: 1100, blurb: 'Full reheat the instant you ask, for quick stabs out of a corner. Drinks a little more.',
      look: { nozzle: 'afterburner', nozzleLength: 0.75 }, stats: { light: 3, reheatFuel: 0.05 } },
    buckets: { name: 'Heavy reversers', maker: 'garrison', blurb: 'Landing gear for bombers. Brakes far later into a corner; a little less reheat.',
      look: { nozzle: 'plain', nozzleLength: 1.1 }, stats: { reverse: 0.7, reheat: -0.05, mass: 0.02 } },
    cryo: { name: 'Deep-freeze nozzle', maker: 'deepcut', special: true, blurb: 'Plumbed for a mine that was on fire. Full reheat for next to no heat, and it sips.',
      look: { nozzle: 'afterburner', nozzleLength: 1.15 }, stats: { reheatHeat: -0.5, reheatFuel: -0.1, mass: 0.01 } },
    flare: { name: 'Dirty flare', maker: 'backyard', blurb: 'Blows a wide, filthy, scorching wash. Following you becomes somebody else\'s problem.',
      look: { nozzle: 'afterburner', nozzleLength: 0.9 }, stats: {},
      roll: { wake: [0.4, 1.2], reheat: [-0.12, 0.04], reheatFuel: [0, 0.15] } },
    trimmed: { name: 'Trimmed reheat', maker: 'stock', price: 320, blurb: 'Filed, balanced and signed for. A touch more of everything.',
      look: { nozzle: 'trimmed', nozzleLength: 1.05 }, stats: { reheat: 0.04, thrust: 0.006 } },
    funnel: { name: 'Funnel', maker: 'shipyard', price: 480, blurb: 'Off a steamer, laid on its side. More push without the reheat, and a weak, thrifty one with it.',
      look: { nozzle: 'funnel', nozzleLength: 1.0 }, stats: { thrust: 0.02, reheat: -0.12, reheatFuel: -0.15 } },
    eyelid: { name: 'Eyelid nozzle', maker: 'boneyard', price: 850, blurb: 'Two lids that close to suit. Tidy at any speed, and the reheat lights quickly.',
      look: { nozzle: 'eyelid', nozzleLength: 1.0 }, stats: { thrust: 0.022, light: 1, drag: -0.004 } },
    twin: { name: 'Twin tailpipes', maker: 'coach', price: 1450, blurb: 'Two pipes where one would do. Good push, and a rough wash for whoever follows.',
      look: { nozzle: 'twin', nozzleLength: 0.95 }, stats: { thrust: 0.03, wake: 0.4, mass: 0.01 } },
    vortex: { name: 'Vortex nozzle', maker: 'lab', price: 2800, blurb: 'Winds the flame up like a spring. Strong with the reheat and without it, and hot when it is lit.',
      look: { nozzle: 'vortex', nozzleLength: 1.1 }, stats: { thrust: 0.026, reheat: 0.1, reheatHeat: 0.25 } },
  },
  flaps: {
    thermostat: { name: 'Thermostat', maker: 'stock', blurb: 'Holds the engines at a middling heat. Does nothing badly.',
      look: { cooler: 'vents' }, stats: {} },
    gills: { name: 'Sliding gills', maker: 'garrison', blurb: 'Small, slippery slots. Quick through the air, but the heat has nowhere to go on a long reheat.',
      look: { cooler: 'gills' }, stats: { flapOpen: -0.6, drag: -0.012, mass: -0.01 } },
    louvres: { name: 'Big louvres', maker: 'deepcut', blurb: 'Mining-rig radiators. Long reheats and no fear of slag, but they run cool and catch the air.',
      look: { cooler: 'louvres' }, stats: { flapTop: -0.05, flapOpen: 1, flapDrag: 0.5, mass: 0.01 } },
    spray: { name: 'Fuel-spray cooler', maker: 'deepcut', blurb: 'Reheat mode: sprays fuel over the hot section while the afterburner is lit, and it burns too. Longer, stronger, thirstier reheats.',
      look: { cooler: 'spray' }, stats: { reheatCooling: 0.8, reheat: 0.08, reheatFuel: 0.06, mass: 0.01 } },
    shutters: { name: 'Quick shutters', maker: 'vellani', price: 1900, blurb: 'Runs the engines hot, right up near the red line, and reacts fast. Strong push, short reheats.',
      look: { cooler: 'shutters' }, stats: { flapTop: 0.15, flapSpeed: 0.8, drag: -0.01, reheatHeat: 0.2, mass: -0.01 } },
    bleed: { name: 'Bleed-air cooler', maker: 'vellani', price: 1700, blurb: 'Reheat mode: blasts air bled off the compressor through the engine. Hot running and long burns, and it eats the engine.',
      look: { cooler: 'bleed' }, stats: { flapTop: 0.15, flapSpeed: 0.8, drag: -0.01, reheatCooling: 0.8, reheatWear: 0.04 } },
    rattle: { name: 'Rattle vents', maker: 'backyard', blurb: 'Cut from a drum, with a thermostat off something else. Could run hot, could run cold.',
      look: { cooler: 'rattle' }, stats: {},
      roll: { flapTop: [-0.1, 0.1], flapOpen: [-0.5, 0.5], flapSpeed: [-0.5, 0.3] } },
    twostage: { name: 'Two-stage thermostat', maker: 'stock', price: 240, blurb: 'It has a second opinion. Runs a little hotter, so a little quicker.',
      look: { cooler: 'twostage' }, stats: { flapTop: 0.03 } },
    seawater: { name: 'Sea-water cooler', maker: 'shipyard', price: 460, blurb: 'There is no sea, so it carries its own. Strong, steady cooling, and heavy.',
      look: { cooler: 'seawater' }, stats: { flapTop: 0.05, cooling: 0.12, mass: 0.012, thrust: 0.008 } },
    cowlflaps: { name: 'Cowl flaps', maker: 'boneyard', price: 650, blurb: 'Big slippery petals off a transport plane. Quick through the air, slow to react.',
      look: { cooler: 'cowlflaps' }, stats: { drag: -0.018, flapTop: 0.02, flapSpeed: -0.3 } },
    radiator: { name: 'Radiator shutters', maker: 'coach', price: 1100, blurb: 'Slats like a grand tourer\'s radiator. Runs hot and reacts fast, for less than you would think.',
      look: { cooler: 'radiator' }, stats: { flapTop: 0.12, flapSpeed: 0.4, drag: -0.009 } },
    coldplate: { name: 'Cold plate', maker: 'lab', price: 2500, blurb: 'Colder than it has any right to be. Runs hot, slips through the air and burns for ages, until it cracks.',
      look: { cooler: 'coldplate' }, stats: { flapTop: 0.13, flapDrag: -0.5, drag: -0.012, reheatCooling: 0.7, toughness: -0.05 } },
  },
  airBrakes: {
    petals: { name: 'Petal brakes', maker: 'vellani', blurb: 'Six short petals round each engine. Quick to open, light, medium drag.',
      look: { airBrake: 'petals' }, stats: {} },
    slab: { name: 'Slab brakes', maker: 'garrison', blurb: 'One big riveted plate on the outside of each engine. Strong, slow to open, heavy.',
      look: { airBrake: 'slab' }, stats: { airBrake: 0.35, airBrakeRate: -0.4, mass: 0.01 } },
    clamshell: { name: 'Clamshell', maker: 'deepcut', blurb: 'Two chunky doors on the outside of each engine. The strongest and heaviest.',
      look: { airBrake: 'clamshell' }, stats: { airBrake: 0.6, airBrakeRate: -0.2, mass: 0.02 } },
    doors: { name: 'Door panels', maker: 'backyard', blurb: 'Four mismatched panels fanned round the outside of each engine.',
      look: { airBrake: 'doors' }, stats: {},
      roll: { airBrake: [-0.2, 0.4], airBrakeRate: [-0.4, 0.1], mass: [-0.01, 0.02] } },
    none: { name: 'None', maker: 'stock', blurb: 'Bare engines: lightest, no air braking and no slide catch. For sprint builds.',
      look: { airBrake: 'none' }, stats: { airBrake: -1, mass: -0.02 } },
    seaanchor: { name: 'Sea anchor', maker: 'shipyard', price: 260, blurb: 'It is not a real anchor. Not any more. Cheap, strong and slow to bite.',
      look: { airBrake: 'anchor' }, stats: { airBrake: 0.5, airBrakeRate: -0.5, mass: 0.01 } },
    speedbrake: { name: 'Speed brake', maker: 'boneyard', price: 480, blurb: 'From a fighter that had to land somewhere short. Opens in a blink, for quick stabs.',
      look: { airBrake: 'speed' }, stats: { airBrake: 0.05, airBrakeRate: 0.6 } },
    fanbrake: { name: 'Fan brakes', maker: 'coach', price: 700, blurb: 'Folds out like a hand of cards, and usually wins. Strong and quick, a little heavy.',
      look: { airBrake: 'fan' }, stats: { airBrake: 0.25, airBrakeRate: 0.2, mass: 0.005 } },
    vanes: { name: 'Vane brakes', maker: 'lab', price: 1200, blurb: 'Three slips of something they will not name. Strong, quick and light, but brittle.',
      look: { airBrake: 'vane' }, stats: { airBrake: 0.45, airBrakeRate: 0.5, mass: -0.01, toughness: -0.02 } },
  },
  fins: {
    swept: { name: 'Swept pair', maker: 'vellani', blurb: 'Light, low drag, modest grip. The baseline.',
      look: { layout: 'outboard', shape: 'swept', size: 1.0 }, stats: {} },
    none: { name: 'None', maker: 'stock', blurb: 'Least drag, so best on an oval or a sprint. Slides wide everywhere else.',
      look: { layout: 'none', shape: 'swept', size: 1.0 }, stats: { grip: -0.22, drag: -0.03, mass: -0.03 } },
    quad: { name: 'Square quad', maker: 'garrison', blurb: 'Lots of grip, at a cost in drag and weight.',
      look: { layout: 'both', shape: 'square', size: 1.0 }, stats: { grip: 0.26, drag: 0.018, mass: 0.02 } },
    delta: { name: 'Delta pair', maker: 'deepcut', blurb: 'Good grip and tough, some drag.',
      look: { layout: 'outboard', shape: 'delta', size: 1.1 }, stats: { grip: 0.14, drag: 0.01, toughness: 0.03, mass: 0.01 } },
    scrap: { name: 'Scrap fins', maker: 'backyard', blurb: 'Four odd fins off a crop duster.',
      look: { layout: 'both', shape: 'swept', size: 0.8 }, stats: {},
      roll: { grip: [-0.05, 0.25], drag: [0, 0.04], mass: [0, 0.03] } },
    blades: { name: 'Canted blades', maker: 'vellani', price: 850, blurb: 'Slip through a turn instead of ploughing it, so you carry more speed out. Thin and easily bent.',
      look: { layout: 'vertical', shape: 'swept', size: 1.1 }, stats: { turnDrag: -0.6, toughness: -0.04 } },
    planes: { name: 'Jump planes', maker: 'deepcut', blurb: 'Big enough to steer with in the air, and they set you down straight. Some drag.',
      look: { layout: 'vertical', shape: 'delta', size: 1.3 }, stats: { air: 3, grip: 0.06, drag: 0.012, mass: 0.01 } },
    clipped: { name: 'Clipped pair', maker: 'stock', price: 290, blurb: 'The swept pair with the ends sawn off. Less drag, slides a bit more.',
      look: { layout: 'outboard', shape: 'clipped', size: 1.0 }, stats: { grip: -0.06, drag: -0.008 } },
    rudder: { name: 'Rudders', maker: 'shipyard', price: 340, blurb: 'Made to hold a course in a gale. Very steady, for a nervous frame.',
      look: { layout: 'vertical', shape: 'rudder', size: 1.0 }, stats: { grip: 0.1, damping: 0.1, drag: 0.005 } },
    tailplane: { name: 'Tailplane', maker: 'boneyard', price: 700, blurb: 'It still wants to climb. Slips through the air, and steers a little when you are in it.',
      look: { layout: 'outboard', shape: 'plane', size: 1.0 }, stats: { drag: -0.012, air: 1.5, mass: -0.005 } },
    faired: { name: 'Faired fins', maker: 'coach', price: 1150, blurb: 'Smoothed into the body with lead and patience. Slippery without losing its grip.',
      look: { layout: 'outboard', shape: 'faired', size: 1.0 }, stats: { drag: -0.018, grip: 0.03, mass: 0.01 } },
    live: { name: 'Live fins', maker: 'lab', price: 2600, blurb: 'They twitch. They are thinking. Grip, turning and speed all at once, and they break.',
      look: { layout: 'both', shape: 'live', size: 0.9 }, stats: { grip: 0.12, drag: -0.016, turn: 0.04, toughness: -0.04 } },
  },
  tank: {
    standard: { name: 'Standard tank', maker: 'garrison', blurb: 'The baseline.', look: { tank: 'standard' }, stats: {} },
    small: { name: 'Small tank', maker: 'vellani', price: 300, blurb: 'Light, but little to spare for reheat.',
      look: { tank: 'small' }, stats: { tank: -0.15, mass: -0.02 } },
    long: { name: 'Long-range tank', maker: 'deepcut', blurb: 'More fuel, more reheat, but heavier at the start.',
      look: { tank: 'long range' }, stats: { tank: 0.2, mass: 0.03 } },
    drop: { name: 'Drop tanks', maker: 'garrison', price: 420, blurb: 'Lots of fuel in two draggy tanks that fall away once half of it is burnt. Slow start, clean finish.',
      look: { tank: 'drop' }, stats: { tank: 0.3, mass: 0.01, dropDrag: 0.05 } },
    jerry: { name: 'Jerry cans', maker: 'backyard', blurb: 'As many as the rope would hold. Some of them are water.',
      look: { tank: 'long range' }, stats: {},
      roll: { tank: [-0.05, 0.3], fuel: [0, 0.06], mass: [0, 0.05] } },
    slim: { name: 'Slim tank', maker: 'stock', price: 200, blurb: 'Lighter, for a little less reheat.',
      look: { tank: 'slim' }, stats: { tank: -0.05, mass: -0.012 } },
    bunker: { name: 'Bunker', maker: 'shipyard', price: 280, blurb: 'It held coal. It holds the most fuel of any, and it weighs what you would expect.',
      look: { tank: 'long range' }, stats: { tank: 0.35, mass: 0.07 } },
    wing: { name: 'Wing tanks', maker: 'boneyard', price: 450, blurb: 'Off the ends of something larger. More fuel for hardly any weight, and some drag.',
      look: { tank: 'standard' }, stats: { tank: 0.18 } },
    pressed: { name: 'Pressed-steel tank', maker: 'coach', price: 650, blurb: 'Two halves, one seam, no rattles. Some more fuel in a cleaner shape.',
      look: { tank: 'standard' }, stats: { tank: 0.12 } },
    foam: { name: 'Foam cell', maker: 'lab', price: 1200, blurb: 'Full of sponge, so it can\'t slosh or burn. More fuel, less weight, and it helps in a crash.',
      look: { tank: 'standard' }, stats: { tank: 0.2, mass: -0.015, toughness: 0.04 } },
  },
  // Water injection (water.js): a kit is extra, whatever the engine and its compressor are.
  water: {
    none: { name: 'None', maker: 'stock', blurb: 'No water. Nothing to carry, nothing to spray.', look: { water: 'none' }, stats: {} },
    wet: { name: 'Wet take-off kit', maker: 'garrison', price: 500, blurb: 'Off an overloaded bomber. A big tank of water to spray into the reheat: hold F for more push and cooler engines, once. Heavy until you spend it.',
      look: { water: 'drum' }, stats: { water: 7, waterPush: 0.4, mass: 0.01 } },
    methanol: { name: 'Water-methanol shot', maker: 'vellani', price: 1500, blurb: 'A small, fierce dose. Hold F with the reheat lit for a huge shove, and count to three.',
      look: { water: 'flasks' }, stats: { water: 3, waterPush: 0.7, mass: 0.005 } },
  },
};

/** The Redline Special's parts: the baseline, every stat at 1. Also what anything unknown falls back to. */
export const BASE_PARTS = { hull: 'redline', engines: 'kestrel', compressor: 'stock', intakes: 'bellmouth', nozzle: 'standard', flaps: 'thermostat',
  airBrakes: 'petals', fins: 'swept', tank: 'standard', water: 'none' };

/** Trims: [key, label, what it changes]. Each is a fraction, -TRIM_RANGE to TRIM_RANGE. */
export const TRIM_RANGE = 0.1;
export const TRIMS = [
  ['fins', 'Fin size', 'bigger fins grip harder but drag more'],
  ['rigging', 'Rigging length', 'longer is steadier, shorter is nimbler'],
];

/** Backyard roll seeds are whole numbers in this range. */
export const ROLL_MAX = 99999;
export const newRollSeed = () => 1 + Math.floor(Math.random() * ROLL_MAX);

/** The part fitted in a slot (falls back to the baseline). */
export function partIn(spec, slot) {
  const table = PARTS[slot];
  return table[spec?.parts?.[slot]] ?? table[BASE_PARTS[slot]];
}

/** A repeatable 0 to 1 number from a seed and an index (which stat of the part). */
function rollUnit(seed, i) {
  let h = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a4d6b); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * What a worn-out part (condition 0) loses, by slot: amounts added to its stats, except the *Damage
 * ones, which multiply. A part at condition c loses (1 - c) of this, so a used engine at 60% has
 * 3% less push and makes 5% more heat. Each slot loses what it is for.
 */
export const WEAR = {
  engines: { thrust: -0.08, heat: 0.12 },
  compressor: { thrust: -0.04, stall: 0.3 },
  intakes: { thrust: -0.03, cooling: -0.08 },
  nozzle: { reheat: -0.12, reheatFuel: 0.1 },
  flaps: { flapOpen: -0.15, flapSpeed: -0.4 },
  airBrakes: { airBrake: -0.2, airBrakeRate: -0.4 },
  fins: { grip: -0.1, drag: 0.02 },
  hull: { damping: -0.08, turn: -0.06, toughness: -0.1, cockpitDamage: 1.375 },
  tank: { fuel: 0.08 },
  water: { waterPush: -0.1 },
};
/** The worst condition a part can be in (sanitizeSpec clamps to it). */
export const COND_MIN = 0.1;

/**
 * Which damage zone (damage.js) each slot belongs to, and how much of the zone's condition it is. The
 * engine zone counts for both engines: a pod's engines are one part. A water kit wears and breaks with the engine it
 * sprays into, but the engine is no worse for it.
 */
export const ZONES = {
  engine: { engines: 0.5, compressor: 0.1, intakes: 0.1, nozzle: 0.1, flaps: 0.1, airBrakes: 0.1, water: 0 },
  cockpit: { hull: 0.8, tank: 0.1, fins: 0.1 },
};

/**
 * The condition a pod starts a race in, by zone: { engine, cockpit }, 1 = perfect. Worn parts bring their
 * zone down, so damage carried over from the last race is there on the grid. Free builds, presets and the
 * AI have no worn parts and start at 1.
 */
export function startCondition(spec) {
  const out = {};
  for (const [zone, slots] of Object.entries(ZONES)) {
    out[zone] = 1 - Object.entries(slots).reduce((lost, [slot, share]) => lost + share * (1 - (spec?.cond?.[slot] ?? 1)), 0);
  }
  return out;
}

/** A part's stats with its roll applied (seed: spec.rolls[slot]). */
export function rolledStats(part, seed = 1) {
  const out = { ...part.stats };
  Object.entries(part.roll ?? {}).forEach(([key, [lo, hi]], i) => {
    out[key] = Math.round((lo + (hi - lo) * rollUnit(seed, i)) * 1000) / 1000;
  });
  return out;
}

/**
 * A fitted part's stats: its own, rolled (Backyard), then worn to its condition (1 = new).
 * A part with nothing to wear ("None") stays as it is.
 */
export function partStats(slot, part, seed, cond = 1) {
  const out = rolledStats(part, seed);
  const wear = 1 - cond;
  if (!(wear > 0) || part.look?.airBrake === 'none' || part.look?.layout === 'none' || part.look?.water === 'none') return out;
  for (const [key, v] of Object.entries(WEAR[slot] ?? {})) {
    out[key] = MULTIPLY_STATS.has(key)
      ? round3((out[key] ?? 1) * (1 + (v - 1) * wear))
      : round3((out[key] ?? 0) + v * wear);
  }
  return out;
}
const round3 = (v) => Math.round(v * 1000) / 1000;

/**
 * A built engine's stats, one entry for each piece (worn to its own condition) and one for each setting.
 * build: spec.build. cond: { burner, turbine }, new where there is none. Without its compressor: see engineAir.
 */
export function engineStats(build, cond = {}) {
  return [...PIECE_KINDS.map((kind) => {
    const { part, roll } = build[kind], out = pieceStats(kind, rolledStats(PARTS.engines[part], roll)), wear = 1 - (cond?.[kind] ?? 1);
    if (wear > 0) for (const [key, v] of Object.entries(PIECE_WEAR[kind])) out[key] = round3((out[key] ?? 0) + v * wear);
    return out;
  }), ...tuningStats(build.set)];
}

/** How a spec's engine and compressor get on (airflow in engineBuild.js), or null for an engine as its maker sold it. */
export const engineAir = (spec) => (!spec?.build || asSold(spec.build) ? null
  : airflow(PARTS.engines[spec.build.burner.part].flow, partIn(spec, 'compressor').flow, spec.build.set));

/**
 * How each stat reads in the workshop: [words, good] where good is 1 if more is better, -1 if less is.
 * Multiplying stats (the *Damage ones) are stored as a factor; the rest as an amount added to 1.
 */
export const STAT_WORDS = {
  thrust: ['push', 1], spool: ['spool-up', 1], fuel: ['fuel burn', -1], mass: ['weight', -1], drag: ['drag', -1], slip: ['thick air', 1],
  draft: ['tow', 1], washHeat: ['heat from wash', -1], stall: ['stall risk', -1],
  airBrake: ['air brake drag', 1], airBrakeRate: ['air brake speed', 1],
  grip: ['grip', 1], turn: ['turning', 1], damping: ['stability', 1], toughness: ['crash toughness', 1],
  cooling: ['cooling', 1], reheat: ['reheat push', 1], reheatFuel: ['reheat fuel', -1], reheatHeat: ['reheat heat', -1],
  tank: ['tank size', 1], engineDamage: ['engine damage', -1], cockpitDamage: ['cockpit damage', -1],
  heat: ['heat', -1], redLine: ['red line', 1], wear: ['wear past red line', -1],
  bulk: ['size to the air', -1], ram: ['push at speed', 1], limp: ['push lost to damage', -1], relight: ['relight time', -1], rough: ['rough ground effect', -1],
  wake: ['heat in your wash', 1], light: ['reheat light-up speed', 1], reverse: ['reverser push', 1], turnDrag: ['speed lost turning', -1],
  air: ['grip in the air', 1], shove: ['shove in a bump', 1], dropDrag: ['drag until half empty', -1],
  water: ['s of water injection', 1], waterPush: ['push on water', 1],
  flapTop: ['working heat', 1], flapOpen: ['vent cooling', 1], flapDrag: ['drag with the vents open', -1], flapSpeed: ['vent speed', 1],
  reheatCooling: ['cooling on reheat', 1], reheatWear: ['engine wear per 10 s of reheat', -1],
};
export const MULTIPLY_STATS = new Set(['engineDamage', 'cockpitDamage']);

/** A stat's change as a signed fraction (0.1 = 10% more), whichever way it is stored. */
const change = (key, v) => (MULTIPLY_STATS.has(key) ? v - 1 : v);

/** The speed where the air is as thick for a hull as it is for the stock one at thickAirSpeed (podBuild.js), as the HUD shows it, from its build stat. */
export const thickAirKmh = (slip) => Math.round(TUNING_DEFAULTS.thickAirSpeed * slip * SPEED_DISPLAY);

/** Ram works both ways, so it takes two phrases: what it does at top speed, and from a standstill. */
export function ramWords(d) {
  const signed = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;
  return [`${signed(d)} push at top speed`, `${signed(-d)} push from slow`];
}

/**
 * A part's trade-offs in words: { gains: ['+16% push', ...], costs: ['red line 75%', ...] }.
 * redLineAt: the red line heat with no parts (tuning.overstressHeat). coolerAt: the stock cooler's working heat (tuning.flapTopHeat).
 */
export function describeStats(stats, redLineAt = 0.85, coolerAt = 0.6) {
  const gains = [], costs = [];
  for (const [key, v] of Object.entries(stats)) {
    const words = STAT_WORDS[key];
    const d = change(key, v);
    if (!words || Math.abs(d) < 0.005) continue;
    let text;
    if (key === 'redLine') text = `red line ${Math.round((redLineAt + d) * 100)}%`;
    else if (key === 'flapTop') text = `runs at ${Math.round((coolerAt + d) * 100)}% heat`;
    else if (key === 'slip') text = `${STAT_WORDS.slip[0]} at ${thickAirKmh(1 + d)} km/h`;
    else if (key === 'water') text = `${Math.round(d * 10) / 10} ${words[0]}`;
    else if (key === 'airBrake' && d <= -1) text = 'no air brakes';
    else if (key === 'ram') {
      const [flatOut, slow] = ramWords(d);
      gains.push(d > 0 ? flatOut : slow); costs.push(d > 0 ? slow : flatOut);
      continue;
    }
    else text = `${d > 0 ? '+' : ''}${Math.round(d * 100)}% ${words[0]}`;
    (d * words[1] > 0 ? gains : costs).push(text);
  }
  return { gains, costs };
}

/**
 * How a Backyard part's roll turned out, 0 (every stat at its worst) to 1 (every stat at its best),
 * and a word for it. null for parts that aren't rolled.
 */
export function rollQuality(part, seed) {
  if (!part.roll) return null;
  const stats = rolledStats(part, seed);
  const keys = Object.keys(part.roll);
  const score = keys.reduce((sum, key) => {
    const [lo, hi] = part.roll[key];
    const u = hi > lo ? (stats[key] - lo) / (hi - lo) : 0.5;
    return sum + (STAT_WORDS[key][1] > 0 ? u : 1 - u);
  }, 0) / keys.length;
  return { score, word: score > 0.62 ? 'a gem' : score < 0.38 ? 'a dud' : 'fair' };
}

/**
 * Writes the look of a spec's parts and trims onto its model fields (engine, fins, cockpit, links), so
 * the Pod Factory draws what the parts are. Changes spec in place and returns it.
 */
export function applyParts(spec) {
  const look = (slot) => partIn(spec, slot).look;
  const trim = (key) => 1 + (spec.trim?.[key] ?? 0);
  // A built engine is as long as its turbine's and as fat as its burner's.
  const eng = { ...look('engines') }, inl = look('intakes'), noz = look('nozzle'), fin = look('fins'), hull = look('hull');
  if (spec.build) eng.length = PARTS.engines[spec.build.turbine.part].look.length;
  spec.engine = {
    length: eng.length, bodyRadius: eng.bodyRadius,
    intakeRadius: round2(eng.bodyRadius * inl.intakeScale), bulge: look('compressor').bulge, casing: look('compressor').casing ?? null,
    intake: inl.intake, nozzle: noz.nozzle, nozzleLength: noz.nozzleLength, spacing: hull.spacing,
    airBrake: look('airBrakes').airBrake, cooler: look('flaps').cooler,
  };
  spec.fins = { layout: fin.layout, shape: fin.shape, size: round2(fin.size * trim('fins')) };
  spec.cockpit = { shape: hull.shape, length: hull.length, width: hull.width, distance: round2(hull.distance * trim('rigging')), tank: look('tank').tank, water: look('water').water };
  spec.links = { tether: hull.tether, coupling: hull.coupling };
  // A legendary pod looks like itself, whatever is inside it.
  for (const [group, fields] of Object.entries(legendDef(spec.body)?.look ?? {})) Object.assign(spec[group], fields);
  return spec;
}
const round2 = (v) => Math.round(v * 100) / 100;

/**
 * Every stat change on a spec: one entry per part (rolled where it is a Backyard part, worn where it
 * is used, two pieces and their airflow for a built engine), then the trims.
 * A legendary pod (spec.body, legends.js) adds its own, and a road machine its trim and what has been done to it (roadMachines.js).
 * podBuild.js adds these up into the build multipliers.
 */
export function specStats(spec) {
  const list = SLOT_KEYS.flatMap((slot) => (slot === 'engines' && spec?.build ? engineStats(spec.build, spec.cond)
    : partStats(slot, partIn(spec, slot), spec?.rolls?.[slot], spec?.cond?.[slot] ?? 1)));
  const air = engineAir(spec);
  if (air) list.push(air.stats);
  const legend = legendDef(spec?.body);
  if (legend) list.push(legend.stats);
  list.push(...prepStats(spec));
  const fins = spec?.trim?.fins ?? 0, rigging = spec?.trim?.rigging ?? 0;
  // Fin size trim: only if there are fins. 10% bigger: +6% grip, +0.6% drag (scaled to how much fin there is).
  const finShare = partIn(spec, 'fins').look.layout === 'none' ? 0 : 1;
  if (fins) list.push({ grip: 0.6 * fins * finShare, drag: 0.06 * fins * finShare });
  // Rigging length trim: 10% longer tethers turn 5% lazier but settle 6% quicker.
  if (rigging) list.push({ turn: -0.5 * rigging, damping: 0.6 * rigging });
  return list;
}

/**
 * The hull nearest a pod from before hulls (v0.87), which had a cockpit, plating and rigging instead. By its cockpit,
 * as that is what you saw, or by its plating if the cockpit was a plain one.
 */
export function hullFor({ cockpit, plating, rigging } = /** @type {any} */ ({})) {
  if (cockpit === 'tub' && rigging === 'struts' && plating === 'service') return 'faithful';
  const byCockpit = { needle: 'teardrop', remora: 'tourer', tub: 'digger', bucket: 'tractor', turret: 'turret' };
  const byPlating = { mine: 'digger', rambars: 'turret', skids: 'tug', scrap: 'tractor' };
  return byCockpit[cockpit] ?? byPlating[plating] ?? BASE_PARTS.hull;
}

/** Parts from before water injection had a slot of its own (v0.128), when a kit went in place of the compressor: the kit moves over, and a stock compressor goes in. */
export const splitWater = (parts) => (parts.water || parts.compressor === 'none' || !Object.hasOwn(PARTS.water, parts.compressor) ? parts : { ...parts, compressor: BASE_PARTS.compressor, water: parts.compressor });

/**
 * Best-guess parts for a spec saved before the catalogue (it has shape fields but no parts), so old
 * workshop pods and pasted specs still load close to how they were.
 */
export function legacyParts(spec) {
  const e = spec?.engine ?? {}, f = spec?.fins ?? {}, c = spec?.cockpit ?? {};
  const nearest = (slot, score) => Object.entries(PARTS[slot]).reduce((best, [id, part]) => {
    const s = score(part.look, part);
    return s < best[1] ? [id, s] : best;
  }, [BASE_PARTS[slot], Infinity])[0];
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const length = num(e.length, 5), radius = num(e.bodyRadius, 0.6), ratio = num(e.intakeRadius, 0.72) / radius;
  return {
    engines: nearest('engines', (lk, p) => (p.roll ? Infinity : ((lk.length - length) / 1.5) ** 2 + ((lk.bodyRadius - radius) / 0.15) ** 2)),
    compressor: nearest('compressor', (lk, p) => (p.roll ? Infinity : Math.abs(lk.bulge - num(e.bulge, 0.12)))),
    intakes: e.intake === 'shock cone' ? 'cone' : e.intake === 'screen' ? 'screen' : ratio > 1.4 ? 'scoop' : 'bellmouth',
    nozzle: e.nozzle === 'plain' ? 'plain' : num(e.nozzleLength, 1) >= 1.25 ? 'longburn' : 'standard',
    flaps: { 'normally open': 'gills', 'normally closed': 'shutters' }[spec?.flaps?.system] ?? 'thermostat',
    airBrakes: 'petals',
    fins: f.layout === 'none' ? 'none' : f.shape === 'square' ? 'quad' : f.shape === 'delta' ? 'delta' : f.layout === 'both' ? 'quad' : 'swept',
    hull: hullFor({ cockpit: c.shape, plating: c.armour === 'heavy' ? 'mine' : undefined }),
    tank: { small: 'small', 'long range': 'long' }[c.tank] ?? 'standard',
  };
}

/** Can this part be had from a shop, an ad or a prize? Not the free "None"s, a maker's special parts or the hulls there is one of. */
export const isSold = (slot, id) => id !== 'none' && !PARTS[slot][id].special && !PARTS[slot][id].made;

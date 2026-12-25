/**
 * The championships: each is a series of races scored by tournament.js. Data only, so a new one is one entry here:
 *
 *   id, name, blurb   what the menus, the season board and the LAN lobby show (id is also what the career save records)
 *   tracks            track ids (tracks.js), raced in this order
 *   prize             career credits for finishing it 1st, 2nd, 3rd... on top of each race's prize money
 *   first             what the first win also brings (career.js grantPrizes): text says it, and one of
 *                       part  { slot, part, roll } for the rack
 *                       pick  a maker whose new parts you choose one from, or 'any'
 *                       pod   { name, cond }: a whole preset pod
 *                       legend  a legendary pod's id (legends.js)
 *   rule              what a pod must have to enter, besides its league's rating limit (entry.js), or left out: text says it,
 *                     and one of
 *                       slot, part    this part in this slot
 *                       slot, parts   one of these parts in this slot
 *                       bar           no parts from this maker, except the ones every stock pod comes with
 *   title             what its champion is called until somebody else wins it (season.js)
 *   worth             its ranking points against an ordinary championship's: 0.6 for a short one, 2 for the greatest. 1 if left out
 *   quick             also offered as a cup in Practice and the LAN lobby
 * Which league races which is in season.js (LEAGUES).
 */
const CHAMPIONSHIPS = [
  { id: 'canyon-cup', name: 'Canyon Cup', blurb: 'An all-round frame wins it: canyon, gorge and open salt.', title: 'Canyon Champion', quick: true,
    tracks: ['desert', 'foundry', 'flats'], prize: [600, 300, 150],
    first: { text: 'a new Deepcut part of your choice', pick: 'deepcut' } },
  { id: 'salt-week', name: 'Salt Week', blurb: 'Four sprints for a frame with top speed and cool engines: salt, canyon, slag and salt again.', title: 'Salt Flats Champion', quick: true,
    tracks: ['salt-dash', 'canyon-dash', 'slag-run', 'salt-mile'], prize: [900, 450, 225],
    first: { text: 'a new Vellani high-pressure stage', part: { slot: 'compressor', part: 'high' } } },
  { id: 'scrap-derby', name: 'Scrap Derby', blurb: 'Where everybody starts: a canyon, the salt and the crossover.', title: 'Scrap Derby Champion',
    tracks: ['desert', 'salt-mile', 'crossroads'], prize: [300, 150, 75],
    first: { text: 'a Frankenjet engine with a very good roll', part: { slot: 'engines', part: 'frankenjet', roll: 1144 } } },
  { id: 'surplus-series', name: 'Surplus Series', blurb: 'The same three yards, and the canyon the wrong way round.', title: 'Surplus Champion',
    tracks: ['crossroads', 'gully', 'salt-mile'], prize: [300, 150, 75],
    rule: { text: 'No Vellani racing parts. The air brakes and fins a stock frame comes with are fine.', bar: 'vellani' },
    first: { text: 'a new Garrison part of your choice', pick: 'garrison' } },
  { id: 'dash-trophy', name: 'Dash Trophy', blurb: 'Three sprints: straight salt, a bending canyon and the long lake bed.', title: 'Salt Flats Amateur Champion',
    tracks: ['salt-dash', 'canyon-dash', 'salt-mile'], prize: [600, 300, 150],
    rule: { text: 'No air brakes.', slot: 'airBrakes', part: 'none' },
    first: { text: 'a new Strada 9 engine', part: { slot: 'engines', part: 'strada' } } },
  { id: 'prospectors-double', name: 'Prospectors\' Double', blurb: 'Into the foundry one way and back out the other. What the first race breaks, the second finds.', title: 'Prospectors\' Champion', worth: 0.6,
    tracks: ['foundry', 'tailings'], prize: [400, 200, 100],
    first: { text: 'a new Garrison part of your choice', pick: 'garrison' } },
  { id: 'gorge-and-salt', name: 'Gorge and Salt', blurb: 'One race between walls and one with none. Nobody\'s setup suits both.', title: 'Gorge and Salt Champion', worth: 0.6,
    tracks: ['tailings', 'crustbreak'], prize: [400, 200, 100],
    first: { text: 'a new Deepcut part of your choice', pick: 'deepcut' } },
  { id: 'furnace-cup', name: 'Furnace Cup', blurb: 'Three hot ones, slag on both sides. Bring cooling, or bring a fire crew.', title: 'Furnace Champion',
    tracks: ['smelter', 'slag-run', 'backdraft'], prize: [900, 450, 225],
    first: { text: 'a new Deepcut part of your choice', pick: 'deepcut' } },
  { id: 'rockhopper', name: 'Rockhopper Trophy', blurb: 'Falling rocks, then flying machines. Short, and hard on the hull.', title: 'Rockhopper Champion', worth: 0.6,
    tracks: ['landslide', 'leapfrog'], prize: [1000, 500, 250],
    first: { text: 'a new Garrison part of your choice', pick: 'garrison' } },
  { id: 'stadium-series', name: 'Stadium Series', blurb: 'Short laps in front of a crowd, ending flat out on the oval.', title: 'Stadium Champion',
    tracks: ['crossroads', 'leapfrog', 'mirror'], prize: [900, 450, 225],
    first: { text: 'a new Vellani part of your choice', pick: 'vellani' } },
  { id: 'iron-cup', name: 'Iron Cup', blurb: 'Rocks, jumps and rough ground. Bring a tough frame home four times.', title: 'Iron Champion',
    tracks: ['rockfall', 'leapfrog', 'basin', 'badlands'], prize: [1500, 750, 375],
    rule: { text: 'A tough hull: Deepcut, Garrison or Shipyard.', slot: 'hull', parts: ['digger', 'turret', 'tug', 'mole', 'citadel'] },
    first: { text: 'a whole used frame, the Cone Ranger', pod: { name: 'Cone Ranger', cond: 0.8 } } },
  { id: 'basin-endurance', name: 'Basin Endurance', blurb: 'Two long races at the Wreckers Grounds, won and lost in the pit lane.', title: 'Basin Champion',
    tracks: ['basin', 'basin'], prize: [1500, 750, 375],
    rule: { text: 'The standard fuel tank, so the pit lane decides it.', slot: 'tank', part: 'standard' },
    first: { text: 'any new part of your choice', pick: 'any' } },
  { id: 'long-road', name: 'Long Road', blurb: 'The four longest hauls. Fuel, heat and patience.', title: 'Long Road Champion', worth: 1.5,
    tracks: ['flats', 'mesa', 'basin', 'badlands'], prize: [2500, 1250, 625],
    first: { text: 'a whole new frame, the Grey Ghost', pod: { name: 'Grey Ghost', cond: 1 } } },
  { id: 'grand-championship', name: 'Grand Championship', blurb: 'One track of every kind, eight races, the best twelve pilots there are.', title: 'Grand Champion', worth: 2,
    tracks: ['desert', 'crossroads', 'salt-dash', 'smelter', 'mirror', 'rockfall', 'mesa', 'basin'], prize: [4000, 2000, 1000],
    first: { text: 'the Meridian, a legendary frame', legend: 'meridian' } },
];

/** The ones you can also race on their own, in Practice and on a LAN. */
export const CUPS = CHAMPIONSHIPS.filter((c) => c.quick);

/** The championship with this id, or the first one. */
export const cupDef = (id) => CHAMPIONSHIPS.find((c) => c.id === id) ?? CHAMPIONSHIPS[0];
export const isCupId = (id) => CHAMPIONSHIPS.some((c) => c.id === id);

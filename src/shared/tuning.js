/**
 * Handling and engine tuning.
 * One shared object read by the simulation every step. The client's tuning panel edits it live
 * and saves it in the browser; later the host will send its values to every player.
 */

export const TUNING_DEFAULTS = {
  // Engines: afterburning low-bypass jets
  engineThrust: 30,        // dry thrust per engine at full revs
  idleThrust: 0.06,        // thrust at idle as a fraction of full: a running jet always pushes
  spoolUpRate: 2.4,        // how fast revs climb (slower near idle, quicker near the top)
  spoolDownRate: 4,        // how fast revs fall
  reverseThrust: 0.4,      // reverser thrust as a fraction of forward
  reverserRate: 2.5,       // how fast the reverser buckets deploy or stow (1 / seconds)
  // Afterburner
  afterburnerThrust: 1.45, // thrust multiplier with the afterburner lit
  afterburnerLightTime: 0.3, // seconds for the afterburner to light fully
  boostTurn: 0.5,          // one engine's afterburner alone: how much of its push turns the pod (1 = all of it)
  // Handling
  turnGain: 14,            // how strongly an engine thrust difference turns the pod
  angularDamping: 4.0,     // how quickly spin settles when thrust evens out
  lateralGrip: 3.5,        // how fast sideways sliding is killed (low = drifty)
  linearDrag: 0.25,
  quadDrag: 0.0037,        // drag that grows with speed
  thickAir: 0.07,          // thick air: the extra drag it has built up to at thickAirSpeed (podBuild.js thickAirDrag)
  thickAirPower: 8,        // how steeply it builds up: low is gentle but slows everybody everywhere, high feels like hitting a wall
  thickAirSpeed: 106,      // for the stock frame (units/s, 742 km/h on the HUD); others sooner or later, by their shape (shapes.js)
  turnDrag: 0.06,          // extra drag while rotating: a turning pod is not aerodynamic
  buildEffect: 1,          // how much a pod's parts change its handling; 0 = all the same (podBuild.js, parts.js)
  // Aero (aero.js): slipstream, jet wash, compressor stalls, air brakes
  draftDrag: 0.2,          // drag taken off right in the slipstream of a fast pod (0.2 = 20% less)
  slipLength: 60,          // how far back the slipstream reaches
  slipWidth: 3.5,          // its half width just behind the pod
  slipSpread: 0.08,        // how much wider it gets per unit further back
  slipMinSpeed: 20,        // a pod slower than this leaves no slipstream
  slipFullSpeed: 50,       // speed above slipMinSpeed at which the slipstream is full strength
  washHeat: 0.07,          // heat per second an intake right in the hot jet core picks up (full dry revs make 0.045)
  washAfterburner: 1,      // how much hotter the jet core is with the afterburner lit
  washLength: 16,          // how far back the jet core stays hot (it fades to about a third over this distance)
  washWidth: 0.9,          // jet core half width at the nozzle
  washSpread: 0.1,         // how much wider the jet core gets per unit further back
  stallRange: 18,          // compressor stalls only happen with your intakes this close behind a nozzle
  stallNearest: 6,         // and get no likelier closer than this
  stallThreshold: 0.2,     // how much hot wash an intake swallows before it can stall
  stallRate: 3,            // how often an engine over the threshold stalls (per second, per unit over)
  stallTime: 0.25,         // seconds an engine coughs when it stalls
  stallRest: 0.5,          // seconds after that before the same engine can stall again
  stallLoss: 0.7,          // thrust lost while stalling (0.7 = 70%)
  smokeStall: 1.5,         // smoke from a damaged pod ahead stalls engines this many times more readily than clean wash
  smokeReach: 1.6,         // and from this many times further back
  airBrakeDrag: 0.2,       // extra drag with the air brakes fully open (0.2 = 20%), on top of the reversers
  airBrakeOpen: 5,         // how fast they fan out (1 / seconds)
  airBrakeClose: 2.5,      // how fast they fold away
  airBrakeTurn: 1.2,       // spin (rad/s) from one engine's brakes fully open and the other's shut
  airBrakeTurnSpeed: 50,   // speed at which that has full bite; less air going past, less turn
  // Slide catch (aero.js slideCatchTurn): the air brakes held open to straighten the pod. Costs their drag, never thrust
  catchDamping: 10,        // how hard they stop the spin (1 / seconds, on top of the pod's own spin damping)
  catchStraighten: 45,     // how hard they pull the nose round to the way the pod is travelling
  catchFullSpeed: 50,      // speed at which they get full bite; less air going past, less help
  // Levers
  leverRate: 8,            // how fast keys move a lever. Fast: the engine spool provides the lag
  splitRate: 12,           // linked mode: how fast steering pulls the inside lever back
  splitReturnRate: 14,     // linked mode: how fast the levers come back into line
  splitDepth: 1.2,         // linked mode: how far full steering pulls the inside lever back
  // Assisted steering (steeringAssist.js): the default keyboard scheme. Classic linked and manual levers ignore these.
  assistTurnRate: 1.4,     // spin rate (rad/s) full steering asks for (about 80 degrees a second)
  assistSteerRamp: 0.25,   // seconds for a held key to build up to full steering
  assistSteerReturn: 8,    // how fast steering drops back when the key is let go (1 / seconds)
  assistMaxSplit: 0.5,     // furthest the assist pulls a lever back, as a fraction of classic full lock
  assistGain: 3,           // how hard the assist corrects the spin towards the rate asked for
  assistLookahead: 1,      // how much it counts the spin the engines are already pushing for (0 = only the spin now, 1 = all of it)
  assistStraighten: 1,     // with no key held, how hard it turns the nose towards the way the pod is travelling
  // Heat: a running engine always makes heat, and sheds more the hotter it is, so it settles where the two match
  heatRate: 0.045,         // heat made per second at full dry revs
  heatIdle: 0.4,           // heat made at idle, as a fraction of full dry
  afterburnerHeatMult: 5,  // heat with the afterburner lit, as a multiple of full dry
  coolRate: 0.09,          // share of its heat an engine sheds per second, flaps half open (full dry settles at heatRate / coolRate = 50%)
  flameoutCooling: 3.5,    // cooling while an engine is out and cold air blows through it, whatever the flaps, as a multiple of half open
  flameoutTime: 1.5,       // seconds before an overheated engine relights
  // Coolers (flaps.js): a hot engine makes more power, the cooler's vents trade cooling against thrust and drag
  heatPowerBonus: 0.15,    // extra dry thrust at full heat (0.15 = 15%, so 7.5% at half heat); 0 turns it off
  flapTopHeat: 0.6,        // the stock cooler's working heat: the hottest it runs the engines (parts move it, parts.js)
  flapCoolClosed: 0,       // cooling with the vents shut, as a fraction of half open (0 = none: a running engine only gets hotter)
  flapCoolOpen: 1.6,       // cooling with the vents open, as a multiple of half open
  flapDrag: 0.02,          // drag added fully open, and taken off fully closed (0.02 = 2%)
  flapMoveTime: 0.6,       // seconds for the vents to go from shut to open
  flapAutoLag: 1.2,        // seconds the thermostat's heat reading lags the engines (why it overshoots on afterburner)
  flapAutoMargin: 0.05,    // how far under its target heat the thermostat actually aims
  flapAutoGain: 6,         // how far the vents open per unit of heat over its aim
  heatTargetStep: 0.05,    // how far one press of Q / E moves the target heat during a race
  heatSweetSpot: 0.6,      // HUD: bottom of the green sweet-spot band on the heat gauge (the top is the red line)
  // Fuel
  startFuel: 100,          // percent of a full tank at the start
  fuelBurnIdle: 0.03,      // fuel per second per engine at idle
  fuelBurnDry: 0.2,        // extra fuel per second per engine at full dry revs
  fuelBurnAfterburner: 1.2, // extra fuel per second per engine with the afterburner lit (about 6x full dry)
  crossfeedRate: 0.04,     // how fast the two engines' tanks even out (share of the difference a second)
  // Water injection (water.js): only on pods with a kit fitted, only while the afterburner is lit
  waterCooling: 1,         // extra cooling while it flows, on the scale of the vents (half open = 1)
  waterWeight: 0.008,      // weight of each second of water still in the tank (0.008 = 0.8% of a stock pod)
  waterRampTime: 0.15,     // seconds for the spray to come on or stop
  fuelWeight: 0.25,        // how much heavier a full tank makes the pod (0.25 = 25%)
  coastDrag: 0.5,          // how fast a pod with its engines off loses speed while it glides (1 / seconds)
  touchdownLow: 0.4,       // it crash lands once it is down to a random share of the speed its engines died at: from this...
  touchdownHigh: 0.6,      // ...to this
  settleSpeed: 15,         // but never holds off the ground below this speed
  skidDrag: 16,            // speed lost per second skidding along the ground (units/s)
  // Crashes
  crashSpeed: 55,          // impact speed into a wall or rock that destroys a perfect pod (lower once worn)
  wallBounce: 0.35,        // how much speed bounces back off a wall
  // Damage (damage.js): integrity runs from 1 to 0 per part (engines, cockpit); at 0 the pod is destroyed
  damageScale: 1,          // multiplies all damage; 0 turns damage off
  impactDamageSpeed: 20,   // impacts slower than this do no damage
  impactDamage: 0.15,      // damage to the part that hits, for an impact just under the wreck speed
  damagedWreckSpeed: 0.6,  // wreck speed of a pod worn to 0, as a fraction of the full wreck speed
  damageThrustLoss: 0.35,  // dry thrust lost on both engines when the worse engine is worn to 0
  overstressHeat: 0.85,    // engine heat above which the engine wears (the red line on the heat bars), for stock engines; parts move it (parts.js)
  overstressWear: 0.03,    // wear per second at the heat red line
  flameoutDamage: 0.08,    // damage from each overheat flameout
  // Jumps
  jumpLaunch: 0.3,         // climb speed off a ramp per unit of forward speed (the ramp's slope)
  gravity: 50,             // how fast a pod in the air falls back
  // Pods in a tangle (podGive.js, tangle.js)
  podGive: 1,              // how far the engines and cockpit swing on their cables when another pod shoves them (0 = a pod is one block)
  kickSpeed: 24,           // how fast a tap on slide catch parts two tangled pods (0 = no kick)
  kickHeat: 0.12,          // engine heat it costs
  hopSpeed: 10,            // how fast a pod hops up when it flies over one lying on the ground (0 = straight through it)
  kickRest: 3,             // seconds before it can kick again
  airGrip: 0.12,           // sideways grip in the air, as a fraction of grip on the ground
  // Open courses (tracks.js course): rough ground off the marked course, checkpoint gates, pit stops (pits.js)
  roughDrag: 0.6,          // extra drag on the rough (0.6 = 60% more), so top speed drops by about a sixth
  roughGrip: 0.75,         // grip on the rough, as a fraction of grip on the marked course
  clatterSpeed: 35,        // stones thrown up off the rough start knocking the engines above this speed
  clatterWear: 0.02,       // engine wear per second on the rough, per 40 units/s over clatterSpeed
  gatePenalty: 3,          // seconds the engines are held back after missing a checkpoint gate
  gatePenaltyThrust: 0.45, // thrust while held back, as a fraction (no afterburner)
  pitSpeed: 40,            // pit lane speed limit (units/s, 280 km/h on the HUD)
  pitJackTime: 2,          // seconds the crew takes to get the pod up and set down again, whatever the work
  pitFuelRate: 12,         // fuel units a second into the tank
  pitRepairRate: 0.22,     // integrity a second the crew puts back, part after part
  // Hazards (hazards.js): rock gardens, falling rocks, furnace vents
  gardenWear: 2.5,         // how much harder a rock garden is on the pod than plain rough ground
  rockfallHit: 45,         // a rock landing on a pod hits it like an impact at this speed
  ventHeat: 0.2,           // heat per second a blasting furnace vent adds to the engines over it (full dry revs make 0.045)
  // Visual
  hoverHeight: 2.2,
  bobAmount: 0.25,
  bankAmount: 0.12,
  podSway: 1,              // how much the engines and cockpit swing on their tethers (visual only)
  engineShake: 1,          // how hard the engines buck and shudder at high revs (visual only)
  engineRoll: 1,           // how much each engine rolls about its own length (visual only)
  turnRoll: 0.45,          // how far the engine pair rolls over in a hard turn, 1 = stacked one on top of the other (visual only)
  headMovement: 1,         // how much your head moves in the cockpit view with bumps, acceleration and braking (visual only)
  // Mouse steering (client/mouse.js): this player's own, never the host's
  mouseSensitivity: 1,     // 1 = 400 pixels of mouse travel from centre to full lock; 2 = half that
  mouseDeadZone: 0.15,     // the middle of the wheel that gives no turn, as a fraction of each side (0.15 = 60 px each way at sensitivity 1)
  mouseSelfCentre: 0,      // how fast the wheel drifts back to centre on its own (1 / seconds); 0 = off, it stays where you leave it
  // Controller (client/gamepad.js): this player's own as well
  padDeadZone: 0.1,        // the middle of a stick that counts as idle, as a fraction of its travel
  padThrottleRate: 1.25,   // set throttle: how fast its buttons move it (idle to full in 0.8 s)
  padTriggerDead: 0.04,    // the first part of a trigger's pull that does nothing, as a fraction of its travel
  padMatchBand: 0.08,      // steadied: how far apart the two levers can be and still mean straight on
  padCurve: 1.15,          // steadied: above 1, small differences turn more gently and big ones the same
  padIdleTurn: 0.75,       // steadied: the share of full steering with one stick forward and the other in the middle; pulling it back gives the rest
  padRawTurn: 0.45,        // raw: how far apart the engines' push gets with one stick forward and the other in the middle, as a share of one engine's; pulling it back gives the rest
  // Camera
  // Fuel mapping (fuelMap.js), 1 / 2 / 3 in a race: dry engine only, the afterburner is the same on every map
  fuelMapRichPower: 0.04,  // rich: extra dry thrust (0.04 = 4%)
  fuelMapRichHeat: 0.15,   // rich: extra heat from revs
  fuelMapRichBurn: 0.2,    // rich: extra idle and dry fuel burn
  fuelMapLeanPower: 0.04,  // lean: dry thrust lost
  fuelMapLeanHeat: 0.12,   // lean: less heat from revs
  fuelMapLeanBurn: 0.15,   // lean: less idle and dry fuel burn
  cameraHeight: 70,
  cameraZoomWithSpeed: 0.25,
};

/** @type {[group: string, key: string, label: string, min: number, max: number, step: number][]} */
export const TUNING_META = [
  // [group, key, label, min, max, step]
  ['Engines', 'engineThrust', 'Dry thrust per engine', 10, 60, 1],
  ['Engines', 'idleThrust', 'Idle thrust', 0, 0.3, 0.01],
  ['Engines', 'spoolUpRate', 'Spool up speed', 0.3, 10, 0.1],
  ['Engines', 'spoolDownRate', 'Spool down speed', 0.3, 12, 0.1],
  ['Engines', 'reverseThrust', 'Reverser power', 0, 1, 0.05],
  ['Engines', 'reverserRate', 'Reverser speed', 0.5, 10, 0.1],
  ['Afterburner', 'afterburnerThrust', 'Afterburner multiplier', 1, 2.5, 0.05],
  ['Afterburner', 'afterburnerLightTime', 'Light-up seconds', 0.05, 1.5, 0.05],
  ['Afterburner', 'boostTurn', 'One afterburner: turn', 0, 1, 0.05],
  ['Handling', 'turnGain', 'Turn from thrust split', 2, 40, 0.5],
  ['Handling', 'angularDamping', 'Spin damping', 0.5, 12, 0.1],
  ['Handling', 'lateralGrip', 'Sideways grip', 0.2, 12, 0.1],
  ['Handling', 'linearDrag', 'Drag (linear)', 0, 1, 0.01],
  ['Handling', 'quadDrag', 'Drag (speed)', 0, 0.02, 0.0005],
  ['Handling', 'turnDrag', 'Turn drag', 0, 0.3, 0.005],
  ['Handling', 'buildEffect', 'Frame build effect', 0, 2, 0.05],
  ['Aero', 'thickAir', 'Thick air: drag', 0, 0.5, 0.01],
  ['Aero', 'thickAirPower', 'Thick air: how steep', 1, 12, 0.5],
  ['Aero', 'thickAirSpeed', 'Thick air: at speed', 50, 200, 1],
  ['Aero', 'draftDrag', 'Slipstream: drag saved', 0, 0.6, 0.01],
  ['Aero', 'slipLength', 'Slipstream: length', 10, 150, 1],
  ['Aero', 'slipWidth', 'Slipstream: width behind', 1, 10, 0.1],
  ['Aero', 'slipSpread', 'Slipstream: spread', 0, 0.3, 0.005],
  ['Aero', 'slipMinSpeed', 'Slipstream: from speed', 0, 80, 1],
  ['Aero', 'slipFullSpeed', 'Slipstream: full after', 5, 120, 1],
  ['Aero', 'washHeat', 'Jet wash: heat', 0, 0.6, 0.01],
  ['Aero', 'washAfterburner', 'Jet wash: afterburner extra', 0, 3, 0.05],
  ['Aero', 'washLength', 'Jet wash: hot length', 2, 60, 1],
  ['Aero', 'washWidth', 'Jet wash: core width', 0.2, 4, 0.05],
  ['Aero', 'washSpread', 'Jet wash: core spread', 0, 0.4, 0.005],
  ['Aero', 'stallRange', 'Stall: range', 0, 40, 0.5],
  ['Aero', 'stallNearest', 'Stall: no worse closer than', 0, 20, 0.5],
  ['Aero', 'stallThreshold', 'Stall: wash threshold', 0, 1.5, 0.01],
  ['Aero', 'stallRate', 'Stall: how often', 0, 20, 0.1],
  ['Aero', 'stallTime', 'Stall: seconds', 0.05, 1, 0.01],
  ['Aero', 'stallRest', 'Stall: seconds clean after', 0, 5, 0.1],
  ['Aero', 'stallLoss', 'Stall: thrust lost', 0, 1, 0.05],
  ['Aero', 'smokeStall', 'Smoke: stall multiple', 0, 8, 0.1],
  ['Aero', 'smokeReach', 'Smoke: reach multiple', 1, 3, 0.05],
  ['Aero', 'airBrakeDrag', 'Air brakes: drag', 0, 1, 0.01],
  ['Aero', 'airBrakeOpen', 'Air brakes: open speed', 0.5, 20, 0.5],
  ['Aero', 'airBrakeClose', 'Air brakes: close speed', 0.5, 20, 0.5],
  ['Aero', 'airBrakeTurn', 'One air brake: turn', 0, 3, 0.05],
  ['Aero', 'airBrakeTurnSpeed', 'One air brake: full at speed', 5, 120, 1],
  ['Slide catch', 'catchDamping', 'Stops the spin', 0, 30, 0.5],
  ['Slide catch', 'catchStraighten', 'Straightens the nose', 0, 100, 1],
  ['Slide catch', 'catchFullSpeed', 'Full bite at speed', 5, 120, 1],
  ['Levers', 'leverRate', 'Lever speed', 0.5, 20, 0.5],
  ['Levers', 'splitRate', 'Linked: split speed', 1, 30, 0.5],
  ['Levers', 'splitReturnRate', 'Linked: return speed', 1, 30, 0.5],
  ['Levers', 'splitDepth', 'Linked: split depth', 0.3, 2, 0.05],
  ['Assisted steering', 'assistTurnRate', 'Full turn rate', 0.5, 5, 0.05],
  ['Assisted steering', 'assistSteerRamp', 'Key ramp-up seconds', 0, 1, 0.01],
  ['Assisted steering', 'assistSteerReturn', 'Key return speed', 1, 30, 0.5],
  ['Assisted steering', 'assistMaxSplit', 'Deepest lever pull', 0.2, 1, 0.05],
  ['Assisted steering', 'assistGain', 'Spin correction', 0, 8, 0.1],
  ['Assisted steering', 'assistLookahead', 'Look-ahead', 0, 1, 0.05],
  ['Assisted steering', 'assistStraighten', 'Straighten slides', 0, 5, 0.1],
  ['Heat', 'heatRate', 'Heat at full dry revs', 0, 0.3, 0.005],
  ['Heat', 'heatIdle', 'Heat at idle (of full dry)', 0, 1, 0.05],
  ['Heat', 'afterburnerHeatMult', 'Afterburner heat multiple', 1, 8, 0.1],
  ['Heat', 'coolRate', 'Cooling', 0, 0.5, 0.01],
  ['Heat', 'flameoutCooling', 'Cooling while flamed out', 0, 8, 0.1],
  ['Heat', 'flameoutTime', 'Relight seconds', 0.2, 5, 0.1],
  ['Cooling', 'heatPowerBonus', 'Power bonus at full heat', 0, 0.6, 0.01],
  ['Cooling', 'flapTopHeat', 'Stock cooler: working heat', 0.3, 0.85, 0.01],
  ['Cooling', 'flapCoolClosed', 'Cooling, vents shut', 0, 1, 0.05],
  ['Cooling', 'flapCoolOpen', 'Cooling, vents open', 1, 3, 0.05],
  ['Cooling', 'flapDrag', 'Vent drag open / saved shut', 0, 0.2, 0.005],
  ['Cooling', 'flapMoveTime', 'Vent move seconds', 0.05, 2, 0.05],
  ['Cooling', 'flapAutoLag', 'Thermostat: sensor lag seconds', 0, 4, 0.1],
  ['Cooling', 'flapAutoMargin', 'Thermostat: aims under target by', 0, 0.3, 0.01],
  ['Cooling', 'flapAutoGain', 'Thermostat: response', 1, 20, 0.5],
  ['Cooling', 'heatTargetStep', 'Q / E heat target step', 0.01, 0.2, 0.01],
  ['Cooling', 'heatSweetSpot', 'Gauge sweet spot from', 0.3, 0.85, 0.01],
  ['Fuel', 'startFuel', 'Starting fuel %', 10, 100, 1],
  ['Fuel', 'fuelBurnIdle', 'Burn at idle', 0, 0.1, 0.005],
  ['Fuel', 'fuelBurnDry', 'Burn at full dry', 0, 0.6, 0.01],
  ['Fuel', 'fuelBurnAfterburner', 'Burn on afterburner', 0, 3, 0.05],
  ['Fuel', 'fuelWeight', 'Full tank weight', 0, 1, 0.05],
  ['Fuel', 'crossfeedRate', 'Crossfeed between the tanks', 0, 1, 0.01],
  ['Fuel', 'coastDrag', 'Dry tank: coasting drag', 0.1, 2, 0.05],
  ['Fuel', 'touchdownLow', 'Dry tank: crash lands at (lowest share of speed)', 0, 1, 0.05],
  ['Fuel', 'touchdownHigh', 'Dry tank: crash lands at (highest share)', 0, 1, 0.05],
  ['Fuel', 'settleSpeed', 'Dry tank: always down below', 1, 80, 1],
  ['Fuel', 'skidDrag', 'Dry tank: skid drag', 2, 40, 0.5],
  ['Water injection', 'waterCooling', 'Extra cooling while it flows', 0, 4, 0.1],
  ['Water injection', 'waterWeight', 'Weight per second of water', 0, 0.05, 0.001],
  ['Water injection', 'waterRampTime', 'Seconds to come on or stop', 0.01, 1, 0.01],
  ['Fuel mapping', 'fuelMapRichPower', 'Rich: extra power', 0, 0.2, 0.005],
  ['Fuel mapping', 'fuelMapRichHeat', 'Rich: extra heat', 0, 0.6, 0.01],
  ['Fuel mapping', 'fuelMapRichBurn', 'Rich: extra burn', 0, 0.8, 0.01],
  ['Fuel mapping', 'fuelMapLeanPower', 'Lean: power lost', 0, 0.2, 0.005],
  ['Fuel mapping', 'fuelMapLeanHeat', 'Lean: less heat', 0, 0.6, 0.01],
  ['Fuel mapping', 'fuelMapLeanBurn', 'Lean: less burn', 0, 0.8, 0.01],
  ['Crashes', 'crashSpeed', 'Wreck impact speed (perfect frame)', 10, 150, 1],
  ['Crashes', 'wallBounce', 'Wall bounce', 0, 1, 0.05],
  ['Damage', 'damageScale', 'Damage amount', 0, 3, 0.05],
  ['Damage', 'impactDamageSpeed', 'Impact speed for damage', 0, 60, 1],
  ['Damage', 'impactDamage', 'Damage from a hard hit', 0, 1, 0.01],
  ['Damage', 'damagedWreckSpeed', 'Wreck speed when worn out', 0.2, 1, 0.05],
  ['Damage', 'damageThrustLoss', 'Thrust lost when worn out', 0, 0.8, 0.05],
  ['Damage', 'overstressHeat', 'Red line (stock engines)', 0.5, 1, 0.01],
  ['Damage', 'overstressWear', 'Wear per second at red line', 0, 0.2, 0.005],
  ['Damage', 'flameoutDamage', 'Damage per overheat', 0, 0.5, 0.01],
  ['Open courses', 'roughDrag', 'Rough ground: extra drag', 0, 4, 0.05],
  ['Open courses', 'roughGrip', 'Rough ground: grip', 0.1, 1, 0.05],
  ['Open courses', 'clatterSpeed', 'Clatter from speed', 0, 120, 1],
  ['Open courses', 'clatterWear', 'Clatter wear', 0, 0.2, 0.005],
  ['Open courses', 'gatePenalty', 'Missed gate: seconds held back', 0, 10, 0.5],
  ['Open courses', 'gatePenaltyThrust', 'Missed gate: thrust held to', 0, 1, 0.05],
  ['Open courses', 'pitSpeed', 'Pit lane speed limit', 10, 80, 1],
  ['Open courses', 'pitJackTime', 'Pit stop: jack time', 0, 10, 0.5],
  ['Open courses', 'pitFuelRate', 'Pit stop: fuel per second', 1, 50, 1],
  ['Open courses', 'pitRepairRate', 'Pit stop: repair per second', 0.02, 2, 0.01],
  ['Hazards', 'gardenWear', 'Rock garden: wear x rough ground', 0, 8, 0.25],
  ['Hazards', 'rockfallHit', 'Falling rock: hit strength', 0, 100, 5],
  ['Hazards', 'ventHeat', 'Furnace vent: heat per second', 0, 1, 0.05],
  ['Tangles', 'podGive', 'Frames give when shoved', 0, 1.5, 0.05],
  ['Tangles', 'kickSpeed', 'Kick free', 0, 40, 1],
  ['Tangles', 'kickHeat', 'Kick heat', 0, 0.5, 0.01],
  ['Tangles', 'kickRest', 'Kick ready again (s)', 0, 10, 0.5],
  ['Jumps', 'hopSpeed', 'Hop over a downed frame', 0, 25, 1],
  ['Jumps', 'jumpLaunch', 'Ramp launch', 0, 0.6, 0.01],
  ['Jumps', 'gravity', 'Gravity', 10, 150, 1],
  ['Jumps', 'airGrip', 'Grip in the air', 0, 1, 0.01],
  ['Visual', 'hoverHeight', 'Hover height', 0.5, 5, 0.1],
  ['Visual', 'bobAmount', 'Bob amount', 0, 1, 0.05],
  ['Visual', 'bankAmount', 'Bank amount', 0, 0.4, 0.01],
  ['Visual', 'podSway', 'Frame sway', 0, 2, 0.05],
  ['Visual', 'engineShake', 'Engine shake', 0, 2, 0.05],
  ['Visual', 'engineRoll', 'Engine roll', 0, 2, 0.05],
  ['Visual', 'turnRoll', 'Turn roll (1 = engines stacked)', 0, 1, 0.05],
  ['Visual', 'headMovement', 'Head movement in the cockpit', 0, 2, 0.05],
  ['Mouse steering', 'mouseSensitivity', 'Sensitivity', 0.25, 4, 0.05],
  ['Mouse steering', 'mouseDeadZone', 'Dead zone', 0, 0.5, 0.01],
  ['Mouse steering', 'mouseSelfCentre', 'Self-centre (0 = off)', 0, 3, 0.05],
  ['Controller', 'padDeadZone', 'Stick dead zone', 0, 0.4, 0.01],
  ['Controller', 'padThrottleRate', 'Set throttle: speed of its buttons', 0.25, 8, 0.25],
  ['Controller', 'padTriggerDead', 'Trigger dead zone', 0, 0.4, 0.01],
  ['Controller', 'padMatchBand', 'Straight-on band', 0, 0.5, 0.01],
  ['Controller', 'padCurve', 'Steering curve', 1, 3, 0.05],
  ['Controller', 'padIdleTurn', 'Steadied: turn with one stick in the middle', 0.3, 1, 0.05],
  ['Controller', 'padRawTurn', 'Raw: turn with one stick in the middle', 0.1, 1, 0.05],
  ['Camera', 'cameraHeight', 'Camera height', 30, 200, 1],
  ['Camera', 'cameraZoomWithSpeed', 'Zoom out with speed', 0, 1, 0.01],
];

/** The live values. Always the same object, so modules can hold a reference to it. */
export const tuning = { ...TUNING_DEFAULTS };

/** Copies known keys from values into the live tuning. Unknown keys are ignored. */
export function applyTuning(values) {
  for (const key of Object.keys(TUNING_DEFAULTS)) {
    if (typeof values?.[key] === 'number' && Number.isFinite(values[key])) tuning[key] = values[key];
  }
}

export function resetTuning() {
  Object.assign(tuning, TUNING_DEFAULTS);
}

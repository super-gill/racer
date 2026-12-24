# Rules for changing this code

## The simulation stands on its own

`src/shared` is the race itself: physics, AI, damage, fuel, tracks, career rules. `src/client` shows it and takes the controls. Keep them apart:

- Nothing in `src/shared` imports from `src/client`, touches the page or reads the clock. Three.js is used in one place, for the maths of the track's curves (`track.js`).
- `simStep` runs at a fixed 120 steps a second. Only it changes a pod or the race while one is being flown. The client sends input and reads the result.
- Looks never decide a race. Engine sway, turn roll, sparks, broken glass and camera shake live in the client, and the simulation never reads them. If something seen has to matter, simulate it in `src/shared` and draw it from there.
- One rule, one place. If the drawing or the AI needs a size or a formula the physics has, import it from `src/shared`. Don't type it in again.
- What happened reaches the client as an event (`src/shared/events.js`), and new pod state that is drawn goes in `packPod` and `unpackPod` (`netState.js`), or replays won't show it.

The one exception is the flying lesson (`src/client/flightLesson.js`), which holds the countdown, tops up the fuel and keeps the laps from running out, because it isn't a race.

`tests/split.test.js` (in `npm test`) and `npm run test:ui split` check the first two on every pull request. If one fails, move the code; don't loosen the check.

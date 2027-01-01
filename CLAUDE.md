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

## The game's words

Players and visitors never read "pod", "pod racer", "droid" or "Old Empire": those belong to somebody else. This covers the screens, README, changelog, pull requests and file names of what we publish.

- The vehicle is a **frame** (or a machine, or a racer). Whoever flies it is a **pilot**. Racing is just racing.
- Its parts keep their real names: engines, jets (rockets on a rocket one), cockpit, tethers, hull.
- Many circuits are **Grounds**, but not all: there are stadiums, an oval, a loop, a pass. Places get named by different people, so a new one can have any name that suits it. A ranked event there is a **Trial** (`trialName` in `tracks.js`), a sprint is a **sprint** with Dash, Run or Bolt in its name. Pit crews have **bots**.
- The game has no name yet: use `GAME_TITLE` (`src/shared/config.js`), never type one in.

The code still says `pod` in its own names, and so do the saves (`pod-proto.` keys, the `PodRacer` save folder, the app id). Never rename the saved ones, or players lose their careers. `tests/words.test.js` checks the rest.

## The version and the changelog

A pull request leaves the version and `CHANGELOG.md` alone, or every open one clashes each time another is merged. It adds a note instead, `changes/<its name>.md`, written as the changelog is (`### Added`, `### Changed`, `### Fixed`). `npm run release` gathers the notes into the next version, in a pull request of its own that changes nothing else.

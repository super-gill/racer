# Working Title

Twin-engine jet racing in the browser. You fly a cockpit towed by two jet engines, one lever for each, and turn by running one harder than the other. Win money, buy parts, mend what you break and climb five leagues.

**[Play it](https://super-gill.github.io/racer/)** (free, nothing to install) · **[Pictures and what it is](https://super-gill.github.io/racer/about.html)** · **[Tell us what broke](https://github.com/super-gill/racer/issues/new)**

![From the cockpit: two jet engines ahead on their tethers, and rivals alongside in a canyon](public/about/cockpit.jpg)

**Status:** open test, single player. "Working Title" is a placeholder: change `GAME_TITLE` in `src/shared/config.js` once a name is chosen. What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

---

## 1. Purpose

It began as one question: **is flying a twin-engine frame fun on a keyboard?** It is now a whole game around that: a career, parts, damage, leagues, a tutorial and more than thirty tracks. The rest of this file is how it plays and how it is built.

## 2. Requirements

| Item | Requirement |
|---|---|
| Host machine | Windows: nothing, with `WorkingTitle.exe` (section 3.0). Otherwise, or to change the code: Node.js 18 or later (current LTS recommended) |
| Players | Current Chrome, Edge or Firefox with WebGL 2. Nothing to install |
| Network | None needed to play. `npm install` needs internet access once to fetch Three.js and ws |
| Input | Mouse and keyboard, keyboard only (M switches), or a PS5 or other controller (section 4.2.3) |

## 3. Running

### 3.0 Windows: the desktop app
The game in a window of its own.

1. Run `WorkingTitle-Setup-<version>.exe`. It installs for you only, needs no administrator, and adds **Working Title** to the Start menu. A newer version installs over the old one and keeps your career.
2. **F11** or **Alt+Enter** switches full screen. **Quit** is on the main menu.

- **First run:** the installer isn't signed, so Windows SmartScreen may say it "protected your PC": **More info**, then **Run anyway**. A company computer may refuse it altogether.
- **Your career and settings** are in `%APPDATA%\PodRacer\saves.json`, with the save from the last start beside it (`saves.backup.json`). Copy the folder to back it up. Uninstalling leaves it there.
- **A career from the browser version:** Settings, **Bring over a career**. It opens your default browser, shows the career it finds there, and moves it on a click. The app has to be on port 8080 (it is, unless something else uses that port, such as an older copy of the game), and the default browser has to be the one you raced in.
- **Where to get it:** from GitHub, the Actions tab, the latest "Windows .exe" run, under Artifacts (`game-app`). Or `npm install`, then `npm run build:app` on Windows, which writes it to `dist/app`. `npm run app` runs it from the project folder.

### 3.0.1 Windows: WorkingTitle.exe (the browser version, no install)
`WorkingTitle.exe` is the whole game in one file: the host and everything the browsers load. No Node.js, no `npm` commands.

1. Double-click `WorkingTitle.exe`. A console window opens with the addresses, and the game opens in your default browser.
2. Use the main menu: **Career** or **Practice** to race.
3. Close the console window (or press Ctrl+C in it) to stop the host.

- **First run:** Windows SmartScreen may say it "protected your PC", because the program isn't signed. Click **More info**, then **Run anyway**.
- **Port:** it uses 8080, or the next free port up to 8089 if 8080 is taken. If the game is already running, opening the .exe again just opens the browser on it.
- **Options:** `WorkingTitle.exe --no-browser` doesn't open a browser. `$env:PORT=9000; .\WorkingTitle.exe` (PowerShell) picks the port.
- **About 90 MB**, because it carries its own copy of Node.js.

**Where to get it:** from GitHub, the Actions tab, the latest "Windows .exe" run on `main`, under Artifacts (`game-windows`, a zip with the .exe inside). Or build it yourself (needs Node.js and internet once): `npm install`, then `npm run build:exe`, which writes `dist/WorkingTitle.exe`. It builds on Windows, macOS or Linux. Off Windows it downloads the matching `node.exe` from nodejs.org and checks it against the published checksum. `node tools/smoke-exe.mjs` starts the built program and checks it serves the game and runs a LAN race.

The .exe has the code it was built from, so after pulling changes, build it again (or download the new one).

### 3.0.2 The website (nothing to install)
The game, at https://super-gill.github.io/racer/ once GitHub Pages is switched on.

- **Switching it on (once):** on GitHub, the repository's **Settings**, **Pages**, and under **Source** pick **GitHub Actions**. Each merge to `main` then updates the site (the "Website" run in the Actions tab). If a merge ran before Pages was on, open that run and choose **Re-run failed jobs**.
- **Only the newest commit on `main` is published.** After two merges close together, the older run says "Not published" and leaves the site to the newer one. To publish `main` again by hand: Actions, **Website**, **Run workflow**.
- **Anyone with the address can play**, and can download the game's files, music included.
- **Your career and settings** stay in the browser you play in. They are separate from the desktop app's and from `localhost`.
- **The about page** (`public/about.html`, at `/about.html`) is the one to link to when you tell people about the game. `node tools/about-pictures.mjs` takes its pictures again.
- **To build it yourself:** `npm run build:site` writes it to `dist/site`. Any web server can serve that folder, from any address. Opening `index.html` by double-clicking it doesn't work: browsers don't load the game's modules that way.

### 3.1 First time (from source, with Node.js)
1. Install Node.js LTS from nodejs.org.
2. Unzip the project folder anywhere.
3. Open a terminal in the folder and run `npm install`. This downloads Three.js 0.160.0 and ws 8.23.4 (the WebSocket library for LAN races) into `node_modules` (about 30 MB). Run it again after updating to v0.2.0, because ws is new.

### 3.2 Every time (from source)
1. In the project folder, run `npm start`.
2. The host prints its addresses:
   ```
   Working Title host running.
     This machine:   http://localhost:8080/
     Frame Workshop:   /workshop.html
   ```
3. Open the address in a browser. The main menu is split by type of play. **Career** (shows your credits) opens your **hangar**: your frame, your spare parts, the calendar, the standings, the parts shops and your home track (section 5.8.1). Career races pay credits. **Practice** is Single race, Sprint or a cup in any preset or free build, nothing at stake, plus the **Free build workshop**. Under them, smaller: **Settings** (control scheme, camera, graphics quality, head movement in the cockpit, HUD size, alarm and music volume, all saved in this browser) **How to play** and **Feedback**. Arrow keys and Enter work as well as the mouse; Esc goes back a page. On Settings, Up / Down move between rows and Left / Right pick along a row.
4. Press **Ctrl+C** in the terminal to stop the host.

To use another port: `PORT=9000 npm start` (macOS / Linux) or `$env:PORT=9000; npm start` (Windows PowerShell).

**Solo shortcut:** `http://localhost:8080/?solo` goes straight into a solo race.

**Autodrive:** add `?autodrive` to the address (`http://localhost:8080/?autodrive`) to let the AI drive your frame. Useful for watching the AI or checking visuals while you tune.

**Opening `index.html` directly no longer works.** The code is now split into modules, and browsers only load those from a web server.

### 3.3 Other machines on the network (mothballed)
The game only answers the computer it runs on, unless it is started with LAN races on (section 3.4). Then other machines join from the "Other machines" address, which the lobby also shows. If the address doesn't load from another machine, check:
- **Firewall on the host:** allow Node.js, or the port (8080 by default), for inbound connections on private networks. Windows usually asks the first time you run `npm start`.
- **Client isolation:** many office and guest Wi-Fi networks block devices from reaching each other. A wired connection or a different network segment may be needed.
- **Policy:** check with whoever owns the network before running a host on it.

### 3.4 LAN races (mothballed)
**Multiplayer is out of v1**, which is a single-player game. The code and its tests stay, so it can come back:
- **For one session:** `npm start -- --lan` (or `WorkingTitle.exe --lan`), and open the address with `?lan` on the end, as the host prints it. That shows the **Multiplayer** button. The desktop app and the website don't have this.
- **For everyone:** set `MULTIPLAYER` to `true` in `src/shared/config.js`.

Mentions of LAN races elsewhere in this file describe how they work when switched on.

The race runs on the host. Every browser sends its keys to the host and shows the host's race, so everyone is on the same track at the same time.

1. Everyone opens the host's address (with `?lan`) and picks **Multiplayer**, then **LAN race**, to join the lobby.
2. In the lobby, set your name and pick a frame: your Frame Workshop frame, or any of the presets. Any seated player can also pick the track, single race or a cup, and the **AI pilots** difficulty (Easy, Normal, Hard, see section 5.1.3); a change un-readies everyone. The difficulty is fixed once a cup is under way.
3. Press **Ready** (or Enter). When every player in the lobby is ready, a 3 second countdown runs and the race starts. Up to 4 players race; AI pilots fill the rest of the grid of 6.
4. After the race, the results stay up for 10 seconds once everyone has finished, then everyone goes back to the lobby to ready up again.

- **More than 4 players:** the fifth and later watch the race and join the next one when a place is free. Anyone who joins mid-race watches too.
- **Leaving:** if a player closes their tab or loses the connection, the AI drives their frame. Reloading the same tab gets them their frame back.
- **Window not focused:** while your game window isn't focused, the AI drives your frame. Click the window to take over again.
- **No pause or restart** in a LAN race.
- **Tournament:** press a cup ("Canyon Cup" or "Salt Week") under Race in the lobby (any seated player can, which un-readies everyone) to race its series of tracks, with points. The track is set by the series. Between races everyone comes back to the lobby, which shows the standings; ready up for the next race. Players who join halfway start on zero, and points follow your name, so a reloaded tab keeps them. After the last race, readying up starts a new Canyon Cup. Switching back to "Single race" ends the tournament, and so does everyone leaving the lobby.
- **After updating the code, restart the host** (Ctrl+C, then `npm start`). The host only loads its code when it starts, but browsers always get the newest files, so a host left running would send snapshots the new page can't read. The lobby says so if the host and page versions differ, and won't join.
- **Tuning:** handling sliders (engines, afterburner, handling, levers, heat, fuel, crashes) change the host's values, for everyone, straight away. Visual and camera sliders are each player's own. The host starts with the default tuning each time it starts, and LAN changes aren't saved into your solo tuning.

**Testing on one machine:** open the address in two to four browser windows or tabs. Each one is a separate player. The names are numbered automatically (Player, Player 2, ...). Put two windows side by side to drive one while the AI drives the others, or switch tabs to take each frame in turn.

### 3.5 Tests
`npm test` runs two tests in Node, with no browser and no graphics:
- `tests/sim.test.js`: full 3-lap races headless, failing if any frame doesn't finish. This is the same simulation code the browser and the host run.
- `tests/lan.test.js`: starts the race room on a spare port and connects three players over WebSockets. Checks the lobby, ready-up, AI fill, that input drives the frame, the AI taking over a player who leaves, getting the frame back on reconnect, a late joiner watching, and the room going back to the lobby.

## 4. Controls

The frame is flown the way a real frame is: with **two thrust levers, one per afterburning jet engine**. Hover and stabilisation are automatic. The keys **move** the levers, and the levers **stay where you leave them**, like real throttle levers. Each lever runs from full reverse (-1) through idle (0) to full forward (+1).

The levers move almost instantly. The **engine** provides the lag: it takes a moment to spool up to what the lever asks for (see section 5).

The race HUD keeps what you watch while racing in one cluster at the bottom centre, under the frame: engine heat, speed and fuel (with the mouse-steering wheel above it in that scheme), then levers. Lap and position sit at top centre, timers and minimap top right, condition bottom left and the key list bottom right.

The HUD's "Lever / output" panel shows both levers (white forward, blue reverse) and a red marker for what each engine is **actually** giving. The marker trails the lever while the engine spools.

Turning comes only from the engines: run the left engine harder to turn right, and the right engine harder to turn left. Turning always costs speed in two ways:
1. **Lost thrust.** Steering pulls an engine back and never pushes one harder.
2. **Turn drag.** A rotating frame isn't aerodynamic, so it gets extra drag while turning.

A frame going flat out in a straight line is always faster than a turning one.

### 4.1 Mouse: right hand drives, left hand runs the engines

Two schemes, with the same buttons and keys. **Point to steer** (the default, 4.1.1) is the easier one. **Steering wheel** is a steering wheel made from the mouse, for analogue steering that stays where you leave it. In both, the left hand stays on W A S D and the number row to run the engines: throttle, the cooler's target heat and the fuel map. Click the game to capture the mouse (the browser hides the pointer); Esc frees it again. M switches to a keyboard scheme (saved in this browser).

| Input | Action |
|---|---|
| Mouse left / right | Point to steer: where the nose should go. Steering wheel: turn the "wheel", which asks for a turn rate, anywhere from none to the assist's full rate. It stays where you leave it |
| Right mouse button (hold) | Air brakes: only their drag (section 5.9). Steering and thrust carry on as they are |
| Middle mouse button (press the scroll wheel) | Wheel back to centre |
| Scroll wheel | Steering amount up / down, 15% to 200% (see below) |
| Left mouse button (hold) | Afterburner (Shift works too) |
| W / S | Both levers forward / back, as linked levers (they stay where you leave them) |
| Q / E | Cooler: target heat down / up 5% during the race, up to the cooler's own limit (section 5.4.1) |
| 1 / 2 / 3 | Fuel map: Lean / Normal / Rich (section 5.5.1) |
| Space / X | Both levers full / cut |
| Esc | Free the mouse. Solo, that also pauses; click the game outside the pause box, P or Esc to carry on. In a LAN race the wheel goes back to centre |

The steering wheel runs through assisted steering (section 4.2): the wheel position replaces the A / D demand, unramped, so 20% of the wheel asks for 20% of the full turn rate and the assist works the levers to get it, catching the spin the engines' lag would otherwise cause. Hold a gentle 20% through a long sweeper; centre the wheel and the frame straightens. The "Assisted steering" tuning applies to it too. A panel above the speed shows where the wheel sits, like `[<<<<<<<< O ··········]`, with a red tick for the exact spot. Tuning panel, "Mouse steering": **Sensitivity** (1 = 400 pixels from centre to full lock), **Dead zone** (default 0.15: the middle 15% of each side gives no turn, about 60 pixels either way, and the turn builds from zero past it so full lock is still at the end; shown as a dim band under the indicator) and **Self-centre** (0 = off, the default; higher drifts the wheel back to centre on its own). All three are this player's own, even in a LAN race.

**Steering amount** (src/client/steerRate.js) is how hard the frame turns for a given turn of the wheel. Scroll during a race, or set it on the Settings page. Circuits and sprints each keep their own, saved in this browser and never the LAN host's.

- **Below 100%** the end of the wheel asks for that share of the full turn rate, over the same mouse travel, so corrections are finer. The wheel panel leaves the part you can't reach blank.
- **Above 100%** the wheel gets to its end with less mouse travel. The end is still the full turn rate: the engines and the frame's build set what it can really do.
- **Defaults:** grounds 100%, sprints 30%. AI pilots held to 30% run Salt Dash, Salt Flat Bolt and Slag Run about as fast as with full steering. **Canyon Dash** needs about 70% for its bends, so sprints tagged technical use the grounds amount.

### 4.1.1 The easier schemes: point to steer, and steadied keys

For players without a controller (src/client/steadySteer.js). The wheel is quick if you are disciplined about bringing it back, and linked levers swing the frame about because the engines lag. These two do that part for you.

- **Point to steer** (mouse): moving the mouse moves where the nose should point, like looking round in a shooter. 400 pixels is about 57 degrees at sensitivity 1. The wheel on the panel unwinds by as much as the frame turns, so it is back in the centre when the nose gets there and the frame flies straight. In a long bend, keep moving the mouse. No dead zone or self-centre.
- **Steadied keys** (keyboard): W and S as linked levers. A tap of A or D asks for 20% of full steering, building to all of it over 1.5 seconds. Let go, and it holds the nose where it was about to end up. **Down** (hold) is the air brakes, here and with linked levers. Shift is the afterburner.

Both only work out a turn to ask the steering assist for, the same as the wheel, a steadied controller and the AI do. So they turn no harder than those, and the simulation and a LAN host see plain mouse steering. The steering amounts (above) apply, so sprints start at 30%.

They were set with simulated pilots flying two laps alone, not yet by people. Times are totals over the Desert, Flats, Foundry and Mirror Lake circuits, and crashes include getting stuck:

| Pilot | Point to steer | Steering wheel | Steadied keys | Linked levers |
|---|---|---|---|---|
| Never late, never wrong | 312 s | 317 s | 331 s | 786 s |
| Reacts 0.15 s late, a little rough | 353 s, 0 crashes | 494 s, 4 | 404 s, 0 | 885 s, 12 |
| Reacts 0.25 s late, clumsy | 435 s, 2 crashes | 837 s, 21 | 463 s, 2 | 847 s, 11 |

Pointing hardly helps a perfect pilot: 1 to 2% over these four circuits and over Desert, Foundry, Mesa and Smelter, from not swinging past, not from turning harder. The late ones gain a lot. Read the table as which way things go: real players learn, and these pilots never do.

### 4.2 Assisted steering

No longer a control scheme you can pick (December 2026): steadied keys (4.1.1) took its place, and a saved Assisted choice becomes those. The assist itself stays, because the mouse, steadied keys and the AI pilots steer through it. As a keyboard scheme it used the same keys as linked levers. The difference is how A and D move the levers: holding a key builds up to full steering over a quarter of a second and asks for a turn rate, and the assist sets the lever split to get it. It watches the thrust the engines are already making, eases off before the frame overshoots, and pulls the other lever to stop the spin when you let go. With no key held it turns the nose gently towards the way you're travelling, so a slide straightens out. It never pulls a lever as far back as classic full lock, so classic levers turn tighter.

Why it exists: a key is all or nothing and the engines lag, so with classic levers a short tap keeps the frame turning long after the key is let go, and new players over-correct into a fishtail. The physics and engines are the same in every scheme; only the lever split differs. Every number is in the tuning panel under "Assisted steering" (src/shared/steeringAssist.js).

### 4.2.1 Classic linked levers

| Key | Action |
|---|---|
| W | Push both levers forward. They stay there when released |
| S | Pull both levers back, past zero into reverse |
| A, D | Turn. While held, the inside lever is pulled back. On release, the levers ease back into line |
| Space | Both levers to full instantly |
| X | Cut both levers to zero |
| Shift | Afterburner (see section 5.3) |
| Backspace | Recover to the track if you're stuck |

Easy to pick up, and it behaves like levers. At full throttle a hard turn takes the inside engine slightly into reverse, which tightens the turn but costs a lot of speed.

### 4.2.2 Manual levers

| Key | Action |
|---|---|
| W / S | Left lever forward / back |
| Up / Down | Right lever forward / back |
| Space | Both levers to full instantly |
| X | Cut both levers to zero |
| Shift | Afterburner |
| Backspace | Recover to the track |

Full control of each engine. Set a cruising thrust, then nudge one lever down to turn and back up to straighten. You have to remember where your levers are, so watch the lever display.

### 4.2.3 Controller: one hand per engine

A trial. No stick steers: each hand runs one engine, and the frame turns by the difference, as in section 4. Plug in (or pair) a PS5 DualSense, or any pad the browser reports in its standard layout, press a button so the browser shows it to the page, then pick Controller on the setup page before a race, on the pause screen or on the Settings page. Unlike the keys, a stick or trigger **is** the lever: let go and that engine drops to idle. Set throttle is the exception.

| Layout | Left engine | Right engine | Turning |
|---|---|---|---|
| Twin sticks | Left stick, forward to back | Right stick | Steadied: how far apart the sticks are asks the steering assist (4.2) for a turn rate, and it works the engines to get it |
| Twin sticks, raw | Left stick | Right stick | Nothing catches the spin: only the engines' difference in push is evened out (below). Pulling one back to the middle for 0.4 s turns the frame about 34 degrees more after you bring it back, against 11 steadied |
| Twin triggers | L2, and L1 for reverse | R2, and R1 for reverse | Steadied, as Twin sticks |
| Twin sticks, all by hand | Left stick | Right stick | Steadied, as Twin sticks, with an afterburner and cooling vents to work for each engine. A lot to do at once |
| Set throttle | L2 pulls its side back or brakes it | R2 | Steadied. Hold Cross for more thrust and Circle for less, and both engines stay there (idle to full in 0.8 s, tuning "Set throttle: speed of its buttons"). Circle stops at idle; pressed again it goes into reverse. The afterburner, slide catch, water and view are where Twin sticks has them |

**What L2 and R2 do on a set throttle** is a choice in the settings (`triggerSide` in gamepad.js), here with the throttle at full on the stock frame after 2 s:

| Pull | Half in | All the way in |
|---|---|---|
| Pull thrust back: idle at 70% of the pull, then reverse | 41 deg/s, 91% of the speed | 83 deg/s, 60% |
| Air brake | 28 deg/s, 102% | 55 deg/s, 87% |
| Air brake, then thrust (default): the brake is open by half way, then the thrust comes back too | 55 deg/s, 87% | 116 deg/s, 30% |

| Job | Twin sticks, steadied or raw, and Set throttle | Twin triggers | All by hand |
|---|---|---|---|
| Afterburner | R1 (hold), both | Cross (hold), both | Press a stick in for that engine's. It stays lit until you press again, ease that stick back, or an engine flames out |
| Cooling vents | Automatic | Automatic | Hold L1 for the left engine's, R1 for the right's. Square switches between by hand and automatic |
| Air brakes | L2 the left engine's, R2 the right's, as far as you pull | Square, both | As Twin sticks |
| Slide catch (hold) | L1 | Circle | Circle |
| Water injection | R3 (hold: press the right stick in) | Triangle (hold) | Cross switches it on or off; it flows while both afterburners are lit |
| Camera view | Triangle | L3 | Triangle |

**Power turns:** on the stick layouts one trigger opens one engine's air brake, and the frame swings round that side with both engines and the afterburner still at full. In a test on the afterburner, a 90 degree turn on the right brake alone took about 1.6 s and the frame was back to 118 of its 124 two seconds later. Easing the stick back turned as fast but left an engine to spool up again, so it came out slower. Stick and brake together turn tighter than either, at a price in speed. Both triggers just slow you down. A frame with no air brakes gets none of it.

**One afterburner** (all by hand): lit alone it turns the frame away from its side, about 45 degrees in 1.5 s, while holding full dry speed. Only half of its uneven push turns the frame (tuning "One afterburner: turn"): all of it would swing the frame as hard as full steering, which is what made the first version's separate afterburners so hard to drive (section 5.3). Steadied, it doesn't add to the stick either: the sharper of the two is the turn you get. The opposite engine's air brake does add to it.

**Vents by hand** (all by hand): shut, an engine only gets hotter (a hot engine pushes harder): from cold, flat out, it flames out after about 23 s, and from half heat on the afterburner after under 4 s, against about 6 s with the vents held open. There is no thermostat behind you, so listen for the overheat alarm. With this layout picked, the choice of automatic vents is on the Settings page too, and is saved.

In every layout: d-pad up / down is the heat target (for automatic vents), left / right the fuel map, Create recovers, and Options or the touchpad pauses, which is where the layout can be changed (in a LAN race, which can't pause, the touchpad goes to the next layout). When paused, Resume is lit: the d-pad goes down to the settings, left and right change one, Cross presses what is lit and Circle carries on. Square still leaves the race at once and Triangle restarts it. On the setup page before a race, Options starts it. In the menus the d-pad or the left stick moves (hold it to keep going), the right stick scrolls, Cross picks and Circle goes back, from the results too. Where a page has more to read than to press, the d-pad scrolls it, and if you scroll away from the lit button, the next press lights one you can see. Left and Right change a slider, a list or a colour, and the hangar you walk about in (section 5.8.1); in the LAN lobby Cross is ready, but picking a frame or track there still needs the mouse or keyboard. If the controller drops out, a solo race pauses.

**How hard a stick turns:** ease one back from full and the turn grows evenly with it, so no part of the travel bites. One stick forward and the other in the middle is a good fast bend, about as hard as an engine's air brake wide open. Pulling it past the middle turns harder, for a hairpin. In degrees a second on the stock frame:

| Stick eased back by | 20% | 50% | To the middle | Right back |
|---|---|---|---|---|
| Steadied | 3 | 26 | 63 | 83 |
| Raw | 10 | 35 | 68 | 224 |
| Raw before 0.104.2 | 32 | 100 | 151 | 225 |

Raw used to put the sticks straight onto the levers, and an engine's push falls away steeply as its lever comes back. Now the easing engine is kept higher in its revs, where it also answers quicker. Making the engines slower to answer was tried on a simulated pilot (0.2 s to react, thumbs that wobble) and made it harder to hold a line, not easier.

The steering amounts (4.1) apply to the steadied layouts, so sprints start at 30%. Tuning panel, "Controller": **Stick dead zone** (0.1), **Straight-on band** (0.08: how far apart two thumbs can be and still go straight) and **Steering curve** (1.15: above 1, small differences turn more gently) for the steadied layouts, and how hard one stick in the middle turns: **Steadied** (0.75 of full steering) and **Raw** (0.45 of one engine's push). Lower is calmer. They are this player's own in a LAN race.

Use Chrome, Edge or the desktop app. Firefox only gives controllers to secure pages, so there it works on the host's own machine (localhost) but not for a player joining by address.

**On the grid:** the engines run while the red lights come on but the frame is held. Spool up before they go out.

### 4.3 Other keys

| Key | Action |
|---|---|
| Backspace | Recover to the track (3 s cooldown) |
| G (hold) | Slide catch, in every scheme (section 4.4) |
| F (hold) | Water injection, in every scheme, on a frame with a kit fitted (section 5.4.2) |
| U | HUD size: cycles Small, Big (default), Bigger, Huge. Saved in this browser; capped to what fits the window |
| M | Pause with the controls to pick from: mouse point to steer (default), mouse steering wheel, steadied keys, linked levers, manual levers, controller. In a LAN race, which can't pause, it goes to the next one |
| 1 / 2 / 3 | Fuel map: Lean / Normal / Rich, in every scheme (section 5.5.1) |
| Q / E | Cooler: target heat down / up, in every scheme (section 5.4.1). On the pause screen Q still goes to the main menu |
| C | Switch camera: chase (default) or north-up |
| V | Camera view: chase High, Mid or Low, or Cockpit. Lower chase views sit closer behind the frame and see further up the track. Cockpit is the view from the seat, between the engines, with your hands on the thrust levers and a dashboard in place of the frame's readings: a screen for each engine shows its health, heat and fuel, and the window cracks as the cockpit gets damaged, and breaks out near the end. The map, lap and times stay on the screen. If the frame crashes you see it from outside |
| I | On the results: watch the replay (section 5.1.4) |
| T | Show or hide the tuning panel |
| H | Help |
| P / Esc | Pause (solo only): resume, start again, leave, and the settings, a line each: controls, layout and camera, with the rest behind **More settings**. It is the same panel (`settingsPanel.js`) as the Settings page and the setup page that comes up before every race but the tutorial's. A restart goes straight to the grid. Q on the pause screen goes back to the main menu. On the results, Esc goes back to where the race was picked, past the podium |
| N | Mute all sound (engines and music), also on the main menu |
| B | Music volume: off, 20% ... 100% (default 60%). Saved in this browser. Also on the main menu's Music button and the workshop's |
| L | Alarm volume: off, quiet, normal (default), loud. Saved in this browser (section 5.10) |
| R | Restart race (solo only) |
| Enter | Menu: press the highlighted button. Lobby: ready / not ready. Solo results: the podium if you are on it (section 5.1.5), then race again |
| Esc | Menu: back a page |

### 4.4 Slide catch
A button for catching a fishtail: hold **G**, in any scheme.

- **Tap:** with mouse steering, the wheel is back in the centre at once, which costs next to nothing.
- **Hold:** the levers come level and the air brakes open. Fanned just so, they stop the spin and pull the nose round to the way the frame is travelling. The engines keep their thrust; the price is the air brakes' drag for as long as you hold it (at top speed about 24 km/h in half a second, 42 km/h in a second). Steering does nothing while it is held.
- It pulls harder the faster you go (full bite from 350 km/h) and with bigger air brakes. Frames with no air brakes (Copperhead, Grey Ghost) only get the centring.
- With manual levers the lower lever comes up to the higher one and stays there.
- The engines still take their moment to even out, so letting go early lets a little of the swing back.

**Kicking free.** Caught in another frame (their cockpit between your engines, yours between theirs, an engine in beside a cockpit), one tap of slide catch kicks the two of you apart, whichever way gets you clear soonest: mostly the one behind drops back out and the one in front is thrown ahead. The display says **Caught: tap G to kick free** (or your controller's button) while it would help. It costs a burst of heat in both engines (12%), so on engines near the top it can flame them out, and takes 3 seconds to be ready again. It works on every frame, air brakes or not. Rivals do it too, after 0.9 s caught on Easy, 0.6 on Normal and 0.4 on Hard, unless their engines are too hot. The code is `src/shared/tangle.js`.

AI pilots don't use the rest of it. The code is `slideCatchTurn` in `src/shared/aero.js` and `level` in `src/shared/levers.js`.

### 4.5 The flying lesson and the hangar tour
**Flying lesson** on the main menu teaches the game to someone new. It is the first button until they have flown it, skipped it or raced a career race, then one of the small ones. It asks how you want to fly (which sets the control scheme), then goes through eight steps (seven without the mouse) alone on the Flying School track:

- The frame is held on the grid until the mouse is captured and both levers are at full, so there is no hurry to read.
- Each step ends when the pilot has done it: followed the road past a bend each way, slowed down, lit the afterburner for two seconds, run the engines to the red line and let them cool. Fuel and crashing are only told.
- A crash that would destroy the frame only wrecks it, and it comes back mended. The tank never gets low. A frame that is stuck or facing backwards is told how to recover.

Then two laps against five slow rivals (AI level `school`: below Easy, no afterburner), which earn nothing, and on to the hangar. The **hangar tour** starts there, and also the first time anyone with no career races opens the hangar. Esc ends it. Which of the two a player has had is saved in the browser (`pod-proto.lessons`).

## 5. Gameplay rules in this build

### 5.1 Race
- 3 laps on a grid of 6, three rows of two. Solo: you plus 5 AI frames. LAN: up to 4 players plus AI to fill. Players start at the back.
- **Your frame:** Career races are always in your **garage frame** (the only one that earns credits, section 5.8.1). For Practice, pick it on the race setup page (Left / Right, or the list): any of the 12 presets, any of the 18 road machines as it is sold or in race trim (every step done, and the parts of its best trophy racer), one of 25 frames to try (five kitbashes, the eight prototypes and the twelve formula frames, all built to a rating of about 570, or as near as their shape lets them, and all with air brakes), or the free build you saved in the Frame Workshop with "Race this frame" (see section 10.3), which is Redline Special if you haven't saved one. The pick is remembered and carries over to the LAN lobby, where you can also pick your garage frame. "Race this frame" in the workshop picks the free build you saved for the lobby and practice. Each AI pilot races one of the original six presets.
- **A frame's parts change how it handles** (see section 5.8): its hull, engines, intake, nozzle, fins and fuel tank among them. Walls and rocks meet every frame with the same collision shape; other frames meet it where it is drawn. Livery, compressor bulge and cockpit shape are looks only.
- **Laps** count when you cross the chequered line under the gantry going forwards. Driving backwards over the line doesn't count.

### 5.1.0 Tracks
Pick the track on the menu's race setup page (Practice, Single race) (in a career the season's calendar sets it); the pick is remembered for solo races. In the LAN lobby any seated player can change the track for the next race, which un-readies everyone so nobody starts on a track they didn't see. Handling is the same on every track.

| Track | What it's like |
|---|---|
| **Desert Grounds** | The original: sandstone canyon, half width 24 (18 before 0.25.0), rock pillars, two jumps on the main track and the Gully shortcut with its own jump. Dry lap about 40 s. |
| **Foundry Grounds** | An old mining gorge. The narrowest walled circuit (half width 20 to 25, wider at the start and jumps and closest in the S-bends; 18 before 0.82.0) with tight bends, two jumps, overhead rail bridges and the **Mine Tunnel** shortcut (timber-framed, half width 12, about 2 to 3 s quicker clean). It is dark, so it is marked: a lamplit line along the wall feet, lit arrow boards round the tight bends, and yellow paint and red lamps on the rock pillars (painted rubble too). Two **slag heat** stretches, marked by glowing gutters at the wall foot, orange on the minimap and a "Slag heat" tag on the HUD: engines heat up 1.4x faster there, so afterburner there flames out sooner. Dry lap about 40 s. |
| **Salt Flats Grounds** | A wide (half width 26) white lake bed edged by low salt banks with red and white posts. Long straights and fast sweepers, so it is the fastest track (over 800 km/h on afterburner) and the longest lap: a dry race needs about 65% of the tank, leaving about 23 s of afterburner, the least of the three. One jump over a pressure ridge, and the **Crust Cut** shortcut straight across the crust outside the east kink (half width 12, its own jump, about 3 s quicker clean). Cracked crust patches throw up big sprays of salt (visual only). Dry lap about 64 s. |
| **Crossroads Stadium** | A purpose-built arena: concrete barriers with red and white kerbs, grandstands and floodlights. A figure of eight, half width 24 (18 before 0.25.0): two fast 252 degree bowls joined by straights that cross in the middle at 72 degrees, at a yellow box junction. There are no lights and no right of way, so on every lap you cross the path of whoever is on the other half of the eight. The junction is open road: you can run wide into it, but the other branch is walled off just past it. No jumps or shortcuts. Dry lap about 35 s. |
| **Leapfrog Stadium** | The same arena, laid out as a trefoil knot: three straights through a triangle of crossroads, joined by 240 degree bowls. Each straight has a **big ramp** 40 units before its first crossroads that throws you clean over it from about 350 km/h on full throttle (about 15 units high and 140 long at 600 km/h, 23 high at 770), then runs flat across its second crossroads underneath the next straight's jumpers. Come off the ramp slow and you land in the junction, in the cross traffic. Frames in the air pass over frames on the ground. Dry lap about 56 s. |
| **Wreckers Grounds** | The first **open course**: a wide walled basin (up to 90 either side of the line) with a marked course 44 units wide through it: raceway kerbs along the pit straight, plain desert road everywhere else. Past the red and white kerbs is rough ground: slower, less grip, and above about 245 km/h it shakes the frame apart (clatter wear on engines and cockpit). Nine checkpoint gates (beacon towers): miss one and you lose about half your power for 3 s. Fast sweepers, two **fault lines** (cracks right across the basin, 20 units wide) with five ramps the organisers have laid over each and gaps between, so you have to pick a ramp and line up on it (miss and you drop in: no damage, but the crew has to lift you out), a slalom between spires on the west plains, **the Narrows** (a short walled S, half width 14), the **Boneyard** hairpin among old frame wrecks, and the **Rattler Ravine** shortcut across the inside of the west loop (half width 14, its own single ramp over the fault, about 3 s quicker clean). 4 laps, with a **pit lane** beside the start straight: drive in, keep to the 280 km/h limiter, stop in the box and the crew refuels, repairs and cools the frame on their own. Dry lap about 64 s. |
| **Mirror Lake Oval** | A big oval round a still lake on the salt, the widest circuit (half width 34), edged by low salt banks. Three gentle bends and two long straights, none of them slow: the whole lap is flat out, so a slipstream, cool engines and fuel saved for the afterburner are the only ways past. 5 laps, everyone with 30% extra fuel. It has a pit lane, though the race needs no stop: rivals only come in badly damaged. The free test track of a career. Dry lap about 46 s. |
| **Mesa Loop** | The long haul: a wide canyon (half width 30) winding between mesas, about twice as long as any other circuit. Two hairpins into a spur, esses, long straights with a jump on two of them, and two buttes standing in the middle of the road (pick a side). **Smuggler's Cut** (half width 14, its own jump) runs straight on across the mouth of the first spur and saves about 5 s and the fuel that goes with it. 3 laps with no pits and 50% extra fuel: a dry race needs about 84% of it, so there are only about 10 s of afterburner to spend, or a little more on the lean map. Dry lap about 104 s. |
| **Smelter Ring** | The heat race: round the old smelters in a wide canyon (half width 28), so the bends are easy and the engines are the test. Four slag heat stretches at 1.5x, and six **furnace vents** (section 5.1.1.1) across half the road each: go round a blast, or take the short way with cool engines. 4 laps, dry lap about 44 s. |
| **Rockfall Pass** | The hazard race: a desert pass (half width 27) with four **rock gardens** lying across the racing line, six spots under loose cliffs where **rocks fall** (section 5.1.1.1), and three jumps with rubble behind each. There is a clean way past everything, and it costs a little time. 3 laps, dry lap about 61 s. |
| **Badlands Marathon** | The long haul in the open: an open course (like Wreckers Grounds) with no pits, more than twice as long as the Basin and about 160 units wide wall to wall. A dry river bed to jump twice a lap, off any of five ramps, four rock gardens, a spire in the road here and there, 14 gates, and **the Notch**, a gap in the cliffs where rocks come down. 4 laps of about 2 minutes on 2.5 times the usual fuel, all of it on board at the start: a dry race needs about 80% of it, and full afterburner runs dry in the second lap. |
| **Standby Field** | An old airfield, on standby for a sea that never came back, and the friendliest place to race: a very wide road (half width 34) round the old runways, edged by low concrete with oil drums on it. Two long straights, three slow bends and a quick kink, with room for two lines through each, so places change hands far more often than anywhere else. No jumps, rocks or shortcuts. Parked airliners, hangars and a control tower tell you where you are. 4 laps, dry lap about 34 s. |
| **Low Tide** | The bed of a harbour, ninety years after the sea left. Quick bends in a rhythm, with heavy braking for the harbour mouth, the dry dock and the last bend, then a long run flat out along the old sea wall. A very wide road (half width 40) edged by a low stone quay, with no jumps, rocks or shortcuts, between stranded ferries, fishing boats and cranes. 4 laps, dry lap about 56 s; a dry race needs about three quarters of the tank. |
| **Proving Ground** | Garrison's tank testing yard, and the place for elbows: five slow bends, one of them a hairpin called Tank Turn, with short straights between. Bare concrete (half width 32) edged with tank traps, so there is room for two lines through every bend, and nobody is going fast enough there for a knock to cost more than a dent. No jumps, rocks or shortcuts. 5 laps, dry lap about 34 s. |
| **The Long Way Home** | The road from the chapel to the hotel on a warm evening, between stone walls, hedges and cypresses. Quick, flowing bends and nothing to brake hard for, so a heavy machine is hardly slower than a light one. Half width 38, no jumps, rocks or shortcuts. 3 laps, dry lap about 54 s. |
| **Plinth Park** | The park the stewards laid out themselves, for the quickest machines: one of every size of bend, from a slow, tight one to a sweeper that is nearly flat out. It has grass to run wide on, between the white lines and the wall, but it is slower out there and the stones wear the engines. Grandstands and floodlights all the way round, and the first Redline Special on a plinth at the last bend. No jumps, rocks or shortcuts. 4 laps, dry lap about 53 s. |
| **The Brothers** | Vellani's test track, built by two brothers who weren't speaking. One half is long, fast sweepers where you never lift; the other is a run of tight bends, left and right, where you never settle. Half width 32, red and white kerbs, the works at the start and the brothers' statues facing away from each other. No jumps, rocks or shortcuts. 3 laps, dry lap about 62 s. |
| **Tully's Yard** | The farm where it all started: a wide dirt road (half width 40) between straw bales. Two jumps down the long field, each with a row of stones behind it, and a shortcut, **Through the Barn** (half width 16, covered), which saves about a second if you fit. Barns, silos, tractors and a windpump stand about. 3 laps, dry lap about 53 s. |
| **The Meridian Road** | The long one: about 16 km of the old state highway a lap (half width 38), much of it flat out, between steel rails, telegraph poles, filling stations and parked trucks. It has a **pit lane** along the start (as at Wreckers Grounds), and nobody gets round on one tank without saving fuel the whole way: AI pilots stop once or twice. No jumps, rocks or shortcuts. 4 laps on 1.75 times the usual fuel, dry lap about 100 s, so a race takes over six minutes. |

**Reversed tracks.** Nine tracks can also be raced the other way round, under names of their own. Everything stands where it stood, but a jump's ramp is on the far side of its rubble or crack, and you meet everything from the other side.

| Track | The reverse of | What changed on the ground |
|---|---|---|
| **Gully Grounds** | Desert Grounds | One jump moved up its straight and one pillar gone, so that nobody lands in a bend or on a rock |
| **Tailings Grounds** | Foundry Grounds | Both jumps moved up their straights, one pillar gone |
| **Crustbreak Grounds** | Salt Flats Grounds | Nothing |
| **Rattler Grounds** | Wreckers Grounds | The ravine has a new, gentler mouth, and the weave between the spires that crossed it is a plain run. Four spires and an old wreck are cleared or moved back |
| **Smuggler's Grounds** | Mesa Loop | Nothing |
| **Backdraft Grounds** | Smelter Ring | Nothing |
| **Landslide Grounds** | Rockfall Pass | Nothing |
| **Dry River Grounds** | Badlands Marathon | Nothing |
| **Switchback Dash** | Canyon Dash | Wide at the new start, and a longer run past the last bend to the finish |

The others would be the same race again: Crossroads and Leapfrog are symmetrical, Mirror Lake is flat out either way, Salt Dash is a straight line, and Salt Flat Bolt and Slag Run have the same gentle bends from either end. The new ones from Standby Field on haven't been turned round yet.

To turn round another one, add a `reversed(...)` entry to `src/shared/tracks.js` with a name, a blurb and a lap time; `src/shared/reverse.js` does the rest. A third argument changes whatever doesn't work backwards. `node tests/sim.test.js reversed` checks that it is still the same place.

### 5.1.1 Jumps and shortcuts
- **Jumps:** three ramps (yellow and black lip, yellow bars on the minimap), two on the main track and one in the Gully. Cross one going forwards and you're thrown into the air: the faster you hit it, the higher and further you fly (about 6 units up and 80 along at 80 units per second, about 560 km/h).
- **In the air** you have almost no sideways grip, so you carry on the way you left the ramp. The engines still push and still turn the frame, but turning only swings the nose: land with the nose off your line of travel and you dig in sideways, which wears the cockpit like a scrape (more the more crooked you are; it can finish off a worn frame but never destroys a perfect one). Line up before the lip and keep the levers even in the air.
- **Rubble:** a field of low rocks lies just past each ramp. A frame in the air flies over it and over other frames. Hit the ramp slower than about 56 units per second (about 390 km/h) and you come down in the rubble. Each field leaves a narrow way round on one side for anyone who has to take it slowly. Rock pillars are taller than any jump.
- **The Gully** is a shortcut. It forks off on the east side of the map, where the main track swings into the chicane, and rejoins it after the chicane. It is about 65 units shorter than the main track's chicane and avoids its slow corners, but it is only half as wide, and its ramp rubble covers almost the whole width (a slow way round on the right only). Clean through it gains about 1 s; a fumble costs more than that.
- Laps count the same way through a shortcut. Recover (Backspace) in the Gully puts you back on the Gully's centreline (past the rubble if you were in it).
- AI pilots carry speed for the ramps and level the nose in the air. Normal and Hard pilots take a shortcut when it is quicker on their racing line (all of them are, since the Gully and Mine Tunnel were straightened in 0.25.0). Easy pilots take them on some laps, each with its own appetite.

### 5.1.1.1 Rock gardens, falling rocks and furnace vents
All three follow the race clock, so they are the same for everyone in a LAN race and the same every race: you can learn the rhythm (`src/shared/hazards.js`).

- **Rock garden:** loose rock across part of the road, brown on the minimap. It drags at the frame and gives less grip, like the rough on an open course, and above about 245 km/h it wears the frame 2.5 times as fast as the rough does (about 4% in under a second at 520 km/h). The road beside it is always clean.
- **Falling rock:** a stained patch with chips of stone round it, red dots on the minimap. A shadow shrinks and darkens for 1.8 s, then the rock lands, lies there a few seconds and crumbles. A direct hit costs a healthy frame about 11% on the part it lands on. Neither the falling rock nor driving into a fallen one destroys a healthy frame in one hit, but a worn frame can be destroyed. There is always room to get past.
- **Furnace vent:** grating across half the road, red on the minimap. The slots glow for 0.8 s, then it blasts for a few seconds: engines over it heat up fast ("Vent blast" on the HUD). A frame in the air is clear of it, and a quiet vent does nothing.
- **AI pilots** plan their line round the gardens and rock spots, and Normal and Hard pilots steer round a vent that will be blasting when they arrive. Easy ones drive straight over it.
- The numbers are in the tuning panel under "Hazards".

### 5.1.2 Tournaments (cups)
- A cup is a list of tracks and a prize in `src/shared/cups.js`; adding one there makes it a championship (section 5.8.3), and `quick: true` also puts it in Practice and the LAN lobby. Two are:
  - **Canyon Cup**, for an all-round frame: Desert Grounds, Foundry Grounds, Salt Flats Grounds. Career prize 600, 300, 150 cr.
  - **Salt Week**, for a sprint frame: Salt Dash, Canyon Dash, Slag Run, Salt Flat Bolt. Career prize 900, 450, 225 cr.
- The races run in that order. Solo: pick the cup under Practice on the main menu; in a career it is a championship on the season board. LAN: pick it in the lobby (section 3.4).
- Points for 1st to 6th: 10, 8, 6, 5, 4, 3. A frame that is out of the race (wrecked, out of fuel) scores nothing.
- Once you have finished or are out, the rest of the field is raced to the line off screen (up to 90 s more) before scoring, so the AI's places are real finishes, not guesses. Anyone still going after that is placed by how far they got.
- Ties on points go to more wins, then more seconds, and so on, then to the better result in the latest race.
- Solo: after the results (and the podium, section 5.1.5), Enter shows the standings, Enter again starts the next race. No restarts in a tournament; quit from the pause screen with Q.
- In a career championship the final top three also win its prize (half if any race was in the loaner). Damage carries over between the races, and you repair it in the road garage (section 5.8.3). If your frame is destroyed, the rest of the cup is in your spare frame or the loaner, unless you fix everything on your frame first.

### 5.1.2.1 Sprint
Our drag race. In a career some of the season's events are sprints. Otherwise it is under Practice on the main menu; in the LAN lobby pick a track starting "Sprint:".
Five courses, each one run, point to point, six abreast on the grid, with a barrier at each end:

| Sprint | Length | Tank | Normal AI | What it's like |
|---|---|---|---|---|
| **Salt Dash** | 3.5 km | 40% | 17 s | Dead straight, a painted lane each. All launch and red line: the engines give out before the fuel does. |
| **Canyon Dash** | 6.7 km | 50% | 42 s | Down a bending canyon (half width 22), no lanes: everyone funnels onto the same line, and flat out is too fast for the bends. |
| **Slag Run** | 7.8 km | 50% | 41 s | Fast sweepers with a lane each. About half the course is slag heat (engines heat 1.4x faster), with cool gaps between to spend the afterburner in. |
| **Commuter Dash** | 5.4 km | 40% | 29 s | From the suburbs to the offices through the morning, half width 30 and no lanes: five quick bends, six abreast, and everybody wants the same bit of road. |
| **Salt Flat Bolt** | 9 km | 60% | 46 s | The original: a lane each down the lake bed, a few gentle kinks. |

- Everyone starts **part full** (fuel is weight, and on the longer ones it won't run the afterburner the whole way), so the race is about the engines: heat bonus without the red line, fuel map, and where to spend the afterburner.
- The **finish line is a speed trap.** Your speed across it shows in the middle of the screen; the HUD shows distance to go, your top speed and your trap speed, and the results list everyone's trap and top speed. You win on time.
- Past the finish both reversers deploy and the frame stops in the run-off.
- AI pilots keep to their own lane, where there are lanes, and pull out only to pass. On the Canyon Dash they spread from the grid onto their racing line.
- All but the Commuter Dash make up the Salt Week cup (section 5.1.2).

### 5.1.3 AI pilots and difficulty
Pick how well the AI drives on the race setup page (Practice), under **AI pilots**: Easy, Normal (the default) or Hard. The pick is remembered. In a career your league sets it (section 5.8.3). In a LAN race it is picked in the lobby (section 3.4). Your own frame, when the AI drives it (after you finish, while your window isn't focused, `?autodrive`), always drives at Normal.

All AI pilots:
- follow a **racing line** worked out for each track: out wide into a bend, across to the inside, out wide again, threading past the rocks. It is the line that bends least, not the shortest, because turning costs speed: a frame slides through a bend and the grip takes the slide off its speed. Off a ramp it runs straight, and a shortcut's line starts well before its mouth;
- plan their speed along it: how fast each bend can be taken and where to start braking for it;
- steer by asking the **steering assist for a turn rate**, exactly as mouse steering does, and open the **air brakes on the inside engine** to turn harder for less speed, as a controller's triggers do. They get no handling help a player can't have. The better they are, the more they use the brakes and the sooner they turn in;
- pace the afterburner to finish with a small reserve, working out the fuel they need from their own pace so far, and light it only where there is room to use it;
- run the engines hot for the heat bonus but keep them under the red line, and light the afterburner to suit the heat their cooler runs at;
- **keep clear of other frames**, AI and players alike: a gap from a frame beside them, braking for one in front, and the one further back giving way when there isn't room for two (a dead heat with a player goes to the player);
- pull out to pass a slower frame in front (Normal and Hard; Easy only goes round a much slower one). In shortcuts, over ramps and among rocks they wait behind.

Contact is something they mean to do. On Normal and Hard the rough pilots (`rough` in config.js: Juno Vex most, then Mira Kade and Hale Brannock) now and then give a rival they are level with one shove, then leave everyone alone for at least 25 s. Never when the rival has a wall or rocks close by, or their own frame is badly damaged.

| | Easy | Normal | Hard |
|---|---|---|---|
| Line | wanders, mostly its own lane | close to the racing line | on the racing line |
| Bends | slow, brakes early | quick, a little late to turn in | fast, turning in early |
| Air brakes to turn | never | a little | most of the way |
| Throttle on straights | 85% | 94% | flat out |
| Afterburner | only below 60% heat, keeps 12% fuel | below 60% heat, keeps 8% | below 62% heat, keeps 6% |
| Shortcuts | by chance | when quicker (most laps) | when quicker |

Hard is set to a good player's lap times (on five circuits and a sprint in a Redline Special, version 0.118.0). There are two steps above it that you can't pick, **Expert** and **Ace**, which is as well as the game can be flown. The best pilots of a career's upper leagues are part of the way to Expert.

Each pilot also has a little personality (config.js): its own lane, and a pace that puts it up to half a level either side.

Measured alone in a Redline Special, best lap in seconds (version 0.122.0; the player's laps are from 0.118.0):

| Track | A good player | Easy | Normal | Hard | Hard before (0.118.0) | Ace |
|---|---|---|---|---|---|---|
| Desert Grounds | 30.2 | 44.1 | 37.4 | 29.9 | 34.5 | 28.3 |
| Foundry Grounds | 30.8 | 44.7 | 34.5 | 30.0 | 34.6 | 27.7 |
| Smelter Ring | 38.3 | 43.8 | 40.7 | 38.2 | 41.0 | 37.4 |
| Mirror Lake Oval | 43.0 | 46.8 | 46.0 | 43.3 | 43.3 | 42.1 |
| Crossroads Stadium | 31.8 | 34.9 | 33.1 | 31.3 | 30.5 | 30.8 |
| Salt Flats Grounds | | 49.7 | 46.7 | 43.9 | 44.6 | 42.6 |

The numbers that set each level are in `DIFFICULTIES` and `ACE` at the top of `src/shared/ai.js`; the racing line and speed plan are in `src/shared/aiLine.js`.

### 5.1.4 Replays

Every solo race is recorded, from the countdown to when you leave the results (or a minute after your own race is over). On the results, press I or the button.

| Key | Controller | Action |
|---|---|---|
| Space | Cross | Play or pause |
| Left / Right | D-pad | Skip 5 s. The slider goes to any moment |
| Up / Down | D-pad | Speed: 0.1, 0.25, 0.5, 1, 2 or 4 times |
| C | Triangle | Camera: trackside, ground, chase High, Mid or Low, cockpit, from above. The camera you race with isn't changed |
| [ and ] | L1 / R1 | Lens: wider or longer, 12 to 400 mm |
| L | R3 (press the stick) | Back to the camera's own lens |
| Tab | Square | Watch the next frame |
| H | Options | Clear the screen, for filming, or bring the bar back |
| Home | | Back to the start |
| Esc | Circle | Back to the results |

**Lens.** A wide lens (a small number) makes what is near loom over what is far. A long one films from far off and flattens the frame against the scenery. The chase views and the one from above move in or out as you change it, so the frame stays the same size in the picture. The trackside cameras stand still, so there a wide lens makes the frame small and a long one fills the picture with it. The cockpit has its own lens.

**Ground** is a small camera lying beside the road just where the frame is about to pass, moved on each time it has gone by. Close up through a wide lens the frames look their biggest. With a longer lens it lies further off.

The trackside cameras are placed by the game from the shape of the track, so a new track needs no work. A replay is a recording of what the frames did, not of what the pilots pressed, so it is always exact. Smoke, sparks and the way wreckage tumbles are made up afresh each time. A replay is gone once the next race starts, and the flying lesson and LAN races have none.

### 5.1.5 Podiums and celebrations

| When | What you see |
|---|---|
| A race you finish in the top three (practice, career or a cup) | The podium: three pilots, their machines, the winner's trophy |
| The last race of a championship or cup | The podium of its final standings, wherever you came. Fireworks if you won |
| The season ends, wherever you came | Your league's best three on the podium, and the names of the three who go up and the three who go down, you among them if you are. The Yard League has no way down and the Grand Circuit no way up |
| You go up a league, or win yours | After that, you alone on the stage, under the new league's name, with the most fireworks |
| You beat a legendary frame | You on the stage with it |

They come between the results and the standings. Enter or Esc (Cross or Circle), or a click, leaves each one, and Esc on the results goes past the podium of a single race. Test runs and LAN races have none. Who stands where is worked out in `src/shared/occasions.js` from results that are settled already, `src/client/celebration.js` is the screen, and `src/client/podiumScene.js` draws it, with the ground and sky of the track you are on.

### 5.1.6 Race day

What goes on around a race of your season. Enter (Cross) moves on, and Esc (Circle) goes straight to the next thing you have to do.

| Race | Getting there | The tents | Qualifying | Who starts where | Down the grid | Back at your tent |
|---|---|---|---|---|---|---|
| Trial, invitation, first race of a championship or road cup | Yes | Yes | Two laps (two runs of a sprint) | Your best laps | Yes | Yes |
| The rest of a championship | Yes | | | As the last race ended | Yes | Yes |
| Showdown | Yes | Yes, two | | Side by side | Yes | Yes |
| Open race | Yes | | | You at the back | | |

- **Qualifying** is flown alone, with a run-up to the line. A lap you crash in doesn't count: the crew mends the frame and puts it back before the line for the next one. Nothing that happens in it costs money or is kept. **Pause** has a button to end it early. Leave after a lap and your time stands when you come back.
- **Your rivals' times** are flown by the same AI, in their own machines, alone on the track (`src/shared/qualifying.js`), while you look around the pits.
- **The start:** five red lights come on one after another, stay on a second and go out. That is the start, in every kind of race. How long it takes is `COUNTDOWN` in `src/shared/race.js`, and the lights follow it.
- **The finish:** the trackside cameras of the replays film you for five seconds, or until you press a button. Then come your tent, the results and the podium.
- **Rivals fly harder** in a race with a grid to fight for (`flyHarder` in `src/shared/raceDay.js`), since starting further up makes it easier to win. How often a good player wins in each league is in section 5.8.3.

Practice, test runs, the flying lesson, races for a legendary frame and LAN races go straight to the grid. What each race has is `SHOWS` in `src/shared/raceDay.js`, the order of things is `src/client/raceDay.js`, `src/client/dayScenes.js` shows the scenes, and `src/client/paddock.js` finds level ground for the tents at any track, so a new one needs no work.

### 5.2 Engines: afterburning low-bypass jets
- **Spool:** revs chase the lever. They climb slowly from idle and faster near the top, and fall faster than they rise. Thrust climbs steeply with revs, so the last part of the spool matters most.
- **Idle thrust:** a running jet always pushes a little. With both levers at idle the frame keeps creeping forward. You can't fully stop except by crashing. Shutting the engines down is planned for later.
- **Thrust reversers (brakes):** pulling a lever below idle deploys that engine's reverser buckets after a short delay. The engine then pushes backwards at reduced power (40% by default). Reversing one engine while the other drives forward spins the frame tightly.
- **Turning** comes only from the engines, so it lags with the spool. Pulling the inside engine back takes effect as it spools down.

### 5.3 Afterburner
- Hold **Shift**. The afterburner is shared: it lights on both engines together, once your leading lever is at full with its engine at the top of its revs (95%+), both engines are running and neither reverser is deployed. It takes 0.3 s to light fully.
- It adds the same push to both engines, so it never turns the frame. Steering while boosting turns at the same rate as without it, and the inside engine keeps its afterburner when you steer.
- Pulling a lever into reverse, or a flameout on either engine, puts it out on both.
- The controller's "all by hand" layout is the exception: each engine's lights on its own, and one alone turns the frame (section 4.2.3).
- Fully lit, it adds 45% of full dry thrust to each engine (1.45x on a straight), makes 5x the heat, and fuel burn is about 6x full dry revs.
- **Shock diamonds**, the bright beads of a real reheat flame, stand in each jet while it is lit.

### 5.4 Heat
- **A running engine always makes heat:** a little at idle, more with revs, five times full dry with the afterburner lit. It never goes cold while it runs.
- **It sheds a share of the heat it holds,** so the hotter it is the faster it cools. From a cold start it warms up and settles at a nominal heat where the two match. How far the cooler's vents (5.4.1) stand open sets how low that is, and the revs, the fuel map (5.5.1), slag heat, hot wash and damage move it:

| Stock engine settles at | Vents open | Vents half open | Vents shut |
|---|---|---|---|
| Idle | 12% | 20% | Keeps climbing (about 1.8% a second) |
| Full dry revs, Lean map | 27% | 44% | Keeps climbing (about 4% a second) |
| Full dry revs, Normal map | 31% | 50% | Keeps climbing (4.5% a second) |
| Full dry revs, Rich map | 36% | 57% | Keeps climbing (about 5.2% a second) |
| Afterburner | Overheats in about 5.5 s from 31% | Overheats in about 3 s from 50% | Overheats in about 2 s from 60% |

- **With the vents shut heat only goes up,** at any revs, until the cooler opens them.
- At full heat the engine **flames out**. It loses thrust, spools down, cools as cold air blows through it (whatever its vents), and relights after 1.5 s, then has to spool back up. The frame pulls towards the dead engine.
- Heat is the **short-term** limit on afterburner use: how long you can hold it right now.

### 5.4.1 Coolers
- **A hot engine makes more power.** Both engines get the same extra push, set by their average heat: up to 15% more dry thrust at full heat (7.5% at half heat). It's the same on both sides, so it never turns the frame, and it doesn't make the afterburner itself stronger (the afterburner just heats the engines faster).
- **Every cooler is automatic.** It opens and shuts each engine's vents to hold that engine near the cooler's **working heat**, so you never work them by hand, and a cool engine is not chilled because the other is hot. Shut vents shed no heat at all and save 2% drag; open ones cool 60% faster than half open for 2% more drag. The vents take 0.6 s to move and the heat reading lags 1.2 s, so the engines overshoot when you light the afterburner. It aims 5% under the working heat.
- **The cooler you fit is the choice** (one part, slot Cooler). It decides how hot the engines run, and so how hard they push, how long you can hold the afterburner and how fast they recover:

| Cooler | Working heat | Reheat from there to the red line | What it is for |
|---|---|---|---|
| Thermostat (stock) | 60% | 2.4 s | The middle of everything |
| Sliding gills (Garrison) | 60% | 2.1 s | 1.2% less drag and light, but little cooling when it matters |
| Big louvres (Deepcut) | 55% | 3.7 s | Long reheats and safe on slag. Runs cool, so less push, and drags with the vents open |
| Fuel-spray cooler (Deepcut) | 60% | 4.1 s | Reheat mode paid for in fuel: 8% more reheat push, 6% more reheat fuel |
| Quick shutters (Vellani) | 75% | 1.0 s | The most push without the afterburner, and the shortest reheats |
| Bleed-air cooler (Vellani) | 75% | 2.2 s | Runs hot, with a reheat mode paid for in engine wear: 4% for every 10 s of reheat |
| Rattle vents (Backyard) | 50% to 70% | varies | Working heat, cooling and speed are all rolled |

- **The vents show it.** Each cooler has its own vents on the engines, between the nozzle and the front of the fins. They open and shut as the cooler works them, each engine its own. A cooler keeps its vents between about 40% and fully open in a race, so the model shows that stretch as the whole way from shut to open, with a quick sweep along each row; the strip over the heat bar has the true figure. As they open, the hot core glows through them: dull red, then orange, then nearly white. The metal in there cools more slowly than it heats, so it glows on for a while. Looks only (`src/client/vents.js`).

| Cooler | Vents |
|---|---|
| Thermostat | A pair of NACA ducts, each under two leaves that slide apart |
| Sliding gills | Four slits a side, each with a cover that slides back off it |
| Big louvres | A bank of six slats a side |
| Fuel-spray | Two doors a side, sucked inwards, under a spray bar. They steam on reheat |
| Quick shutters | Cowl flaps: a ring of eight petals |
| Bleed-air | Three small doors a side that snap right open, with the bleed pipe above them |
| Rattle vents | Three odd hatches a side that never shut the same way |

- **Reheat mode:** extra cooling for as long as the afterburner is lit. It works by itself, and "Reheat cooling on" shows under the fuel bar while it does.
- **Running cooler:** **Q** and **E** move the target heat down and up 5% a press during a race (tuning "Q / E heat target step"), from 30% up to the cooler's working heat, never past it. The next race starts from the workshop or workbench setting "Run cooler by" (0 to 30%). Cooler engines push less but leave more room for the afterburner or a slag stretch.
- **A low red line caps the cooler:** it never holds the engines closer than 5% under it, so a hot cooler does less for a Strada 9.
- **Heat gauge:** each heat bar has a green sweet-spot band from 60% heat up to the red line, where the bonus is big and the engines don't wear, and a green marker at the target heat. Over each heat bar a small strip fills green as that engine's vents open. Under the fuel bar in the centre cluster: each engine's vents (shut, part or open) and the current power bonus.
- **AI pilots** use the same coolers and time their afterburner to the heat each one runs at. Driven alone by a Hard AI on all 15 tracks in a Redline Special, against the Thermostat: Quick shutters 1.1% quicker, Bleed-air 0.4%, Sliding gills 0.4%, Fuel-spray 0.1%, Big louvres 0.5% slower. On the longest straight (Salt Dash) it turns round: the long-reheat coolers are 3 to 4% quicker and the shutters 0.5% slower.

### 5.4.2 Water injection
A small tank of water sprayed into the engines while the afterburner is lit, as jets once did on heavy take-offs. Hold **F** with the afterburner lit: the reheat pushes harder and heats the engines less, until the tank is empty. There is one tank a race and pit crews don't refill it. A kit has a slot of its own, so it goes with any engine and compressor, and most frames have none:

| Kit | Price | Water | Extra push (of full dry thrust) | Weight |
|---|---|---|---|---|
| Wet take-off kit (Garrison) | 500 cr | 7 s | 40% | 1%, plus 6% of water until it is spent |
| Water-methanol shot (Vellani) | 1,500 cr | 3 s | 70% | 0.5%, plus 2% of water until it is spent |

- **For sprints.** Driven alone by a Hard AI with a High-pressure stage, the kits are 0.7% (Wet take-off) and 1.4% (methanol) quicker on average over four sprints, and 1.3% and 2.2% on the Salt Dash. Over four circuits it is 0.2% and 0.5%, as the water is gone in the first lap.
- **Worn or wrecked:** a worn kit pushes less, and one that is lost in a crash just leaves the slot empty. The frame races without.
- **When to spend it is the skill.** Off the line it gains the most time; saved for the finish it adds the most trap speed.
- **Rating:** it counts at about what it gains on a sprint (`RATING_WATER` in `podBuild.js`: about 6 points and 11), even on a circuit, so it isn't a cheap way under an entry limit.
- **Black smoke:** a thick black trail while it flows, for everyone to see, that stops the moment it does. It is looks only: it doesn't stall whoever is behind.
- **HUD:** a blue bar under the fuel shows the seconds left, on frames that have it.
- **AI pilots** spend it as soon as they light the afterburner. In a career, the front runners of the Homeworld Championship and the Grand Circuit carry a Water-methanol shot when every race of the event is a sprint (5.8.3).
- Cooling, water weight and ramp are in the tuning panel under "Water injection" (`src/shared/water.js`).

### 5.5 Fuel
- Each engine has a tank of its own, and burns from it all the time: a little at idle, more with revs, and about 6x full dry on afterburner (both engines at full dry burn 0.46 a second, lit they burn 2.86).
- **Two tanks, one race's worth of fuel.** The engine working harder (the outside one in a turn, or one on its own afterburner) empties its tank faster. An automatic crossfeed evens them out, 4% of the difference a second, so there is nothing to manage: how far you get goes by the two together, and they always run dry at the same moment. The gap between them is drawn larger than life (12 times, up to 20% of a tank): in a race the engines burn so nearly the same that you would never see it. The race display has a bar for each, left over right (`src/shared/fuelTanks.js`).
- **Fuel is weight.** A full tank makes the frame 25% heavier by default, so it accelerates and turns more slowly. The frame gets lighter as fuel burns. Top speed isn't affected.
- Fuel is the **race-long** budget: how much afterburner you can afford across the whole race.
- **Running dry** shuts everything down. Both engines cough and die, one after the other, and the frame sinks with no thrust or steering. It crash lands once it is down to between 40% and 60% of the speed it had (never below 15 sim units per second, about 105 km/h), at random, slews one way or the other and skids to a stop. How it comes down differs every time, but how far it gets hardly does: from 100 units per second it rolls 170 to 195. You are still in the race while it moves: slide over the finish line and you finish in the place you crossed it. Stop short and you're out (shown as "Out: Out of fuel"). It is only destroyed if it hits a wall or rock above its wreck speed on the way.
- **Nearly dry:** on the last 3% of its tank (about 7 seconds at full dry) an engine cuts out and catches again with a bang, a spit of flame and a puff of smoke, more often the closer it gets to empty. The emptier side starts first. Rivals do it too. It is looks and sound only (`src/client/splutter.js`): the engines pull as normal until the last drop.
- A race without afterburner takes a bit over half a tank. What's left buys roughly 30 s of afterburner across the whole race, so you can't just hold Shift on every straight: heavy use runs you dry on the last lap.
- **Fuel to finish:** the white tick on the fuel bar is roughly what you need to finish without afterburner, and the label says how much you have spare above it. It moves down as you race. Drop below it and the bar turns red, the label says "short to finish" and you get a "Not enough fuel to finish" warning: ease off the afterburner and the throttle.
- The AI budgets its afterburner against its own estimate (the time it has left at its own pace, at full dry revs), keeping a reserve set by its difficulty.
- Running dry after you've crossed the line doesn't change your result; the frame just comes down and skids to a stop.

### 5.5.0 What you carry
The setup page before a race starts with your load, and remembers it for each track (`src/client/raceLoad.js`, rules in `src/shared/raceSetup.js`):

| Line | Choice |
|---|---|
| Fuel | 40% to 100% of what the race allows, in steps of 5%. A sprint allows part of a tank and a long race straps extra on, the same for everybody |
| Fuel map at the start | Lean, Normal or Rich (section 5.5.1) |
| Water | None to all of the kit's, on a frame with a water kit fitted (section 5.4.2) |

Underneath it says how many laps that covers and how many seconds of afterburner are left over. It is the fuel gauge's own estimate, so it goes with the map you pick. Raced by the Hard AI it came out within about 3 seconds. A load that won't get you home is said out loud, with a stop to plan where there are pits.

**A full load is right for most races**, as what you don't need is afterburner. Driven alone by the Hard AI on all 33 tracks, 90% was slower than full on nearly all of them in a stock frame. The exceptions are Desert, Foundry, Gully and Tailings Grounds, where there is little room to light the afterburner: there a stock frame is 0.2 to 0.6 s a race quicker on less, and one with a long-range tank 0.6 to 1 s. The crew's pick (marked on the page, and what you carry until you change it) goes by that: `usefulFuel` in `tracks.js`. Rivals take their crew's pick.

### 5.5.1 Fuel map
Picked live with **1 / 2 / 3** (Lean / Normal / Rich) in any control scheme; a race starts on the one picked on the setup page, Normal unless you change it. Shown next to the fuel bar (blue Lean, orange Rich) and in the bottom-right panel. It works on the dry engine only: the afterburner's push, heat and fuel are the same on every map. Like the heat bonus, the change is the same on both engines, so it never turns the frame.

| Map | Dry thrust | Heat made (idle and revs) | Idle and dry fuel burn |
|---|---|---|---|
| Lean | -4% | -12% | -15% |
| Normal | - | - | - |
| Rich | +4% | +15% | +20% |

Measured over 20 s at full dry with the vents jammed open: Lean 93.8, Normal 96.5, Rich 99.3 top speed (about 3% either way). The map sets how fast the engines heat up, and so where they settle (section 5.4): with the vents shut, from cold a stock engine reaches the red line in 22 s on Lean, 19 s on Normal and 17 s on Rich. The fuel-to-finish tick works on the map you're running. For fuel, Rich is cheaper than the afterburner for the speed it gives, but it is there all the time: use it when you have fuel to spare, and Lean to stretch a short tank to the line. Every number is in the tuning panel under "Fuel mapping" (src/shared/fuelMap.js).

The AI picks maps too: it goes Lean when it would otherwise run short (every difficulty), and the best of them (more than half way from Hard to Expert, in a career's top league) run Rich whenever even Rich leaves their fuel reserve at the finish and the engines aren't near the red line.

### 5.6 Crashes and recovery
- **A crash ends your race:** hitting a wall or rock with an impact speed (the part of your velocity going into the surface) above the wreck speed destroys the frame. It slams into the ground in a fireball and a ring of dust, the wreckage keeps burning, and you're out ("Out: Destroyed"). A perfect frame is destroyed at 55 sim units per second (about 385 km/h); wear lowers that (see 5.7).
- **Scrapes:** lighter impacts bounce you off with sparks, chips of wall and a little speed loss, and wear the part that hit.
- **Scraping the ground:** in a hard turn the lower engine can touch the ground, as can the nose of one after a jump. It rides along the surface with sparks, dirt and dust, and leaves a scar that stays for the race, in replays too. Looks only (`src/client/scrape.js`, `groundTouch.js`): it costs no speed and no wear.
- **Frame contact** (podShape.js): each engine and the cockpit has a shape of its own, a rounded bar where it is drawn, and the gaps between them are open. You can tuck your engines in behind another frame's, beside its cockpit, or run with one either side of it, and lean on it. Engines pass through the tethers to the cockpit, but not between another frame's two engines. Two frames squeezed into each other are eased apart after a quarter of a second, and if something is hooked behind something, let through each other after one. Touching never turns a frame or makes it spin faster: a frame swung round by a stall is stopped by the one it swings into.
- **Frames give** (podGive.js): the engines and the cockpit hang together on cables, so when another frame shoves one sideways, that part goes first and pulls the rest of the frame after it. The cockpit swings up to 2.2 units out of its place and an engine up to 0.9; only past that is the whole frame shoved. Only other frames do this, not walls, rocks or turning.
- **Tangled?** Tap slide catch to kick free (section 4.4).
- **Landing on a frame:** it bounces off and slides away to the side, and the one below is pushed down. If it comes to rest on top it hops off. A hard landing wears both. Clear it by about an engine's height and nothing happens. Each frame feels the speed change it takes. Contact never destroys a perfect frame, but it can finish off a worn one.
- **Frames on the ground** (engines off: out of fuel, crash landed or parked): sliding or lying there, they knock into each other and slew round, with no damage. One that is still flying hops over them (rideOver.js), about 1 unit up, and rides over if it is slow. It rolls level first, so the low engine doesn't plough through in a turn. The hop costs a moment of grip and never damages either. Frames that have been destroyed are only wreckage, and touch nobody.
- **Recover (Backspace):** puts you back on the centreline at your current position, stationary, with engine heat and revs kept. 3 s cooldown.

### 5.7 Damage
- Each frame has three parts that wear on their own, with a condition from 100% to 0%: the left engine, the cockpit and the right engine (the **Condition** panel, bottom left).
- **Impacts:** a wall, rock or frame hit faster than 20 sim units per second (about 140 km/h) wears the part that took it: the engine on that side, or the cockpit from behind. A hit just under the wreck speed takes about 15%.
- **Overstress:** running an engine past the red line on its heat bar wears it, and each overheat flameout costs another 8%.
- **Wear makes the next crash more likely:** the wreck speed falls with your most worn part, down to 60% of it (about 230 km/h) at 0%. The Condition panel shows the speed that would destroy you now.
- **Thrust:** worn engines lose dry thrust on both sides together, set by the worse engine (35% less at 0%), so a damaged frame still flies straight but is slower. The afterburner isn't reduced, so you lean on it more, which runs the engines hotter. A worn engine also cools more slowly.
- **Smoke:** below 75% a part trails light smoke, getting thicker and blacker with flickers of fire as it nears 0%.
- **Destroyed:** a crash, or any part worn to 0%, destroys the frame and it's out. No repairs during a race, except in a pit lane. In a career the damage stays on the frame afterwards (section 5.8.2).
- Damage is worked out on the host in LAN races, so everyone sees the same smoke and the same crashes. The Damage group in the tuning panel sets how much, and Damage amount 0 turns wear off (crashes still end the race).

### 5.8 Frame build: parts change handling
A frame is a **hull** with **one part in each of nine slots**: engines, compressor, intakes, nozzle and reheat, cooler, air brakes, fins, fuel tank and water injection. Every hull has the same nine slots, so any part fits any frame. Hull and parts fix both how the frame looks and what it does, so you pick a package of strengths and weaknesses instead of dialling in an all-rounder. Livery stays free and cosmetic. In free play everything is unlocked; your **garage frame** can only fit parts you own (section 5.8.1).

The hull is the cockpit and everything that ties it to its engines (engine spacing, tethers, coupling, distance). It sets how heavy, tough and slippery the frame is, and each does one thing no other does:

| Hull | Maker | What it is for | The catch | Thick air at | Price | Pace, stock parts | Pace, best parts |
|---|---|---|---|---|---|---|---|
| Redline | Stock | The baseline | | 742 km/h | 770 cr | 0 | 0 |
| Tractor seat | Backyard | Every one is different, some are gems | You get what you get | 707 km/h | 440 cr | 0.9% slower | 1.2% slower |
| Gun turret | Garrison | Shoves rivals, and isn't shoved | Heavy | 686 km/h | 1,200 cr | 2.1% slower | 2.6% slower |
| Tug wheelhouse | Shipyard | Rough ground slows and batters it 60% less | Blunt | 669 km/h | 1,000 cr | 2.7% slower | 3.4% slower |
| Digger cab | Deepcut | Takes far less damage, engines too | Heavy | 633 km/h | 1,000 cr | 4.5% slower | 5.7% slower |
| Helicopter cabin | Airfield | Steers in the air, lands straight | A bit fragile | 698 km/h | 1,500 cr | 1.4% slower | 1.5% slower |
| Grand tourer | Coachbuilder | A far stronger tow in a slipstream | A bit fragile | 747 km/h | 2,600 cr | 0.1% quicker | 0.1% quicker |
| Glass bubble | Lab | Turns on a coin | Shatters | 705 km/h | 2,600 cr | 0.6% slower | 1.1% slower |
| Teardrop | Vellani | Least drag | Fragile | 775 km/h | 5,200 cr | 0.8% quicker | 1.0% quicker |

Pace is the average over 8 tracks for a Hard AI alone, against a Redline on the same parts. Thick air at is how fast a hull goes before the air is as thick for it as for a Redline at 742 (section 5.9), given here on stock engines. It tells more the faster you go, so the gap grows with the engines. That is what makes a machine go out of date. On the sort of money each league pays, a Digger cab holds its own in the Yard League, then slips back, about 4% off the best rival in the Territory Series and 8% in the Grand Circuit, while a Teardrop is good for the Sector Tour and a formula frame for the Grand Circuit. Some hulls are never sold by themselves: Old Faithful (the frame you start with), the makers' eight prototypes (rivals fly them, and makers lend three), the twelve formula frames (section 5.8.6) and each legendary frame's own.

**Drag, weight and thick air are worked out, not typed in.** `src/shared/shapes.js` adds up what a frame is to the air, for the cockpit and both engines together: how much it shows the wind and how flat that is, what it drags along behind it, and its skin. What the cockpit is made of (iron, plate, steel, aluminium, glass, wood, carbon or linen) and how much of it there is make its weight. So two frames on one hull with different cockpits are not the same, a bulbous nose beats a flat one of the same size, and fat engines spoil a sleek cockpit. Paint, pipes and things bolted on for show don't count. A bulky frame is made quick with more power and more fuel, never by calling it sleek.

The shapes are measured from the 3D models by `node tools/shape-cards.mjs`, which writes `src/shared/shapeCards.js`, so the race never needs a model. Run it after changing how a cockpit, an intake, a tank or a legendary frame is drawn; `npm test` fails until you do. A new cockpit needs a line in `MADE_OF` in `shapes.js` too. After that, run `node tools/rival-pods.mjs`.

Parts come from eight makers (working names): **Garrison Works** (Old Dominion surplus: tough, forgiving red line, heavy), **Vellani Corsa** (racing house: fast and light, but hot and fragile), **Deepcut Mining Co.** (industrial: runs cool, shrugs off hits, slow to spool and slow on top) **Backyard** (scrap), **the Shipyard** (cheap, strong and heavy), **the Airfield** (retired aircraft: slippery and thrifty), **the Coachbuilder** (made by hand: smooth and quick to answer) and **the Lab** (the most of everything, and fragile). A Backyard part's stats are **rolled once when you fit it**, within a wide range, so one is a gem and the next a dud; there are no random faults in a race. The stock parts are the baseline, with a slightly better one in every slot to start on.

Three part stats are about heat, so a build can cook itself: **heat** (how fast the engines make it), **red line** (where wear starts: 85% on stock engines, 75% on the Strada 9 sprint engine, 90% on the Garrison Warden) and **wear** (how fast an engine wears past its red line). The heat gauge's red line and green band follow your frame's red line, the cooler never aims above it, and the AI's heat limits move with it.

Some parts change **how the frame drives**, not just how much it has of something:

| Effect | Parts | What it does |
|---|---|---|
| Push that depends on speed | Mistral R, Ram duct, Two-speed blower, Pit Pony, Donkey engine, Trumpet stacks | More push flat out and less out of slow corners, or the other way round. Even at about 70% of top speed |
| Staying in it when hurt | Veteran V2, Cartridge starter, Plasma stage | Loses far less push when damaged, or relights quickly after a flameout |
| Rough ground | Tug wheelhouse, Bleed-air stage | Rough ground and rock gardens slow and batter the frame less (never less than 30% of it) |
| Jumps | Helicopter cabin, Jump planes, Tailplane | Grip in the air, and softer crooked landings |
| Fighting other frames | Gun turret, Dirty flare, Twin tailpipes | Shoves harder in a bump, or leaves a hotter wash for whoever is behind |
| Following other frames | Grand tourer, Snorkel, Bilge blower, Bullet grille | A stronger tow, or far less heat and stalling in the wash |
| Corners | Glass bubble, Canted blades, Live fins, Heavy reversers, Snap-light reheat, Eyelid nozzle | Turns harder, loses less speed turning, brakes harder, or lights the reheat at once |
| One-shot push | Wet take-off kit, Water-methanol shot | Water injection: seconds of extra reheat push and cooling (section 5.4.2) |
| Drop tanks | Drop tanks | 30% more fuel and some extra drag, until half of it is burnt and they fall away. A pit stop puts them back |

**Fins** are a choice of track. Grip saves speed in the bends, and fins drag on the straights. Race times against the Swept pair for the Hard AI alone in a stock frame:

| Fins | Foundry Grounds | Desert Grounds | Mesa Loop | Salt Flats Grounds | Mirror Lake Oval | Salt Dash |
|---|---|---|---|---|---|---|
| None | 0.4% slower | 0.3% slower | 0.4% quicker | 0.7% quicker | 1.2% quicker | 1.4% quicker |
| Square quad | 0.5% quicker | 0.5% quicker | level | 0.4% slower | 0.7% slower | 0.9% slower |

Two **trims** sit on top, plus or minus 10%: **fin size** (grip against drag) and **rigging length** (steadier against nimbler).

Every frame is measured against the **Redline Special**, which handles exactly as the tuning panel says. The Frame Workshop shows each fitted part's gains and costs, and the totals as bars (section 10.3). The full list of parts and numbers is in `src/shared/parts.js`; the multipliers they feed (thrust, drag, weight, grip, turning, stability, toughness, cooling, reheat, tank, damage taken, slipstream, wash heat, stalls, air brakes, flaps, heat, red line, wear and the effects above) are in `podBuild.js`. Specs saved before the catalogue load with the nearest parts.

### 5.8.1 Credits, the hangar and the parts shops
Two ways to build:

- **Your hangar** (Career): only the parts you own. You start with **600 cr** and a heavy frame at 85% condition: an old steel hull, mining engines, Garrison air brakes and fins. It is slower than stock, but tough and steady. Race that frame to earn credits: every **Career** race is in it (or in the loaner, section 5.8.2), and in the LAN lobby pick "My garage frame". Practice races never pay.
- **Free build** (Practice, Free build workshop, section 10): every part, the presets, Randomise. Races as "Free build" and **earns nothing**. Presets earn nothing either.

In the hangar your frame sits on stands with its spare parts on the racks behind it, and you walk about: go up to a thing and use it. The prompt says what is in front of you. Everything there opens as a **list** over the whole screen, all of them laid out alike and worked with the same buttons (below), and closing it puts you back on your feet. The list of places, the crew and the workbench leave the room in view beside theirs. Between a championship's races it is a tent at the track instead (section 5.8.3).

| | Controller | Keys and mouse |
|---|---|---|
| Walk | Left stick | W A S D |
| Look round | Right stick | Hold a mouse button and move, or the arrow keys |
| Use what is in front of you | Cross | E or Enter, or click anything you can see |
| Repair everything you can pay for | Square | B, or the button along the bottom |
| Every place and part in a list | Triangle | Tab |
| Main menu | Options, or the door behind you | Esc, or the door |

The keys in brackets go straight to a place:

| Where | What it does |
|---|---|
| A part on the frame | That slot's page of your frame: what is fitted and its condition, repair it, the spares you own, and the way to every shop's parts for it. Its first page has every part and fixes the lot |
| A spare on the racks | The same page, on that spare, ready to fit |
| Standings (7) | Your league, the ranking of 60 and the titles. Beside them are the calendar and the road cups (section 5.8.3) |
| Calendar (R) | The year, a month at a time or all at once: every event on its days, how the ones behind you went, and for the ones to come everything from signing up to the race itself (section 5.8.3) |
| Junk yard door (1) | The junk yard's small ads, and selling your spares |
| Workbench (2) | Trims, how far the cooler is eased off and paint |
| Computer (3) | The makers and a showroom for each, every new machine, every part for a slot, used machines and your basket |
| Map on the wall (H) | Your home track, and test runs anywhere |
| Bots (4) | Your pit crew: who you have and who you could hire |
| Sponsors' cork board (5) | Flying for a maker, and small sponsors' stickers (section 5.8.5) |
| Roller door to the bays (6) | Your other frames, making a racer of a road machine, and the legendary ones to race for (section 5.8.6) |

**What a part would do** is spelled out before you fit or buy it: for your frame as it stands, what gets better and what gets worse ("+18 km/h top speed, -4% cooling"), and the bars under Your frame show the before and after. Fitting it says the same again.

**Frame rating:** one number for how quick a frame is, parts and wear together. New stock parts rate 500, the best build on a Digger cab about 540 and on a Teardrop about 600, the frame you start with 420 and the loaner 414. Eight points is about 1% of race time. Parts and repairs show it as a change. It is fitted to simulated race times (`podRating` in `podBuild.js`), counts thick air by how fast the frame is (5.9), and gets a frame's average over all the tracks right to about 1%, but a frame can still suit one track better than another. Under it is the rating with the parts **as new**, which is what entry limits go by (section 5.8.3).

**Test runs:** you alone against the clock, no prize, and no damage or wear goes back on your parts. The hangar keeps your best and latest lap on each track, so you can try a part and see what it did. They are free at **Mirror Lake Oval**, where every career starts, and at your **home track**. Anywhere else charges for each visit (section 5.8.3). On a track with a pit lane you pull out of your pit box, and the first lap counts from the line.

**Prize money** is paid when you finish or are out, in any race (practice, sprint, cup, LAN): 300, 220, 170, 130, 100, 80 cr for 1st to 6th, 60 further back, 40 if you are out. Easy AI pays 60% of that, Hard 140%. In a career's own races your league sets the rate instead (section 5.8.3).

**Every page in the hangar** is a **list**: what there is on the left, and only the lit one written out on the right, with a big picture, its frame rating before and after, the two best and two worst things it would do, and what stops you having it, or whatever else there is to say about it. The buttons along the bottom say what you can do with it. **All the numbers** (Triangle or G) writes out every change and opens your frame's bars beside it, until you press it again.

| In a list | Controller | Keys and mouse |
|---|---|---|
| Light a line | D-pad or left stick | Up / Down, or click it |
| Do the main thing with it (buy and fit, sell, go in) | Cross | Enter, or the button along the bottom |
| The other thing (add to basket, sell or strip) | Square | B |
| All the numbers, or fewer | Triangle | G |
| Next page along the top | L1 / R1 | Page Up / Page Down |
| Next kind under it | L2 / R2, or left and right | Left / Right |
| Back, or close | Circle | Esc |

It opens on the **makers**, each written up in its own colours. Going in takes you to that maker's **showroom**: its machines, then each kind of part it makes. Along the top are also **Machines** and **Parts**, which put every maker's side by side, cheapest first, **Used** (the used lot and the wreck), the **Junk yard**, and your **Basket** once there is something in it. If every bay is full, a machine's button clears one out instead. A part warns if it would take you over your league's rating limit. The showrooms are in `src/shared/showrooms.js`, and the list itself is `src/client/listPage.js`, which the rest of the hangar uses too.

- **Eight makers sell parts:** Stock Parts Depot, Garrison Works, Deepcut Mining Co., the Shipyard, the Airfield, the Coachbuilder, the Lab and Vellani Corsa, each with parts and a hull. Each sells its whole range new, always in stock, in any league, delivered at once.
- **A hull is traded in**, not bought for the rack: your parts, paint and name move to the new one, and half of what your old one is worth comes off the price. To keep both you need a second frame and a bay for it (section 5.8.6).
- **The junk yard** runs 12 small ads for **used** parts (35% to 90% condition) from any maker, at least one for every slot, and it is the only place for **Backyard** scrap. New ads come after every 3 career races. Sellers say what they like, but the condition is always the true one. It also buys your spares, for half what they would sell for.
- **The basket** takes parts from every shop. It shows the total and what your frame would be with all of it on, then you order it for the frame or for the rack. It is emptied when you close the game.
- **Prices** follow the slot and the maker. Engines are the big buy. Every slot has a part a little better than stock for 700 cr or less, and steps up from there (air brakes are a matter of feel, not pace). From cheap to dear it goes roughly stock, the Shipyard, the Airfield, the Coachbuilder, the Lab and Vellani, whose racing parts are the ones to save up for (a new Strada 9 is 5,600 cr). Backyard is cheap, but a lucky roll costs more: 40 cr for each point it would add to a stock frame's rating. The other makers' parts that a stock frame comes with are cheap too. A used part costs 41% to 74% of new.

A **used part is a little off its best**: each slot loses some of what it is for, in proportion to its wear (a 50% engine has 4% less push and makes 6% more heat; worn fins grip less, a worn tank leaks fuel, and so on; `WEAR` in `parts.js`). It also lowers the Condition the frame starts a race with, until you repair it. A **Backyard part's roll is fixed in the ad**: what the junk yard shows is what you get, for good.

### 5.8.2 Career: lasting damage, repairs and the loaner
- **Damage stays.** After a career race, what the engines lost comes off the engine parts (engines, compressor, intakes, nozzle, cooler, air brakes; the average of left and right) and what the cockpit lost comes off the rest. Every race also wears every fitted part by 2%. The next race starts from there. Restarting or quitting part way keeps the damage and pays nothing.
- **Repairs** are in the hangar: go to the part on the frame, or Fix everything along the bottom (Square or B). Taking a part from nothing to 100% costs 15% of its new price. If you can't afford it all, it goes as far as your credits do. A pit crew's repairs last for that race only: they can cancel its damage, but never bring the frame home better than it left.
- **Destroyed:** the frame is towed home. Up to two parts at the end that took the hit are scrapped (never the hull), the rest come back badly worn but repairable. A spare from your rack goes on if you have one. Otherwise the slot is empty and the frame can't race until you fit something: the hangar always sells a stock part reconditioned to 70%.
- **The loaner:** the scrap dealer always lends you a Backyard frame for free. Its damage isn't yours to fix, but he keeps half the prize. A frame destroyed in a cup is swapped for the loaner in the next race, unless you have fixed everything on it or brought a spare frame (section 5.8.3). In a LAN cup the lobby picks the loaner for you; pick your garage frame again if you would rather race it damaged.
- **The save** also holds your home track and test times, the season and your titles, your crew, and your results, overall, per track kind and per championship.

The career is kept in the desktop app's save file, or in this browser (`pod-proto.career.v2`; a `pod-proto.garage.v1` save from before v0.24 is carried over, and one from before hulls, v0.87, is converted by `src/shared/oldSaves.js` and kept as it was in `pod-proto.career.v2.before-hulls`). In a LAN race everyone can bring any frame (free builds and presets included), and only your garage frame earns you credits; each player's garage stays on their own machine. To begin a brand new career, use **Start career again** at the bottom of the Settings page: it says what you lose and asks first. Settings and free builds stay. The rules are in `src/shared/career.js` and `src/shared/garage.js`.

### 5.8.3 Seasons, the ranking and titles
There is one ranking of 60 pilots: you and 59 named rivals, in five leagues of twelve. You start 60th, at the bottom of the Yard League.

| League (ranks) | Its trials are at | Championships | Bonus for winning it |
|---|---|---|---|
| Yard League (60 to 49) | Desert Grounds, Gully Grounds, Crossroads Stadium, Standby Field, The Long Way Home, Salt Flat Bolt, Commuter Dash | Scrap Derby; Surplus Series in about half of the seasons | 500 cr |
| Territory Series (48 to 37) | Salt Flats Grounds, Crustbreak Grounds, Foundry Grounds, Tailings Grounds, Salt Dash, Canyon Dash, Switchback Dash, Proving Ground, Tully's Yard | Canyon Cup, Dash Trophy; Prospectors' Double and Gorge and Salt take turns | 1,000 cr |
| Homeworld Championship (36 to 25) | Leapfrog Stadium, Slag Run, Smelter Ring, Backdraft Grounds, Mirror Lake Oval, Low Tide, The Brothers | Salt Week; Furnace Cup and Stadium Series take turns | 2,000 cr |
| Sector Tour (24 to 13) | Wreckers Grounds, Rattler Grounds, Rockfall Pass, Landslide Grounds, Mesa Loop, Smuggler's Grounds, Badlands Marathon, Dry River Grounds, Plinth Park, The Meridian Road | Iron Cup, Basin Endurance; Rockhopper Trophy in about 6 seasons of 10 | 3,500 cr |
| Grand Circuit (12 to 1) | Everything is open | Long Road, Grand Championship | 6,000 cr |

- **A season** has a shape of its own in each league, and part of it is drawn afresh each year: which championships run, how many events of each kind, on which tracks and in what order. It is drawn once, when the season begins, and saved. Days pass only when you race an event or skip it. Between events, repair, shop and test as much as you like.

  | League | Trials | Championships | It ends with |
  |---|---|---|---|
  | Yard League | 5 or 6, also at Mirror Lake Oval and Salt Flats Grounds | 1 or 2 | Any of them |
  | Territory Series | 1 or 2 | 3 | The Canyon Cup |
  | Homeworld Championship | 4 | 2 | The Furnace Cup or the Stadium Series |
  | Sector Tour | 1 or 2 | 2 or 3 | Any of them |
  | Grand Circuit | 1 | 2 | The Grand Championship |

  Every season starts with an open race, and every championship but a closing one is followed by one, so there is money to be made for repairs. The shapes are `season` in `LEAGUES` (`src/shared/season.js`): to change one, change its counts there. A track added to a league's `tracks` joins its trials and the open races by itself. A track and its reverse don't both turn up among a season's trials, or its open races, while there are other places to go.
- **The calendar** is a year, January to November, with 29 to 40 events on it in any league. Besides the trials and championships there are open races on most race weekends, usually two on one day, so you can't do everything. A championship takes a day for each race and ends on a Sunday. The dates are in `src/shared/calendar.js`.
- **Signing up:** pick the events you want, as far ahead as you like, one at a time on any day. The next race is the first one you signed up for, and the events before it go by. With nothing signed up it is the next one there is, and racing it signs you up.
- **An event is one place.** Beside the month is the lit event: whether it scores league points, what it pays and costs, its tracks, whether your frame can enter, and under that every line of what you can do about it. Sign up, or for one you are in: race it, pick your own frame or the loaner, fix everything, pack for a championship, see who you race, pull out. What keeps your frame out comes first, with a line that puts it right. If that takes you to another page, closing it comes back to the event. Between a championship's races the same place shows how it is going and has the next race. The lines are in `src/client/eventDesk.js`.
- **What scores** is said first, in a filled bar for league points and an outlined one for money only, which also names the next event that does score. In the month, events that score have their points on them.
- **Going to a race** further on lists what would go by on the way first: what becomes a DNS and its cost, what scores, and how many others. If you have spares to pack for a championship, it is made your next event so that you can.
- **Letting an event go by:** with nothing signed up for, the next event there is has a line for that.
- **A DNS:** pulling out is free until a week before (and on the day you signed up). After that it is a DNS: no points, the entry fee is gone, and you can't go back in. The same goes for swapping to something else on that day. The game says so and asks first.
- **Showdowns:** now and then a rival near you in the league calls you out. One race, just the two of you, for a stake of one to two race wins and never more than half of what you have. The offer says what it costs before you say yes, and turning it down is free. Take it on and your stake is handed over; the winner takes both, and if neither gets home you both have your money back. Half of them come three days before your next event, on its day, so taking one can mean a DNS there. Not turning up loses the stake.
- **Invitations** aren't on the calendar until you have earned one, and the game doesn't say how. There are four, each once a season at most, and they pay two to four times an ordinary race. They come at least ten days ahead and never on the day of something that scores. How they are earned is in `INVITES` in `src/shared/callouts.js`, with the chances and stakes of showdowns.
- **On a controller,** the d-pad goes from event to event, L2 / R2 turn the months, Cross signs up, Square pulls out and Triangle shows the full year. On an event you signed up for Cross goes in to its lines, with the race lit first; Square does on one you haven't. In there up and down go through the lines, Cross does the lit one, left and right change frame, and Circle goes back to the month. On the keyboard: the arrows, [ and ], Enter, B and G. The page is `src/client/calendarPage.js`.
- **Open races** are for money: the same prize for a win as a trial, no entry fee and no points. Skipping one costs nothing. Their tracks come from your league, those below and up to two above it, and they are where a legendary frame may turn up.
- **Ranking points** for 1st to 6th: 100, 80, 60, 50, 40, 30 for a championship, by its final table; 25, 20, 15, 12, 10, 8 for a trial. Short championships of two races (Prospectors' Double, Gorge and Salt, Rockhopper Trophy) are worth 60 for the win, the Long Road 150 and the Grand Championship 200, with the other places in proportion (`worth` in `src/shared/cups.js`). Out of every race of an event scores nothing. Nothing else scores: not open races, Practice or LAN. Level on points with a rival, you lead.
- **Each event splits the league into two grids of six.** You race five of the other eleven, the same five all through a championship. The other grid is settled by each racer's skill and some luck. So are the other leagues, which race their own seasons alongside yours.
- **At the end of a season** the top three of each league go up and the bottom three go down, then points start again. Nobody drops out of the Yard League.
- **To enter** a career race, your frame has to meet the league's **rating limit**, with its parts as new: 515 in the Yard League, then 535, 555 and 580, and none in the Grand Circuit. It holds for open races too. Some championships also have a rule about the frame: Surplus Series (no Vellani racing parts), Dash Trophy (no air brakes), Iron Cup (a Deepcut, Garrison or Shipyard hull) and Basin Endurance (the standard fuel tank). Rivals meet the same rules. The rules are in `src/shared/entry.js`.
- **On the road.** Between a championship's races you are in a tent at the track, not at home. You can repair, repaint, take parts off and fit what you packed. There are no shops, no crew to hire, no home track and no other frames until it is over.
- **Packing:** before the first race, up to 3 spare parts from your rack. From the Territory Series up, also one spare frame of your own. It has to meet the championship's entry rules.
- **The spare frame** takes over once yours is destroyed, for the rest of the championship and with full prizes. Your own frame goes back on the stands when you are home. A spare can't be used while you race a maker's frame or parts.
- **Winnings come at the end.** What each race of a championship earns is held, and paid with the prize for the final table. Sponsors still pay after each race.
- **The crew's tab** pays for repairs, wages and the home track on the road once your own money has run out, up to about what third place all through would earn: from 375 cr for a Yard League championship to about 3,700 cr for the Grand Championship. It comes off your winnings. If they don't cover it, half of each later prize goes to the crew until it is paid.
- **If your frame can't enter,** the event on the calendar says which rule it breaks, with what puts it right at the top of its lines. The line along the bottom of the hangar says it too, the shops mark parts your next event doesn't allow, and the calendar says it of every event to come. The race line then says that you race the loaner. Enter on a championship's standings goes to the road garage.
- **Every track is open** from the start, for test runs and as your home track.
- **Running costs** grow with the league. The prices are in `LEAGUES` (`src/shared/season.js`) and `CREWS` (`src/shared/crew.js`), to be tuned.

  | League | Entry fee: trial | Championship | Whole season | Home track there, a race | Test visit there |
  |---|---|---|---|---|---|
  | Yard League | Free | Free | Free | 10 cr | 10 cr |
  | Territory Series | 50 cr | 130 cr | About 465 cr | 20 cr | 20 cr |
  | Homeworld Championship | 60 cr | 255 cr | 750 cr | 30 cr | 30 cr |
  | Sector Tour | 100 cr | 360 cr | About 1,090 cr | 45 cr | 40 cr |
  | Grand Circuit | 140 cr | 680 cr | 1,500 cr | | |

  | Pit crew | Wage, a race | Mends of each race's damage | Pit stops |
  |---|---|---|---|
  | Basic bots | Free | Nothing | |
  | Tuned bots | 10 cr | 20% | 13% shorter |
  | Two mechanics and bots | 25 cr | 35% | 26% shorter |
  | Full human crew | 55 cr | 50% | 38% shorter |
  | Top crew | 120 cr | 65% | 47% shorter |

  You pay the crew and the home track after each career race you finish or drop out of, not one you quit. Any crew can be hired in any league. Rivals have the crew of their league.
- **You can always race:** the basic bots, Mirror Lake Oval and the loaner are free. If you can't pay the crew or the home track, you are back to those. An entry fee you can't pay comes out of what the event earns you, and whatever is still owed at the end is let go.
- **Titles:** each championship and each league has one, 19 in all, held by whoever won it last. A championship that doesn't run this season keeps its holder, and the Titles page says so. The ones you win stay in your record with the season, and you can go by any of them.
- **Your league sets the opposition and the pay:**

| League | Two front runners | Middle of the field | Three back markers | A race win pays |
|---|---|---|---|---|
| Yard League | Hard, 507, 90 to 95% condition | Normal, 497, 77 to 86% | Halfway from Easy to Normal, 472, 66 to 78% | 180 cr |
| Territory Series | Hard, 530, 95 to 99% | Normal, 507, 92 to 97% | Normal, 507, 88 to 95% | 300 cr |
| Homeworld Championship | Hard, 550, as new | Halfway from Normal to Hard, 540, 95 to 100% | Normal, 507, as new | 450 cr |
| Sector Tour | Hard, 570, as new | Halfway from Normal to Hard, 550, as new | Halfway from Normal to Hard, 530, as new | 650 cr |
| Grand Circuit | Hard, 608, as new | Hard, 597, as new | Halfway from Normal to Hard, 585, as new | 900 cr |

  Each racer's own pace comes on top, and climbs too: a little under these levels in the Yard League, up to a third of a level over them in the Grand Circuit. Flying as well as Hard in a frame at the league's limit, from third on the grid, wins 35 of 60 simulated races in the Yard League, 20 in the Territory Series, 7 in the Homeworld Championship, 5 in the Sector Tour and 4 in the Grand Circuit (ten on each of six tracks).

  The number is what their frames rate with new parts, give or take 3. In the Grand Circuit, 608 is about the best frame its prize money builds; with no limit on what you spend one can rate 636, though it often burns out before the finish. A league's front runners are its two best racers by skill, and its back markers the three weakest. Every grid you race in has at least one front runner on it. They go up like anyone else, so next season's may be different. The fields are `LEAGUE_FIELDS` in `src/shared/racers.js`.
- **Machines go out of date up the leagues**, from things bolted together at home to formula frames. Of the twelve in each league at the start of a career:

  | League | Kitbash | Workshop or factory | Formula |
  |---|---|---|---|
  | Yard League | 11, yours too | 1 | |
  | Territory Series | 8 | 4 | |
  | Homeworld Championship | 4 | 8 | |
  | Sector Tour | 1 | 9 | 2 |
  | Grand Circuit | | 2 | 10 |

  A pilot who reaches a league their machine is too old for flies another, in the same colours and with the same number, and has the old one back if they fall again. In the Territory Series that is something the top teams used to fly, further up a maker's prototype, and at the top a formula frame. Wendel Stagg keeps the caravan wherever it goes. The mix, and who goes for which formula frame, is in `src/shared/machines.js`.
- **Rivals race on the hull they look like,** and fit its maker's parts first (`KITS` in `src/shared/racers.js`, `hullOf` in `src/shared/kitbash.js`). Each machine has a ladder of up to ten builds from 472 to 608, in `src/shared/rivalPods.js`, and a racer's league decides the rung. Two machines on the same hull need different parts, as they are not the same to the air. To change how quick a league is, change its rungs in `LEAGUE_FIELDS`. After changing a part's numbers, or to add a rung, run `node tools/rival-pods.mjs`, which works the ladders out again (about three minutes).
- **Water injection on rivals:** when every race of an event is a sprint, the front runners of the Homeworld Championship and the Grand Circuit fit a Water-methanol shot (5.4.2) as well. In the Homeworld Championship it goes on the frame one rung down, to stay under the limit. A championship with circuits in it gets no kits, because builds are locked for the whole event, theirs as well as yours. The two lower leagues don't have them, and the Sector Tour has no sprints.

- **First wins bring a prize** as well as the money: a part, a part of your choice, or a whole frame. The event on the calendar shows it. Later wins pay the money only. One trial win in three brings a used part.
- **The loaner** earns full league points, but still half the prize money.
- Quitting after the start, or closing the page, retires you from that race only. A championship under way is saved after each race.

The rules are in `src/shared/season.js`, the racers in `src/shared/racers.js`.

Struts make a frame a little heavier and tougher than cables. **Frame build effect** in the tuning panel scales all of it: 0 makes every frame handle the same, 2 doubles the differences. The AI scales its target speeds by its frame's top speed. The rules are in `src/shared/podBuild.js`.

### 5.8.4 The engine bench: building an engine out of two (mothballed)
**Not in the game for now.** The bench is switched off for v1, to be looked at again for a later expansion. `ENGINE_BENCH.open` in `src/shared/engineBuild.js` brings it all back: its place in the hangar and two wrecked engines among the junk yard's ads, cheap, with one good piece each. Until then:

- An engine built earlier stays as it is: it races, wears, repairs and sells like any other. It can't be opened up or changed.
- Loose burners and turbines can be sold at the junk yard, under your spares.
- The tests still run the bench, so it keeps working.

The rest of this section is how it works when it is open.

You never have to build one: an engine as it was sold suits any compressor. For those who want the last few points under a rating limit, any engine you own comes apart at the **engine bench** (8 in the hangar).

The engine stands there taken apart, in the order the air goes through it: compressor on the right, then burner, then turbine. Under each piece are the arrows to swap it for another you own, what it does and its setting. The arrow between the compressor and the burner is green when they suit each other. What the engine would do to your frame runs along the bottom.

- **Two pieces.** The **burner** makes the push, the heat and the fuel burn. The **turbine** sets the spool-up, the red line, the wear and how the engine takes a beating. Weight is half and half. Both pieces of one engine add up to exactly that engine. The compressor is a part of its own.
- **Airflow.** Once an engine has been changed, its burner has to suit the compressor: each burner wants so much air and each compressor gives so much (100 on the stock parts). Within 4 they are **balanced** and give all they have. A burner too big is **starved**: less push, more heat. A compressor too big is **surging**: it stalls easily and the frame twitches. The further apart, the worse.
- **Settings.** The burner, the turbine and the compressor each go up to three steps either way: push against cooling, spool-up against red line, air against stalls. A step is worth about one rating point, and the burner's and compressor's move the airflow too, so a near miss can be brought into balance.
- **Nothing happens until you build it.** The bench shows what the plan would do to your frame, what it rates as new and how many points are left under your league's limit. **Fire it up** runs it on the stand: hear it, and read the heat it settles at. Pieces left over go on the shelf, to use again, repair or sell. An engine can have a name.
- **Pieces wear on their own.** The turbine takes about twice what the burner does. A crash that scraps the engines scraps both.
- **Rules still count.** The rating limit goes by the finished frame, a championship that bars a maker bars its pieces too, and there is no bench on the road.

The numbers are in `src/shared/engineBuild.js`, the airflow of each part (`flow`) in `parts.js`.

### 5.8.5 Sponsors: flying for a maker, and stickers
Both are on the cork board (5 in the hangar), and neither is needed to get anywhere.

**A maker** signs you until the season ends, one maker at a time, and its name goes on your frame. The Yard League is for amateurs, so nobody signs you there. Each maker offers two deals, and a third to the best (a works drive, below):

| Maker | Signs from | Cash | Special parts, on loan |
|---|---|---|---|
| Garrison Works | Territory Series | Your home track, and your crew up to your league's | Warden J4 Guards engines, Depot-tuned stage |
| Deepcut Mining Co. | Territory Series | Every entry fee | Haulmaster Foreman engines, Deep-freeze nozzle |
| Vellani Corsa | Homeworld Championship | Every entry fee, and 15% on top for a win | Strada 9 Corsa engines, Aria intake |

- **Cash** is for anyone who finished 9th or better in their league last season. The maker wants you to finish your season races: miss more than two, by dropping out or skipping an event, and it drops you.
- **Special parts** can't be bought from any shop. They are offered after a podium in a championship this season, or a top three league finish last season (the Yard League doesn't count). Anyone else can **buy in**: 4,000 cr in the Territory Series, then 6,000, 8,000 and 10,000.
- **Loaned parts** are kept as new for nothing and can't be sold. The engine is sealed: it stays on the frame. The maker's name goes on in bigger letters, with a band in its colours.
- For its parts a maker wants a **podium in the next championship**, and pays as much as a race win for it. Win the championship and the part that isn't the engine is yours to keep.
- **At the end of the season** the parts go back and your own go on again. A maker you did well for offers its parts again next season. Let it down, or walk out, and it makes no offer next season. If you bought in, missing the podium costs you nothing.
- **A works drive** is the maker's own complete frame, on loan until the season ends. It is offered from the Sector Tour up, never for money: you need a top three finish last season in the Homeworld Championship or above, or a deal with that maker that went well. Every repair is paid, the maker sets the frame up for each championship's rule, and nothing on it can be changed. It wants another top three season. Your own frames wait in their bays, and you never keep it.
- While you fly a maker's parts or its frame, you can't change to another of your frames. A legendary frame can fly for cash, but takes no maker's parts.
- A maker's parts count towards the rating limit and the entry rules like any others.

**Small sponsors** put a sticker on your frame and pay after career races in it (not in the loaner), in any league. There is room for 2 stickers in the Yard League and one more in each league up. Four write to you at a time, and new ones write when the junk yard has new ads. A contract is 6 races, or one championship's entry fee.

| Pays for | Share of what a race win pays in your league |
|---|---|
| Each race you finish | 6% |
| Each podium | 10% |
| Each win | 20% |
| Each finish 4th or lower | 8% |
| Each time your frame is destroyed | 35% |
| Your next championship's entry fee | All of it |

Rivals carry stickers too, more of them the higher the league, and some fly for a maker from the Homeworld Championship up. The rules are in `src/shared/deals.js`, the names and colours in `src/shared/brands.js`.

### 5.8.6 Your frames: factory frames, formula frames, the used lot, wrecks and legendary frames
You race one frame at a time, the one on the stands. The others wait behind the roller door (6 in the hangar), each with its own parts and paint. The rack is shared. You can change frames at any time except during a championship, which is raced in one frame from start to finish, or while you fly a maker's parts or frame.

- **Bays:** each ordinary frame needs one. You start with one bay, and four more cost 500, 1,500, 3,500 and 7,000 cr. Frames you win bring their own.
- **Factory frames** are the nine presets, new and complete, for a tenth less than their parts: 2,720 cr for the Redline Special up to 15,490 cr for the Cone Ranger. Anything on them can be changed.
- **Formula frames** are the big purchase of a career: twelve frames built for the Grand Circuit and nothing else, eight from the makers and four from teams of their own (Crooked Mile Racing, the Kite Club, the Lamplighters and Second Hand Racing). They are the sleekest there are and break easily, and each has a little of what its maker is known for. New they cost from 17,910 cr (Hearsay) to 29,050 cr (Trapeze), and nobody sells you one before the Sector Tour. They come rating about 570, inside its limit, and their parts can be changed like any other's. The hull is never sold without the rest.
- **The used lot** has up to three second-hand machines, each bolted together from different makers' pieces, so there is only one of each. They come whole and race as they stand, worn as shown, mostly for about 2,200 cr in the Yard League (from 1,100 to 5,700) and up to about 10,700 cr at the top. With their parts as new they rate 4 to 45 points under the limit of the league you were in when they came. About half are a rival's last machine, in their colours and with their cockpit. When the yard gets new ads (every 3 paid races) one machine leaves and another comes. One you buy keeps its looks and its past; paint it and the new colour covers it all, and an engine, tank, intake or hull you change looks like what you fitted.
- **A wreck** is in the junk yard's ads, one at a time, with three parts missing and most of the rest badly worn. One part is always a good find.
- **Selling** a parked frame pays what its parts would. **Stripping** it puts them on the rack instead, and sells the hull.

**Legendary frames** are one of a kind and never for sale. Pay the fee and one will race you on its own track, just the two of you. Finish ahead and it is yours; lose and another try is another fee. Any league, any frame of yours, no limits, no prize money, and the damage is real.

| Frame | | Races you at | Fee |
|---|---|---|---|
| The Kettle | A steam engine: tough, hard to push about, heavy | Leapfrog Stadium | 300 cr |
| Bath Night | A bath: turns on a coin, no top speed | Foundry Grounds | 400 cr |
| The Long Candle | A rocket: the quickest thing in a straight line, hardly turns, and drinks a tank in about a minute | Canyon Dash | 800 cr |
| White Heron | A racer with long white wings | Mirror Lake Oval | 1,500 cr |
| Nightglass | Four engines and no lights | Desert Grounds | 2,000 cr |
| The Meridian | The Old Dominion's last great frame | Nowhere: it is the Grand Championship's prize | |

You can change a legendary frame's engines, compressor, cooler and tank. The rest is part of the frame, paint included, and no crash scraps it. Rating limits count for them like any frame, so most have to wait for the higher leagues. The ones you haven't won turn up in about one ordinary career race in five, on tracks that suit them, for the show: they don't count for the prize money.

The rules are in `src/shared/podBays.js` and `src/shared/career.js`, the used lot in `src/shared/usedLot.js`, the legendary frames in `src/shared/legends.js`.

### 5.8.7 Road machines: from the showroom to a GT
What people who don't race go about in: 18 machines from eight makers, from the Sixpenny Errand (1,740 cr) to the Redline Alibi (4,720 cr). Take the **Weekender**, a big grand tourer from Wintermere (2,750 cr and a bay). It weighs a third more than a stock frame, most of it comfort. You can race it as it is, or make it into a racer one step at a time (your frames, **Road to race**):

| Step | Cost | Rates about | |
|---|---|---|---|
| As it was sold | | 456 | Road class |
| Strip-down and cage | 500 cr | 480 | Can be put back for what it cost |
| Race bodywork | 3,200 cr | 488 | The point of no return. The same machine in carbon, with a wing |
| Racing systems | 1,100 cr | 492 | Cooling, brakes, tethers and controls |
| Stewards' papers | 400 cr | | Its place in the GT class. They want every step before it, and racing engines |

Coupés, two-seaters and grand tourers become GTs that way. Everything else races in **Touring**, in its own shell: it has no race bodywork, and racing systems are its point of no return.

Engines and other parts come on top, from any maker: a Straight Eight brings a finished one to about 523. A road machine is its hull, so the hull can't be traded in.

**Road cups** (a page beside the calendar) open when you own a road machine. Each is held once a season and scores no league points. Sign up for one and it goes on the calendar, on the next free weekend.

| Event | Lets in | Races | Entry | A win pays | Prizes |
|---|---|---|---|---|---|
| Sunday Cup | Road machines exactly as they were sold, rating 476 or less | 2 | Free | 120 cr | 200, 100, 50 cr |
| Sunday Sport | The same, for the quicker ones | 2 | 30 cr | 160 cr | 280, 140, 70 cr |
| Weekender Cup | Weekenders in any state, rating 510 or less | 3 | 60 cr | 240 cr | 450, 225, 110 cr |
| A cup for each of the others | That machine in any state, up to its own limit | 3 | By its price | | |
| Touring Trophy | Touring papers, rating 530 or less | 3 | 110 cr | 300 cr | 680, 340, 170 cr |
| GT Trophy | GT papers, rating 545 or less | 3 | 150 cr | 400 cr | 900, 450, 225 cr |

The models, the steps and the classes are data in `src/shared/roadMachines.js`, the events and who races in them in `src/shared/specials.js`, and the work and its prices in `src/shared/roadWork.js`. The Weekender's bodies are in `src/client/roadBodies.js`.

**Making a new one.** Add a description to `RANGE` in `src/shared/roadRange.js`:

```js
regular: { name: 'Regular', maker: 'mabbott', style: 'hatch', size: 'medium', engine: 'town', trim: 'plain', colours: ['#5f8fae', '#d9dcd8'],
  says: 'You have parked next to three of them today. It starts every morning.' },
```

Then run `node tools/new-machines.mjs` (about five minutes for the whole range, or name the ones you want flown and photographed). It measures the bodies, finds the rivals for its cup (`src/shared/roadCups.js`), has the Hard AI fly every version on six tracks, and says so if one is more than 2% off what it rates or if too few get home. The picture sheets are in `machine-sheets/`. Look at them before you keep it.

- **Another body** (a pick-up, a limousine) is an entry in `STYLES` and its outline in `src/client/roadStyles.js`. Any maker can then build it.
- **Another maker** is an entry in `ROAD_MAKERS` and its nose, tail, side line and engine cowls in `src/client/roadCues.js`. They go on any body, which is what makes a maker's machines look related.
- **Something only one machine has** is an extra (`EXTRAS`, same file): a wing, roof rails, stripes.
- **It isn't a car.** Everything on a cabin needs a job on something that hangs from two engines. The engines are out in front, so no grille, radiator, exhaust, bumpers, wheel arches or indicators. The nose is a luggage hold. Intakes go on engines.
- Never set how quick, heavy or sleek it is by hand. That comes from the drawing (5.8).

### 5.9 Aero: slipstream, jet wash and air brakes
Light aero, no downforce. Air drag sets top speed (5.8), and the air other frames leave behind them matters:

- **Thick air:** the faster you go, the thicker the air gets, on top of ordinary drag, and it builds up with the eighth power of speed. There is no speed where it switches on. In a bend you don't notice it, and flat out it is a big part of what holds you back, so a frame runs out of breath bit by bit: light the afterburner at top speed and it is still gaining a second and a half later. How soon a frame feels it is worked out from its shape (section 5.8). The figure on the parts is the speed where it has built up to the same drag for each: 742 km/h for the Redline, 633 for a Digger cab and about 800 for a formula frame, on stock engines. Fat engines bring it down. With modest engines a big rig and a sleek one are close; with race engines the sleek one keeps pulling long after the big rig has given its best. (Until 0.119 it was a wall: nothing up to that speed, then drag that climbed with the square of the speed over it. A frame on the afterburner was at its top speed within a second or so and stuck fast there, which felt like the game saying no.)
- **Slipstream (tow):** a frame going faster than about 140 km/h drags a pocket of slow air behind it, reaching about 60 units back and widening as it goes. Tuck in behind and your drag drops by up to 20%: held 22 units dead behind a frame at full dry, the Redline Special goes about 10% faster than alone, about 4% faster sitting 4.5 units to one side. Use it to close up, then pull out and slingshot past.
- **Hot jet wash:** each running engine blows a narrow core of hot exhaust straight back, hotter with the afterburner lit. Intakes in it swallow hot air and the engines heat up (in that test with the vents jammed open, heat 0.46 dead behind against 0.29 alone; the cooler opens its vents and hides most of it until the wash gets stronger). The best tow is a little off the leader's centreline: in the slipstream, out of the jet core.
- **Compressor stalls:** right up close (nose to tail, with a few units of clear air or less; a bit further back if the leader is on afterburner), the hot thin air can stall an engine: it bangs, belches flame out of the intake and the nozzle, and loses 70% of its push for a quarter of a second. Each engine stalls on its own, so a stall twitches the frame, and it gets half a second to recover before it can stall again. Tucked right in beside their cockpit it is no likelier than nose to tail. Smoke from a damaged frame ahead (below 75% condition) stalls engines more readily and from about twice as far back. Sitting to one side of the jet core avoids them.
- **Air brakes:** plates on each engine, always a mirror image of the other engine's, fan out whenever a lever is in reverse, or while you hold the right mouse button or both triggers on a controller, and add up to 20% drag on top of the reversers (from 80 in 1.5 s of full reverse: about 26 with them, 29 without). Same on both engines, so that never turns the frame. A controller's triggers can open one engine's alone (section 4.2.3): half the drag, and a turn towards that side that grows with speed up to 350 km/h, harder with bigger brakes. In a hard turn at speed the inside engine's brakes flick open too, for show only. Each maker lays them out differently: six short petals all round (Vellani), one big plate on the outside (Garrison), a pair of chunky doors on the outside (Deepcut) or four odd panels fanned round the outside (Backyard). The Frame Workshop has an **Air brakes** button to see them open.
- **HUD:** the **Tow** tag under the fuel bar fills blue with the slipstream and says how much drag it saves; **Hot wash** (orange) or **Smoke in intakes** (dark) shows when your intakes are taking it in, and the heat bar of each engine taking it gets an orange outline; a stall shows "Left / Right engine stall" in red, flashes that heat bar red, and warns "Compressor stall"; **Air brakes** (red) shows while they are open, or which side. Frames in a tow trail faint streaks of air past their nose.
- **AI:** Normal and Hard pilots tuck into the slipstream of a frame ahead on a straight, a little to one side (Hard closer in, wider when their engines are hot or the leader is smoking), then pull out to pass. Easy pilots don't go looking for a tow.
- Worked out on the host in LAN races. Every number is in the tuning panel under "Aero" (`src/shared/aero.js`).

### 5.10 Alarms

Each thing that can go wrong with your own frame has its own sound, so you can hear it without looking at the HUD. They're synthesised in code like the engine sounds, and only sound for your frame (not one you're watching).

Sounded once, when it happens:

| Alarm | Sound |
|---|---|
| Flameout | A falling "power down" sweep from that engine's side; a short rising chirp when it relights |
| Compressor stall | Two sharp high chirps from that engine's side |
| Damage | A low grinding buzz when a part drops to worn (amber) or bad (red) |
| Missed gate | A flat buzzer |

Repeating while it lasts. Only the most urgent one sounds at a time, in this order:

| Alarm | Sound |
|---|---|
| Overheating (past the red line, or 85% heat) | Fast pips that speed up as the heat nears a flameout, leaning to the hotter engine's side |
| Critical damage (a part under 20%) | A two-tone klaxon |
| Wrong way | Two low horn blasts |
| Not enough fuel to finish | One low bell every 6 s |
| Low fuel (under 15%) | A falling two-note chime every 4 s |

L cycles the alarm volume (off, quiet, normal, loud); N mutes them with everything else.

## 6. Tuning panel

Press **T**. Every slider applies immediately to **all frames**, including the AI. Values are saved in the browser and reload next time. In a LAN race the host owns the handling values (see section 3.4). Use **Copy JSON** to export the current set (for example to paste into a chat), and **Reset defaults** to go back.

| Group | Setting | Default | Effect |
|---|---|---|---|
| Engines | Dry thrust per engine | 30 | Thrust at full revs without afterburner |
| Engines | Idle thrust | 0.06 | Thrust at idle as a fraction of full. Sets how much the frame creeps |
| Engines | Spool up speed | 2.4 | How fast revs climb. Lower = heavier, laggier feel |
| Engines | Spool down speed | 4 | How fast revs fall. Also sets how quickly steering bites |
| Engines | Reverser power | 0.40 | Reverse thrust as a fraction of forward |
| Engines | Reverser speed | 2.5 | How fast the buckets deploy and stow (2.5 = 0.4 s) |
| Afterburner | Afterburner multiplier | 1.45 | Thrust with the afterburner lit |
| Afterburner | Light-up seconds | 0.3 | Delay to fully light |
| Handling | Turn from thrust split | 14 | Turning per unit of engine imbalance |
| Handling | Spin damping | 4.0 | How fast rotation settles. Low = twitchy and spinny |
| Handling | Sideways grip | 3.5 | Low = drifty hover feel, high = on rails |
| Handling | Drag (linear) | 0.25 | Low-speed drag |
| Handling | Drag (speed) | 0.0037 | High-speed drag. With thick air (below) it sets top speed |
| Handling | Turn drag | 0.06 | Extra drag per unit of rotation speed. How much a corner costs |
| Handling | Frame build effect | 1 | How much a frame's shape changes its handling (section 5.8). 0 = every frame the same |
| Aero | Thick air: drag / how steep / at speed | 0.07 / 8 / 106 | The extra drag thick air has built up to at that speed for the Redline, and the power of speed it climbs with (5.9). Other frames feel it sooner or later, by their shape (5.8) |
| Aero | Slipstream: drag saved | 0.2 | Drag taken off right in the slipstream of a fast frame |
| Aero | Slipstream: length / width behind / spread | 60 / 3.5 / 0.08 | How far back it reaches, its half width just behind, how much wider per unit back |
| Aero | Slipstream: from speed / full after | 20 / 50 | A frame slower than 20 leaves none; full strength 50 faster than that |
| Aero | Jet wash: heat | 0.07 | Heat per second an intake right in the hot jet core picks up (full dry revs: 0.045) |
| Aero | Jet wash: afterburner extra | 1 | How much hotter the core is with the afterburner lit |
| Aero | Jet wash: hot length / core width / core spread | 16 / 0.9 / 0.1 | How far back the core stays hot, its half width at the nozzle, its spread |
| Aero | Stall: range / wash threshold / how often | 18 / 0.2 / 3 | Stalls only within this of the nozzles ahead, once the intake swallows this much wash, this often |
| Aero | Stall: no worse closer than | 6 | Closer to the nozzles than this, a stall gets no likelier |
| Aero | Stall: seconds clean after | 0.5 | After a stall, that engine can't stall again for this long |
| Aero | Stall: seconds / thrust lost | 0.25 / 0.7 | How long an engine coughs, and how much push it loses |
| Aero | Smoke: stall multiple / reach multiple | 1.5 / 1.6 | Smoke from a damaged frame stalls engines this much more readily, from this much further back |
| Aero | Air brakes: drag / open speed / close speed | 0.2 / 5 / 2.5 | Extra drag fully open, and how fast they fan out and fold away |
| Afterburner | One afterburner: turn | 0.5 | How much of one engine's afterburner turns the frame when the other isn't lit (section 4.2.3) |
| Aero | One air brake: turn / full at speed | 1.2 / 50 | Turn rate (rad/s) from one engine's brakes fully open, and the speed that takes |
| Slide catch | Stops the spin / straightens the nose / full bite at speed | 10 / 45 / 50 | How hard the air brakes stop a spin and line the nose up with the travel, and the speed they reach full strength |
| Levers | Lever speed | 8 | How fast keys move a lever. Kept fast so the spool provides the lag |
| Levers | Linked: split speed | 12 | How fast steering pulls the inside lever back |
| Levers | Linked: return speed | 14 | How fast the levers come back into line after steering |
| Levers | Linked: split depth | 1.2 | How far full steering pulls the inside lever. Above 1 lets it reach the reverser at full throttle |
| Assisted steering | Full turn rate | 1.4 | Spin rate (rad/s) a held key asks for, about 80 degrees a second |
| Assisted steering | Key ramp-up seconds | 0.25 | How long a held key takes to build up to full steering |
| Assisted steering | Key return speed | 8 | How fast steering drops back when the key is let go |
| Assisted steering | Deepest lever pull | 0.5 | Furthest the assist pulls a lever back while turning, as a fraction of classic full lock. Stopping a spin may use the full range |
| Assisted steering | Spin correction | 3 | How hard it corrects the spin towards the rate asked for |
| Assisted steering | Look-ahead | 1 | How much it counts the spin the engines are already pushing for (1 = all of it). Lower lets it overshoot |
| Assisted steering | Straighten slides | 1 | With no key held, how hard it turns the nose towards the way the frame is travelling. 0 turns it off |
| Heat | Heat at full dry revs | 0.045 | Heat made per second at full revs |
| Heat | Heat at idle (of full dry) | 0.4 | Heat made at idle, as a fraction of full dry |
| Heat | Afterburner heat multiple | 5 | Heat with afterburner lit, as a multiple of full dry |
| Heat | Cooling | 0.09 | Share of its heat an engine sheds per second with the vents half open. Heat at full dry / Cooling is where it settles (50%) |
| Heat | Cooling while flamed out | 3.5 | Cooling while an engine is out, whatever its vents, as a multiple of half open |
| Heat | Relight seconds | 1.5 | Dead time after a flameout |
| Cooling | Power bonus at full heat | 0.15 | Extra dry thrust at full heat (both engines, by average heat). 0 turns it off |
| Cooling | Stock cooler: working heat | 0.6 | The hottest the Thermostat runs the engines. Other coolers add to it or take from it |
| Cooling | Cooling, vents shut | 0 | Cooling with the vents shut, as a fraction of half open. 0: none, so heat only climbs |
| Cooling | Cooling, vents open | 1.6 | Cooling with the vents open, as a multiple of half open |
| Cooling | Vent drag open / saved shut | 0.02 | Drag added fully open, and taken off fully shut |
| Cooling | Vent move seconds | 0.6 | Time to go from shut to open |
| Cooling | Thermostat: sensor lag seconds | 1.2 | How late its heat reading is. Why it overshoots on afterburner |
| Cooling | Thermostat: aims under target by | 0.05 | How much cooler than its target it runs |
| Cooling | Thermostat: response | 6 | How far the vents open per unit of heat over its aim |
| Cooling | Q / E heat target step | 0.05 | How far one press of Q or E moves the target heat during a race |
| Cooling | Gauge sweet spot from | 0.6 | Bottom of the green band on the heat gauge (its top is the red line) |
| Fuel | Starting fuel % | 100 | Tank level at the start. Takes effect on restart |
| Fuel | Burn at idle | 0.03 | Fuel per second per engine at idle (tank = 100) |
| Fuel | Burn at full dry | 0.2 | Extra fuel per second per engine at full revs |
| Fuel | Burn on afterburner | 1.2 | Extra fuel per second per engine with afterburner lit |
| Fuel | Full tank weight | 0.25 | Extra mass of a full tank (0.25 = 25% heavier) |
| Fuel | Crossfeed between the tanks | 0.04 | How fast the two engines' tanks even out (share of the difference a second) |
| Fuel | Dry tank: coasting drag | 0.5 | How fast a frame with its engines off loses speed while it glides |
| Fuel | Dry tank: crash lands at (lowest share of speed / highest share) | 0.4 / 0.6 | It hits the ground once it is down to a random share of the speed its engines died at |
| Fuel | Dry tank: always down below | 15 | It never holds off the ground below this speed |
| Fuel | Dry tank: skid drag | 16 | Speed lost per second skidding along the ground |
| Fuel mapping | Rich: extra power / heat / burn | 0.04 / 0.15 / 0.2 | Rich map: extra dry thrust, heat from revs, idle and dry fuel burn (three sliders) |
| Fuel mapping | Lean: power lost / less heat / less burn | 0.04 / 0.12 / 0.15 | Lean map: the same, the other way (three sliders) |
| Crashes | Wreck impact speed (perfect frame) | 55 | Impact speed that destroys a perfect frame; wear lowers it |
| Crashes | Wall bounce | 0.35 | How springy walls are |
| Damage | Damage amount | 1 | Multiplies all damage. 0 turns damage off |
| Damage | Impact speed for damage | 20 | Impacts slower than this do no damage |
| Damage | Damage from a hard hit | 0.15 | Damage to the part that hits, for an impact just under the wreck speed |
| Damage | Wreck speed when worn out | 0.6 | Wreck speed of a frame worn to 0%, as a fraction of the full wreck speed |
| Damage | Thrust lost when worn out | 0.35 | Dry thrust lost on both engines when the worse engine is at 0% |
| Damage | Heat that wears engines | 0.85 | Engine heat above which the engine wears (the red line) |
| Damage | Wear per second at red line | 0.03 | Overstress wear at full heat |
| Damage | Damage per overheat | 0.08 | Damage from each overheat flameout |
| Tangles | Frames give when shoved | 1 | How far engines and cockpit swing when another frame shoves them. 0: a frame moves as one block |
| Tangles | Kick free | 24 | How fast a tap on slide catch parts two tangled frames (units/s). 0: no kick |
| Tangles | Kick heat / ready again | 0.12 / 3 | Heat it costs each engine, and seconds before it can kick again |
| Jumps | Hop over a downed frame | 10 | How fast a frame hops up when it flies over one with its engines off (units/s). 0: straight through it |
| Jumps | Ramp launch | 0.3 | Climb speed off a ramp per unit of forward speed (the ramp's slope) |
| Jumps | Gravity | 50 | How fast a frame in the air falls back |
| Jumps | Grip in the air | 0.12 | Sideways grip in the air as a fraction of grip on the ground |
| Visual | Hover height, bob, bank, frame sway, engine shake, turn roll, head movement | 2.2 / 0.25 / 0.12 / 1 / 1 / 0.45 / 1 | Cosmetic only. Frame sway: how far the engines and cockpit swing on their tethers. Engine shake: how hard the engines buck at high revs. Turn roll: how far the engine pair rolls over in a hard turn, with the cockpit following about half as far; 1 stacks the engines one over the other. Head movement: how much your head moves in the cockpit view with bumps, acceleration and braking (also on the Settings page). 0 turns any of them off |
| Controller | Stick dead zone, set throttle: speed of its buttons, trigger dead zone, straight-on band, steering curve, turn with one stick in the middle (steadied / raw) | 0.1 / 1.25 / 0.04 / 0.08 / 1.15 / 0.75 / 0.45 | Section 4.2.3 |
| Camera | Camera height, zoom with speed | 70 / 0.25 | View distance |

Tuning saved by v0.1.0 or v0.1.1 is ignored, because the engine settings changed (the storage key is now `pod-proto.tuning.v2`).

Top speed at defaults is about 95 sim units per second (shown as about 665 km/h), or about 114 (800 km/h) on afterburner.

**Suggested test order:** spool up and spool down speed first (they decide how heavy the frame feels and how quickly steering bites), then sideways grip and spin damping, then turn gain and split depth, then turn drag, afterburner and heat. Leave fuel until last.

## 7. Technical overview

### 7.1 Stack
- **Host:** a small Node.js web server (`server/host.js`, started by `server/server.js` for `npm start` or by `server/launcher.js` in the .exe). It serves files read-only from four folders and only answers GET and HEAD. It also runs the LAN race room (`server/lanRace.js`) over WebSockets at `/ws`, using the `ws` library.
- **Client:** plain JavaScript modules in the browser, with Three.js 0.160.0 for rendering only. There's no build step: the browser loads the modules as they are. TypeScript only checks them (`npm run check`).
- **Assets:** textures and sound effects are generated in code. The only files are the music (`public/music`, see section 7.7).

### 7.2 Design decisions

| Decision | Reason |
|---|---|
| Physics is flat 2D, rendering is 3D | Handling stays simple to read and tune, while the camera gets real depth, parallax and shadows |
| Height is visual only, except jumps | Bob, bank, pitch, and the swinging, bucking parts and sagging cables never affect the simulation. Agreed for v0.1. The one real height is a jump: the frame's height decides what it clears (low rubble, other frames), and grip is mostly gone until it lands |
| Shortcuts are extra routes, and the driveable area is all routes together | Walls stand only where no route's corridor is, so a shortcut opens out of the main track with no special cases. Lap progress always counts along the main track, so a shortcut can't skip or repeat a lap |
| Fixed 120 Hz physics step | Handling feels the same at any frame rate |
| Keys move persistent levers instead of being the throttle | A held key is all-or-nothing. A lever that stays put gives the analogue feel of real throttle levers |
| Steering only ever reduces thrust | Turning has to cost speed. A flat-out straight-line frame is always fastest |
| Turn drag added on top | Represents a rotating frame not being aerodynamic. Tunable separately |
| AI steers through the steering assist, like mouse steering, with the same lever rates | No handling or reaction advantage over a mouse player, so Hard is a fair target for a skilled one |
| AI follows a precomputed racing line and speed plan | Cheap at run time (worked out once per track), and the difficulty levels are just how closely and how hard it is followed |
| Fast levers, lag from engine spool | Two layers of delay would feel mushy. The lag belongs to the engine, as on a real jet |
| Reverser below idle instead of a separate brake | Jets can't run backwards. Reversers give braking and the tight spin turn |
| Heat and fuel both limit the afterburner, on different time scales | Heat is the short-term limit (how long right now). Fuel is the race-long budget |
| Fuel affects mass, not drag | A full tank is slower to accelerate and turn but has the same top speed |
| Running dry is out of the race | A hard, clear consequence. Pit stops can be a race-type option later |
| Simulation in `src/shared`, with no graphics, DOM or sound | The same race code runs in the browser for solo races and on the Node host for LAN races. It's also testable headless (`npm test`) |
| Simulation reports what happened as events | Crashes, laps and impacts are recorded as events. The client turns them into effects, sound and messages. Over the network, the host sends them with each snapshot |
| Humans drive with raw input | The simulation takes each human's keys (throttle, steer, levers, boost) and moves their levers itself. Over the network, raw input is all players send, so the handling is the same in a LAN race |
| Three.js served from `node_modules` | No CDN, so it works offline and on networks that block CDNs |
| Windows .exe is Node's own single executable feature | No extra runtime or packager. The host is bundled into one script with esbuild and injected, with the game's files, into a copy of `node.exe`. Only the Three.js files the game loads go in, not the whole package. Browsers still run the game, so LAN players need nothing. |
| The desktop app is Electron around the same host and pages | The game keeps one set of code for the app and for LAN guests' browsers, and the app brings its own browser engine, so it looks the same everywhere. Saves are in a file, because browser storage belongs to an address and port |
| No web framework on the host | Fewer dependencies to install and audit. The only addition for LAN play is `ws` for WebSockets |
| LAN races run only on the host | One copy of the race, so nobody disagrees about who hit whom. Players send keys and get snapshots 60 times a second |
| Clients play snapshots back 50 ms behind, on a clock that runs at real speed | Frames move evenly frame to frame even when snapshots arrive unevenly (Node timers on Windows fire only every 15.6 ms). On a LAN, add a few ms of network time. No prediction, so your frame is exactly where the host says it is |
| Snapshots are copied into ordinary Frame objects on the client | The HUD, results, effects and frame drawing work unchanged in both modes |
| AI uses the same physics as the player | No cheating, and tuning changes affect everyone equally |
| Damage lives in its own module (`damage.js`) on top of component `integrity` | Physics only calls it on impacts and engine heat, so handling is untouched at full condition |

### 7.3 Project layout

**The rule: the simulation stands on its own.** `src/shared` runs the race without knowing that anyone is watching, and drawing, sound, controls and menus (`src/client`) never change it. The rule in full is in [CLAUDE.md](CLAUDE.md), and every pull request is checked against it (section 7.8).

```
racer/
  package.json            scripts: npm start, npm test, npm run test:ui, npm run check
  server/host.js          Node host: serves the game to the network, starts the LAN race room
  server/server.js        npm start: the host with files from disk
  server/launcher.js      the .exe's entry: host with built-in files, opens the browser
  server/diskFiles.js     the game's files from the project folder, for the host
  desktop/main.js         the desktop app: window, host, save file
  desktop/preload.cjs     what the game's page may ask of the app
  desktop/saves.js        the save file: safe writes, backup
  desktop/transfer.js     brings a career over from the browser
  tools/build-exe.mjs     npm run build:exe: builds dist/WorkingTitle.exe
  tools/build-site.mjs    npm run build:site: builds the website in dist/site
  tools/gameFiles.mjs     lists the files those two builds carry
  tools/add-music.mjs     converts a music file and adds it to a playlist (section 7.7)
  tools/new-machines.mjs  makes road machines from their descriptions, tests them and photographs them (section 5.8.7)
  tools/rival-pods.mjs    works out the rivals' frames again (section 5.8.3)
  tools/shape-cards.mjs   measures the drawn frames, for the air (section 5.8)
  tools/smoke-exe.mjs     starts the built .exe and checks it serves the game and runs a LAN race
  .github/workflows/      builds and checks the app, the .exe and the website for each push
  server/lanRace.js       LAN race room: lobby, ready-up, runs the race, sends snapshots
  public/                 pages and styles
    notices.txt           credits, and the licences of the software inside the game
    index.html            the game
    workshop.html         the Frame Workshop
    css/game.css, css/hangar.css, css/workshop.css, favicon.svg
  src/shared/             simulation: runs in the browser and in Node, no graphics
    config.js             fixed constants: laps, AI pilots, grid
    tracks.js             the tracks: centrelines, rocks, shortcuts, ramps, hot zones, looks
    tuning.js             live tuning values and the tuning panel's list
    utils.js              maths and time formatting
    track.js              builds the loaded track: routes (main track and shortcuts), nearest-point queries, ramps, rocks
    levers.js             thrust levers, assisted, linked and manual modes, human input
    steeringAssist.js     assisted steering: turn-rate controller that sets the linked lever split
    pod.js                frame state: engines, fuel, wreck, respawn, recover
    physics.js            jet engine model, movement, mass, collisions
    flaps.js              coolers: working heat, thermostats, vents, reheat modes, drag and the hot-engine power bonus
    hazards.js            rock gardens, falling rocks and furnace vents: their timing and what they do to a frame
    water.js              water injection: flow, push, cooling and weight
    fuelTanks.js          a tank on each engine, and the crossfeed between them
    fuelMap.js            fuel map (lean / normal / rich): its effect on dry thrust, heat and burn
    raceSetup.js          what a frame carries into a race: fuel, starting map, water, and how far it goes
    aero.js               slipstream (drafting), hot jet wash, compressor stalls, smoke ingestion, air brakes
    podShape.js           a frame's shape for other frames, and where two touch
    podMass.js            what a frame weighs: its build, fuel and water
    podGive.js            engines and cockpit shoved out of their places by another frame, on their cables
    rideOver.js           flying over a frame that is down: the hop
    tangle.js             frames caught in each other: the kick that parts them, and when a rival uses it
    damage.js             part condition, impact and overstress damage, destroyed frames
    ai.js                 AI pilots: difficulty levels, steering, throttle, afterburner, shortcuts, passing
    aiLine.js             the AI's racing line and speed plan for each route of the loaded track
    race.js               field setup, countdown, fixed sim step, laps, standings
    tournament.js         tournaments: the series of tracks, points, the standings table
    events.js             what happened this step, for the client to react to
    podPresets.js         frame presets, the frame spec schema, and checking specs are valid
    garage.js             credits, owned parts, repairs, prices, prize money, the junk yard and building engines
    engineBuild.js        what an engine's two pieces do, airflow and settings
    oldSaves.js           turns saves from before hulls into ones with them
    showrooms.js          the makers' showrooms: who they are, and which machines and parts stand in each
    shops.js              the makers' ranges of parts, orders, and the junk yard's ad texts
    career.js             the career save: lasting damage, towing, the loaner, running costs, results, home track
    crew.js               the pit crews: wages, what they mend and how quick they are
    deals.js              flying for a maker and small sponsors: who offers what, what it pays, how it ends
    roadMachines.js       road machines: the models, the steps to a racer, the classes
    roadRange.js          the road makers' range: one description for each machine, and all that follows from it
    roadCups.js           their rivals' parts, written by tools/new-machines.mjs
    roadWork.js           having a step done, and putting it back
    specials.js           the events road machines open, and who races in them
    podBays.js            whole frames: bays, swapping, factory frames, wrecks
    usedLot.js            the used lot: which machines are on it, their wear, price and past
    legends.js            the legendary frames: parts, stats, story, where they race
    brands.js             the makers' and small sponsors' names, colours and lettering
    cups.js               the championships and cups: tracks, prizes, entry rules and titles
    entry.js              entry rules: what a frame must meet to be let into a career race
    raceDay.js            what goes on around each race of the season: which have qualifying, the words
    qualifying.js         the rivals' qualifying times, and the grid they make
    occasions.js          what there is to celebrate, and who stands on the podium
    callouts.js           showdowns and invitations: when they come, for whom, and what is at stake
    calendar.js           the year: which days the events are on, signing up, clashes and the DNS
    season.js             the career's seasons: leagues, ranking, calendar, what a championship is owed, going up and down, titles
    kitbash.js            frames bolted together from the workshops' pieces: which pieces, where
    kitPieces.js          the same pieces by maker, for machines nobody designed, and the recipes such machines are saved as
    kitMash.js            puts such a machine together from a seed: parts, looks and name
    partPicker.js         finds parts that add up to a rating and still last a race
    racers.js             the 59 racers you share the ranking with, and what each league flies
    shapes.js             drag, weight and thick air, worked out from what a frame looks like and is made of
    shapeCards.js         the shape of every cockpit, intake and tank, written by tools/shape-cards.mjs
    makerLooks.js         whose work each piece of a frame is, from its parts
    tryOuts.js            road machines, prototypes, formula frames and kitbashes to pick in practice and the workshop
    machines.js           who flies what in each league: kitbashes at the bottom, formula frames at the top
    rivalPods.js          the frames they fly: a ladder for each machine, written by tools/rival-pods.mjs
    replayTape.js         a race on tape: every frame's state 30 times a second, and what happened
    trackCameras.js       where a replay's cameras stand: along the track, from its shape, and by a frame's path
    netState.js           LAN messages: snapshot packing, input and name checks
  src/client/             browser only
    main.js               entry point: sets up the first race, then the frame loop
    state.js              what this browser is doing: screen, race, whose frame (one shared object)
    commands.js           what each key does on each screen
    controls.js           control schemes, pausing, capturing the mouse, live engine settings
    menuPages.js          fills in and answers the main menu: practice setup, settings, starting again
    quality.js            graphics quality: the levels, and Automatic, which goes down one when races are slow
    feedback.js           the feedback form, and the facts about the computer that go with it
    settingsPanel.js      the settings (controls, dead zones, camera, sound), wherever they are shown: main menu, before a race, paused
    soloRace.js           solo races from setting up to leaving, and the way to the hangar and back
    careerRace.js         what a race pays and costs the career, and what the results say about it
    lessons.js            which parts of the tutorial this player has had
    flightLesson.js       the flying lesson: its steps, its card and the tips in the first race
    hangarTour.js         the tour of the hangar
    hangarWalk.js         walking about the hangar: moving, looking and bumping into things
    workshopPad.js        the workshop on a controller
    panelNav.js           the next button in a direction, and changing sliders and lists without a mouse
    lanPlay.js            LAN races, this browser's side
    raceLoad.js           the setup page's first lines: fuel, starting map and water, remembered for each track
    raceDay.js            race day in order: arriving, the pits, qualifying, the grid, the finish, your tent
    dayScenes.js          shows those scenes one at a time, with the words over them
    paddock.js            the tents, the parked machines and the crowd, at any track
    stagecraft.js         boards, boxes and pilots, for the podium and the paddock
    celebration.js        the podium's screen: what is shown after a race, a championship or a season, and leaving it
    podiumScene.js        the podium in 3D: machines, pilots, crowd, confetti, fireworks
    replay.js             records each solo race and plays it back: the bar, its keys, stand-ins for the frames
    tracksideCamera.js    the replay's cameras that stand still: trackside and on the ground
    replayLens.js         the lens of the replay's cameras
    raceEvents.js         race events to effects, sound and messages
    raceView.js           scenery and frame models for the loaded race
    dom.js                small page helpers
    storage.js            where saves go: the browser, or the desktop app's file
    transfer.js           the page that hands a browser career to the desktop app
    scene.js              renderer, lights, world for the loaded track (ground, track, walls, scenery, gantry)
    landmarks.js          what stands beside a track, to tell you where you are: airliners, hangars, ferries, cranes, tanks, houses, offices, barns, trees. Any track can have any of them
    trackMarks.js         lamps, arrow boards and painted rocks on a dark track (Foundry Grounds)
    hazardView.js         draws the rock gardens, falling rocks and furnace vents
    effects.js            particles and scorch marks
    scrape.js             something dragging along the ground: sparks, dirt, dust and a scar. For anything, not only frames
    scars.js              the scars: one draw call, kept for the whole race, and put back when a replay skips
    groundTouch.js        where a frame's engines and cockpit touch the ground, and keeping them out of it
    grit.js               grit, sparks and scraps up close: two draw calls, with a fixed limit on how many
    splutter.js           engines cutting out and catching on the last of the fuel: looks and sound only
    crashLanding.js       how a frame with dead engines comes down, skips and skids
    podView.js            animates a Frame Factory model from a frame's state, including wreck debris
    podRig.js             loose, visual-only swinging, bucking and turn roll of the engines, cockpit and cables
    camera.js             north-up and chase cameras, chase height presets
    cockpitView.js        the cockpit camera: seat, share of the sway
    cockpitHead.js        your head moving a little with bumps, acceleration and braking
    dashboard.js          the cockpit's instruments, in place of the frame's readings in that view
    cockpitTrim.js        each maker's inside: panel, dial colours, window frame, gloves, what stands on the dashboard
    engineGauge.js        the engine displays on it: health, heat and its peak, fuel
    cockpitHands.js       the thrust levers and the gloved hands on them
    windowCracks.js       the cockpit's window: chips, cracks as the cockpit is damaged, and breaking out
    looseGlass.js         what falls out of a broken window: glass the frame no longer holds
    hud.js                HUD, warnings, minimap, results
    tuningPanel.js        tuning panel (T), saved in the browser
    audio.js              synthesised engine, whine, afterburner, impacts
    alarms.js             cockpit alarms: one synthesised sound per warning (section 5.10)
    music.js              music: playlists per setting, crossfades, volume
    input.js              keyboard to raw input
    gamepad.js            controller: layouts, sticks and triggers to levers, buttons to keys
    mouse.js              mouse steering: pointer lock, the wheel, afterburner button
    steadySteer.js        point to steer and steadied keys: the easier ways to steer
    steerRate.js          mouse steering amount, one for grounds and one for sprints
    net.js                LAN connection: sends input, plays back the host's snapshots
    menu.js               main menu pages (home, practice, multiplayer, race setup, settings, how to play)
    hangar.js             the hangar's panels, at home and on the road: which page is open, and what the buttons on it do
    garagePages.js        the hangar's own pages: every place there is, your frame part by part, the crew, the test tracks, the workbench
    seasonPages.js        the season's lists: the standings, the road cups, and what the calendar leads to (rivals, packing, prizes)
    engineBench.js        the engine bench's page (switched off for now): the plan on the stand and what it would make
    benchView.js          the engine on the bench in 3D, taken apart
    shopPages.js          the computer's pages: makers, showrooms, all machines, all parts, used machines, junk yard, basket
    machineCards.js       whole machines for sale, as lines for those lists
    calendarPage.js       the season's calendar: a month, the full year, and the lit event beside it
    eventDesk.js          everything you can do about an event: sign up, get ready, race, pull out
    eventWords.js         how events and their dates are said
    trackMap.js           a track's shape as a small map
    listPage.js           a list and the lit thing on it: drawing it, its buttons and getting about in it
    sponsorPage.js        the sponsors board: makers' letters, your deal, stickers
    podPage.js            your frames, road machines on their way to racers, and the legendary ones
    adverts.js            paints makers' names and sponsors' stickers on a frame
    partCards.js          how a part is written up: name, condition, what it would change
    partPictures.js       photos of parts and whole frames for the hangar's pages, taken from their 3D models
    hangarScene.js        the hangar room in 3D: the frame on stands, the racks, what a click lands on
    lobby.js              LAN lobby screen
    standings.js          tournament standings table (solo screen and LAN lobby)
    podFactory.js         builds frame models from a spec (game and workshop)
    engineDress.js        what makers build onto engines: intake structures, tanks, pipes and boxes
    makerBodies.js        a cockpit body for each maker, with its number and stickers
    podKit.js             how the shapes on frames are made, coloured and merged
    kitBodies.js          more cockpits, for kitbashed frames
    yardBodies.js         ten more from the workshops: a lorry, a milk float, a submarine
    factoryBodies.js      nine more from the factories: record cars, a space capsule, an express train
    kitEngines.js         more intakes, tanks and engine detail, for the same
    protoBodies.js        the makers' prototypes: a cockpit and an intake each
    kitBits.js            funnels, jibs, tail fins and other big things to bolt on
    moreIntakes.js        ten more intakes
    moreBits.js           smaller things to bolt on: scoops, dishes, mascots, gnomes
    roadBodies.js         the Weekender's bodies and engine cowls
    roadStyles.js         the outline of every kind of road body, whoever builds it
    roadCues.js           what makes a body its maker's: nose, tail, side line, engine cowls
    rangeBodies.js        puts the two together, and fits race bodywork
    legendBodies.js       the legendary frames' own bodywork: boiler, bath, wings
    vents.js              cooling vents: a design for each cooler, the holes in the paint and the glow inside
    workshop.js           the Free build workshop page
    careerStore.js        keeps the career in the browser; the garage frame and the loaner
  tests/sim.test.js       headless race test
  tests/raceday.test.js   the starting lights, qualifying, and who starts where
  tests/podium.test.js    who stands on the podium, and when there is one
  tests/lan.test.js       LAN race room test
  tests/app.test.js       the desktop app
  tests/ui.test.js        the screens in a real browser (section 7.8)
  tsconfig.json           what npm run check looks at
```

The host maps web addresses to folders: `/` to `public/`, `/shared/` to `src/shared/`, `/client/` to `src/client/` and `/vendor/three/` to `node_modules/three/`.

### 7.4 Coordinates

- The sim uses `(x, y)` on the ground. `y` maps to the world `z` axis in Three.js.
- Heading 0 points along +x. Positive angular velocity turns **right** (clockwise seen from above).
- Frame local space: +X forward, +Z right, +Y up.

### 7.5 Changing or adding a track

Tracks are in `src/shared/tracks.js`, one entry each; the comment at the top lists every field. `loadTrack(id)` in track.js builds one and swaps it in (all of track.js's exports are live bindings, so physics, AI and HUD always see the loaded track); `setupRace(humans, trackId)` loads it for you, and the client rebuilds the world and minimap when the track changes.

`controlPoints` are x, z pairs forming a closed loop. Keep corners gentle (roughly 40 to 60 units radius or more) and keep separate parts of the track at least about 110 units apart, or the canyon rims will overlap visually. Obstacles are placed by fraction of the lap.

**Shortcuts:** where they leave and rejoin the main track (lap fractions), their half width, and control points in between. Each end is lined up with the main track automatically, so pick `from` and `to` where the main track is already heading the way the shortcut goes, or it will hairpin. Keep a shortcut at least about 30 units (centre to centre, plus both half widths) from the main track except near its ends. **Ramps:** which route (0 main, 1 the first shortcut), how far along it, and the rows of rubble past the lip. A frame at 80 units per second flies about 110 units, so put a ramp where frames arrive fast and lined up, with that much fairly straight track after it (on a narrow track this matters a lot: `npm test` checks a fast jump on each track's first main-track ramp lands cleanly). **Hazards:** `gardens` and `vents` are patches (from, to as lap fractions; lo, hi across the road), `rockfalls` are spots with a cycle; leave a clear way past each (the tests check), and keep rocks away from bend exits, where the pack is still bunched up. **dryLapSeconds** feeds the fuel-to-finish estimate: measure it with the AI on dry laps, without the shortcut.

After changing a track, run `npm test`: it races every track and fails if a frame doesn't finish (other than being destroyed), nobody jumps or nobody takes a shortcut.

### 7.6 Developer hook

The browser console has `__dev`:

- `__dev.fastForward(seconds)`: runs the simulation without rendering. Use it to test the AI over many laps. For a full headless run, use `npm test` instead.
- `__dev.pods`, `__dev.race`, `__dev.track`: live state.

### 7.7 Music

Each setting has its own playlist in `public/music/playlist.json`: `menu` (main menu, lobby, standings and the Frame Workshop), and one per kind of track: `desert`, `foundry`, `flats`, `stadium`. Which one a race track uses is its `music` field in `src/shared/tracks.js` (both stadiums share `stadium`).

A setting plays its tracks in turn and starts from the next one each time it comes on (saved in the browser), so with two or more tracks you hear a different one each race. A setting with one track loops it. Each play crossfades into the next over 4 seconds, and a change of setting (menu to race) fades across in 1.5. Pausing turns the music down. Going from the menu to the workshop and back carries on where the music was.

**Adding a track** (needs [ffmpeg](https://ffmpeg.org/) on the PATH):

```
node tools/add-music.mjs desert "C:\Music\New desert piece.mp3"
```

Any audio or video file ffmpeg reads works (.mp3, .wav, .mp4 with a soundtrack). It trims silence off both ends (for a clean crossfade), evens the loudness out to match the others (-18 LUFS), saves it as Opus at 80 kbit/s in `public/music/<setting>/` (about 1.8 MB for three minutes) and adds it to the end of that setting's playlist. To take a track out, delete its file and its line in `playlist.json`. To add a setting for a new track, give the track a new `music` name and add tracks with that name. No restart needed, just refresh the page. The .exe carries its files inside, so it needs rebuilding.

### 7.8 Checks

- `npm test`: races every track without graphics, and the LAN race room. A few minutes. First it checks that the simulation (`src/shared`) uses nothing from `src/client`, the page or the clock (`tests/split.test.js`), and that every frame races as it is drawn (`tests/shapes.test.js`), and that a road machine can be taken all the way to a racer (`tests/road.test.js`).
- `npm run test:ui`: opens the game in the Chrome or Edge on this computer, without showing it, and clicks through the menus, settings, the tutorial, a practice race, a cup, the career, a LAN lobby and the workshop. Any error on a page fails it. One part watches a race and its replay, and fails if anything but the simulation changed a frame on the way. A few minutes. `npm run test:ui career` runs one part. `npm run test:ui -- --site` checks the built website instead (after `npm run build:site`).
- `npm run check`: TypeScript reads the JavaScript and reports mistakes such as a misspelt name or a missing value. The code stays plain JavaScript; where it can't work out what something is, a comment (`@param`, `@type`) says so.

- `npm run test:app`: starts the desktop app and checks its saves, the career transfer and closing mid-race.

GitHub runs all of them on every pull request.

## 8. Known limitations

- LAN races have one room: one lobby and one race at a time.
- The host's tuning resets to the defaults when it restarts.
- A player who drops out stays on the grid, driven by the AI, until the race ends.
- A Practice or LAN cup under way isn't saved: it lasts as long as the page (solo) or the host (LAN). Career championships are.
- Damage is not modelled: wrecks are all-or-nothing, and frame contact never wrecks.
- The AI is basic. It doesn't defend its place.
- Walls and rocks go by two circles per frame, the same for every design and a little smaller than it looks, so that no frame finds a track tighter than another: engines and fins can overlap a wall a little. Between frames, fins, wings and what is bolted on don't count and may clip. In the pit lane and just after a respawn frames pass through each other, and a frame that is out of fuel can be driven through.
- Tight corners may show small overlaps in the canyon rim mesh.
- The sound effects are placeholders.
- Music needs Opus in Ogg, which Chrome, Edge and Firefox play; older Safari may not.
- Desert and Foundry Grounds are twisty, with few places long enough to make full use of the afterburner; Salt Flats Grounds is the place for it, if you have the fuel.
- The Mine Tunnel's roof is open timber frames so you can see the frames from above; it has no roof to hit.
- No engine shutdown. The only way to stop is to crash or run dry.

## 9. Roadmap

| Version | Focus |
|---|---|
| 0.1.x | Tune handling and lever feel until they're right. Pick the default scheme and camera. Controller with a hand per engine: on trial since 0.51.0 |
| 0.2 | LAN races: the race runs on the host, players join from their browsers over WebSockets, a lobby to pick frames and ready up, empty slots filled with AI. Done in 0.2.0 |
| 0.3 | Damage model (component integrity, damage from walls, frames, rocks and overstress): done in 0.3.0. Still to come: engine shutdown and restart, more ground marks |
| 0.1.4 | Project split into shared simulation and browser client, served by a Node host. Done |
| 0.1.5 | Frame Factory models in the game. AI frames race the presets, the player races a saved workshop design, grid of 6. Done |
| 0.1.6 | Shared afterburner: lights evenly on both engines, so boosting no longer changes the turn rate. Done |
| 0.1.7 | Overheat flameouts back to per engine. Done |
| 0.1.8 | Loose, visual-only frame movement: engines buck and haul the cockpit, cables droop and go taut. Done |
| 0.1.9 | Steadier engines: they stay pointed along their thrust and on a tighter leash. Done |
| 0.4 | Parts and hulls changing stats: engine size, spacing, tether length, fins and weight done in 0.7.0; intakes, nozzles, coupling, armour and fuel tanks in 0.8.0 |
| 0.5 | Race types and results flow |
| 0.6 | Tournaments: the Canyon Cup, solo and LAN, done in 0.6.0. Still to come: special events, saving |
| 0.7 | Career and sponsorships (single player). Sponsorships done in 0.67.0, whole frames and legendary frames in 0.68.0 |
| 0.17 | Aero: slipstream, hot jet wash and compressor stalls, air brakes, AI drafting. Done in 0.17.0 |
| 0.87 | Hulls: eight makers' hulls in place of the cockpit, plating and rigging slots, trade-ins, saves converted. Done in 0.87.0 |
| 0.88 | More parts in smaller steps: 39 new ones, five more in nearly every slot, from all eight makers. Done in 0.88.0 |
| 0.89 | Rivals on the hulls they look like, with parts to suit their maker and league. Done in 0.89.0. Next: racing it, then the tuning pass |
| 0.92 | Tangled frames: parts that give when shoved, and a kick to get free. Done in 0.92.0 |
| 0.94 | Frames on the ground knock into each other, and flying frames hop over them. Done in 0.94.0 |
| 0.46 | Twenty more parts and eleven new effects. Done in 0.46.0 |
| 0.18 | Parts catalogue: 11 slots, four makers, heat / red line / wear, trims, all unlocked. Done in 0.18.0. Next: credits and the junk shop, then career |
| 1.0 | First full release |

## 10. Free build workshop (`/workshop.html`)

### 10.1 Purpose
Designs a frame from every part, for free. The frame you own is built in the hangar instead (section 5.8.1). The game builds every frame with the same Frame Factory, so a design you save here is the frame you race.

### 10.2 Art direction
**Salvaged military jet engines, hot-rodded by their crews.** This explains why the frames run low-bypass afterburning jets: surplus fighter engines. It also brings hot-rod culture into the look: flame paint, racing numbers, chrome intakes, exposed afterburner nozzles, riveted panels and wear. It's a deliberate move away from the sleek alien frames of the films.

### 10.3 Running
Start the host (`npm start`) and open `/workshop.html` on its address, for example `http://localhost:8080/workshop.html`.

| Control | Action |
|---|---|
| Preset | Load one of the 12 presets, or a kitbash, prototype or formula frame to try. The first six (Redline Special, Desert Surplus, Bluebird, Night Shift, Rustbucket, Copperhead) are the AI pilots' frames. The salvage-yard six (Sharktooth, Cone Ranger, Scrapjack, Hazard Pay, Grey Ghost, Boneyard) show off the scrapped-warplane parts: shock cones, debris screens, shark's mouths, camouflage and hazard stripes |
| Hull and parts | One picker for the hull and one per slot, with the part's maker and a line on what it is. The stats panel lists every fitted part's gains and costs. A Backyard part rolls its stats when you pick it (shown as a gem, fair or a dud) |
| Trim | Fin size and rigging length, plus or minus 10% |
| Randomise | Random hull, parts, trims and paint |
| Copy JSON / Paste JSON | Export or import a frame spec through the clipboard. Pasted specs are checked, and missing or out-of-range values are replaced with safe ones |
| Race this frame | Saves the current design as your frame for the game. Saved in this browser, per host address |
| Load my frame | Brings your saved frame back into the workshop to edit |
| Close-up | Turntable view. Drag to orbit, scroll to zoom |
| Race view | The game's camera height (70 units), with the other presets in formation, to judge readability at race distance |
| Afterburner | Toggle afterburner plumes |
| Auto-rotate | Toggle the turntable spin |

With a controller (`src/client/workshopPad.js`): the left stick or d-pad moves down the settings, and left and right change the one you are on. The right stick turns the frame and L2 / R2 zoom. R1 goes to the view buttons along the top and back, Cross picks, and Circle goes back, to the way out and then out.

### 10.4 Frame spec
A frame is described entirely by a spec object: `parts` (the hull's id and one part id per slot, see `PARTS` in `src/shared/parts.js`), `rolls` (the roll seed of each Backyard part), `trim` (fins and rigging, -0.1 to 0.1), `flaps.ease` and `livery`. The model fields (`engine`, `fins`, `cockpit`, `links`) are worked out from the parts by `applyParts()`, so they always match what is fitted. The fields you set directly are listed once in `SPEC_SCHEMA` (`src/shared/podPresets.js`); `sanitizeSpec()` cleans any spec from storage or the network and fills in the model fields. A spec without `parts` (saved before 0.18.0) gets the nearest parts, and one with a cockpit, plating and rigging (before 0.87.0) the nearest hull.

| Group | Field | Range / options | Meaning |
|---|---|---|---|
| parts | hull, engines ... tank | part ids | One per slot. Unknown ids fall back to the stock part |
| rolls | slot | 1 to 99999 | Seed for a Backyard part's rolled stats, set when it is fitted |
| trim | fins, rigging | -0.1 to 0.1 | Fin size and rigging length, plus or minus 10% |
| body | | A legendary frame's id, or left out | Fixes the paint, the trims and every part but the engines, compressor, cooler and tank (`src/shared/legends.js`) |
| flaps | ease | 0 to 0.3 | How far under its working heat the cooler runs |
| livery | base, accent, trim | Colours | Paint colours |
| livery | pattern | plain, flames, stripes, checker, split, sharkmouth, camo, hazard | Paint scheme. Sharkmouth paints jaws and eyes round each nose (corners show from above); camo uses accent and trim blobs; hazard paints accent chevron bands edged in trim |
| livery | number | 0 to 99 | Racing number, shown in a roundel on top of each engine and the cockpit |
| livery | font | race, stencil | Number style |
| livery | metal | 0 to 1 | Paint from flat to metallic |
| livery | wear | 0 to 1 | Chipped paint, scratches, soot and dust |

### 10.5 How the models are built
- **Engines and cockpits** are lathes: a side-on profile spun around the long axis. The profile sets the nozzle, body, compressor bulge and intake lip.
- **Fins** are 2D outlines given thickness.
- **Paint** is drawn on a canvas per part, as if the part were unrolled. The canvas width runs around the part (the top of the part is at 75% across) and the height runs front (top) to back. Markings are scaled by the part's real circumference and length so numbers and roundels stay in proportion.
- **Makers' looks:** `src/shared/makerLooks.js` decides whose work each piece of a frame is, from its parts: the body, the intake structure, the tank and the surface detail are separate and mix freely. Most parts bring their maker's look; the standard one in a slot takes after the engine's maker, and the stock engine leaves it plain. `engineDress.js` builds what goes on the engines, `makerBodies.js` the cockpits. What they draw also sets drag and weight (section 5.8). To add a maker, give it an entry in each table (`INTAKES`, `MOUTHS`, `TANKS`, `DETAIL`, `BODIES`, `FITTINGS`). `lab` and `coach` are finished looks that no part uses yet; `buildPod(spec, { look: 'lab' })` shows one.
- **Machines nobody designed:** `mash(seed, { target, league, from })` in `src/shared/kitMash.js` makes a one-off for any rating, always the same one for the same seed. Its looks are a recipe of names in `spec.kit` (`kitPieces.js`), and the drawing finds the places. To let it use a new piece, add it to `PIECES_BY`; a cockpit with a flat roof can have a spot in `ROOFS`. `npm run test:ui -- workshop` builds a hundred and fails if one is unsound or too wide.
- **Kitbashed frames:** `src/shared/kitbash.js` lists frames put together by hand from the pieces, one entry each: a cockpit, what goes on each engine (the two can differ, in shape and paint) and what is bolted on where. A spec with `kit: 'id'` is drawn as one. Its parts decide what it does, and its cockpit, intakes and tanks what it is to the air (section 5.8). The makers' **prototypes** are in the same file (`PROTOTYPES`) and drawn the same way; a works drive lends you its maker's, and rivals fly them in the middle leagues. So are the **formula frames** (`FORMULA`, drawn in `formulaBodies.js` and `formulaTeams.js`). Each prototype and formula frame is a hull of the same id in `parts.js`, and a formula hull is drawn as its frame whatever engines it has. `KITS` in `racers.js` gives every racer a machine of their own, by number, and `machines.js` says what they fly in a league it is too old for. To make another, add an entry; the cockpits are in `kitBodies.js`, `yardBodies.js` and `factoryBodies.js`, the engine pieces in `kitEngines.js` and `moreIntakes.js`, and the rest in `kitBits.js` and `moreBits.js`, next to the makers' own. A new cockpit also needs a line in `FAMILY` in `cockpitTrim.js`, which says whose inside it has, and one in `MADE_OF` in `shapes.js`, which says what it is made of. Then run `node tools/shape-cards.mjs`. Frames are as wide as the tracks can take: `npm run test:ui -- workshop` fails if a racer's is wider than the widest preset.
- **Links** are anchored to points on each part. `updateLinks()` keeps them attached while the parts bob independently.
- **Reflections** come from a generated room environment map, which makes chrome and metal read properly.
- `PodFactory` (`src/client/podFactory.js`) is used by both the game and the workshop. `buildPod(spec, { textureSize })` returns the frame group plus handles for engines (exhaust, flame, reverser buckets, cooling vents, material), the cockpit, rest positions, the links group, `updateLinks()` and `dispose()`.
- **Performance:** the game builds liveries at 512 pixels wide, against 1024 in the workshop close-up. Both engines share one painted texture, and nozzle petals are merged into one mesh. What is built onto an engine is merged into one mesh for each of a few shared materials, coloured by vertex, and the small detail is left out past 70 units from the camera. With six different kitbashed frames at the start of a race on Desert that is about 180,000 triangles a frame (210,000 with the six heaviest) against 80,000 without the makers' looks, in about the same number of draw calls (372 to 399 against 385). Not measured on a real graphics card.

### 10.6 Known limitations
- Every part changes handling (section 5.8). Makers' styles show on the hull, intakes, tanks, engine detail and air brakes; nozzles and fins are still the same shapes for everyone. The cockpit view's inside goes by the maker of the frame's cockpit.
- At race distance, numbers and fine markings can't be read. Outline, colour, fins and flames carry the identity.
- Fins are placed by formula, so some part combinations can look odd.

## 11. Version history

See `CHANGELOG.md`.

## 12. Licence

The code is MIT. See `LICENSE`. Anyone may use, copy, modify and share it, provided the copyright and licence notice are kept.

The music, the icon and logo, and the game's name are not covered. See `LICENSE-ASSETS.md`.

Licences of the software inside the game are in `public/notices.txt`, which every build carries and the Credits tab (How to play) links to. Update it when a dependency or the music changes.

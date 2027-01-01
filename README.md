# HUSH

A multiplayer VR horror game for Meta Quest 2 and 3 where your arms are your legs. It runs in the headset's browser from a URL.

It used to be called Hollowreach. The repository, the address of the running game and the names under which progress is saved still say so: changing those would cost players their progress, or move the game to another address.

2 to 10 gorillas each carry a lantern round their neck. One of them, picked at random, becomes *the Hush* and hunts by it. It has three and a half minutes to kill everybody. Relight the relays, bring ember cells to a gate and get out when it opens, or simply outlive it. Once a minute, everybody shows through the walls for a few seconds. Whoever is out goes to the lobby and watches the rest on a screen, through the eyes of the Hush and of a survivor.

That is *Hunt*. There are three other games to vote for in the lobby, on any map, by day or in horror mode:

- **Infection.** It starts with one monster. Whoever is killed comes back a moment later as another one, in the monster skin they have chosen and with its power, and hunts the rest. That goes on until nobody is left, or until time runs out and whoever is still alive has won. There are no relays or gates. If the only monster leaves, somebody else takes its place. Best with four or more.
- **Shapeshifter.** The monster starts among you and looks like one of you: like itself, or, with X, like anybody else. With A it shows its true shape, for eighteen seconds at most, and only then can it grab. It cannot light relays. Best with three or more.
- **Flee the Monkey.** Six computers stand about the map, as far apart as they can be (never less than about 45 metres on foot). Hack any five of them, and two exits at opposite ends of the map get power; the sixth is there so that the monster gains nothing by sitting beside one. It is played on bigger versions of the five maps, which no other game uses: new blocks north and south of the laboratory, three more caverns on either side of the mines, a department store and a car park at the ends of the shopping centre, another wood beyond the cliffs on both sides of the forest, and a good deal more of the Backrooms. Put a hand on a keyboard to hack: 64 seconds alone, 32 for two, 20 for three, and no more than three at one. What has been done stays done. Every few seconds a circle comes up with a red needle going round: pull a trigger while it is in the white. The further the computer has got, the faster the needle goes and the narrower the white is; the circles do not come more often. Too early, too late or walked away from, and the screen goes red, everybody hears it, the computer is stuck for three seconds and glows red for the monster, through the walls. A computer that is done is green. An exit has a light over it: red while it is locked, yellow with power, green once it is open. Opening one takes twelve seconds with a hand on the panel beside it, in one go, with an alarm going; it stays open, and whoever goes through is out. No monster has any powers in this game, and no mimic is sent out: all four are the same but for their looks. The monster has a fist here: a hand closed with the trigger and swung at somebody knocks them out for seven and a half seconds. They fall, and can do nothing until it is over; whoever has just got up cannot be struck again for a second and a half. It can floor as many as it gets to, but only ever hold one. It does not tear anybody apart in this game: it carries whoever it picks up to one of eight freeze pods, which shine through the walls while it has somebody in its hand, and it has 25 seconds for that. Both see the clock. Whoever is held can bring it down by mashing the triggers: every pull takes a fifth of a second off it, at most ten a second count, so that a determined gorilla is out in nine or ten seconds. They burst out of its hand and cannot be touched for two and a half seconds. Letting go of somebody and grabbing them again does not start a new clock. A minute in pods, all told, kills; what somebody has frozen they do not get back. One can see it happen: whoever is inside can still hammer on the glass and wave, but ice climbs from their hands to their head, their arms grow stiff, frost grows in ferns over the glass and over their own eyes, and at the end they stand there as a statue for a moment before it cracks and bursts. Anybody else can get them out by holding the yellow handle for three seconds, and sees through the walls where they are and how long they have left. A round lasts fifteen minutes, and then the monster has won. The spare computer still pays when the exits have power already. Try it alone under *Explore*: *Flee: runner* (with a dummy to get out of a pod) or *Flee: monster* (with dummies to put in).

Five maps: an abandoned laboratory, underground mines, a shopping centre, a dark forest, and the Backrooms, a compact maze of corridors and doorframes made for juking. Each can also be voted for in *horror mode*: thick fog and long blackouts that blind the runners but not the Hush, which sees half as far as by day, footsteps and other noises with nobody making them, someone standing in the dark while the power is out (each player sees that about once a game, and in one game out of three never), and a Hush that makes no sound while it moves slowly. Runners carry a weak flashlight.

There are two careers. Runner XP comes from surviving, relays, cells and escapes, and opens up hats, fur and lantern lights. Monster XP comes from kills alone, 100 each, and every monster level up to the eighth brings a new skin for the Hush. Three of the levels bring a whole new body as well: Latchjaw at level 4 (10 kills), Deadfall at level 6 (24 kills) and Choir at level 8 (50 kills). Each has its own power. The Hush, in all its skins, rushes (A) and sends a mimic (B). Latchjaw shoots out its tongue, straight to where it looks and fourteen metres far, or up to the nearest wall or closed door: it follows nobody, but whoever it passes within half a metre of is wrapped up, reeled in and held for five seconds. Deadfall sees in the dark for twelve and a half. Choir screams for seven and a half (A), and can again a minute after it has stopped: everybody on the map hears where from, and whoever pushes themselves along meanwhile leaves red images behind, brighter the faster they go, which only Choir sees, through walls as well. Whoever keeps still leaves none. Once per scream it can come up out of one of them (B): the one it stretches its right arm out to, or else looks at, turns white, after a second and a half of warning. All of it can be seen in the showroom, through the door in the east wall of the lobby: the monsters in a dark gallery on the left, furs, hats and lantern lights in the hall on the right, each with a plate that says whether it is yours or how to get it. Beside the Hush, Latchjaw, Deadfall and Choir stands a board that says what it is and what its powers do; the wardrobe says the same about whichever monster is pointed at (`ABOUT` in `shared/rules.js`, with the numbers taken from the rules). Whoever you walk up to wakes and looks at you.

## Play it on a headset

You need Node 20 or newer. WebXR only works over HTTPS, so pick one of these.

**On your own Wi-Fi (quickest)**

```bash
npm install
npm run build
npm run start:lan
```

Open the `https://192.168.…:8443` address it prints in the Quest browser. The certificate is self-made, so the browser warns once: choose Advanced, then Proceed.

**A public link that works on any Wi-Fi**

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/neofjohns-svg/hollowreach)

Sign in, confirm, and open the `https://….onrender.com` address it gives you in the Quest browser. `render.yaml` uses the free plan: the game sleeps when nobody is playing, and forgets everybody's progress when it does. Every player's browser therefore keeps a sealed copy of their own, which the server takes back the next time (clearing the browser's data loses it). `SAVE_KEY` is what the copies are sealed with; Render makes one up by itself.

Any other host that runs a Docker container with WebSockets works too. Keep `/data` on a persistent disk to save progress. Run a single instance: rooms live in memory.

Adding a room code to the address (`https://your-host/ABCDE`) joins that room on entering VR.

**Trying the monster alone**: create a private room, choose *Explore maps or try the monster*, then *As the monster*. Practice dummies run, can be grabbed, and come back.

**Testing alone**: create a private room, then start bots with its code (add the address as shown if you used `start:lan`, or `wss://your-host/ws` for a hosted game):

```bash
npm run bot -- ABCDE 3 wss://localhost:8443/ws
```

## Controls

| | |
|---|---|
| Hands | Push off anything solid to move. There is no walking stick |
| Right stick | Turn (snap 30/45/60, smooth or off) |
| Menu button (three lines, left hand), or click the left stick | Menu |
| Trigger, grip, X / A | Close the index finger, the broad finger, the thumb |
| Y | Mute your microphone |
| Side grips | The Hush: grab someone. The other hand pulls off the head or an arm, tears them in half at the waist, or twists the head to snap the neck. Only the head and the neck kill at once: whoever loses anything else has a minute to live, halved by every further part, and can crawl away on what is left |
| Trigger, in menus | Choose |
| B | Flashlight on and off. In front of the lobby screen: next survivor. The Hush: send a mimic |
| A | The monster's power: rush, tongue or dark eyes. The shapeshifter: show yourself, and hide again |
| X | The shapeshifter: look like the next player |
| Triggers, again and again, while the monster holds you (Flee the Monkey) | Break free sooner |
| Side grips, with *Grip to climb* on (Settings, Movement) | Hold on to the wall or ledge your hand is at |

## How it is put together

| Folder | |
|---|---|
| `shared/locomotion.js` | Arm locomotion. Tunables are in `DEFAULTS` at the top |
| `shared/collision.js` | Convex primitives, swept spheres that cannot tunnel |
| `shared/mapkit.js`, `shared/maps/` | Levels as code; colliders and visuals come from the same data |
| `shared/rules.js` | Round rules, roles, cosmetics, challenges |
| `scripts/gorilla.js`, `scripts/hush.js`, `scripts/latchjaw.js`, `scripts/deadfall.js`, `scripts/choir.js`, `scripts/beast.js`, `scripts/sculpt.js` | Sculpt the players, the Hush and its other bodies: one smooth skin each, with bone weights and soft shadows, baked at build time |
| `server/ways.js` | Waypoints through every map, worked out by the build, so that finding a route costs the server next to nothing |
| `client/ear.js`, `client/hearing.js`, `assets/ear` | The speech recogniser, and the thread it runs on. Model: k2-fsa, Apache 2.0; runtime: ONNX Runtime Web, MIT |
| `client/album.js`, `shared/sense.js` | New sentences out of words that were said; what kind of thing a phrase is, and which kind suits which moment |
| `server/games.js` | The other ways to play (infection, shapeshifter), and what each kind of monster can do |
| `server/choir.js` | Choir: who leaves images while it screams, where there is room for it to come up |
| `client/choir.js` | The same on the headsets: the images, pointing at one, the place it comes up |
| `client/scream.js` | The scream and its two companions, rendered from nine throats by the browser's audio engine |
| `shared/maps/more/` | What is built on to each map for Flee the Monkey. Those bigger maps are separate files (`lab-big` and so on), fetched only when somebody votes for it |
| `server/punch.js` | The monster's fist: whether a blow was one, and being out cold |
| `server/flee.js`, `shared/flee.js`, `client/flee.js`, `client/pods.js` | Flee the Monkey: who hacks what and whether they were in time, and who is in which freeze pod; where computers, pods and exits are; how all of it looks |
| `client/struggle.js` | In the monster's hand: the clock, mashing the triggers, and how a body wrenches about |
| `client/frost.js` | The cold: ice that grows over glass and eyes, mist, breath, and pieces of ice |
| `client/flesh.js` | Latchjaw's tongue, and what holds a skin on while it is torn off |
| `scripts/moor.js` | Finds whatever hangs in the air in a map, and fastens it |
| `server/gaze.js` | Where the mimic looks, and how its head gets there; learned from whoever it copies |
| `server/talk.js` | What the mimic remembers of what people say, and what it says when |
| `server/mimic.js`, `shared/lines.js`, `client/mimic.js` | The mimic: how it finds its way and moves like whoever it copies; which stretches of speech are worth repeating; how its skin comes off |
| `shared/fitness.js`, `shared/maps/detail/fitness.js`, `client/fitness.js` | The gym off the lobby: treadmills that carry you, weights to lift and throw, a pull-up bar, and the scores. The server keeps one per room; whoever plays alone keeps their own |
| `shared/maps/detail/showroom.js`, `client/showroom.js` | The showroom: a stand for everything in `SHOP`, laid out from the lists themselves, and the figures on them |
| `client/shade.js` | Whatever it is that runs past in the forest |
| `shared/ragdoll.js` | Somebody hit by a weight: how they fall, and lie |
| `scripts/lurker.js`, `client/eerie.js` | Whoever stands at the edge of the fog while the lights are out, and the rest of horror mode: power cuts and noises. All of it is worked out on each headset by itself, so everybody has their own |
| `shared/ape.js`, `client/ape.js` | The skeletons, and how they bend the skins |
| `server/` | Rooms, round logic, movement and tag validation, voice relay, profiles |
| `client/` | WebXR loop, rendering, audio synthesis, voice, in-headset UI |
| `scripts/bake.js` | Bakes lighting into vertices at build time |

Movement runs on the headset (anything else would add network delay to every push) and the server checks every pose for speed, walls, doors, arm length and hovering. Tags, objectives, rewards and purchases are decided on the server.

The locomotion technique follows the approach popularised by Gorilla Tag, whose locomotion code Another Axiom published under the MIT licence. This is an independent implementation. All geometry, textures, characters and sounds are generated by code in this repository.

## Tests

```bash
npm test
```

```bash
npm run test:e2e
```

`npm test` covers physics, maps, server and anti-cheat. `test:e2e` plays the built game in Chromium with Meta's Immersive Web Emulation Runtime in place of a headset; it needs Playwright with Chromium. `node test/e2e/perf.mjs lab` prints the render cost of a map, and `node test/load.mjs` measures a full 10-player room.

## Data and privacy

`data/profiles.json` holds progress under hashed tokens. `data/reports.jsonl` holds player reports for you to review; nothing reads it automatically. Voice is relayed live and never stored. Names are generated, not typed. If you open this to the public, someone needs to review reports, and you should check the age and privacy rules that apply to you.

Settings: `PORT`, `DATA_DIR`, `TRUST_PROXY=1` (behind a proxy, so per-address limits see real addresses), `TEST_CODE` (another code for *Enter code* in the wardrobe, digits only: whoever knows it can own everything, or nothing, for as long as they like, without touching what they have earned).

## Needs checking on a real headset

See [HEADSET_TESTS.md](HEADSET_TESTS.md).

## Voices and the mimic

The monster can send a mimic that repeats things players have said, and, from players who allow it, says things they never said. This is what happens to those sounds:

- Each headset listens to its own microphone and marks short phrases that were spoken clearly and calmly. A small speech recogniser (`assets/ear`, about 7 MB, fetched once when voice chat is switched on) works out what kind of thing each phrase is, a moment after the phrase itself has been kept: asking where somebody is, calling for help, small talk. It runs inside that player's headset. The words themselves never leave it; the server is told the kind, one of fifteen, and nothing more.
- The server keeps the marked phrases (at most eighty per player, a few seconds each) in memory. With each it keeps who heard it, how far away the others were, and what kind of thing one of them had said just before. When it is full, a new phrase replaces the worst one of whatever kind there is most of. Everything else is forgotten within seconds. Nothing is written to disk or sent anywhere but to players in the same room.
- Whoever switches voice chat on is asked once whether the monster may use their voice, before anything of it is kept. The answers are "Yes, it may" and "Leave game": there is no playing with voice chat on and saying no. *Settings, Sound, Ask me again about my voice* takes the yes back, deletes everything at once, and asks again. Playing without voice chat, nobody is asked, and nobody's voice is used.
- After a yes, the headset also cuts single words out of what its owner said, joins them to new sentences, and checks that they can be understood. Like the rest, it is off until the player has said yes. Only sentences from a fixed list can come of it (`PLANS` in `client/album.js`: "wait, it's me", "come here, look"). It is a cut-up of real recordings, not an imitation: there is no model of anybody's voice, and nothing that could be made to say anything else. Finished sentences (at most forty-eight) go to the server under the same rules as the phrases above; the words stay in the headset's memory until the game is closed or the setting is switched off.
- Phrases and sentences are kept from one round to the next, for as long as the player stays in the room. They are deleted when the player leaves, when they are reported often enough to be silenced, and at once when they take their yes back. Without it, or with voice chat off, nothing is kept, and the recogniser is not even fetched.
- Whoever has muted a player does not hear them from a mimic either.
- It does not parrot. What somebody has said themselves or heard is not used on them for 45 seconds (25 if it has had nothing else to say for a while), and never twice within minutes. When spoken to, it looks first for what the copied player once answered to the same kind of thing, then for something that generally fits, and otherwise says nothing. It waits until people have finished (somebody who never does it cuts short after a few seconds), usually stops when talked over, and is quiet while the player it copies can be heard near by (`server/talk.js`).
- If it stays silent: give it a minute, turn on voice chat on the web page before entering VR, talk for a bit in the lobby, and look at the room menu while exploring, which says how many things it can say. *Settings, Sound* has a voice check: a level, how many lines the mimic knows, and what was understood (shown to nobody else). What the recogniser takes for small talk is only repeated when there is nothing better. Alone in Explore, where there are only dummies to look like, the mimic uses the words of whoever is there. Once voice chat has been switched on, *Enter VR* switches it on again by itself, as long as the browser still allows the microphone.

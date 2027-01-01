// Game rules and tunables shared by client and server. The server is the authority.
import { rng, hashStr } from './math.js';

export const RULES = {
  minPlayers: 2, maxPlayers: 10,
  countdown: 8, headStart: 14, roundTime: 210, revealEvery: 60, revealFor: 5, benchAfter: 2.6, results: 14, graceDisconnect: 30,
  relayTime: 5, relayReach: 0.42, cellReach: 0.55, deliverReach: 1.9, extractReach: 1.9, extractTime: 2,
  // the Hush: grab with one hand, take the head off with the other
  grabRadius: 0.8, grabCooldown: 0.8, holdMin: 0.45, holdMax: 8, ripSpread: 0.75, ripPull: 0.6, snapTwist: 1.3, bleedFor: 60, ripPause: 2.6, dummies: 5, dummyBack: 5, voiceRange: 16, interestRange: 45,
  ability: { duration: 4.5, cooldown: 22, boost: 1.3 },
  // the monster's fist: in which games it has one; how long a blow puts somebody out, and how long they cannot be struck again once they are up (s); how fast a fist has to move past its own head (m/s, and its arms are twice as long), how near it has to come, and how soon it can strike again
  punch: { games: ['flee'], out: 7.5, up: 1.5, speed: 4.2, reach: 0.55, again: 0.5 },
  // Latchjaw's tongue: a shot, straight to where it looked. How far it goes (m), how fast (m/s), how close to somebody's body it has to pass; how long it then holds them, how long it takes to get them there, how far in front of its face; and how long until the next, or after a miss
  tongue: { reach: 14, fast: 24, wide: 0.5, hold: 5, reel: 1.25, near: 1.55, cooldown: 16, miss: 6 },
  // Deadfall's eyes: twelve and a half seconds of seeing in the dark
  sight: { duration: 12.5, cooldown: 27 },
  // Choir's scream (s), and how long until the next once it is over. What it costs the others to get about meanwhile: from what pace on (m/s, measured over this many seconds) they leave images, what pace counts as flat out, how long after a hand last pushed off something, how far they must have got from where they were still (m);
  // how far apart the images are (m), how often at most (s), how long each stays and how long it then takes to fade (s), and how many there can be at once
  scream: { duration: 7.5, cooldown: 60, slow: 0.95, over: 0.33, fast: 6, push: 1.2, start: 0.45, gap: 0.5, every: 0.15, stay: 1.5, fade: 1.2, most: 30 },
  // coming up out of one: how long everybody is warned (s), how far to the side of where they point it may be at most (radians), how far from the image there may be room (m), and how long after it has faded the word may still come (s): the one that is pointed at stays that long
  encore: { warn: 1.5, aim: 1.1, room: 2.2, late: 1.8 },
  // Flee the Monkey. A round (s) and the head start; how long a computer takes one, two and three people together (s), and how many can be at one; how many there are, and how many have to be hacked; how near the middle of the keyboard a hand has to be (m), and where that is: how far in front, how high; how long a hand may slip off (s);
  // the circle, at a computer nobody has touched and at one that is nearly done (it gets faster and narrower in between, but does not come more often): once round (s), how much of it is white, where the white may begin, when the first comes and how long between two (s of hacking), how long it is there before the needle starts (s), and how much later than the white an answer may still arrive (ms); how long a computer is stuck after a mistake, and how long the monster sees where it was (s)
  // the exits: how long it takes to open one (s), how near the panel a hand has to be and how high that is (m)
  flee: { time: 900, start: 15, one: [0, 64, 32, 20], most: 3, pcs: 6, need: 5, reach: 0.36, keys: [0.37, 0.58], slip: 0.45, check: { spin: [1.7, 1.2], white: [0.15, 0.125], from: [0.38, 0.8], first: [3, 6], every: [5, 10], ready: 0.6, late: 450 }, jam: 3, shown: 6, door: 12, padReach: 0.34, padUp: 0.95,
    // in the monster's hand: how long it can hold somebody (s); what every pull of a trigger takes off that (s), how many pulls a second count at most, and how many may come at once; for how long after it has let go of somebody the clock is still the same one (s); how long whoever broke out is left alone (s), and how they are thrown clear: away from it and up (m/s)
    hold: { time: 25, pull: 0.2, most: 10, burst: 6, same: 10, safe: 2.5, out: 3, up: 2.6 },
    // the freeze pods: how many there are; how long anybody can be in them, all told (s); how long somebody else has to hold the handle to get them out (s), how near their hand has to be and where the handle is: how far in front, to the side, how high; how near the middle a monster has to bring whoever it holds (m); how long they are left alone once out (s); what a first catch earns a monster, and getting somebody out a runner
    pods: { many: 8, time: 60, free: 3, reach: 0.38, grip: [0.57, 0.49, 0.85], near: 1.2, head: 0.95, safe: 2.5, slot: 230, xp: 40, saved: 60 } },
  // infection: how far from everybody alive a new monster comes up (m)
  rise: { clear: 12 },
  // the shapeshifter: how long it can show itself, how long before it can again, and before the next disguise
  shift: { show: 18, cooldown: 15, again: 0.9 },
  // the mimic: how long it has to be let near somebody (stay, within `near` metres; `away` breaks it off), how long it takes to tear its skin off (turn), and to drag them (at most). start: how far off it appears; life: when it gives up, and fades away (fade: over how long); slap: how fast a hand sees through it (m/s); slur: how slowly it says its last words
  mimic: { slot: 240, first: 12, cooldown: 32, again: 6, start: [13, 34], life: 45, fade: 2.6, near: 2.1, away: 2.9, stay: 1, turn: 4.15, drag: 7, slap: 2.4, slur: 36, lines: 80, made: 48, stale: 45000, tape: 12 },
};
/** Once a minute of the hunt everybody shows through the walls, to everybody. 1 as it starts, fading to 0; 0 the rest of the time. Both ends work it out from the clock. */
export const revealed = (now, huntAt) => { const t = (now - huntAt) / 1000; if (!(t >= RULES.revealEvery)) return 0; const s = t % RULES.revealEvery; return s < RULES.revealFor ? 1 - s / RULES.revealFor : 0; };
/** Role movement profile. The monster is twice the size, with twice the reach. `pace` caps how fast those arms can carry it, so that a runner still has a chance. */
export const ROLES = {
  runner: { size: 1, boost: 1 },
  monster: { size: 2, boost: 1.04, pace: 6.0 },
  shifter: { size: 1, boost: 1 }, // the monster, in disguise
};
/** The ways to play. Any of them on any map, by day or in horror mode. */
export const GAMES = { hunt: { name: 'Hunt' }, infection: { name: 'Infection' }, shifter: { name: 'Shapeshifter' }, flee: { name: 'Flee the Monkey', plain: true } }; // plain: no monster has any powers in it, whichever it is
/** How long a round of it is, and how long everybody has before the monster may start (s). */
export const roundTime = (game) => (game === 'flee' ? RULES.flee.time : RULES.roundTime); export const headStart = (game) => (game === 'flee' ? RULES.flee.start : RULES.headStart);
/** Has somebody got this? P: what a player knows of themselves. test: they have used the code, and own everything for now, or nothing. */
export const has = (P, kind, id) => { const it = Object.hasOwn(SHOP, kind) && Object.hasOwn(SHOP[kind], id) && SHOP[kind][id]; if (!it) return false; if (P.test === 'all') return true; const free = kind === 'hush' ? it.level <= 1 : it.price === 0; return free || (P.test !== 'none' && (kind === 'hush' ? P.hush.level >= it.level : P.owned.includes(`${kind}:${id}`))); };
/** What a monster can do depends on which one it is: the first with A, the second, if there is one, with B. */
export const powersOf = (look, game) => GAMES[game]?.plain ? [] : ({ latchjaw: ['tongue'], deadfall: ['sight'], choir: ['scream', 'encore'] }[HUSHES[look?.hush]?.body] || ['rush', 'mimic']);
/** Where the head of somebody is whom the tongue has: where it caught them, then in front of its face, off the ground and swaying. t: seconds since. */
export const tongueHead = (head, yaw, from, t) => { const T = RULES.tongue, u = Math.max(0, Math.min(1, (t - 0.16) / T.reel)), k = u * u * (3 - 2 * u), s = Math.sin(t * 2.3) * 0.05 * k, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, to = { x: head.x + f.x * T.near - f.z * s, y: head.y - 0.12 + Math.sin(t * 3.1) * 0.03, z: head.z + f.z * T.near + f.x * s }, up = Math.sin(Math.PI * u) * 0.3; return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k + up, z: from.z + (to.z - from.z) * k }; };
export const relaysNeeded = (runners) => Math.min(5, 2 + Math.ceil(runners / 2));
export const cellsNeeded = (runners) => Math.min(3, 1 + Math.floor(runners / 3));

export const levelFor = (xp) => Math.floor((1 + Math.sqrt(1 + xp / 62.5)) / 2);   // inverse of xpForLevel
export const xpForLevel = (l) => 250 * l * (l - 1);

// ---- cosmetics: purely visual, never gameplay.
export const HATS = {
  none: { name: 'No hat', price: 0, level: 1 }, acorn: { name: 'Acorn Cap', price: 120, level: 1 }, cone: { name: 'Road Cone', price: 180, level: 2 },
  mushroom: { name: 'Toadstool', price: 260, level: 3 }, miner: { name: 'Pit Helmet', price: 340, level: 4 }, topper: { name: 'Tall Topper', price: 480, level: 5 },
  sprout: { name: 'Sprout', price: 600, level: 7 }, crown: { name: 'Tin Crown', price: 1000, level: 10 },
};
/** Fur. fx: 'veins' = near-black fur split by glowing cracks of colour c. Ids are stored in profiles, so they never change. */
export const BODIES = {
  coal: { name: 'Coal', price: 0, level: 1, c: [0.05, 0.05, 0.056] }, silver: { name: 'Silverback', price: 0, level: 1, c: [0.3, 0.31, 0.33] }, clay: { name: 'Rust', price: 0, level: 1, c: [0.36, 0.12, 0.05] }, moss: { name: 'Moss', price: 0, level: 1, c: [0.13, 0.22, 0.08] },
  slate: { name: 'Slate', price: 0, level: 1, c: [0.12, 0.17, 0.26] }, plum: { name: 'Purple', price: 100, level: 1, c: [0.3, 0.05, 0.6] }, sand: { name: 'Sand', price: 100, level: 2, c: [0.55, 0.38, 0.17] }, lime: { name: 'Lime', price: 150, level: 2, c: [0.34, 0.62, 0.07] },
  teal: { name: 'Teal', price: 200, level: 3, c: [0.03, 0.36, 0.34] }, brick: { name: 'Cherry', price: 200, level: 4, c: [0.52, 0.03, 0.05] }, rose: { name: 'Bubblegum', price: 300, level: 5, c: [0.8, 0.22, 0.45] }, snow: { name: 'Snow', price: 400, level: 6, c: [0.72, 0.76, 0.82] },
  ink: { name: 'Midnight', price: 700, level: 8, c: [0.02, 0.03, 0.13] }, frost: { name: 'Frostbite', price: 900, level: 8, c: [0.25, 0.75, 1], fx: 'veins' }, toxic: { name: 'Toxic', price: 1100, level: 9, c: [0.35, 1, 0.1], fx: 'veins' }, magma: { name: 'Magma', price: 1300, level: 10, c: [1, 0.3, 0.03], fx: 'veins' },
};
export const FLAMES = {
  ember: { name: 'Ember', price: 0, level: 1, c: [1, 0.62, 0.25] }, mint: { name: 'Mint', price: 150, level: 2, c: [0.4, 1, 0.7] }, sky: { name: 'Sky', price: 150, level: 2, c: [0.4, 0.75, 1] },
  rose: { name: 'Rose', price: 300, level: 4, c: [1, 0.4, 0.6] }, violet: { name: 'Violet', price: 450, level: 6, c: [0.7, 0.45, 1] }, moon: { name: 'Moonlight', price: 800, level: 9, c: [0.9, 0.95, 1] },
};
/** The Hush's skins. Not for sale: each comes with a monster level, and those come with kills. body: one of its other bodies (BEASTS), if not its own; hide: colour laid over its own; mark: blotches, if any; bone; eye; vein: how brightly its veins burn; wet. Ids are stored in profiles, so they never change. */
export const HUSHES = {
  hush: { name: 'The Hush', level: 1, hide: [1, 1, 1], mark: [0, 0, 0], bone: [1, 1, 1], eye: [1, 0.12, 0.05], vein: 0, wet: 1 },
  drowned: { name: 'Drowned', level: 2, hide: [1.1, 3.6, 4.2], mark: [0.012, 0.075, 0.07], bone: [0.6, 0.95, 0.9], eye: [0.12, 0.85, 1], vein: 0, wet: 2.4 },
  rotten: { name: 'Rotten', level: 3, hide: [3, 4.6, 1.1], mark: [0.13, 0.065, 0.012], bone: [0.85, 0.9, 0.5], eye: [0.55, 1, 0.08], vein: 0, wet: 1.5 },
  bled: { name: 'Bled White', level: 4, hide: [11, 10.5, 9.8], mark: [0.3, 0.035, 0.03], bone: [0.34, 0.28, 0.27], eye: [1, 0.05, 0.05], vein: 0, wet: 0.8 },
  flayed: { name: 'Flayed', level: 5, hide: [10, 1.5, 1.3], mark: [0.34, 0.2, 0.14], bone: [1.25, 1.1, 0.95], eye: [1, 0.72, 0.2], vein: 0, wet: 3 },
  cinder: { name: 'Cinder', level: 6, hide: [0.45, 0.4, 0.4], mark: [0, 0, 0], bone: [0.22, 0.17, 0.16], eye: [1, 0.36, 0.04], vein: 1, wet: 0.5 },
  nightmare: { name: 'Nightmare', level: 7, hide: [0.8, 0.45, 2.6], mark: [0.02, 0.004, 0.05], bone: [0.4, 0.3, 0.75], eye: [0.62, 0.14, 1], vein: 0.9, wet: 1.4 },
  latchjaw: { name: 'Latchjaw', body: 'latchjaw', level: 4, hide: [1, 1, 1], mark: [0, 0, 0], bone: [1, 1, 1], eye: [1, 0.36, 0.1], vein: 0.16, wet: 1.5 },
  deadfall: { name: 'Deadfall', body: 'deadfall', level: 6, hide: [1, 1, 1], mark: [0, 0, 0], bone: [1, 1, 1], eye: [0.72, 0.95, 1], vein: 0, wet: 1 },
  choir: { name: 'Choir', body: 'choir', level: 8, hide: [1, 1, 1], mark: [0, 0, 0], bone: [1, 1, 1], eye: [1, 0.2, 0.06], vein: 0.22, wet: 2 },
  king: { name: 'The Old King', level: 8, hide: [0.7, 0.55, 0.4], mark: [0.16, 0.095, 0.018], bone: [1.7, 1.1, 0.24], eye: [1, 0.86, 0.5], vein: 0.5, wet: 1.6 },
};
export const hushOf = (look) => HUSHES[look?.hush] || HUSHES.hush;
/** What the four monsters are and what each can do, for the wardrobe and the showroom. Every number comes from the rules above. powers: which button, what it is called, what it does, when it is ready again. */
export const ABOUT = (({ ability: a, mimic: m, tongue: t, sight: s, scream: c, encore: e }) => ({
  hush: { what: 'An old skull on arms far too long for it. Fast, and rarely alone.', powers: [
    { is: 'rush', b: 'A', name: 'Rush', text: `Move ${Math.round((a.boost - 1) * 100)}% faster for ${a.duration} seconds.`, again: `ready again after ${a.cooldown} s` },
    { is: 'mimic', b: 'B', name: 'Mimic', text: `Send out a copy of one of the runners: same fur, same name, same voice. It catches somebody and drags them to you, or fades away after ${m.life} seconds.`, again: `ready again ${m.cooldown} s after it is gone` }] },
  latchjaw: { what: 'Broad, heavy and mostly teeth. What its hands cannot reach, its tongue can.', powers: [
    { is: 'tongue', b: 'A', name: 'Tongue', text: `Shoot your tongue straight to where you look, up to ${t.reach} metres. It follows nobody, so aim well. Whoever it hits is pulled in front of you and held for ${t.hold} seconds, so that you can grab them.`, again: `ready again ${t.cooldown} s after it lets go, ${t.miss} s after a miss` }] },
  deadfall: { what: 'A cracked skull under dead branches. Hiding in the dark does not help.', powers: [
    { is: 'sight', b: 'A', name: 'Dark eyes', text: `See far into the dark for ${s.duration} seconds. Best in the horror maps, where a monster otherwise sees very little, and when the lights go out.`, again: `ready again after ${s.cooldown} s` }] },
  choir: { what: 'Its head opens like a flower, and the whole map hears what comes out.', powers: [
    { is: 'scream', b: 'A', name: 'The Scream', text: `For ${c.duration} seconds, whoever runs leaves red images that only you see, even through walls. Whoever keeps still leaves none.`, again: `ready again ${c.cooldown} s after it ends` },
    { is: 'encore', b: 'B', name: 'Encore', text: `Point your right arm at a red image until it turns white, then press. ${e.warn} seconds later you come up out of it. Anyone close to it is warned.`, again: 'once per scream' }] },
}))(RULES);
/** The same for any skin: most of them are the Hush in other colours, and can do what it can. */
export const aboutOf = (id) => ABOUT[HUSHES[id]?.body] || ABOUT.hush;
/** A text in lines no wider than w. wide(s): how wide a stretch of it is. */
export const fold = (text, w, wide) => { const l = []; let s = ''; for (const q of text.split(' ')) { const t = s ? `${s} ${q}` : q; if (s && wide(t) > w) { l.push(s); s = q; } else s = t; } if (s) l.push(s); return l; };
export const KILL_XP = 100; const STEPS = [0, 200, 500, 1000, 1600, 2400, 3500, 5000];
/** Monster XP a monster level starts at, and the level some XP amounts to. A new skin with each of the first eight. */
export const hushXpFor = (l) => (l <= STEPS.length ? STEPS[l - 1] : STEPS.at(-1) + (l - STEPS.length) * 2000);
export const hushLevel = (xp) => { let l = 1; while (xp >= hushXpFor(l + 1)) l++; return l; };
export const SHOP = { hat: HATS, body: BODIES, flame: FLAMES, hush: HUSHES };
export const DEFAULT_LOADOUT = { hat: 'none', body: 'coal', flame: 'ember', hush: 'hush' };

// ---- daily challenges: three a day, the same for everybody.
export const CHALLENGES = [
  { id: 'rounds', text: 'Finish 3 rounds', key: 'rounds', goal: 3, coins: 80, xp: 120 }, { id: 'relays', text: 'Relight 4 relays, or hack 4 computers', key: 'relays', goal: 4, coins: 100, xp: 150 },
  { id: 'cells', text: 'Deliver 2 ember cells', key: 'cells', goal: 2, coins: 100, xp: 150 }, { id: 'escape', text: 'Escape twice', key: 'escapes', goal: 2, coins: 150, xp: 200 },
  { id: 'tags', text: 'Kill 3 as the Hush', key: 'tags', goal: 3, coins: 120, xp: 180 }, { id: 'survive', text: 'Survive 8 minutes in total', key: 'survival', goal: 480, coins: 110, xp: 160 },
  { id: 'distance', text: 'Travel 1500 metres', key: 'distance', goal: 1500, coins: 90, xp: 130 },
];
export const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
export function dailyChallenges(day = dayKey()) {
  const r = rng(hashStr('daily' + day)), pool = [...CHALLENGES], out = [];
  while (out.length < 3) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}
const ADJ = ['Quiet', 'Brave', 'Mossy', 'Sooty', 'Lucky', 'Tiny', 'Wobbly', 'Swift', 'Sleepy', 'Dusty', 'Nimble', 'Gentle', 'Rusty', 'Cosmic', 'Foggy', 'Jolly'];
const NOUN = ['Moth', 'Badger', 'Lantern', 'Pebble', 'Newt', 'Acorn', 'Candle', 'Beetle', 'Otter', 'Thistle', 'Marble', 'Cricket', 'Turnip', 'Comet', 'Puffin', 'Fern'];
/** Generated names only: no free text means no name moderation problem. */
export const randomName = (r = Math.random) => ADJ[Math.floor(r() * ADJ.length)] + NOUN[Math.floor(r() * NOUN.length)] + Math.floor(10 + r() * 90);

/** Where a held player's head is, given the hand that has them by the neck. */
export const heldHead = (hand) => ({ x: hand.x, y: hand.y + 0.2, z: hand.z });
/** Which bit of `gone` each part is. The head is not among them: without that, or with the neck broken, they are dead at once. */
export const GONE = { armL: 1, armR: 2, half: 4 };
/** Something has been torn off: a minute to live, and every further part halves what is left of it. */
export const bleedOut = (now, at) => now + (at > now ? (at - now) / 2 : RULES.bleedFor * 1000);
/** What the Hush's other hand can take hold of, and how far each has to be pulled before it gives. A twisted head is a broken neck instead. */
export const PULL = { head: RULES.ripPull, armL: 0.7, armR: 0.7, half: 0.85 };
/** How close a part is to coming off, 0..1: how far it has been dragged, with the hands well apart. */
export const strained = (part, pull, spread) => Math.max(0, Math.min(1, pull / PULL[part], spread / RULES.ripSpread));
/** The part of a held body a hand at `at` would close on, or null if none is in reach. hands: [left, right]; gone: what is off already, see GONE. */
export function gripPart(head, hands, yaw, at, gone = 0) {
  const d = (x, y, z) => Math.hypot(at.x - x, at.y - y, at.z - z), c = Math.cos(yaw), s = Math.sin(yaw); let best = 'head', bd = d(head.x, head.y + 0.08, head.z), h = d(head.x, head.y - 0.5, head.z); if (!(gone & GONE.half) && h < bd) { best = 'half'; bd = h; }
  for (const i of [0, 1]) { // the nearest point of the arm, from just past the shoulder to the hand
    if (gone & (1 << i)) continue; const k = i ? 0.19 : -0.19, S = { x: head.x + c * k, y: head.y - 0.19, z: head.z - s * k }, H = hands[i].p, v = { x: H.x - S.x, y: H.y - S.y, z: H.z - S.z }, l = v.x * v.x + v.y * v.y + v.z * v.z || 1e-6, t = Math.max(0.25, Math.min(1, ((at.x - S.x) * v.x + (at.y - S.y) * v.y + (at.z - S.z) * v.z) / l)); h = d(S.x + v.x * t, S.y + v.y * t, S.z + v.z * t); if (h < bd) { best = i ? 'armR' : 'armL'; bd = h; }
  } return bd < RULES.grabRadius ? best : null;
}
/** How one hand is turned as seen from the other: q = conj(a) * b. */
export const wring = (a, b) => ({ x: a.w * b.x - a.x * b.w - a.y * b.z + a.z * b.y, y: a.w * b.y + a.x * b.z - a.y * b.w - a.z * b.x, z: a.w * b.z - a.x * b.y + a.y * b.x - a.z * b.w, w: a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z });
/** Angle between two rotations. */
export const twistOf = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w)));

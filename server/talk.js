// What a mimic has to say, and when. It knows no words: only the sound of whole phrases, and about each of them what kind of thing it was (shared/sense.js), where whoever said it stood, and what somebody else had said just before. That is enough to give the right answer in the right voice.
import { randomInt } from 'node:crypto'; import { RULES } from '../shared/rules.js'; import { KIND, MOMENTS, ANSWERS, ANYTHING } from '../shared/sense.js'; import { dist } from '../shared/math.js';
const R = RULES.mimic, rnd = () => randomInt(10000) / 10000, between = (a, b) => a + (b - a) * rnd();

// ---------------------------------------------------------------- remembering
/** How far off the nearest of the others is: whoever calls across a hall talks differently from whoever stands beside you. */
export const placeOf = (d) => (d < 3.5 ? 'close' : d < 10 ? 'apart' : 'alone');
const company = (room, m) => (m.body ? Math.min(99, ...room.all.filter((o) => o !== m && o.role === 'runner' && o.alive && o.body && !o.out === !m.out).map((o) => dist(o.body.head.p, m.body.head.p))) : 99);
/** All packets of a line in one piece of memory of its own: a small buffer keeps the whole block alive that it was cut from, with everybody else's packets in it. */
export const pack = (pk) => { const all = Buffer.allocUnsafeSlow(pk.reduce((s, d) => s + d.length, 0)); let o = 0; return pk.map((d) => { d.copy(all, o); return all.subarray(o, (o += d.length)); }); };
/** Keep a line. When there are too many, one goes of the kind there is most of: a little of everything is worth more than forty ways to say hello. */
export function store(room, m, l) {
  l.from = l.at - 400 - l.pk.length * 20; l.place = placeOf(company(room, m)); l.pk = pack(l.pk); m.lines.push(l); if (m.lines.length <= R.lines) return; const by = new Map(); for (const q of m.lines) { const k = q.k || '?'; by.set(k, [...(by.get(k) || []), q]); } const most = [...by.values()].sort((a, b) => b.length - a.length)[0], worth = (q) => q.s + (q.after ? 0.4 : 0) - 0.12 * q.times + (q === l ? 0.2 : 0); m.lines.splice(m.lines.indexOf(most.reduce((a, b) => (worth(b) < worth(a) ? b : a))), 1);
}
/** Somebody has finished saying something. k: what kind of thing, null if nobody can tell; q: it sounded like a question; ago: how long that has taken to find out (ms). */
export function note(room, m, d) {
  if (m.gagged || (d.k !== null && !KIND.includes(d.k))) return; const now = room.now, ago = Math.max(0, Math.min(9000, +d.ago || 0)), u = { k: d.k, q: d.q === true, at: now - ago }; m.asked = u; if (ago) m.lag = m.lag ? m.lag * 0.7 + ago * 0.3 : ago; (m.log ??= []).push(u); if (m.log.length > 16) m.log.shift(); m.chat = (m.chat || 0) + 1; m.since ??= now;
}
/** What was that an answer to? Looked up a while later, when everybody's ears have caught up: the last thing one of those who heard it had said just before. */
export function settle(room, now) { for (const m of room.all) for (const l of m.lines) { if (l.after !== undefined || now - l.at < 4500) continue; l.after = null; let best = -1e9; for (const o of room.all) { if (o === m || !l.heard.has(o.slot)) continue; for (const u of o.log || []) if (u.at > l.from - 7000 && u.at < l.from + 400 && u.at > best) { best = u.at; l.after = { k: u.k, q: u.q }; } } } }

// ---------------------------------------------------------------- choosing
/** The best thing to say to prey in the voice of copy, or null. want: kinds, best first; to: what prey has just said, { k, q }; place: how far apart they are; quiet: how long it has said nothing (ms); was: the kind it said last; not: never this one.
 *  Never what prey has only just said or heard, never the same again soon, and an answer that this person has once given to the same question before anything else. */
export function choose(room, copy, prey, { want = [], to = null, place = null, quiet = 0, was = null, not = null, bar = 0.9 } = {}) {
  const now = room.now, own = room.voiceOf(copy), self = copy === prey || own !== copy, patient = quiet < 13000; let best = null, bs = bar; for (const l of [...(own.lines || []), ...(own.made || [])]) {
    if (l === not) continue; const age = now - l.at, told = l.used.get(prey.slot); if (age < (l.made ? 3000 : self || l.heard.has(prey.slot) ? (patient ? R.stale : R.stale * 0.55) : 9000) || (told !== undefined && now - told < (patient ? 150000 : 45000))) continue;
    const i = l.k ? want.indexOf(l.k) : -1, same = to && l.after && (to.k ? l.after.k === to.k : to.q && l.after.q); let v = same ? (to.k ? 2.3 : 1.15) : i >= 0 ? 1.6 - 0.14 * i : l.k === undefined ? 0.75 : l.k === null ? (l.place === place ? 0.45 : 0.2) : ANYTHING.includes(l.k) ? 0.3 : -9;
    v += 0.35 * l.s + (l.place && l.place === place ? 0.25 : 0) - 0.15 * Math.min(4, l.times) - (l.k && l.k === was ? 0.5 : 0) - (told !== undefined ? 0.35 : 0) + 0.3 * rnd(); if (v > bs) { bs = v; best = l; }
  } return best;
}

// ---------------------------------------------------------------- talking
/** What somebody would go on with after saying this, if nobody answers. */
const NEXT = { where: ['here', 'help', 'hello', 'wait'], hello: ['where', 'here', 'me'], here: ['wait', 'help', 'near'], help: ['here', 'wait', 'stay'], me: ['here', 'near', 'stay'], ok: ['wait', 'stay', 'near'], wait: ['me', 'stay', 'help'], stay: ['near', 'ok', 'wait'], near: ['hush', 'stay', 'ok'], who: ['me', 'here', 'hello'], scared: ['near', 'stay', 'where'], hush: ['near', 'stay'] };
/** To something nobody could make out: a question, or anything else. */
const HUH = { q: ['ok', 'me', 'here', 'what', 'near'], s: ['ok', 'near', 'what', 'me', 'wait'] };
/** These want an answer, whatever else is going on. */
const MUST = ['mimic', 'who', 'where', 'hello', 'help', 'what'];
/** One look at how the conversation stands. M: the mimic; o: who it is after, T: where, d: how far; sees: do they see each other; by: is it beside them. */
export function converse(M, now, o, T, d, sees, by) {
  const room = M.room, H = o.hist || [], b = H.at(-1), a = b && (H.findLast((h) => b.t - h.t >= 300) || H[0]), s = b ? (b.t - a.t) / 1000 : 0, q = s > 0.1 ? b.body.head.p : null, off = q ? ((q.x - a.body.head.p.x) * (T.x - M.pos.x) + (q.z - a.body.head.p.z) * (T.z - M.pos.z)) / s / Math.max(0.5, Math.hypot(T.x - M.pos.x, T.z - M.pos.z)) : 0, flees = sees && d > 1.6 && d < 15 && off > 1.1, moment = flees ? 'flee' : by || d < 3 ? 'near' : sees && d < 14 ? 'seen' : 'far', place = placeOf(d);
  const loud = (m, ms) => m.spoke && now - m.spoke < ms && now - (m.began || 0) < 6500; /* a microphone that is open all the time says nothing about whether anybody is talking */
  if (M.talk) { if (!M.talk.yield && !M.talk.firm && loud(o, 200) && o.began > M.talk.at + 150 && d < 12) M.talk.yield = rnd() < 0.6 ? now + 260 : Infinity; return; } // spoken over, people stop. Mostly
  if (d > (sees ? 15 : 19)) return; const talks = d < 14 && loud(o, 420), waits = o.spoke && now - o.spoke < 900 ? now - (M.mute ??= now) : ((M.mute = null), 0), butts = waits > 3800; /* it lets them finish; but somebody who never does is cut short, as people do */ if (talks && (!butts || (loud(o, 130) && waits < 5600))) return; const real = M.copy !== o && M.copy.body && loud(M.copy, 2800) && dist(M.copy.body.head.p, T) < RULES.voiceRange * 0.7; if (real) return; // nobody has two mouths
  const quiet = now - (M.spokeAt ?? M.since), base = { place, quiet, was: M.lastLine?.k, not: M.lastLine }, say = (l, why) => {
    if (!l) return false; const sec = l.pk.length * 20, k = l.k, calm = Math.max(0.75, Math.min(1.5, 1.6 - 0.12 * ((M.copy.chat || 0) / Math.max(1, (now - (M.copy.since || now)) / 60000)))); M.why = why; M.say(l); M.talk.firm = talks; M.mute = null; M.lastLine = l; M.spokeAt = now; M.said = now + sec + calm * { flee: between(1700, 3200), far: between(4200, 7600), seen: between(3200, 6200), near: between(5200, 9500) }[moment]; M.next = NEXT[k] && why !== 'flee' && rnd() < 0.62 ? { want: NEXT[k], at: now + sec + between(1900, 4200) } : null; return true;
  };
  // they have said something
  const A = o.asked; if (A && A.at !== M.heard && d < 14 && now - A.at < 6500 && now - (M.spokeAt ?? -1e9) > 700) {
    if (M.mull !== A.at) { M.mull = A.at; M.ready = Math.max(now + 120, A.at + between(450, 1150)); M.care = MUST.includes(A.k) || A.q || rnd() < (A.k ? 0.9 : 0.6); } if (now < M.ready) return; M.heard = A.at; M.next = null; if (!M.care) { M.said = Math.max(M.said, now + 1500); return; }
    const want = ANSWERS[A.k] || HUH[A.q ? 'q' : 's'], to = { k: A.k, q: A.q }; if (say(choose(room, M.copy, o, { ...base, want, to, bar: 1.02 }), 'answer')) return; /* nothing that fits: a word they have heard before still beats something that makes no sense */ if (say(choose(room, M.copy, o, { ...base, want, to, bar: 1.02, quiet: 1e6 }), 'answer')) return; if (!A.k && say(choose(room, M.copy, o, { ...base, want, to, bar: 0.6 }), 'answer')) return; M.said = Math.max(M.said, now + 900); return;
  }
  if (o.lag && d < 14 && !flees && !butts && loud(o, Math.min(3200, o.lag + 700)) && (!A || o.spoke - A.at > 600)) return; // they have just said something, and it is about to find out what: nobody starts on something else now
  if (o.spoke && o.spoke !== M.replied && d < 9 && now - o.spoke > (o.lag ? Math.min(3200, o.lag + 700) : 700) && now - o.spoke < 5000 && (!A || o.spoke - A.at > 600)) { M.replied = o.spoke; if (rnd() < 0.8 && say(choose(room, M.copy, o, { ...base, want: HUH.s, bar: 0.5 }), 'reply')) return; } // and nobody could say what: their headset has no ear
  if (flees && now - (M.called ?? -1e9) > 3800 && now - (M.spokeAt ?? -1e9) > 1300) { M.called = now; if (say(choose(room, M.copy, o, { ...base, want: MOMENTS.flee }), 'flee')) return; }
  if (M.next && now > M.next.at) { const want = M.next.want.filter((k) => moment !== 'near' || k !== 'where'); M.next = null; if (say(choose(room, M.copy, o, { ...base, want: [...want, ...MOMENTS[moment]] }), moment)) return; }
  if (now < M.said) return; if (say(choose(room, M.copy, o, { ...base, want: MOMENTS[moment], bar: quiet < 5000 ? 1 : quiet < 11000 ? 0.7 : 0.35 }), moment)) return; M.said = now + 600;
}

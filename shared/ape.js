// The gorilla's skeleton in its rest pose, shared by the sculpting script and the game. Metres; head centre at the origin, facing -z. Right arm: the left is its mirror image.
export const NB = 10; // trunk, head, jaw, eyelids, then upper arm, forearm, hand: right, left
const len = (v) => Math.hypot(...v), unit = (v) => v.map((q) => q / len(v)), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const ARM = 0.92; // shoulder to the middle of the hand, stretched out
/** Which way an elbow points: outwards, a little down and back, at right angles to the line from shoulder to hand. */
export const armPole = (c, side) => { const p = [side * 0.7, -0.6, 0.45], k = dot(p, c) / Math.max(1e-6, dot(c, c)); return unit(p.map((v, i) => v - c[i] * k)); };
export const elbow = (s, h, side, full = ARM) => { const c = sub(h, s), l = len(c), b = Math.sqrt(Math.max(0, (full / 2) ** 2 - (Math.min(l, full) / 2) ** 2)), d = armPole(c, side); return { e: s.map((v, i) => (v + h[i]) / 2 + d[i] * b), d }; };
const S = [0.172, -0.168, 0], H = [0.4, -0.86, -0.4], { e: E, d: pole } = elbow(S, H, 1);
/** S shoulder, E elbow, H hand, J hinge of the jaw, gape how far open the mouth was sculpted, lip height of the lip line, eye centre and radius. */
export const REST = { S, E, H, dU: unit(sub(E, S)), dF: unit(sub(H, E)), pole, J: [0, -0.075, -0.005], gape: 0.2, lip: -0.0875, eye: [0.0405, 0.0165, -0.1185, 0.0215] };

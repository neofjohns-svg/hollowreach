// The gorilla's skeleton in its rest pose, shared by the sculpting script and the game. Metres; head centre at the origin, facing -z. Right arm: the left is its mirror image.
export const NB = 10; // trunk, head, jaw, eyelids, then upper arm, forearm, hand: right, left
const len = (v) => Math.hypot(...v), unit = (v) => v.map((q) => q / len(v)), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const ARM = 0.92; // shoulder to the middle of the hand, stretched out
/** Which way an elbow points: outwards, a little down and back, at right angles to the line from shoulder to hand. */
export const armPole = (c, side, to = [0.7, -0.6, 0.45]) => { const p = [side * to[0], to[1], to[2]], k = dot(p, c) / Math.max(1e-6, dot(c, c)); return unit(p.map((v, i) => v - c[i] * k)); };
export const elbow = (s, h, side, full = ARM, to) => { const c = sub(h, s), l = len(c), b = Math.sqrt(Math.max(0, (full / 2) ** 2 - (Math.min(l, full) / 2) ** 2)), d = armPole(c, side, to); return { e: s.map((v, i) => (v + h[i]) / 2 + d[i] * b), d }; };
const S = [0.172, -0.168, 0], H = [0.4, -0.86, -0.4], { e: E, d: pole } = elbow(S, H, 1);
/** S shoulder, E elbow, H hand, J hinge of the jaw, gape how far open the mouth was sculpted, lip height of the lip line, eye centre and radius. */
export const REST = { S, E, H, dU: unit(sub(E, S)), dF: unit(sub(H, E)), pole, J: [0, -0.075, -0.005], gape: 0.2, lip: -0.0875, eye: [0.0405, 0.0165, -0.1185, 0.0215] };

/** A gorilla's fingers: thumb, index, and one broad one for the rest. Right hand, measured from its middle, palm down, thumb towards the body. Each bends at the root and halfway, about `axis`, by up to `bend` radians. Bones from `first`: two for each, right hand, then left. */
export const HAND = { first: 16, digits: [
  { root: [-0.03, -0.001, 0.012], mid: [-0.0595, -0.003, -0.015], tip: [-0.0685, -0.008, -0.04], r: [0.0195, 0.0178, 0.0148], axis: unit([-1.66, -2.91, 1.61]), bend: [0.8, 0.75] },
  { root: [-0.0202, 0.003, -0.036], mid: [-0.0252, 0.0075, -0.065], tip: [-0.028, -0.003, -0.087], r: [0.0195, 0.0186, 0.0156], axis: [1, 0, 0], bend: [-1.35, -1.6] },
  { root: [0.0212, 0.003, -0.036], mid: [0.0268, 0.008, -0.066], tip: [0.03, -0.0025, -0.089], r: [0.0205, 0.0195, 0.0163], axis: [1, 0, 0], bend: [-1.35, -1.6] },
] };

/** The Hush, at a gorilla's scale: it is drawn twice this size. Longer arms, and elbows that stand up and out like a spider's. bones: trunk, head, jaw, (none), arms as above, ribs, fingers right and left. */
export const HUSH = (() => { const arm = 1.12, to = [0.78, 0.5, 0.42], S = [0.215, -0.1, 0.17], H = [0.375, -0.678, -0.36], { e: E, d: pole } = elbow(S, H, 1, arm, to); return { arm, to, S, E, H, dU: unit(sub(E, S)), dF: unit(sub(H, E)), pole, J: [0, -0.052, -0.002], gape: 0.36, wide: 0.62, eye: [0.05, 0.0175, -0.066, 0.0078], ribs: [0, -0.15, 0.265], knuckle: -0.046, NB: 13 }; })();

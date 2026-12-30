// Lobby and movement playground. Every technique has a place to practise it.
import { MapBuilder } from '../mapkit.js'; import dress from './detail/gym.js'; import showroom, { carve } from './detail/showroom.js'; import fitness, { carve as weights } from './detail/fitness.js';
export default () => {
  const b = new MapBuilder('gym', { fog: [0.05, 0.045, 0.06], far: 60, ambient: [0.17, 0.16, 0.2], amb: 'burrow' });
  b.mats('planks', 'rock', 'rock').air(-16, 0, -16, 16, 10, 16); carve(b); weights(b);
  // north: stepped arena and mezzanine
  b.solid(-16, 0, -16, -8, 4, -9, 'planks').solid(-8, 0, -16, -4, 2.5, -11, 'planks').solid(-4, 0, -16, 0, 1.25, -12, 'planks');
  b.air(-14, 0, -14, -10, 2.5, -8.5, { wall: 'planks', ceil: 'planks' });
  // east: wall-jump channel & climbing shaft
  b.solid(6, 0, -16, 7, 7, -6, 'brick').solid(9.5, 0, -16, 16, 7, -6, 'brick');
  b.air(11, 0, -13, 13.5, 7, -10.5).air(11, 0, -11, 13.5, 2.25, -5).air(9, 5, -12.5, 11.5, 7, -11);
  for (let i = 0; i < 4; i++) b.box(i % 2 ? 11.15 : 13.35, 1.8 + i * 1.3, -11.75, 0.35, 0.18, 1.2, 'planks');
  // ramps
  b.ramp([-13, 0, 6], [-13, 3.5, 13], 3, 'planks', 0.3); b.box(-13, 3.2, 14.5, 5, 0.3, 3, 'planks');
  b.ramp([-9, 3.4, 14.5], [-3, 1.5, 14.5], 1.6, 'planks', 0.2);
  // pole grove for swinging
  for (const [x, z, h] of [[3, 5, 7], [6, 8, 9], [9, 5, 6], [12, 8, 8], [6, 12, 7], [10, 12, 9], [13, 13, 6]]) {
    b.cyl(x, 0, z, 0.28, h, 'bark'); b.cyl(x, h, z, 0.9, 0.2, 'planks');
  }
  for (const [a, c] of [[[3, 4.5, 5], [6, 5.2, 8]], [[9, 4, 5], [12, 5, 8]], [[6, 6, 12], [10, 6, 12]]]) b.beam(a, c, 0.12, 'bark');
  // centre stones and hurdles
  for (const [x, z, r] of [[-3, 0, 1.1], [0, 3, 0.8], [3, -2, 0.9], [-6, 3, 1.3]]) b.sphere(x, r * 0.25, z, r, 'rock');
  for (let i = 0; i < 4; i++) b.box(-3 + i * 2.2, 0, -7, 0.4, 0.5 + i * 0.35, 3, 'planks');
  // overhead bars
  for (let i = 0; i < 6; i++) b.beam([-6, 3.2, 5 + i * 1.3], [-2, 3.2, 5 + i * 1.3], 0.07, 'metal');
  for (const x of [-6, -2]) { b.beam([x, 3.2, 4.4], [x, 3.2, 12.2], 0.08, 'metal'); b.cyl(x, 0, 4.4, 0.1, 3.2, 'metal'); b.cyl(x, 0, 12.2, 0.1, 3.2, 'metal'); }
  const W = [1, 0.74, 0.42];
  for (const [x, z] of [[-8, -4], [8, -2], [-9, 9], [7, 9], [0, 0], [-13, -12], [12.2, -8], [2, -13]]) b.lamp(x, z === -12 && x === -13 ? 9.6 : 8.6, z, W, 1.5, 15, 0, 0.5, 0.5);
  b.lamp(-12, 2.5, -11.5, [0.4, 0.8, 1], 0.7, 6); b.lamp(12.2, 6.8, -11.7, W, 0.9, 8);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.spawn(Math.cos(a) * 1.9 - 1, 0, Math.sin(a) * 1.9 + 0.2 - 3.4, Math.PI); }
  b.mspawn(0, 0, -4);
  dress(b); showroom(b); fitness(b); return b.build();
};

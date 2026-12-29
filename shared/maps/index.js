import gym from './gym.js'; import lab from './lab.js'; import mines from './mines.js'; import mall from './mall.js'; import forest from './forest.js'; import backrooms from './backrooms.js';
import { makeWorld } from '../mapkit.js';
const makers = { gym, lab, mines, mall, forest, backrooms }, cache = {}, worlds = {};
export const MAP_IDS = ['lab', 'mines', 'mall', 'forest', 'backrooms'];
export const ALL_MAPS = ['gym', ...MAP_IDS];
export const MAP_NAMES = { gym: 'The Burrow', lab: 'Abandoned Laboratory', mines: 'Underground Mines', mall: 'Abandoned Shopping Centre', forest: 'Dark Forest', backrooms: 'The Backrooms' };
/** Maps that can also be played in horror mode: fog, power cuts, and a Hush that can creep up on people. */
export const HORROR_MAPS = MAP_IDS;
/** Short enough for a button that shares its row. */
export const MAP_SHORT = { lab: 'Laboratory', mines: 'Mines', mall: 'Shopping Centre', forest: 'Dark Forest', backrooms: 'The Backrooms' };
export const getMap = (id) => (cache[id] ??= makers[id]());
export const staticWorld = (id) => (worlds[id] ??= makeWorld(getMap(id)));

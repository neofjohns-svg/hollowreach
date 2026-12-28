import gym from './gym.js'; import lab from './lab.js'; import mines from './mines.js'; import mall from './mall.js'; import forest from './forest.js';
import { makeWorld } from '../mapkit.js';
const makers = { gym, lab, mines, mall, forest }, cache = {}, worlds = {};
export const MAP_IDS = ['lab', 'mines', 'mall', 'forest'];
export const ALL_MAPS = ['gym', ...MAP_IDS];
export const MAP_NAMES = { gym: 'The Burrow', lab: 'Abandoned Laboratory', mines: 'Underground Mines', mall: 'Abandoned Shopping Centre', forest: 'Dark Forest' };
export const getMap = (id) => (cache[id] ??= makers[id]());
export const staticWorld = (id) => (worlds[id] ??= makeWorld(getMap(id)));

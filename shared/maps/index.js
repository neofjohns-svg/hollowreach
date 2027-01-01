import gym from './gym.js'; import lab from './lab.js'; import mines from './mines.js'; import mall from './mall.js'; import forest from './forest.js'; import backrooms from './backrooms.js';
import { makeWorld } from '../mapkit.js'; import moreLab from './more/lab.js'; import moreMines from './more/mines.js'; import moreMall from './more/mall.js'; import moreForest from './more/forest.js'; import moreBackrooms from './more/backrooms.js';
const makers = { gym, lab, mines, mall, forest, backrooms }, more = { lab: moreLab, mines: moreMines, mall: moreMall, forest: moreForest, backrooms: moreBackrooms }, cache = {}, worlds = {};
export const MAP_IDS = ['lab', 'mines', 'mall', 'forest', 'backrooms'];
export const ALL_MAPS = ['gym', ...MAP_IDS];
export const MAP_NAMES = { gym: 'The Burrow', lab: 'Abandoned Laboratory', mines: 'Underground Mines', mall: 'Abandoned Shopping Centre', forest: 'Dark Forest', backrooms: 'The Backrooms' };
/** Maps that can also be played in horror mode: fog, power cuts, and a Hush that can creep up on people. */
export const HORROR_MAPS = MAP_IDS;
/** Short enough for a button that shares its row. */
export const MAP_SHORT = { lab: 'Laboratory', mines: 'Mines', mall: 'Shopping Centre', forest: 'Dark Forest', backrooms: 'The Backrooms' };
/** The bigger version of a map, with wings built on: Flee the Monkey is played there, and nothing else. baseOf: and back again. */
export const bigOf = (id) => (more[id] ? `${id}-big` : id); export const baseOf = (id) => id.replace(/-big$/, ''); export const BIG_IDS = MAP_IDS.map(bigOf);
/** To play on a map one needs to know what is solid and where things are, not how it was put together, and that is most of it. Whoever only plays says so first. */
let slim = false; export const slimMaps = () => { slim = true; };
export const getMap = (id) => { let M = cache[id]; if (!M) { M = cache[id] = id === baseOf(id) ? makers[id]() : Object.assign(makers[baseOf(id)](more[baseOf(id)]), { id }); if (slim) for (const k of ['grid', 'ops', 'props', 'strips', 'decorate']) delete M[k]; } return M; };
export const staticWorld = (id) => (worlds[id] ??= makeWorld(getMap(id)));

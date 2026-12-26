import { house } from './house.js';
import { school } from './school.js';
import { park } from './park.js';
import { depot } from './depot.js';
import { museum } from './museum.js';
const makers = { house, school, park, depot, museum };
const cache = {};
export const MAP_IDS = Object.keys(makers);
export const getMap = (id) => (cache[id] ??= makers[id]());

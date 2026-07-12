// Test if jsdom's AbortController differs from globalThis
import { JSDOM } from 'jsdom';
const dom = new JSDOM();
const jsdomAC = dom.window.AbortController;
const globalAC = globalThis.AbortController;
console.log('jsdomAC === globalAC:', jsdomAC === globalAC);
console.log('jsdomAC.name:', jsdomAC.name);
console.log('globalAC.name:', globalAC.name);

const jc = new jsdomAC();
const gc = new globalAC();
console.log('jsdomSignal instanceof jsdomAC:', jc.signal instanceof jsdomAC.prototype.constructor);
console.log('jsdomSignal instanceof globalAC:', jc.signal instanceof globalAC);
console.log('globalSignal instanceof globalAC:', gc.signal instanceof globalAC);
console.log('globalSignal instanceof jsdomAC:', gc.signal instanceof jsdomAC);

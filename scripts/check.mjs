// Проверка сцены: материалы, числа и пересечения мебели
import { buildScene, LIGHTS } from '../src/scene.js'; import { MATS } from '../src/materials.js';
const s = buildScene(); let v = 0; for (const g of s.groups) { v += g.p.length / 3; if (!MATS[g.mat]) throw Error('нет материала ' + g.mat); if ([...g.p, ...g.n].some(x => !isFinite(x))) throw Error('NaN ' + g.room + ' ' + g.mat); }
console.log('групп', s.groups.length, 'вершин', v, 'ламп', LIGHTS.length, 'зеркал', s.mirrors.length);
for (let i = 0; i < s.solids.length; i++) for (let j = i + 1; j < s.solids.length; j++) { const [a, b, c, d] = s.solids[i], [e, f, g, h] = s.solids[j], w = Math.min(c, g) - Math.max(a, e), t = Math.min(d, h) - Math.max(b, f); if (w > .03 && t > .03) console.log('пересечение', s.solids[i].map(x => x.toFixed(2)).join(), '×', s.solids[j].map(x => x.toFixed(2)).join()); }

// Проверка сцены: материалы, числа и пересечения мебели
import { buildScene, LIGHTS } from '../src/scene.js'; import { MATS } from '../src/materials.js';
const s = buildScene(); let v = 0; for (const g of s.groups) { v += g.p.length / 3; if (!MATS[g.mat]) throw Error('нет материала ' + g.mat); if ([...g.p, ...g.n].some(x => !isFinite(x))) throw Error('NaN ' + g.room + ' ' + g.mat); }
console.log('групп', s.groups.length, 'вершин', v, 'ламп', LIGHTS.length, 'зеркал', s.mirrors.length);
for (let i = 0; i < s.solids.length; i++) for (let j = i + 1; j < s.solids.length; j++) { const [a, b, c, d] = s.solids[i], [e, f, g, h] = s.solids[j], w = Math.min(c, g) - Math.max(a, e), t = Math.min(d, h) - Math.max(b, f); if (w > .03 && t > .03) console.log('пересечение', s.solids[i].map(x => x.toFixed(2)).join(), '×', s.solids[j].map(x => x.toFixed(2)).join()); }

// страница строителей: каждый размер лежит на своей стене, батареи, зеркала и точечный свет совпадают с моделью
{ const { PLAN } = await import('../src/works.js'); const { LIGHTS } = await import('../src/scene.js'); let bad = 0; const no = t => { bad++; console.log('чертежи:', t); };
  for (const [r, P] of Object.entries(PLAN)) { for (const w of P.walls) for (const i of w.items) { const [a, b, y0, y1] = i.box || [i.at[0], i.at[0], i.at[1], i.at[1]]; if (a < w.a - .002 || b > w.b + .002 || a > b || y0 < 0 || y0 > y1 || y1 > 2.8) no(`${r} ${w.id} ${i.name}`); }
    for (const c of P.ceil) if (!LIGHTS.some(l => Math.hypot(l.x - c.xz[0], l.z - c.xz[1]) < .01)) no(`${r} светильник ${c.xz}`); }
  console.log('чертежи: ошибок', bad); process.exitCode ||= bad ? 1 : 0; }

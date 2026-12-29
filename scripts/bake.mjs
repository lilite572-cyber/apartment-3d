// Запекание рассеянного света: для каждой вершины собираем свет неба, солнца и ламп
// с переотражениями (трассировка лучей). Результат — public/light.bin.
import { createHash } from 'node:crypto';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { writeFileSync, mkdirSync } from 'node:fs'; import os from 'node:os';
import { BufferGeometry, BufferAttribute, Ray, Vector3, DoubleSide } from 'three'; import { MeshBVH } from 'three-mesh-bvh';
import { buildScene, LIGHTS } from '../src/scene.js'; import { MATS } from '../src/materials.js'; import { SUN } from '../src/sun.js';
const RAYS = +(process.env.RAYS || 400), PASSES = 3;
const sky = (x, y, z, o) => { // [день, вечер]
  if (y > 0) { const t = Math.pow(1 - y, 3); o[0] = 5.2 + 2.2 * t; o[1] = 6.3 + 1.6 * t; o[2] = 7.8 + .5 * t; o[3] = .035 + .05 * t; o[4] = .05 + .045 * t; o[5] = .11 + .05 * t; }
  else { o[0] = 2.6; o[1] = 2.5; o[2] = 2.3; o[3] = .035; o[4] = .03; o[5] = .03; }
};
const { groups } = buildScene(); let NV = 0; for (const g of groups) { g.off = NV; NV += g.p.length / 3; }
const pos = new Float32Array(NV * 3), nor = new Float32Array(NV * 3), org = new Float32Array(NV * 3), alb = new Float32Array(NV * 3), flags = new Uint8Array(NV), idx = [];
for (const g of groups) { const m = MATS[g.mat]; pos.set(g.p, g.off * 3); nor.set(g.n, g.off * 3); org.set(g.c, g.off * 3); const n = g.p.length / 3;
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) alb[(g.off + i) * 3 + k] = m.a[k] * (m.m ? .75 : 1); flags[g.off + i] = (m.nb ? 1 : 0) | (m.ds ? 2 : 0); }
  if (!m.pass) for (const t of g.i) idx.push(t + g.off); }

if (isMainThread) {
  const t0 = Date.now(), sab = n => new SharedArrayBuffer(n), light = sab(NV * 24), out = sab(NV * 24), direct = sab(NV * 24), sunB = sab(NV * 12), bad = sab(NV), next = sab(4), W = Math.max(1, os.cpus().length - 1);
  const ws = Array.from({ length: W }, () => new Worker(new URL(import.meta.url), { workerData: { light, out, direct, sunB, bad, next } }));
  const run = job => { new Int32Array(next)[0] = 0; return Promise.all(ws.map(w => new Promise((ok, no) => { w.once('message', ok); w.once('error', no); w.postMessage(job); }))); };
  const O = new Float32Array(out), Lt = new Float32Array(light), D = new Float32Array(direct), S = new Float32Array(sunB), B = new Uint8Array(bad);
  const adj = Array.from({ length: NV }, () => []); // соседи по сетке — для заполнения закрытых вершин и сглаживания
  for (const g of groups) for (let t = 0; t < g.i.length; t += 3) for (let k = 0; k < 3; k++) { const a = g.i[t + k] + g.off, b = g.i[t + (k + 1) % 3] + g.off; adj[a].push(b); adj[b].push(a); }
  const fix = A => {
    let hole = []; for (let i = 0; i < NV; i++) if (B[i]) hole.push(i);
    const ok = Uint8Array.from(B, b => b ? 0 : 1);
    for (let it = 0; it < 40 && hole.length; it++) { const rest = [], done = []; for (const i of hole) { let n = 0; const s = [0, 0, 0, 0, 0, 0]; for (const j of adj[i]) if (ok[j]) { n++; for (let k = 0; k < 6; k++) s[k] += A[j * 6 + k]; } if (n) { for (let k = 0; k < 6; k++) A[i * 6 + k] = s[k] / n; done.push(i); } else rest.push(i); } for (const i of done) ok[i] = 1; if (!done.length) break; hole = rest; }
  };
  // целиком закрытые грани (щели между подушками) берут свет у ближайших открытых вершин того же материала
  const fill = A => { for (const g of groups) { const n = g.p.length / 3, good = []; for (let i = g.off; i < g.off + n; i++) if (!B[i]) good.push(i);
    for (let i = g.off; i < g.off + n; i++) { if (!B[i] || A[i * 6 + 1] + A[i * 6 + 4] > 1e-4) continue; let w = 0; const s = [0, 0, 0, 0, 0, 0]; for (const j of good) { const d = (pos[i * 3] - pos[j * 3]) ** 2 + (pos[i * 3 + 1] - pos[j * 3 + 1]) ** 2 + (pos[i * 3 + 2] - pos[j * 3 + 2]) ** 2; if (d > .03) continue; const q = 1 / (d + 1e-4); w += q; for (let k = 0; k < 6; k++) s[k] += A[j * 6 + k] * q; } if (w) for (let k = 0; k < 6; k++) A[i * 6 + k] = s[k] / w * .6; } } };
  const smooth = (A, it) => { while (it--) { const C = A.slice(); for (let i = 0; i < NV; i++) { const n = [i * 3, i * 3 + 1, i * 3 + 2]; let w = 1; const s = [0, 1, 2, 3, 4, 5].map(k => C[i * 6 + k]), l0 = s[0] + s[3] * 3 + .02; for (const j of adj[i]) { if (!(flags[i] & 2) && nor[n[0]] * nor[j * 3] + nor[n[1]] * nor[j * 3 + 1] + nor[n[2]] * nor[j * 3 + 2] < .97) continue; const q = Math.abs(C[j * 6] + C[j * 6 + 3] * 3 + .02 - l0) / l0, ww = Math.exp(-q * q * 40) * .5; w += ww; for (let k = 0; k < 6; k++) s[k] += C[j * 6 + k] * ww; } for (let k = 0; k < 6; k++) A[i * 6 + k] = s[k] / w; } } };
  await run('direct'); console.log('прямой свет', (Date.now() - t0) / 1000 | 0, 'с');
  const total = src => { for (let i = 0; i < NV; i++) for (let k = 0; k < 6; k++) Lt[i * 6 + k] = src[i * 6 + k] + (k < 3 ? S[i * 3 + k] : 0); };
  total(D);
  for (let p = 0; p < PASSES; p++) { await run(p === PASSES - 1 ? RAYS : Math.min(RAYS, 64)); if (p === 0) console.log('закрытых вершин', B.reduce((a, b) => a + b, 0), 'из', NV); for (let i = 0; i < NV * 6; i++) O[i] += D[i]; fix(O); if (p === PASSES - 1) fill(O); smooth(O, p === PASSES - 1 ? 3 : 1); total(O); console.log('проход', p + 1, (Date.now() - t0) / 1000 | 0, 'с'); }
  ws.forEach(w => w.terminate());
  const MAX = 16, u = new Uint16Array(NV * 6); for (let i = 0; i < NV * 6; i++) u[i] = Math.min(65535, Math.sqrt(Math.max(0, O[i]) / MAX) * 65535);
  mkdirSync('public', { recursive: true }); writeFileSync('public/light.bin', Buffer.from(u.buffer));
  const avg = {}; for (const g of groups) { if (MATS[g.mat].nb || g.mat === 'concrete' || g.mat === 'carcass') continue; const a = avg[g.room] ||= [0, 0, 0], n = g.p.length / 3; for (let i = g.off; i < g.off + n; i++) { a[0] += O[i * 6 + 1]; a[1] += O[i * 6 + 4]; a[2]++; } }
  const meta = { count: NV, max: MAX, avg: Object.fromEntries(Object.entries(avg).map(([k, a]) => [k, [+(a[0] / a[2]).toFixed(4), +(a[1] / a[2]).toFixed(4)]])) };
  meta.v = createHash('sha1').update(Buffer.from(u.buffer)).digest('hex').slice(0, 10); // чтобы браузер не взял старый свет из кэша
  writeFileSync('src/light-meta.json', JSON.stringify(meta, null, 1)); console.log(meta);
} else {
  const { light, out, direct, sunB, bad, next } = workerData, Lt = new Float32Array(light), O = new Float32Array(out), D = new Float32Array(direct), S = new Float32Array(sunB), B = new Uint8Array(bad), N = new Int32Array(next);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(new BufferAttribute(new Uint32Array(idx), 1));
  const bvh = new MeshBVH(g, { maxLeafTris: 4, indirect: true }), I = g.index.array, ray = new Ray(), d = ray.direction, o6 = [0, 0, 0, 0, 0, 0], sd = new Vector3(...SUN.dir).normalize();
  const cast = (far = Infinity) => bvh.raycastFirst(ray, DoubleSide, 0, far);
  parentPort.on('message', job => { const RAYS = job; // первые проходы грубее, закрытые вершины дальше не считаем
    for (;;) { const st = Atomics.add(N, 0, 512); if (st >= NV) break;
      for (let v = st; v < Math.min(NV, st + 512); v++) { if (flags[v] & 1 || (job !== 'direct' && B[v])) continue; const ds = flags[v] & 2, a = v * 3; let nx = nor[a], ny = nor[a + 1], nz = nor[a + 2];
        if (job === 'direct') { for (let k = 0; k < 6; k++) D[v * 6 + k] = 0; for (let k = 0; k < 3; k++) S[a + k] = 0;
          for (const sg of ds ? [1, -1] : [1]) { const w = ds ? .5 : 1, X = nx * sg, Y = ny * sg, Z = nz * sg, ox = org[a] + X * .003, oy = org[a + 1] + Y * .003, oz = org[a + 2] + Z * .003;
            const cs = X * sd.x + Y * sd.y + Z * sd.z; if (cs > 0) { ray.origin.set(ox, oy, oz); d.copy(sd); if (!cast()) for (let k = 0; k < 3; k++) S[a + k] += w * cs * SUN.E * SUN.col[k] / Math.PI; }
            for (const l of LIGHTS) { const n = l.r < .03 ? 3 : 12; let s = 0; const rr = (l.x - ox) ** 2 + (l.y - oy) ** 2 + (l.z - oz) ** 2; if (rr > l.far * l.far) continue; const j0 = Math.random();
              for (let q = 0; q < n; q++) { const r = l.r * Math.sqrt((q + Math.random()) / n), t = (q * .618034 + j0) * 6.28318, dx = l.x + r * Math.cos(t) - ox, dy = l.y - oy + (l.down ? 0 : r * Math.cos(t * 1.7)), dz = l.z + r * Math.sin(t) - oz, d2 = dx * dx + dy * dy + dz * dz, dl = Math.sqrt(d2), cl = (l.down > 0 ? -dy : dy) / dl * -1 * -1, c = (X * dx + Y * dy + Z * dz) / dl; const em = !l.down ? 1 : l.down > 0 ? dy / dl : -dy / dl; if (em <= 0 || c <= 0) continue; ray.origin.set(ox, oy, oz); d.set(dx / dl, dy / dl, dz / dl); if (!cast(dl - .01)) s += c * em / Math.max(.004, d2); }
              s *= w / n; for (let k = 0; k < 3; k++) { D[v * 6 + k] += s * l.day * l.col[k]; D[v * 6 + 3 + k] += s * l.eve * l.col[k]; } } } continue; }
        const sum = [0, 0, 0, 0, 0, 0]; let back = 0; const r0 = Math.random(), r1 = Math.random(), sides = ds ? [1, -1] : [1], R = RAYS / sides.length | 0;
        for (const sg of sides) { const X = nx * sg, Y = ny * sg, Z = nz * sg, s = Z >= 0 ? 1 : -1, A = -1 / (s + Z), bb = X * Y * A, tx = 1 + s * X * X * A, ty = s * bb, tz = -s * X, ux = bb, uy = s + Y * Y * A, uz = -Y; ray.origin.set(org[a] + X * .003, org[a + 1] + Y * .003, org[a + 2] + Z * .003);
          for (let q = 0; q < R; q++) { const e = (q + r0) / R % 1, r = Math.sqrt(e), t = ((q * .6180339887 + r1) % 1) * 6.2831853, x = r * Math.cos(t), y = r * Math.sin(t), z = Math.sqrt(1 - e); d.set(tx * x + ux * y + X * z, ty * x + uy * y + Y * z, tz * x + uz * y + Z * z).normalize(); const h = cast();
            if (!h) { sky(d.x, d.y, d.z, o6); for (let k = 0; k < 6; k++) sum[k] += o6[k]; continue; }
            const f = h.faceIndex * 3; let bi = I[f], bd = 1e9; for (let k = 0; k < 3; k++) { const i = I[f + k], q2 = (pos[i * 3] - h.point.x) ** 2 + (pos[i * 3 + 1] - h.point.y) ** 2 + (pos[i * 3 + 2] - h.point.z) ** 2; if (q2 < bd) { bd = q2; bi = i; } }
            if (!(flags[bi] & 2) && nor[bi * 3] * d.x + nor[bi * 3 + 1] * d.y + nor[bi * 3 + 2] * d.z > .15) { back++; continue; }
            for (let k = 0; k < 6; k++) sum[k] += alb[bi * 3 + k % 3] * Lt[bi * 6 + k]; } }
        B[v] = back > RAYS * .35 ? 1 : 0; for (let k = 0; k < 6; k++) O[v * 6 + k] = sum[k] / Math.max(1, R * sides.length - back); } }
    parentPort.postMessage(1);
  });
}

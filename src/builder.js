import { Matrix4, Vector3 } from 'three';
// Геометрия собирается одинаково в браузере и в Node (scripts/bake.mjs):
// порядок вершин обязан совпадать, иначе запечённый свет ляжет не туда.
const V = () => new Vector3();
export class Builder {
  constructor() { this.groups = new Map(); this.solids = []; this.mirrors = []; this.m = null; this.room = 'living'; this.layer = 'main'; }
  at(x, y, z, rotY, fn) {
    const old = this.m, m = new Matrix4().makeRotationY(rotY).setPosition(x, y, z);
    this.m = old ? old.clone().multiply(m) : m; fn(); this.m = old;
  }
  g(mat) {
    const k = this.room + '|' + mat + '|' + this.layer;
    if (!this.groups.has(k)) this.groups.set(k, { room: this.room, mat, layer: this.layer, p: [], n: [], uv: [], i: [], c: [] });
    return this.groups.get(k);
  }
  // сетка nu×nv; f(i,j) → {p,n,uv}
  grid(mat, nu, nv, f, keep, flip) {
    const g = this.g(mat), base = g.p.length / 3, cen = V(); let cnt = 0; const pts = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const o = f(i, j), p = V().set(...o.p), n = V().set(...o.n);
      if (this.m) { p.applyMatrix4(this.m); n.transformDirection(this.m); }
      pts.push(p); cen.add(p); cnt++;
      g.p.push(p.x, p.y, p.z); g.n.push(n.x, n.y, n.z); g.uv.push(...o.uv);
    }
    cen.multiplyScalar(1 / cnt);
    // точка, из которой запекаем свет: чуть сдвинута от края к центру грани
    const nv3 = V(), first = g.n.length / 3 - pts.length; let vi = first;
    for (const p of pts) { nv3.fromArray(g.n, vi++ * 3); const d = cen.clone().sub(p); d.addScaledVector(nv3, -d.dot(nv3)); const l = d.length(); // только вдоль поверхности, не внутрь тела
      if (l > 1e-6) d.multiplyScalar(Math.min(.012, l * .5) / l); g.c.push(p.x + d.x, p.y + d.y, p.z + d.z); }
    const w = nu + 1, a = V(), b = V(), c = V(), nn = V();
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (keep && !keep(i, j)) continue;
      const q = [j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i];
      for (const t of [[0, 1, 2], [0, 2, 3]]) {
        let [x, y, z] = t.map(k => q[k]);
        a.copy(pts[y]).sub(pts[x]); b.copy(pts[z]).sub(pts[x]); c.crossVectors(a, b);
        if (c.lengthSq() < 1e-16) continue;
        nn.set(g.n[(base + x) * 3], g.n[(base + x) * 3 + 1], g.n[(base + x) * 3 + 2]).add(a.set(g.n[(base + z) * 3], g.n[(base + z) * 3 + 1], g.n[(base + z) * 3 + 2]));
        if (c.dot(nn) < 0) [y, z] = [z, y];
        g.i.push(base + x, base + y, base + z);
      }
    }
  }
  // плоскость ⟂ оси ax на координате c. a/b — диапазоны двух других осей, holes — [a0,a1,b0,b1]
  plane(mat, ax, c, sign, a0, a1, b0, b1, holes = [], cell = .07) {
    const br = (lo, hi, k) => {
      const s = [...new Set([lo, hi, ...holes.flatMap(h => [h[k], h[k + 1]])])].filter(v => v >= lo - 1e-9 && v <= hi + 1e-9).sort((x, y) => x - y), o = [];
      for (let i = 0; i < s.length - 1; i++) { const n = Math.max(1, Math.ceil((s[i + 1] - s[i]) / cell - 1e-6)); for (let j = 0; j < n; j++) o.push(s[i] + (s[i + 1] - s[i]) * j / n); }
      o.push(s.at(-1)); return o;
    };
    const A = br(a0, a1, 0), B = br(b0, b1, 2);
    const inH = (i, j) => { const a = (A[i] + A[i + 1]) / 2, b = (B[j] + B[j + 1]) / 2; return !holes.some(h => a > h[0] && a < h[1] && b > h[2] && b < h[3]); };
    const n = ax === 'x' ? [sign, 0, 0] : ax === 'y' ? [0, sign, 0] : [0, 0, sign];
    this.grid(mat, A.length - 1, B.length - 1, (i, j) => {
      const a = A[i], b = B[j];
      // x: a=z b=y | y: a=x b=z | z: a=x b=y
      return { p: ax === 'x' ? [c, b, a] : ax === 'y' ? [a, c, b] : [a, b, c], n, uv: [a, b] };
    }, inH);
  }
  // параллелепипед со скруглением r; opt: cell, seg, puff, rot (повернуть рисунок), skip
  box(mat, x0, y0, z0, x1, y1, z1, r = .003, o = {}) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1], cell = o.cell || .1, seg = o.seg || (r > .012 ? 3 : 1);
    r = Math.min(r, ...lo.map((l, k) => (hi[k] - l) / 2 - 1e-5));
    const coords = lo.map((l, k) => {
      const h = hi[k], s = [];
      if (r <= 0) { const n = Math.max(1, Math.ceil((h - l) / cell)); for (let i = 0; i <= n; i++) s.push(l + (h - l) * i / n); return s; }
      for (let i = 0; i < seg; i++) s.push(l + r * (1 - Math.tan((1 - i / seg) * Math.PI / 4)));
      const n = Math.max(1, Math.ceil((h - l - 2 * r) / cell)); for (let i = 0; i <= n; i++) s.push(l + r + (h - l - 2 * r) * i / n);
      for (let i = 1; i <= seg; i++) s.push(h - r + r * Math.tan(i / seg * Math.PI / 4));
      return s;
    });
    const puff = o.puff || 0, d = V();
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      if (o.skip && o.skip.includes((s < 0 ? '-' : '+') + 'xyz'[ax])) continue;
      const u = ax === 0 ? 2 : 0, v = ax === 1 ? 2 : 1, U = coords[u], W = coords[v];
      this.grid(mat, U.length - 1, W.length - 1, (i, j) => {
        const p = [0, 0, 0]; p[ax] = s < 0 ? lo[ax] : hi[ax]; p[u] = U[i]; p[v] = W[j];
        const q = p.map((t, k) => r > 0 ? Math.min(hi[k] - r, Math.max(lo[k] + r, t)) : t);
        let n = [0, 0, 0]; n[ax] = s; let out = p;
        if (r > 0) { d.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize(); n = [d.x, d.y, d.z]; out = q.map((t, k) => t + n[k] * r); }
        if (puff) {
          const a = (U[i] - lo[u]) / (hi[u] - lo[u]) * 2 - 1, b = (W[j] - lo[v]) / (hi[v] - lo[v]) * 2 - 1, f = (1 - a * a) * (1 - b * b) * puff;
          out = [...out]; out[ax] += s * f; n = [...n]; n[u] += 2 * a * (1 - b * b) * puff / (hi[u] - lo[u]) * 2 * s * s; n[v] += 2 * b * (1 - a * a) * puff / (hi[v] - lo[v]) * 2;
          const l = Math.hypot(...n); n = n.map(t => t / l);
        }
        const uv = o.uv01 ? [(U[i] - lo[u]) / (hi[u] - lo[u]), (W[j] - lo[v]) / (hi[v] - lo[v])] : o.rot ? [W[j], U[i]] : [U[i], W[j]];
        if (o.uv01 && o.flipU) uv[0] = 1 - uv[0];
        return { p: out, n, uv };
      });
    }
  }
  // тело из колец-суперэллипсов [{x,y,z,rx,rz,e}] — ванна, унитаз, вазы, абажуры
  loft(mat, rings, seg = 28, o = {}) {
    const pt = (r, t) => { const c = Math.cos(t), s = Math.sin(t), e = 2 / (r.e || 2); return [(r.x || 0) + Math.sign(c) * Math.abs(c) ** e * r.rx, r.y, (r.z || 0) + Math.sign(s) * Math.abs(s) ** e * (r.rz ?? r.rx)]; };
    const N = rings.length - 1, a = V(), b = V();
    const P = (i, j) => pt(rings[Math.min(N, Math.max(0, j))], i / seg * Math.PI * 2);
    let sgn = o.inside ? -1 : 1, acc = 0;
    this.grid(mat, seg, N, (i, j) => {
      const p = P(i, j), du = a.set(...P(i + .5, j)).sub(b.set(...P(i - .5, j))).clone();
      let dv = V().set(...P(i, j + 1)).sub(b.set(...P(i, j - 1)));
      if (du.lengthSq() < 1e-10) { const flat = rings[j === 0 ? 1 : N - 1].y - rings[j].y; return { p, n: [0, (j === 0 ? -1 : 1) * sgn * (o.capSign || 1) * (Math.abs(flat) < 1e9 ? 1 : 1), 0], uv: [p[0], p[2]] }; }
      const n = V().crossVectors(dv, du).normalize().multiplyScalar(sgn);
      acc += p[1]; return { p, n: [n.x, n.y, n.z], uv: Math.abs(n.y) > .8 ? [p[0], p[2]] : [i / seg * (o.per || 1), p[1]] };
    });
  }
  cyl(mat, x, y0, z, r, y1, seg = 20, r1 = r) {
    const b = Math.min(.004, r / 3);
    this.loft(mat, [{ x, z, y: y0, rx: 1e-5 }, { x, z, y: y0, rx: r - b }, { x, z, y: y0 + b, rx: r }, ...(y1 - y0 > .3 ? [1, 2, 3, 4].map(k => ({ x, z, y: y0 + (y1 - y0) * k / 5, rx: r + (r1 - r) * k / 5 })) : []), { x, z, y: y1 - b, rx: r1 }, { x, z, y: y1, rx: r1 - b }, { x, z, y: y1, rx: 1e-5 }], seg);
  }
  tube(mat, pts, r, seg = 8) {
    const P = pts.map(p => V().set(...p)), N = P.length - 1;
    const fr = P.map((p, k) => { const t = P[Math.min(N, k + 1)].clone().sub(P[Math.max(0, k - 1)]).normalize(), a = Math.abs(t.y) > .9 ? V().set(1, 0, 0) : V().set(0, 1, 0), u = V().crossVectors(a, t).normalize(); return [u, V().crossVectors(t, u)]; });
    this.grid(mat, seg, N, (i, j) => { const t = i / seg * 6.28318530718, n = fr[j][0].clone().multiplyScalar(Math.cos(t)).addScaledVector(fr[j][1], Math.sin(t)), p = P[j].clone().addScaledVector(n, r); return { p: [p.x, p.y, p.z], n: [n.x, n.y, n.z], uv: [i / seg, j / N] }; });
  }
  solid(x0, z0, x1, z1) { this.solids.push([x0, z0, x1, z1]); }
}

// Какие комнаты видны из точки: смотрим только через проёмы. Остальное не рисуем, картинка от этого не меняется.
// Проём: [откуда, куда, x0, z0, x1, z1, в одну сторону]. Дверь санузла закрыта, её полотно относится к прихожей, как и открытое полотно двери гостиной (поэтому её проём длиннее).
const PORTALS = [['living', 'balcony', -.2, .55, 0, 2.55], ['living', 'hall', 5.45, 2.1, 6.5, 3], ['hall', 'kitchen', 9.48, 2.28, 9.78, 3.18], ['kitchen', 'bed', 12.58, 2.16, 12.72, 3.06], ['bath', 'hall', 7.7, 1.85, 8.58, 1.95, 1]];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// yaw — куда смотрим (0 = −z), half — половина обзора по горизонтали; Math.PI = смотрим во все стороны
export function visibleRooms(room, x, z, yaw = 0, half = Math.PI) {
  const seen = new Set();
  const go = (r, lo, hi, path) => { for (const [a, b, x0, z0, x1, z1, one] of PORTALS) {
    const to = a === r ? b : b === r && !one ? a : null; if (!to || path.includes(to)) continue;
    let l = lo, h = hi;
    if (!(x > x0 - .35 && x < x1 + .35 && z > z0 - .35 && z < z1 + .35)) { // рядом с проёмом видно всё
      const A = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([p, q]) => wrap(Math.atan2(x - p, z - q) - yaw)), mn = Math.min(...A), mx = Math.max(...A);
      if (mx - mn > Math.PI) { const back = Math.min(...A.filter(v => v > 0)), neg = Math.max(...A.filter(v => v <= 0)); if (back > hi && neg < lo) continue; } // проём за спиной
      else { l = Math.max(lo, mn - .02); h = Math.min(hi, mx + .02); if (l >= h) continue; } }
    seen.add(to); if (!one) go(to, l, h, [...path, to]); } };
  // стоим в самом проёме: видны обе стороны
  const at = PORTALS.find(([, , x0, z0, x1, z1]) => x > x0 - .06 && x < x1 + .06 && z > z0 - .06 && z < z1 + .06);
  for (const r of at ? [at[0], at[1]] : [room]) { seen.add(r); go(r, -half, half, [r]); } return seen;
}

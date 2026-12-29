import { PLAN, ORDER, EARLY, ROOMS, H } from './works.js';
const $ = s => document.querySelector(s), mm = v => Math.round(v * 1000), R = v => +v.toFixed(1);
const DATE = '29.12.2026', TAG = { ok: ['ok', 'По схеме заказчика'], '?': ['ask', 'Уточнить'], p: ['pr', 'По 3D-проекту'] };
let room = '', view = 'plan', sel = -1, cap = '';

// ── данные вида: приводим стену, план и потолок к одному списку пунктов
const wallOf = (r, id) => PLAN[r].walls.find(w => w.id === id);
const u = (w, v) => w.dir > 0 ? v - w.a : w.b - v;
function items(r, v) {
  const P = PLAN[r];
  if (v === 'plan') return [];
  if (v === 'ceil') return P.ceil.map(c => { const [x, z] = c.xz, long = r === 'hall' && z > 3.16, x0 = long ? 7.58 : ROOMS[r].box[0], z0 = ROOMS[r].box[1]; return { ...c, x0, z0, dims: [[`от стены ${r === 'hall' && !long ? 'Д' : 'Г'}`, mm(x - x0)], ['от стены А', mm(z - z0)]] }; });
  const w = wallOf(r, v), L = w.b - w.a;
  return w.items.map(i => {
    if (i.at) { const c = u(w, i.at[0]), right = i.from ? i.from === 'R' : c > L / 2; return { ...i, c, right, dims: [[right ? 'от правого угла' : 'от левого угла', mm(right ? L - c : c)], ['от пола', mm(i.at[1])]] }; }
    const [a, b, y0, y1] = i.box, p = [u(w, a), u(w, b)].sort((m, n) => m - n), right = L - p[1] < p[0], off = right ? L - p[1] : p[0];
    return { ...i, p, right, off, dims: [[right ? 'от правого угла' : 'от левого угла', mm(off)], ['ширина', mm(p[1] - p[0])], ['низ', mm(y0)], ['верх', mm(y1)]] };
  });
}
const cls = i => TAG[i.s || 'p'][0];

// ── чертежи: 1 единица = 1 пиксель экрана, поэтому подписи всегда читаются
const T = (x, y, s, c = '', rot = 0) => `<text x="${R(x)}" y="${R(y)}" class="${c}"${rot ? ` transform="rotate(${rot} ${R(x)} ${R(y)})"` : ''}>${s}</text>`;
const tick = (x, y) => `M${R(x - 4)} ${R(y + 4)}L${R(x + 4)} ${R(y - 4)}`;
const dim = (x0, y0, x1, y1, s, c = '') => { const v = Math.abs(x0 - x1) < .5, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = String(s).length * 8.4 + 8, len = Math.abs(v ? y0 - y1 : x0 - x1);
  // короткий размер: число рядом с линией, чтобы его не закрыла метка
  if (c === 'hot' && len < w + 18) { const tx = v ? cx - 13 - w / 2 : Math.max(w / 2 + 2, cx), ty = v ? cy : cy - 23; return `<g class="dim hot"><path d="M${R(x0)} ${R(y0)}L${R(x1)} ${R(y1)}${tick(x0, y0)}${tick(x1, y1)}"/><rect x="${R(tx - w / 2)}" y="${R(ty - 9)}" width="${R(w)}" height="18"/>${T(tx, ty, s)}</g>`; }
  return `<g class="dim ${c}"><path d="M${R(x0)} ${R(y0)}L${R(x1)} ${R(y1)}${tick(x0, y0)}${tick(x1, y1)}"/><rect x="${R(cx - (v ? 9 : w / 2))}" y="${R(cy - (v ? w / 2 : 9))}" width="${R(v ? 18 : w)}" height="${R(v ? w : 18)}"/>${T(cx, cy, s, '', v ? -90 : 0)}</g>`; };
const pin = (x, y, n, c, on) => `<g class="pin ${c}${on ? ' on' : ''}"><circle cx="${R(x)}" cy="${R(y)}" r="${on ? 13 : 11}"/>${T(x, y, n)}</g>`;
const open = (w, h, label, s) => `<svg id="draw" viewBox="0 0 ${R(w)} ${R(h)}" width="${R(w)}" height="${R(h)}" role="img" aria-label="${label}">${s}</svg>`;

let hits = [];
function drawWall(r, v, W) {
  const w = wallOf(r, v), L = w.b - w.a, top = 2.84, ml = 34, mr = 14, k = Math.min((W - ml - mr) / L, 330 / top), x0 = ml + (W - ml - mr - L * k) / 2, y0 = 14 + top * k, X = q => x0 + q * k, Y = q => y0 - q * k, it = items(r, v);
  let s = `<rect class="wall" x="${R(X(0))}" y="${R(Y(H))}" width="${R(L * k)}" height="${R(H * k)}"/>`; hits = [];
  const order = it.map((i, n) => [i, n]).filter(([i]) => i.p).sort(([a], [b]) => (b.p[1] - b.p[0]) * (b.box[3] - b.box[2]) - (a.p[1] - a.p[0]) * (a.box[3] - a.box[2]));
  for (const [i, n] of order) { const [, , b0, b1] = i.box, bx = X(i.p[0]), by = Y(b1), bw = (i.p[1] - i.p[0]) * k, bh = (b1 - b0) * k; s += `<rect class="it ${i.kind || ''}${n === sel ? ' on' : ''}" x="${R(bx)}" y="${R(by)}" width="${R(bw)}" height="${R(bh)}"/>`; if (i.kind === 'rad') for (let q = 1; q < 6; q++) s += `<path class="thin" d="M${R(bx + bw * q / 6)} ${R(by)}v${R(bh)}"/>`; hits.push({ n, r: [bx, by, bx + bw, by + bh], a: bw * bh }); }
  s += `<path class="floor" d="M${R(X(0) - 8)} ${R(y0)}H${R(X(L) + 8)}"/>` + dim(X(0), y0 + 22, X(L), y0 + 22, mm(L)) + dim(X(0) - 18, y0, X(0) - 18, Y(H), mm(H));
  // номера предметов в свободном углу, номера точек в самой точке
  const used = it.filter(i => i.at).map(i => [X(i.c), Y(i.at[1])]);
  for (const [i, n] of order) { const h = hits.find(q => q.n === n).r, mx = (h[0] + h[2]) / 2, my = (h[1] + h[3]) / 2, near = (x, y) => used.some(([a, b]) => Math.hypot(a - x, b - y) < 19), c = [[mx, my], [h[0] + 10, h[1] + 10], [h[2] - 10, h[1] + 10], [h[0] + 10, h[3] - 10], [h[2] - 10, h[3] - 10], [mx, h[1] + 10], [mx, h[3] - 10], [h[0] + 10, my], [h[2] - 10, my]].find(([x, y]) => !near(x, y)) || [mx, my]; used.push(c); s += `<g class="num ${cls(i)}${n === sel ? ' on' : ''}"><circle cx="${R(c[0])}" cy="${R(c[1])}" r="9"/>${T(c[0], c[1], n + 1)}</g>`; hits.push({ n, c }); }
  it.forEach((i, n) => { if (i.at) { const c = [X(i.c), Y(i.at[1])]; hits.push({ n, c, pt: 1 }); if (n !== sel) s += pin(...c, n + 1, cls(i)); } });
  const i = it[sel];
  if (i?.at) { const x = X(i.c), y = Y(i.at[1]), e = X(i.right ? L : 0); s += dim(Math.min(e, x), y, Math.max(e, x), y, i.dims[0][1], 'hot') + dim(x, y0, x, y, i.dims[1][1], 'hot') + pin(x, y, sel + 1, cls(i), 1); }
  else if (i) { const [, , b0, b1] = i.box, a = X(i.p[0]), b = X(i.p[1]), up = Y(b1), yy = up > 32 ? up - 11 : up + 14; s += dim(a, yy, b, yy, i.dims[1][1], 'hot'); if (i.off > .02) s += i.right ? dim(b, yy, X(L), yy, i.dims[0][1], 'hot') : dim(X(0), yy, a, yy, i.dims[0][1], 'hot'); const vx = Math.min(b - 11, W - 16); s += dim(vx, Y(b0), vx, up, mm(b1 - b0), 'hot'); if (b0 > .02) s += dim(vx, y0, vx, Y(b0), mm(b0), 'hot'); }
  return open(W, y0 + 36, `Стена ${v}, ${mm(L)} на ${mm(H)} миллиметров`, s);
}
function drawPlan(r, W, ceil) {
  const P = PLAN[r], [bx, bz, ex, ez] = ROOMS[r].box, m = 40, k = Math.min((W - 2 * m) / (ex - bx), 400 / (ez - bz)), x0 = (W - (ex - bx) * k) / 2, X = q => x0 + (q - bx) * k, Z = q => m + (q - bz) * k, hh = m * 2 + (ez - bz) * k;
  const rect = (q, c, rx = 0) => `<rect class="${c}" x="${R(X(q[0]))}" y="${R(Z(q[1]))}" width="${R((q[2] - q[0]) * k)}" height="${R((q[3] - q[1]) * k)}" rx="${R(rx)}"/>`;
  let s = `<defs><pattern id="tile" width="${R(.6 * k)}" height="${R(.6 * k)}" patternUnits="userSpaceOnUse" x="${R(X(P.tile?.[0][0] || 0))}" y="${R(Z(P.tile?.[0][1] || 0))}"><path d="M0 0H${R(.6 * k)}M0 0V${R(.6 * k)}" class="grid"/></pattern></defs>`; hits = [];
  const poly = P.poly.map(([x, z], n) => `${n ? 'L' : 'M'}${R(X(x))} ${R(Z(z))}`).join('') + 'Z';
  s += `<path class="${ceil ? 'cfill' : 'pfill'}" d="${poly}"/>`;
  if (!ceil) { for (const t of P.tile || []) s += rect(t, 'tile'); for (const f of P.furn) { s += rect(f, f[4] === 'wall' ? 'solid' : 'it', f[5] ? 99 : 0); if (f[4] !== 'wall') { const w = (f[2] - f[0]) * k, h = (f[3] - f[1]) * k, v = w < f[4].length * 8.5 && h > w; if (Math.max(w, h) > f[4].length * 6) s += T(X((f[0] + f[2]) / 2), Z((f[1] + f[3]) / 2), f[4], 'fn', v ? -90 : 0); } } for (const q of P.rad || []) s += rect(q, 'radp'); }
  else for (const n of P.niche || []) s += rect(n, 'niche');
  s += `<path class="outline" d="${poly}"/>`;
  for (const d of P.doors) { const a = [X(d.a[0]), Z(d.a[1])], b = [X(d.b[0]), Z(d.b[1])]; s += `<path class="gap" d="M${a.map(R)}L${b.map(R)}"/>`; if (d.k === 'win') s += `<path class="win" d="M${a.map(R)}L${b.map(R)}"/>`; if (d.to && !ceil) { const hg = [X(d.h[0]), Z(d.h[1])], t = [X(d.to[0]), Z(d.to[1])], o = d.a[0] === d.h[0] && d.a[1] === d.h[1] ? b : a, rr = Math.hypot(t[0] - hg[0], t[1] - hg[1]), cr = (t[0] - hg[0]) * (o[1] - hg[1]) - (t[1] - hg[1]) * (o[0] - hg[0]); s += `<path class="leaf" d="M${hg.map(R)}L${t.map(R)}"/><path class="arc" d="M${t.map(R)}A${R(rr)} ${R(rr)} 0 0 ${cr > 0 ? 1 : 0} ${o.map(R)}"/>`; } }
  // размеры сторон снаружи и буквы стен (нажимаются)
  for (const w of P.walls) { const c = (w.a + w.b) / 2, h = w.side === 'n' || w.side === 's', full = (w.b - w.a) * k; let x, y, dx = 0, dy = 0;
    if (h) { const z = w.side === 'n' ? bz : ez; x = X(c); y = Z(z); dy = w.side === 'n' ? -1 : 1; } else { x = X(w.side === 'w' ? (w.x ?? (r === 'hall' ? 7.58 : bx)) : ex); y = Z(c); dx = w.side === 'w' ? -1 : 1; }
    // размер готовой стены на плане: полная сторона комнаты
    const g = 20; s += h ? dim(X(w.a), y + dy * g, X(w.b), y + dy * g, mm(w.b - w.a)) : dim(x + dx * g, Z(w.a), x + dx * g, Z(w.b), mm(w.b - w.a));
    if (!ceil) { const p = h ? [X(w.a) + Math.min(full * .2, 34) , y + dy * g] : [x + dx * g, Z(w.a) + Math.min(full * .2, 34)]; s += `<g class="let"><circle cx="${R(p[0])}" cy="${R(p[1])}" r="12"/>${T(...p, w.id)}</g>`; hits.push({ wall: w.id, c: p, pt: 1 }); } }
  if (ceil) { const it = items(r, 'ceil'); it.forEach((i, n) => { const c = [X(i.xz[0]), Z(i.xz[1])]; hits.push({ n, c, pt: 1 }); if (n !== sel) s += pin(...c, n + 1, cls(i)); }); const i = it[sel]; if (i) { const c = [X(i.xz[0]), Z(i.xz[1])]; s += dim(X(i.x0), c[1], c[0], c[1], i.dims[0][1], 'hot') + dim(c[0], Z(i.z0), c[0], c[1], i.dims[1][1], 'hot') + pin(...c, sel + 1, cls(i), 1); } }
  return open(W, hh, `${ceil ? 'Потолок' : 'План'}: ${ROOMS[r].name}`, s);
}
// вся квартира, повёрнута на 90°, чтобы занять высоту телефона
function drawAll(W) {
  const k = Math.min((W - 20) / 6.7, 34), w = 6.5 * k, x0 = (W - w) / 2, X = z => x0 + (6.3 - z) * k, Y = x => 8 + (x + 1.3) * k; hits = []; let s = '';
  for (const r of ORDER) { const d = PLAN[r].poly.map(([x, z], n) => `${n ? 'L' : 'M'}${R(X(z))} ${R(Y(x))}`).join('') + 'Z', [a, b, c, e] = ROOMS[r].box, hall = r === 'hall', cx = X(hall ? 4.1 : (b + e) / 2), cy = Y(hall ? 8.55 : (a + c) / 2); s += `<a href="#${r}" class="room"><path d="${d}"/>${T(cx, cy - 7, ROOMS[r].name, r === 'bath' ? 'rn sm' : 'rn')}${T(cx, cy + 9, ROOMS[r].area, 'ra')}</a>`; }
  return open(W, Y(17.5) + 8, 'План всей квартиры: нажмите на комнату', s);
}

// ── страницы
const row = (i, n) => `<li><button class="row${n === sel ? ' on' : ''}" data-n="${n}"><span class="badge ${cls(i)}">${n + 1}</span><span class="body"><b>${i.name}</b><span class="dims">${i.dims.map(([t, v]) => `<span>${t} <em>${v}</em></span>`).join('')}</span>${i.note ? `<span class="note">${i.note}</span>` : ''}${i.s === '?' ? '<span class="warn">Уточнить у заказчика</span>' : ''}</span></button></li>`;
const width = () => Math.min(document.documentElement.clientWidth, 720);
function home() {
  $('#head').innerHTML = `<h1>Чертежи для строителей</h1><a class="b3d" href="./">Открыть 3D</a>`;
  $('#app').innerHTML = `<p class="alert"><b>Перед работой проверьте размеры замером.</b> Они сняты с плана и 3D-проекта. Высота потолка 2700 принята условно.</p>
  <h2>Выберите комнату</h2><div class="sheet">${drawAll(width())}</div>
  <h2>Сделать до штукатурки и плитки</h2><ol class="early">${EARLY.map(([a, b, r]) => `<li><a href="#${r}"><b>${a}</b><span>${b}</span></a></li>`).join('')}</ol>
  <h2>Обозначения</h2><ul class="key"><li><span class="badge ok">1</span>Размер со схемы заказчика</li><li><span class="badge pr">2</span>Размер из 3D-проекта, согласовать перед работой</li><li><span class="badge ask">3</span>Не штробить, пока не уточнили</li></ul>
  <p class="foot">Все размеры в миллиметрах, высоты от чистого пола. Версия от ${DATE}.</p>`;
}
function page() {
  const P = PLAN[room], it = items(room, view), tabs = [['plan', 'План'], ...P.walls.map(w => [w.id, w.id]), ['ceil', 'Потолок']], w = wallOf(room, view), W = width();
  $('#head').innerHTML = `<h1>${ROOMS[room].name}<small>${ROOMS[room].area}</small></h1><a class="b3d" href="./#${room}">Открыть 3D</a>`;
  cap = w ? `<b>Стена ${view}.</b> Вид из комнаты. ${it.length ? 'Нажмите на номер, чтобы увидеть размеры.' : ''}${w.hint ? ' ' + w.hint : ''}` : view === 'ceil' ? '<b>Потолок.</b> Вид сверху, как на плане. Нажмите на светильник.' : '<b>План.</b> Нажмите на букву, чтобы открыть стену.';
  const list = view === 'plan' ? `<ul class="walls">${P.walls.map(q => `<li><a href="#${room}/${q.id}"><span class="lt">${q.id}</span><span><b>Стена ${q.id}</b><span>${q.items.length ? q.items.slice(0, 3).map(i => i.name.split(',')[0]).join(', ') : 'Пустая стена'}</span></span><em>${mm(q.b - q.a)}</em></a></li>`).join('')}</ul>` : it.length ? `<ol class="rows">${it.map(row).join('')}</ol>` : '<p class="none">На этой стене по проекту ничего нет.</p>';
  $('#app').innerHTML = `<nav class="tabs" aria-label="Что показать">${tabs.map(([k, t]) => `<a href="#${room}/${k}"${k === view ? ' aria-current="true"' : ''}${t.length === 1 ? ` aria-label="Стена ${t}"` : ''}>${t}</a>`).join('')}</nav>
  <p class="cap" id="cap" aria-live="polite"></p><div class="sheet" id="sheet"></div>${list}
  ${P.ask.length ? `<section class="ask"><h2>Уточнить у заказчика</h2><ul>${P.ask.map(a => `<li>${a}</li>`).join('')}</ul></section>` : ''}
  <h2>Отделка</h2><dl>${P.fin.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
  <h2>Как должно получиться</h2><a href="./#${room}" class="photo"><img src="./foto/${room}.jpg" alt="${ROOMS[room].name} в 3D-проекте" loading="lazy" width="960" height="600"><span>Осмотреться в 3D</span></a>
  <p class="foot">Размеры в миллиметрах, высоты от чистого пола. Перед работой проверить замером. Версия от ${DATE}.</p>`;
  sheet(W);
}
const sheet = (W = width()) => { $('#sheet').innerHTML = view === 'plan' || view === 'ceil' ? drawPlan(room, W, view === 'ceil') : drawWall(room, view, W); const i = items(room, view)[sel]; $('#cap').innerHTML = i ? `<b>${sel + 1}. ${i.name}</b><br>${i.dims.map(([t, v]) => `${t} <b>${v}</b>`).join(', ')}` : cap; document.querySelectorAll('.row').forEach((b, n) => { b.classList.toggle('on', n === sel); b.setAttribute('aria-pressed', n === sel); }); };
function bar() { let n = $('#bar'); if (!n) { n = document.createElement('nav'); n.id = 'bar'; n.setAttribute('aria-label', 'Комнаты'); document.body.append(n); } n.innerHTML = [['', 'Вся квартира'], ...ORDER.map(r => [r, ROOMS[r].name])].map(([r, t]) => `<a href="#${r}"${r === room ? ' aria-current="page"' : ''}>${t}</a>`).join(''); const c = n.querySelector('[aria-current]'); n.scrollLeft = c.offsetLeft - (n.clientWidth - c.offsetWidth) / 2; }
function route() {
  const [r, v] = decodeURIComponent(location.hash.slice(1)).split('/'), same = r === room; room = PLAN[r] ? r : ''; view = room && (v === 'ceil' || wallOf(room, v)) ? v : 'plan'; sel = -1;
  room ? page() : home(); bar(); if (!same || !room) scrollTo(0, 0); document.title = room ? `${ROOMS[room].name}: чертежи` : 'Чертежи для строителей';
}
const pick = n => { sel = n === sel ? -1 : n; sheet(); };
addEventListener('click', e => {
  const b = e.target.closest('.row'); if (b) { pick(+b.dataset.n); const t = $('#sheet').getBoundingClientRect(); if (sel >= 0 && t.top < 110) scrollBy({ top: t.top - 120, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); return; }
  const s = e.target.closest('#sheet svg'); if (!s) return; const q = s.getBoundingClientRect(), x = (e.clientX - q.left) * s.viewBox.baseVal.width / q.width, y = (e.clientY - q.top) * s.viewBox.baseVal.height / q.height;
  const near = hits.filter(h => h.c).map(h => ({ h, d: Math.hypot(h.c[0] - x, h.c[1] - y) - (h.pt ? 4 : 0) })).filter(h => h.d < 20).sort((a, b) => a.d - b.d)[0]?.h || hits.filter(h => h.r && x >= h.r[0] && x <= h.r[2] && y >= h.r[1] && y <= h.r[3]).sort((a, b) => a.a - b.a)[0];
  if (near?.wall) location.hash = `${room}/${near.wall}`; else if (near) pick(near.n); else if (sel >= 0) pick(sel);
});
let lw = width(); addEventListener('resize', () => { if (width() !== lw) { lw = width(); room ? sheet() : home(); } }); addEventListener('hashchange', route); route();

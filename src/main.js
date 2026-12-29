import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { buildScene, ROOMS, WALK, SOCKETS } from './scene.js';
import { MATS } from './materials.js'; import { makeTextures } from './textures.js'; import { SUN } from './sun.js';
import meta from './light-meta.json'; import './style.css';

const $ = s => document.querySelector(s), coarse = matchMedia('(pointer: coarse)').matches, small = coarse;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio, coarse ? 1.75 : 2); renderer.setPixelRatio(DPR); renderer.toneMapping = THREE.AgXToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
$('#view').append(renderer.domElement);
const W = () => document.documentElement.clientWidth, Hh = () => document.documentElement.clientHeight;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .05, 300); camera.rotation.order = 'YXZ';

// ── вид за окном и фон макета
const skyU = { eve: { value: 0 }, plan: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU, vertexShader: `varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `
varying vec3 d; uniform float eve, plan; float h(float x){ return fract(sin(x*127.1)*43758.5453); } float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float nn(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
void main(){ vec3 v=normalize(d); float az=atan(v.z,v.x)/6.2831853+.5, el=v.y; float t=pow(1.-clamp(el,0.,1.),4.);
 vec3 day=mix(vec3(2.2,3.6,6.2),vec3(6.6,7.2,7.6),t), ev=mix(vec3(.015,.025,.075),vec3(.30,.16,.12),pow(t,2.2)); vec3 c=mix(day,ev,eve);
 float m=.05+.055*nn(az*26.)+.03*nn(az*61.)+.012*nn(az*170.); c=mix(c,mix(vec3(4.2,4.9,5.7),vec3(.045,.04,.07),eve),smoothstep(.004,-.004,el-m));
 for(int l=0;l<3;l++){ float fl=float(l), n=70.-16.*fl, x=az*n+fl*7.3, id=floor(x), f=fract(x), w=.30+.2*h(id+fl*40.), H=(.012+.085*pow(h(id*1.7+fl*9.),2.)*(1.+.4*fl))-.03*fl; float in_=smoothstep(w,w-.03,abs(f-.5))*smoothstep(H,H-.0015,el);
  float sh=.75+.5*h(id+3.); vec3 bd=mix(vec3(3.4,3.6,3.8),vec3(2.2,2.05,1.9),fl*.5)*sh, be=mix(vec3(.05,.045,.07),vec3(.022,.02,.032),fl*.5);
  vec2 g=vec2((f-.5)*(13.-2.*fl),el*(330.-70.*fl)); vec2 gi=floor(g), gf=abs(fract(g)-.5); float win=smoothstep(.34,.26,gf.x)*smoothstep(.36,.26,gf.y); bd*=1.-.38*win; be+=win*step(.62,h(gi+id*3.1+fl))*vec3(1.1,.62,.26)*(.4+.8*h(gi+id)); c=mix(c,mix(bd,be,eve),in_); }
 c=mix(c,mix(vec3(1.7,1.75,1.55),vec3(.018,.018,.022),eve),smoothstep(0.,-.03,el+.045)); 
 vec3 pl=mix(vec3(.60,.565,.51),vec3(.022,.022,.03),eve)*(1.-.18*length(gl_FragCoord.xy/2000.-.5)); gl_FragColor=vec4(mix(c,pl,plan),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` })); scene.add(sky);

// ── сцена с запечённым светом
const built = buildScene(), mix = { value: 0 }, sunOn = { value: 1 }, allMats = [], ceil = new THREE.Group(), main = new THREE.Group(), roomMats = {}; scene.add(main, ceil);
const [bin] = await Promise.all([fetch(import.meta.env.BASE_URL + 'light.bin?v=' + meta.v).then(r => { if (!r.ok) throw new Error('light.bin'); return r.arrayBuffer(); })]);
const u16 = new Uint16Array(bin), count = built.groups.reduce((a, g) => a + g.p.length / 3, 0); if (count !== meta.count || u16.length !== count * 6) throw new Error('Запечённый свет устарел: выполните npm run bake');
const tex = makeTextures(renderer, MATS, small);

const patch = (mat, room) => { const [x0, z0, x1, z1] = ROOMS[room].box, U = { uMix: mix, bMin: { value: new THREE.Vector3(x0, 0, z0) }, bMax: { value: new THREE.Vector3(x1, 2.7, z1) }, bPos: { value: probePos(room) }, uAvg: { value: new THREE.Vector2(...meta.avg[room]) } };
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 lDay, lEve; uniform float uMix; varying vec3 vB, vWP;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvB=mix(lDay*lDay,lEve*lEve,uMix)*${meta.max.toFixed(1)}; vWP=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB, vWP; uniform vec3 bMin,bMax,bPos; uniform vec2 uAvg; uniform float uMix;`)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
        { vec3 r=reflectVec+1e-5, P=clamp(vWP,bMin+.01,bMax-.01); vec3 a=(bMax-P)/r,b=(bMin-P)/r,m=max(a,b); float t=min(min(m.x,m.y),m.z); reflectVec=P+r*t-bPos; }`))
      .replace('#include <lights_fragment_begin>', room === 'balcony' ? '#include <lights_fragment_begin>' : room === 'living' ? '#include <lights_fragment_begin>\n{ float k=step(vWP.y,2.36)*step(vWP.x,5.3); reflectedLight.directDiffuse*=k; reflectedLight.directSpecular*=k; }' : '#include <lights_fragment_begin>\nreflectedLight.directDiffuse=vec3(0.); reflectedLight.directSpecular=vec3(0.);') // солнце с запада туда не попадает
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\nirradiance=vB*PI; { float l=dot(vB,vec3(.3,.5,.2)), o=clamp(l/(.55*mix(uAvg.x,uAvg.y,uMix)),0.,1.); radiance*=mix(.12,1.,o); }`); };
  mat.customProgramCacheKey = () => 'baked' + (room === 'living' ? 1 : room === 'balcony' ? 2 : 0); };
const probePos = r => { const [a, b, c, d] = ROOMS[r].box; return r === 'hall' ? new THREE.Vector3(8.2, 1.4, 3.1) : r === 'kitchen' ? new THREE.Vector3(11.0, 1.35, 1.05) : new THREE.Vector3((a + c) / 2, 1.4, (b + d) / 2); };
const mirrors = []; let offset = 0;
for (const g of built.groups) {
  const m = MATS[g.mat], geo = new THREE.BufferGeometry(), n = g.p.length / 3; geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2)); geo.setIndex(g.i);
  const off = offset, sl = (k) => { const o = new Uint16Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[i * 4 + c] = u16[(off + i) * 6 + k + c]; const ib = new THREE.InterleavedBuffer(o, 4); return new THREE.InterleavedBufferAttribute(ib, 3, 0, true); };
  let mat;
  if (m.flat) mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...m.a) });
  else if (m.glass) mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .03, transparent: true, opacity: .09, side: THREE.DoubleSide, depthWrite: false });
  else if (g.mat === 'shade') { mat = new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color() } }, side: THREE.DoubleSide, // рисовая бумага: светлее в центре, видны рёбра
    vertexShader: 'varying vec3 vN,vE; varying float vY; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vE=-p.xyz; vY=position.y; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 color; varying vec3 vN,vE; varying float vY; void main(){ float d=abs(dot(normalize(vN),normalize(vE))); float r=abs(fract(vY*42.)-.5)*2.; vec3 c=color*mix(.42,1.08,pow(d,.8))*(1.-.16*smoothstep(.72,1.,r)); c*=mix(vec3(1.,.86,.68),vec3(1.),d); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }); mat.color = mat.uniforms.color.value; mat.userData.emit = m; }
  else if (m.emit) { mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); mat.userData.emit = m; }
  else { mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(...m.a), roughness: m.r, metalness: m.m || 0, side: m.ds ? THREE.DoubleSide : THREE.FrontSide });
    const t = tex[g.mat]; if (t) { mat.color.set(0xffffff); const mk = x => { const c = x.clone(); c.repeat.set(...t.rep); return c; }; mat.map = t.map; mat.map.repeat.set(...t.rep); if (t.normal) { mat.normalMap = t.normal; t.normal.repeat.set(...t.rep); mat.normalScale.setScalar(t.bump); } }
    if (m.op) { mat.transparent = true; mat.opacity = m.op; mat.depthWrite = false; } geo.setAttribute('lDay', sl(0)); geo.setAttribute('lEve', sl(3)); patch(mat, g.room); (roomMats[g.room] ||= []).push(mat); }
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = !m.pass && !m.flat; mesh.receiveShadow = !m.flat && !m.emit && !m.glass; mesh.userData = { room: g.room, mat: g.mat }; if (m.glass) { mesh.renderOrder = 3; (roomMats[g.room] ||= []).push(mat); } if (m.op) mesh.renderOrder = 4; allMats.push(mat); (g.layer === 'ceil' ? ceil : main).add(mesh); offset += n; g.p = g.n = g.uv = g.c = null;
}
// зеркала
for (const q of built.mirrors) { const g = q.round ? new THREE.CircleGeometry(q.w / 2, 64) : new THREE.PlaneGeometry(q.w, q.h), k = small ? 512 : 1024, a = q.h / q.w, r = new Reflector(g, { textureWidth: a > 1 ? k : k, textureHeight: Math.round(k * Math.min(1.5, Math.max(.6, a))), clipBias: .002, color: 0xd6d8d4, multisample: 4 }); r.position.set(q.x, q.y, q.z); r.rotation.y = q.ry; mirrors.push(r); main.add(r); }

const sun = new THREE.DirectionalLight(new THREE.Color(...SUN.col), SUN.E), sd = new THREE.Vector3(...SUN.dir).normalize(); sun.position.set(3, .5, 1.6).addScaledVector(sd, 25); sun.target.position.set(3, .5, 1.6); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -4, near: 1, far: 50 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.shadow.radius = 2.5; scene.add(sun, sun.target);

// ── время суток, отражения
let eve = 0; const cache = {}, pm = new THREE.PMREMGenerator(renderer);
const EXPO = { living: [1.9, 1.0], kitchen: [1.9, .85], bed: [1.8, .95], hall: [1.0, 1.1], bath: [1.4, 1.25], balcony: [.42, 1.5], plan: [.95, 1.15] };
function setTime(e) {
  eve = e; mix.value = e; skyU.eve.value = e; sun.intensity = e ? 0 : SUN.E; sun.visible = !e;
  for (const m of allMats) if (m.userData.emit) { const { a, emit } = m.userData.emit, k = (e ? 5.5 : emit < 1 ? 1.5 : 3.2) * emit; m.color.setRGB(a[0] * k, a[1] * k, a[2] * k); }
  if (!cache[e]) { cache[e] = {}; const cv = ceil.visible, pl = skyU.plan.value; ceil.visible = true; skyU.plan.value = 0; mirrors.forEach(m => m.visible = false); for (const ms of Object.values(roomMats)) for (const m of ms) m.envMap = null;
    for (let pass = 0; pass < 2; pass++) { const got = {}; for (const r of Object.keys(ROOMS)) { const rt = new THREE.WebGLCubeRenderTarget(small ? 128 : 256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(.05, 200, rt); cc.position.copy(probePos(r)); scene.add(cc); cc.update(renderer, scene); scene.remove(cc); got[r] = pm.fromCubemap(rt.texture).texture; rt.dispose(); } for (const [r, ms] of Object.entries(roomMats)) for (const m of ms) { m.envMap = got[r]; m.needsUpdate = true; } cache[e] = got; }
    ceil.visible = cv; skyU.plan.value = pl; mirrors.forEach(m => m.visible = true); }
  for (const [r, ms] of Object.entries(roomMats)) for (const m of ms) m.envMap = cache[e][r];
  document.body.classList.toggle('eve', !!e); dirty = 3;
}
// ── камеры
const VIEWS = { living: [[5.25, 1.5, 2.72], [1.7, .95, .75]], living2: [[.55, 1.5, .5], [4.6, 1.0, 2.6]], kitchen: [[12.3, 1.55, 3.0], [10.6, 1.12, .3]], bed: [[13.78, 1.6, 2.65], [16.4, .85, 1.35]], bed2: [[16.0, 1.55, 2.4], [12.9, 1.35, 1.1]], hall: [[8.75, 1.55, 3.0], [7.6, 1.3, 4.6]], hall2: [[7.95, 1.55, 3.3], [9.0, 1.0, 5.5]], bath: [[7.3, 1.6, 1.6], [9.2, .8, .7]], bath2: [[8.6, 1.6, 1.75], [7.2, .8, .5]], balcony: [[-.6, 1.55, 2.45], [-1.2, 1.35, .6]] };
let hintOff = false, mode = 'plan', dirty = 3, yaw = 0, pitch = 0, target = null, tween = null, expo = 1, cur = 'plan';
const orbit = new OrbitControls(camera, renderer.domElement); orbit.enableDamping = true; orbit.maxPolarAngle = 1.25; orbit.minDistance = 4; orbit.maxDistance = 40; orbit.addEventListener('change', () => dirty = 2);
const roomAt = (x, z) => { for (const [k, r] of Object.entries(ROOMS)) { const [a, b, c, d] = r.box; if (k !== 'hall' && x >= a && x <= c && z >= b && z <= d) return k; } return 'hall'; };
function look(p, t) { const d = new THREE.Vector3(...t).sub(new THREE.Vector3(...p)); yaw = Math.atan2(-d.x, -d.z); pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); }
function fit() { const w = W(), h = Hh(); renderer.setSize(w, h); camera.aspect = w / h; const wide = mode === 'plan' ? 45 : 74, v = 2 * Math.atan(Math.tan(wide * Math.PI / 360) / Math.max(camera.aspect, mode === 'plan' ? 1.7 : .9)) * 180 / Math.PI; camera.near = mode === 'plan' ? 2 : .05; camera.fov = mode === 'plan' ? 35 : Math.min(78, Math.max(v, 50)); camera.updateProjectionMatrix(); dirty = 3; }
function go(k) {
  cur = k; target = null; tween = null; const plan = k === 'plan'; mode = plan ? 'plan' : 'walk'; ceil.visible = !plan; skyU.plan.value = plan ? 1 : 0; orbit.enabled = plan; fit();
  if (plan) { const asp = W() / Hh(), d = asp > 1 ? Math.max(17.5, 34 / asp) : Math.min(39, 19 / asp); orbit.target.set(8.1, 0, asp > 1 ? 2.3 : 2.8); camera.position.set(8.1, d * .95, 2.3 + d * .34); if (asp < 1) { orbit.target.set(8, 0, 2.6); camera.position.set(8 + .1, d * .99, 2.8); camera.up.set(1, 0, 0); } else camera.up.set(0, 1, 0); orbit.update(); }
  else { camera.up.set(0, 1, 0); const [p, t] = VIEWS[k]; camera.position.set(...p); look(p, t); expo = EXPO[roomAt(p[0], p[2])][eve]; }
  document.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === k)); $('#hint').hidden = plan || hintOff; $('#works').href = 'stroiteli.html' + (plan ? '' : '#' + cur); $('#sock').hidden = !(k === 'kitchen'); if (k !== 'kitchen') setSock(false); dirty = 3;
}
// ── прогулка
const okAt = (x, z) => { const r = .16; const ins = WALK.some(([a, b, c, d]) => x >= a + r && x <= c - r && z >= b + r && z <= d - r); return ins && !built.solids.some(([a, b, c, d]) => x > a - .1 && x < c + .1 && z > b - .1 && z < d + .1); };
const step = (dx, dz) => { const p = camera.position, free = okAt(p.x, p.z), wal = (x, z) => free ? okAt(x, z) : WALK.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d); let mv = false; if (wal(p.x + dx, p.z)) { p.x += dx; mv = true; } if (wal(p.x, p.z + dz)) { p.z += dz; mv = true; } if (mv) dirty = 2; return mv; };
const keys = new Set(), map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr' };
addEventListener('keydown', e => { if (map[e.code] && mode === 'walk') { keys.add(map[e.code]); target = null; e.preventDefault(); } }); addEventListener('keyup', e => keys.delete(map[e.code])); addEventListener('blur', () => keys.clear());
const el = renderer.domElement; let drag = null; const ray = new THREE.Raycaster();
el.addEventListener('pointerdown', e => { if (mode !== 'walk' || drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0 }; el.setPointerCapture(e.pointerId); });
el.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.m += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; const k = coarse ? .0052 : .0034; yaw += dx * k; pitch = Math.max(-1.3, Math.min(1.3, pitch + dy * k)); dirty = 2; });
const up = e => { if (!drag || drag.id !== e.pointerId) return; if (coarse) { hintOff = true; $('#hint').hidden = true; } const tap = drag.m < 7 && e.type === 'pointerup'; drag = null; if (!tap) return; ray.setFromCamera(new THREE.Vector2(e.clientX / W() * 2 - 1, 1 - e.clientY / Hh() * 2), camera); const d = ray.ray.direction, o = ray.ray.origin; if (d.y < -.05) { const t = -o.y / d.y; target = { x: o.x + d.x * Math.min(t, 6), z: o.z + d.z * Math.min(t, 6) }; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

// ── подписи
const labels = []; const lab = (html, p, cls, on) => { const n = document.createElement('div'); n.className = 'lab ' + cls; n.innerHTML = html; $('#labels').append(n); labels.push({ n, p: new THREE.Vector3(...p), on }); };
for (const [k, r] of Object.entries(ROOMS)) { const [a, b, c, d] = r.box, p = k === 'hall' ? [8.2, 2.7, 4.2] : [(a + c) / 2, 2.7, (b + d) / 2]; lab(`<b>${r.name}</b><span>${r.area}</span>`, p, 'room', () => mode === 'plan'); }
let sock = false; const setSock = v => { sock = v; $('#sock').setAttribute('aria-pressed', v); $('#legend').hidden = !v; dirty = 2; };
const dots = new THREE.Group(); dots.visible = false; main.add(dots); SOCKETS.forEach((s, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.075 * (s.n || 1), .075), new THREE.MeshBasicMaterial({ color: s.q ? 0xe0a02c : 0x2f7de0, depthTest: false, transparent: true, opacity: .9, side: 2 })); m.position.set(...s.p); if (s.w === 'L') m.rotation.y = Math.PI / 2; m.renderOrder = 9; dots.add(m); lab(String(i + 1), s.p, 'pin' + (s.q ? ' q' : ''), () => sock); });
$('#legend ol').innerHTML = SOCKETS.map(s => `<li class="${s.q ? 'q' : ''}"><b>${s.t}</b> <span>${s.d} от угла, высота ${s.h}</span></li>`).join('');

// ── интерфейс
document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => go(b.dataset.v)); $('#time').onclick = () => { setTime(eve ? 0 : 1); $('#time').textContent = eve ? 'Вечер' : 'День'; if (mode === 'walk') expo = EXPO[roomAt(camera.position.x, camera.position.z)][eve]; }; $('#sock').onclick = () => setSock(!sock); addEventListener('resize', () => mode === 'plan' ? go('plan') : fit());
const v = new THREE.Vector3(); let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (mode === 'plan') { orbit.update(); expo = EXPO.plan[eve]; } else {
    let f = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0), s = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0); const t = (keys.has('tl') ? 1 : 0) - (keys.has('tr') ? 1 : 0); if (t) { yaw += t * dt * 1.7; dirty = 2; } const S = Math.sin(yaw), C = Math.cos(yaw), q = 1.7 * dt; if (f || s) step((-S * f + C * s) * q, (-C * f - S * s) * q);
    if (target) { const dx = target.x - camera.position.x, dz = target.z - camera.position.z, l = Math.hypot(dx, dz); if (l < .05 || !step(dx / l * Math.min(l, 2 * dt), dz / l * Math.min(l, 2 * dt))) target = null; }
    camera.position.y += (1.55 - camera.position.y) * (keys.size || target ? .1 : 0); camera.rotation.set(pitch, yaw, 0); const w = EXPO[roomAt(camera.position.x, camera.position.z)][eve]; if (Math.abs(w - expo) > .004) { expo += (w - expo) * Math.min(1, dt * 3); dirty = 2; } }
  if (dirty > 0) { dirty--; renderer.toneMappingExposure = expo; dots.visible = sock; renderer.render(scene, camera); for (const l of labels) { const on = l.on(); if (on) v.copy(l.p).project(camera); const vis = on && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; l.n.style.display = vis ? '' : 'none'; if (vis) l.n.style.transform = `translate(-50%,-50%) translate(${(v.x + 1) / 2 * W()}px,${(1 - v.y) / 2 * Hh()}px)`; } }
}
renderer.shadowMap.needsUpdate = true; setTime(0); go(location.hash.slice(1) in VIEWS ? location.hash.slice(1) : 'plan'); if (innerWidth < 700) $('#legend').classList.add('small');
renderer.setAnimationLoop(frame); $('#load').remove(); window.__apt = { go, setTime, camera, look: (p, t) => { camera.position.set(...p); look(p, t); dirty = 3; }, renderer, EXPO, setExpo: (r, a) => { EXPO[r] = a; expo = a[eve]; dirty = 3; } };

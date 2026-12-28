import * as THREE from 'three';
// Все текстуры считаются на видеокарте при запуске, без скачиваемых картинок
const N = `
precision highp float; varying vec2 vUv; uniform vec3 C; uniform vec2 S;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+71.7)); }
float n(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); 
  float a=h1(mod(i,per)), b=h1(mod(i+vec2(1,0),per)), c=h1(mod(i+vec2(0,1),per)), d=h1(mod(i+1.,per)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float fbm(vec2 u, vec2 per){ float s=0., a=.5; for(int k=0;k<5;k++){ s+=a*n(u*per,per); per*=2.; a*=.5; u+=.5; } return s; }
// древесина: волокна вдоль y
vec4 timber(vec2 u, vec2 k, float sd){ float w=fbm(u+sd,vec2(3,1)*k); float ring=.5+.5*sin((u.x*k.x*9.+w*7.+sd*20.)*6.2832*.5);
  float g=fbm(u+sd*1.7,vec2(40,2)*k), pore=smoothstep(.62,.85,n((u+sd)*vec2(220,10)*k,vec2(220,10)*k)); 
  float t=.72+.30*g+.16*ring*w+.14*(w-.5); t-=.16*pore; vec3 c=C*mix(vec3(.80,.74,.68),vec3(1.16,1.18,1.2),clamp((t-.7)/.45,0.,1.)); return vec4(c,.5-.45*pore+.15*g); }
`;
const F = {
  plaster: `float a=fbm(vUv,vec2(60)); float b=fbm(vUv,vec2(5)); gl_FragColor=vec4(C*(.975+.05*b),a);`,
  lime: `float a=fbm(vUv+vec2(fbm(vUv,vec2(3)))*.25,vec2(4)), b=fbm(vUv,vec2(14,10)), c=fbm(vUv,vec2(90)); gl_FragColor=vec4(C*(.86+.20*a+.09*b),c*.7+.3*b);`,
  raw: `float w=fbm(vUv,vec2(3)), a=fbm(vUv+vec2(w)*.2,vec2(3,9)), b=fbm(vUv,vec2(60)), p=smoothstep(.80,.92,n(vUv*vec2(170,210),vec2(170,210))); gl_FragColor=vec4(C*(.87+.20*a+.07*b)*(1.-.10*p),b-.5*p);`,
  finger: `vec2 g=vUv*vec2(15.,2.); g.y+=.5*mod(floor(g.x),2.); vec2 id=vec2(floor(g.x),mod(floor(g.y),2.)), f=fract(g); float e=smoothstep(.02,.12,min(f.x,1.-f.x))*smoothstep(.004,.016,min(f.y,1.-f.y)); gl_FragColor=vec4(mix(C*.5,C*(.82+.36*h1(id+3.)),e),e);`,
  floor: `vec2 g=vUv*vec2(1.,12.); float row=floor(g.y); float off=h1(vec2(row,3.)); float x=vUv.x+off; float id=floor(fract(x)*2.+0.); float sd=h1(vec2(row,id+9.));
    vec4 t=timber(vec2(vUv.y,vUv.x),vec2(5.,2.),floor(sd*37.)); t.rgb*=mix(vec3(.82,.80,.78),vec3(1.14,1.13,1.12),h1(vec2(row+5.,id)));
    float ey=min(fract(g.y),1.-fract(g.y))/12.*S.y, fx=fract(fract(x)*2.), ex=min(fx,1.-fx)/2.*S.x; float e=smoothstep(.0,.0022,min(ex,ey)); t.rgb*=mix(.42,1.,e); t.a=t.a*.12+e*.8; gl_FragColor=t;`,
  veneer: `gl_FragColor=timber(vUv,vec2(3.,1.),0.);`,
  tile60: `vec2 g=vUv*2.; vec2 id=floor(g), f=fract(g); float e=smoothstep(.0008,.0026,min(min(f.x,1.-f.x),min(f.y,1.-f.y))*.6); 
    vec2 o=floor(h2(id+4.)*31.); float a=fbm(vUv+o,vec2(6)), b=fbm(vUv+o*1.3,vec2(28)), c=n(vUv*400.,vec2(400)); vec3 k=C*(.86+.22*a+.10*b)*(.97+.06*c); k*=.97+.06*h1(id+1.); gl_FragColor=vec4(mix(C*.55,k,e),e*.9+.1*b);`,
  marble: `vec2 g=vUv*2.; vec2 id=floor(g), f=fract(g); float e=smoothstep(.0006,.002,min(min(f.x,1.-f.x)*.6,min(f.y,1.-f.y)*1.2));
    vec2 o=floor(h2(id+2.)*17.); vec2 u=vUv+o; float w=fbm(u,vec2(3)); float w2=fbm(u+.37,vec2(5,7)); float v=abs(fbm(u+vec2(w,w2)*.18,vec2(3,4))-.48); float vein=exp(-v*70.)*.55*smoothstep(.35,.6,w2); float v3=abs(fbm(u+vec2(w2,w)*.12,vec2(8,7))-.5); vein+=exp(-v3*90.)*.16;
    vec3 k=C*(1.07-.12*w); k=mix(k,C*vec3(.62,.55,.46),vein); gl_FragColor=vec4(mix(C*.6,k,e),e);`,
  quartz: `float w=fbm(vUv,vec2(3)); float w2=fbm(vUv+.4,vec2(6)); float v=abs(fbm(vUv+vec2(w,w2)*.2,vec2(3))-.5); float vein=exp(-v*85.)*.38*smoothstep(.4,.65,w2); float c=n(vUv*500.,vec2(500)); vec3 k=C*(1.04-.06*w)*(.97+.05*c); gl_FragColor=vec4(mix(k,C*vec3(.66,.58,.48),vein),.5);`,
  weave: `vec2 g=vUv*64.; vec2 id=floor(g), f=fract(g)-.5; float o=mod(id.x+id.y,2.); vec2 q=o>.5?f:f.yx; float y=(1.-pow(abs(q.x)*2.,2.))*(.65+.35*cos(q.y*3.14)); float r=h1(id), b=fbm(vUv,vec2(7)); gl_FragColor=vec4(C*(.66+.42*y)*(.86+.26*r)*(.92+.16*b),y+.3*r);`,
  linen: `float a=n(vUv*vec2(260,14),vec2(260,14)), b=n(vUv*vec2(14,260),vec2(14,260)); float c=fbm(vUv,vec2(5)); gl_FragColor=vec4(C*(.93+.08*(a+b)*.9)*(.97+.05*c),.5*(a+b));`,
  rug: `vec2 g=vUv*vec2(90,90); g.x+=.5*mod(floor(g.y),2.); vec2 id=floor(g), f=fract(g)-.5; float l=1.-smoothstep(.1,.72,length(f)); float r=h1(id), b=fbm(vUv,vec2(6)); gl_FragColor=vec4(C*(.6+.5*l)*(.86+.2*r)*(.9+.2*b),l);`,
  art1: `vec2 u=vUv-vec2(.5,.52); u.y*=1.2; float a=atan(u.y,u.x)/6.2831853+.5, l=length(u), w=fbm(vUv,vec2(5)); float s=fract(a+.30); float br=fbm(vec2(s*.5,l*2.),vec2(6,120)); float th=.052*(1.-.72*s)+.012*w; float d=abs(l-.30-.012*sin(s*6.)-.02*(w-.5)); float ink=smoothstep(th,th-.010,d)*smoothstep(.0,.02,s)*smoothstep(.93,.88,s); ink*=smoothstep(.22+.42*s,.40+.42*s,br+.34*(1.-s)); vec3 k=vec3(.69,.645,.56)*(.93+.14*fbm(vUv,vec2(70))); gl_FragColor=vec4(mix(k,vec3(.035,.032,.028),ink*.94),.5);`,
  art2: `vec2 u=vUv; float w=fbm(u,vec2(5))*.03; vec3 k=vec3(.69,.645,.56); k=mix(k,vec3(.30,.18,.115),smoothstep(.004,.0,length((u-vec2(.6,.68))*vec2(.8,1.))-.11+w*.3)); k=mix(k,vec3(.43,.385,.32),smoothstep(.004,.0,u.y-.42-.09*sin(u.x*4.2+.4)-w)); k=mix(k,vec3(.22,.205,.17),smoothstep(.004,.0,u.y-.28-.07*sin(u.x*5.+2.6)-w)); k=mix(k,vec3(.05,.047,.04),smoothstep(.004,.0,u.y-.13-.05*sin(u.x*4.+5.)-w)); gl_FragColor=vec4(k*(.92+.16*fbm(vUv,vec2(70))),.5);`,
};
const V = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export function makeTextures(renderer, mats, small) {
  const cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(); sc.add(quad); const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), out = {}, nc = {};
  const draw = (frag, un, size, half) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso, depthBuffer: false });
    quad.material = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: frag, uniforms: un, toneMapped: false, depthTest: false, blending: THREE.NoBlending }); renderer.setRenderTarget(rt); renderer.render(sc, cam); quad.material.dispose(); return rt.texture;
  };
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  for (const [k, m] of Object.entries(mats)) { if (!m.t) continue; const [kind, w, h, bump] = m.t, size = (kind === 'floor' || kind === 'marble' ? 2048 : 1024) >> (small ? 1 : 0);
    const map = draw(N + `void main(){ ${F[kind]} }`, { C: { value: new THREE.Vector3(...m.a) }, S: { value: new THREE.Vector2(w, h) } }, size, true); let normal = null;
    if (bump) { const key = kind + w; normal = nc[key] ||= draw(`precision highp float; varying vec2 vUv; uniform sampler2D T; uniform float px; void main(){ float a=texture2D(T,vUv-vec2(px,0)).a,b=texture2D(T,vUv+vec2(px,0)).a,c=texture2D(T,vUv-vec2(0,px)).a,d=texture2D(T,vUv+vec2(0,px)).a; gl_FragColor=vec4(normalize(vec3(a-b,c-d,1.4))*.5+.5,1.); }`, { T: { value: map }, px: { value: 1 / size } }, size, false); }
    if (kind.startsWith('art')) out[k] = { map, normal, rep: [1, 1], bump }; else out[k] = { map, normal, rep: [1 / w, 1 / h], bump }; }
  renderer.setRenderTarget(null); renderer.toneMapping = tm; return out;
}

{
const $ = i => document.getElementById(i), TAU = 2*Math.PI, RM = matchMedia('(prefers-reduced-motion:reduce)').matches, MODES = ['curvature','geodesics','transport','gauss','curves'];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a+(b-a)*t;
const add = (p, a, s) => [p[0]+a[0]*s, p[1]+a[1]*s, p[2]+a[2]*s], mix2 = (a, x, b, y) => [a[0]*x+b[0]*y, a[1]*x+b[1]*y, a[2]*x+b[2]*y], dist = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
const at3 = (A, i) => [A[3*i], A[3*i+1], A[3*i+2]];
const num = (x, d = 3) => { if (!isFinite(x)) return '–'; if (Math.abs(x) < .5*10**-d) x = 0; const a = Math.abs(x); return (a >= 1000 ? x.toPrecision(4) : x.toFixed(a >= 100 ? 1 : a >= 10 ? Math.min(d, 2) : d)).replace('-', '−'); };
const deg = x => num(x*180/Math.PI, 1) + '°';
const tex = (el, s, block) => { if (el._t === s) return; el._t = s; if (window.katex) katex.render(s, el, { displayMode:!!block, throwOnError:false }); else el.textContent = s; };
document.querySelectorAll('[data-tex]').forEach(e => tex(e, e.dataset.tex, 'block' in e.dataset));
const store = { get() { try { return JSON.parse(localStorage.getItem('curvature-cabinet') || '{}'); } catch { return {}; } }, set(o) { try { localStorage.setItem('curvature-cabinet', JSON.stringify(o)); } catch {} } };

/* ---------- state ---------- */
const S = { mode:'curvature', surf:'torus', P:{}, pin:[0,0], dir:.5, color:'K', lines:'grid', kind:'fan', rays:48, spread:360, len:1, one:20, rings:true, conj:true, rad:1, patch:.5, morph:0, curve:'trefoil', CP:{}, t:.12, circ:true, evo:false, rib:false, spin:false, aids:true, lm:{ curvature:'grid', geodesics:'none', transport:'grid', gauss:'grid', curves:'none' } };
let surf, mesh0, curve, smp, loop = null, armed = false, F1, F2, R = 1, unit = 1, C0 = [0,0,0];
const D = { mesh:0, over:1, lines:1, draw:1, sync:1 }; let lastChange = 0, linesKey = '';
const mine = store.get();
SURFACES.custom = { name:'Your own', note:'Open “Edit the formula” and type any x, y and z in terms of u and v. Everything else keeps working.', x:'(1.4 + 0.5 cos(v) + a sin(3u)) cos(u)', y:'(1.4 + 0.5 cos(v) + a sin(3u)) sin(u)', z:'0.6 sin(v) + a cos(3u)', u0:'0', u1:'2pi', v0:'0', v1:'2pi', P:{ a:[.22,-1,1,.01] }, res:[180,90], grid:[36,18], pin:[.86,.14], ...mine.surf };
CURVES.custom = { name:'Your own', note:'Open “Edit the formula” and type any x, y and z in terms of t.', x:'cos(t) + a cos(4t)', y:'sin(t) - a sin(4t)', z:'a sin(5t)', t0:'0', t1:'2pi', P:{ a:[.35,-1,1,.01] }, ...mine.curve };
const curvy = () => S.mode === 'curves';

/* ---------- three ---------- */
const canvas = $('gl'), stage = $('stage'); let gl; if (!window.THREE) { $('fail').textContent = 'The 3D library didn’t load. Check your connection, then reload the page.'; $('fail').hidden = false; throw Error('three.js missing'); }
try { gl = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true }); } catch (e) { $('fail').hidden = false; throw e; }
gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.outputEncoding = THREE.sRGBEncoding; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.autoClear = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 60); cam.up.set(0,0,1);
const col = h => new THREE.Color(h).convertSRGBToLinear();
{ // a small lit room for the brass and plaster to reflect
  const room = new THREE.Scene(), pan = (x,y,z,w,h,c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({ color:c, side:THREE.DoubleSide })); m.position.set(x,y,z); m.lookAt(0,0,0); room.add(m); };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20,24,16), new THREE.MeshBasicMaterial({ color:new THREE.Color(.16,.07,.09), side:THREE.BackSide })));
  pan(-7,-7,8, 7,7, new THREE.Color(8.5,8,7.3)); pan(9,-3,4, 3,9, new THREE.Color(3.2,2.7,2.6)); pan(1,10,5, 12,3, new THREE.Color(3,2.2,2.3)); pan(0,0,12, 6,6, new THREE.Color(2.6,2.5,2.4)); pan(0,0,-9, 12,12, new THREE.Color(.28,.08,.12));
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(room, .03).texture;
}
const key = new THREE.DirectionalLight(0xfff4e4, 1.08); key.position.set(-3.2,-3.6,6); key.castShadow = true; key.shadow.mapSize.set(2048,2048); Object.assign(key.shadow.camera, { left:-2.6, right:2.6, top:2.6, bottom:-2.6, near:1, far:16 }); key.shadow.bias = -.0004; key.shadow.normalBias = .025; key.shadow.radius = 3; scene.add(key);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(14,14), new THREE.ShadowMaterial({ color:0x000000, opacity:.4 })); floor.receiveShadow = true; scene.add(floor);
const pivot = new THREE.Group(), root = new THREE.Group(); pivot.add(root); scene.add(pivot);
const scene2 = new THREE.Scene(), pivot2 = new THREE.Group(), cam2 = new THREE.PerspectiveCamera(24, 1, .1, 30); cam2.up.set(0,0,1); scene2.environment = scene.environment; scene2.add(pivot2); { const l = new THREE.DirectionalLight(0xfff4e4, .8); l.position.set(-3,-4,6); scene2.add(l); }

/* pigment: plaster at zero, warm above, blue below */
const PL = col('#f3eadb'), PO = col('#ea4a22'), NE = col('#2463d2'), INK = col('#2b0a16');
const U = { uSel:{ value:new THREE.Vector4(1,0,0,0) }, uScale:{ value:1 }, uTint:{ value:1 }, uGrid:{ value:new THREE.Vector2(24,12) }, uGA:{ value:.5 }, uPl:{ value:PL }, uPo:{ value:PO }, uNe:{ value:NE }, uInk:{ value:INK }, uMorph:{ value:0 } };
const plaster = new THREE.MeshPhysicalMaterial({ color:0xffffff, roughness:.5, metalness:0, clearcoat:.3, clearcoatRoughness:.3, side:THREE.DoubleSide, envMapIntensity:.54, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1 });
plaster.onBeforeCompile = s => { Object.assign(s.uniforms, U);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC;attribute vec2 aST;varying vec4 vC;varying vec2 vST;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=aC;vST=aST;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC;varying vec2 vST;uniform vec4 uSel;uniform float uScale,uTint,uGA;uniform vec2 uGrid;uniform vec3 uPl,uPo,uNe,uInk;uniform float uMorph;')
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(uMorph>.001&&dot(normalize(vNormal),normalize(vViewPosition))>0.){normal=normalize(vNormal);geometryNormal=normal;}else if(uMorph>.001){normal=-normalize(vNormal);geometryNormal=normal;}') // negative K turns the sheet inside out, so trust the normal, not the winding
    .replace('#include <color_fragment>', `float q=clamp(dot(vC,uSel)/uScale,-1.,1.);float m=pow(abs(q)+1e-6,.7);diffuseColor.rgb=mix(uPl,q>0.?uPo:uNe,m*uTint);
      vec2 g=vST*uGrid,w=fwidth(g);vec2 l=abs(fract(g-.5)-.5)/max(w,1e-6);vec2 a=(1.-smoothstep(.35,1.25,l))*(1.-smoothstep(.16,.5,w));diffuseColor.rgb=mix(diffuseColor.rgb,uInk,max(a.x,a.y)*uGA);`); };
const pigment = q => { q = clamp(q, -1, 1); const m = Math.pow(Math.abs(q), .7)*U.uTint.value, c = PL.clone().lerp(q > 0 ? PO : NE, m).convertLinearToSRGB(); return '#' + c.getHexString(); };
const metal = c => new THREE.MeshPhysicalMaterial({ color:col(c), metalness:1, roughness:.24, envMapIntensity:1.35 }), enamel = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color:col(c), roughness:.32, clearcoat:.6, envMapIntensity:.8, ...o });
const BRASS = metal('#f2c25a'), RED = enamel('#ec4d26'), BLUE = enamel('#2f70e6'), WHITE = enamel('#fff8ea');

/* growable buffers */
function put(g, name, src, sz, K = THREE.BufferAttribute) { let a = g.attributes[name]; if (!a || a.array.length < src.length) { g.dispose(); const b = new Float32Array(Math.ceil(src.length*1.25/sz)*sz); b.set(src); a = new K(b, sz); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); } else { a.array.set(src); a.needsUpdate = true; } }
function putI(g, src) { let a = g.index; if (!a || a.array.length < src.length) { g.dispose(); const b = new Uint32Array(Math.ceil(src.length*1.25)); b.set(src); g.setIndex(new THREE.BufferAttribute(b, 1)); } else { a.array.set(src); a.needsUpdate = true; } g.setDrawRange(0, src.length); }

const RES = { value:new THREE.Vector2(1,1) }, DPR = { value:1 };
class Strokes { // screen-width lines, depth tested, revealed by arc length
  constructor(c, w, parent = root, o = {}) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,-1,0, 1,1,0, -1,1,0]), 3));
    this.u = { uRes:RES, uDpr:DPR, uW:{ value:w }, uC:{ value:new THREE.Color(c) }, uA:{ value:o.alpha ?? 1 }, uTo:{ value:1e9 }, uB:{ value:o.bias ?? .0016 } };
    this.o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms:this.u, transparent:(o.alpha ?? 1) < 1, depthWrite:false, depthTest:o.depth ?? true, side:THREE.DoubleSide,
      vertexShader:`attribute vec3 iA,iB;attribute vec2 iS;uniform vec2 uRes;uniform float uW,uB,uDpr;varying float vS;void main(){vec4 a=projectionMatrix*modelViewMatrix*vec4(iA,1.),b=projectionMatrix*modelViewMatrix*vec4(iB,1.);vec2 d=(b.xy/b.w-a.xy/a.w)*uRes;float l=length(d);d=l>1e-5?d/l:vec2(1.,0.);vec4 c=position.x<0.?a:b;vS=position.x<0.?iS.x:iS.y;float h=uW*uDpr*.5;vec2 o=vec2(-d.y,d.x)*position.y*h+d*position.x*h*.45;c.xy+=o*2./uRes*c.w;c.z-=uB*c.w;gl_Position=c;}`,
      fragmentShader:`uniform vec3 uC;uniform float uA,uTo;varying float vS;void main(){if(vS>uTo)discard;gl_FragColor=vec4(uC,uA);}` }));
    this.o.frustumCulled = false; this.o.renderOrder = o.order ?? 2; parent.add(this.o); this.set([]);
  }
  set(ls) { let n = 0; for (const l of ls) n += Math.max(0, l.n-1); const A = new Float32Array(n*3), B = new Float32Array(n*3), T = new Float32Array(n*2); let k = 0;
    for (const { p, n, s } of ls) for (let i = 0; i < n-1; i++, k++) { for (let q = 0; q < 3; q++) { A[3*k+q] = p[3*i+q]; B[3*k+q] = p[3*i+3+q]; } T[2*k] = s ? (s.length ? s[i] : s) : 0; T[2*k+1] = s ? (s.length ? s[i+1] : s) : 0; }
    this.o.visible = n > 0; this.g.instanceCount = n; if (n) { put(this.g, 'iA', A, 3, THREE.InstancedBufferAttribute); put(this.g, 'iB', B, 3, THREE.InstancedBufferAttribute); put(this.g, 'iS', T, 2, THREE.InstancedBufferAttribute); } }
}
class Tube {
  constructor(mat, rs = 10, parent = root) { this.rs = rs; this.g = new THREE.BufferGeometry(); this.o = new THREE.Mesh(this.g, mat); this.o.frustumCulled = false; this.o.castShadow = this.o.receiveShadow = true; this.o.visible = false; parent.add(this.o); }
  set(p, n, rad, closed, cols) { this.o.visible = n > 1; if (n < 2) return; const { rs } = this, w = rs+1, P = new Float32Array(n*w*3), N = new Float32Array(n*w*3), C = cols && new Float32Array(n*w*3), I = new Uint32Array((n-1)*rs*6); let nx = 0, ny = 0, nz = 0, q = 0;
    for (let i = 0; i < n; i++) {
      const a = closed && i === 0 ? n-2 : Math.max(0,i-1), b = closed && i === n-1 ? 1 : Math.min(n-1,i+1); let tx = p[3*b]-p[3*a], ty = p[3*b+1]-p[3*a+1], tz = p[3*b+2]-p[3*a+2]; const l = Math.hypot(tx,ty,tz) || 1; tx/=l; ty/=l; tz/=l;
      if (!i) { if (Math.abs(tz) < .8) nz = 1; else nx = 1; } const d = nx*tx+ny*ty+nz*tz; nx -= d*tx; ny -= d*ty; nz -= d*tz; const m = Math.hypot(nx,ny,nz) || 1; nx/=m; ny/=m; nz/=m;
      const bx = ty*nz-tz*ny, by = tz*nx-tx*nz, bz = tx*ny-ty*nx;
      for (let j = 0; j <= rs; j++) { const f = j/rs*TAU, c = Math.cos(f), s = Math.sin(f), k = 3*(i*w+j), X = nx*c+bx*s, Y = ny*c+by*s, Z = nz*c+bz*s; N[k]=X; N[k+1]=Y; N[k+2]=Z; P[k]=p[3*i]+rad*X; P[k+1]=p[3*i+1]+rad*Y; P[k+2]=p[3*i+2]+rad*Z; if (C) { C[k]=cols[3*i]; C[k+1]=cols[3*i+1]; C[k+2]=cols[3*i+2]; } }
      if (i < n-1) for (let j = 0; j < rs; j++) { const a = i*w+j, b = a+w; I[q++]=a; I[q++]=a+1; I[q++]=b; I[q++]=b; I[q++]=a+1; I[q++]=b+1; }
    }
    put(this.g,'position',P,3); put(this.g,'normal',N,3); if (C) put(this.g,'color',C,3); putI(this.g, I); this.count = I.length; this.segs = n-1; }
  to(f) { this.g.setDrawRange(0, Math.floor(this.segs*clamp(f,0,1))*this.rs*6); }
}
const arrowGeo = (() => { const v = (x,y) => new THREE.Vector2(x,y), g = new THREE.LatheGeometry([v(0,0),v(1,0),v(1,0),v(1,.72),v(1,.72),v(2.7,.72),v(2.7,.72),v(0,1)], 18); return g; })();
const YY = new THREE.Vector3(0,1,0), V3 = () => new THREE.Vector3(), tv = V3(), tq = new THREE.Quaternion();
class Arrow { constructor(m, parent = root) { this.o = new THREE.Mesh(arrowGeo, m); this.o.castShadow = true; this.o.visible = false; this.o.frustumCulled = false; parent.add(this.o); }
  set(p, d, len, r) { this.o.visible = true; this.o.position.set(...p); this.o.quaternion.setFromUnitVectors(YY, tv.set(...d).normalize()); this.o.scale.set(r, len, r); this.tip = add(p, d, len); } }
const ball = (m, parent = root) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1,24,16), m); o.castShadow = true; o.visible = false; parent.add(o); o.at = (p, r) => { o.visible = true; o.position.set(...p); o.scale.setScalar(r); }; return o; };
class Quad { constructor(c, op, parent = root) { this.g = new THREE.BufferGeometry(); this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12),3)); this.g.setIndex([0,1,2,0,2,3]); this.o = new THREE.Mesh(this.g, new THREE.MeshBasicMaterial({ color:c, transparent:true, opacity:op, side:THREE.DoubleSide, depthWrite:false })); this.o.renderOrder = 5; this.o.frustumCulled = false; this.o.visible = false; parent.add(this.o); this.e = new Strokes(c, 1.6, parent, { alpha:.9, order:6 }); }
  set(p, a, b, ra, rb) { const c = [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,y]) => add(add(p,a,x*ra),b,y*rb)); this.g.attributes.position.array.set(c.slice(0,4).flat()); this.g.attributes.position.needsUpdate = true; this.o.visible = true; this.e.set([{ p:c.flat(), n:5 }]); } }

/* everything drawn on a surface or curve */
const body = new THREE.Mesh(new THREE.BufferGeometry(), plaster); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; root.add(body);
const net1 = new Strokes('#2b0a16', 1.5), net2 = new Strokes('#8a2f4c', 1.5);
const raysS = new Strokes('#2b0a16', 1.7), rings = new Strokes('#fff3d6', 1.7, root, { bias:.0022, order:3 }), front = new Strokes('#ffd673', 4, root, { bias:.0026, order:4 }), locus = new Strokes('#ff3d12', 5, root, { bias:.003, order:4 });
const wire = new Tube(BRASS, 10), circle = new Tube(BRASS, 12), circ1 = new Tube(RED, 10), circ2 = new Tube(BLUE, 10), loopT = new Tube(BRASS, 10);
const pin = ball(BRASS), bead = ball(WHITE), aN = new Arrow(WHITE), aD = new Arrow(BRASS), a1 = new Arrow(RED), a2 = new Arrow(BLUE), aMove = new Arrow(BRASS), aStart = new Arrow(WHITE), aEnd = new Arrow(RED), tang = new Quad('#fff3dc', .2);
const ghost = ball(new THREE.MeshBasicMaterial({ color:'#f0c566', transparent:true, opacity:.4, depthTest:false })); ghost.castShadow = false; ghost.renderOrder = 9;
const many = new THREE.InstancedMesh(arrowGeo, BRASS, 64); many.castShadow = true; many.frustumCulled = false; root.add(many);
const flat = (c, o) => new THREE.MeshBasicMaterial({ color:c, transparent:true, opacity:o, side:THREE.DoubleSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 });
const shape = (m, parent = root) => { const o = new THREE.Mesh(new THREE.BufferGeometry(), m); o.frustumCulled = false; o.visible = false; o.renderOrder = 1; parent.add(o); return o; };
const wedge = shape(flat('#ff5a2e', .75)), patch = shape(flat('#ffd673', .5)), inner = shape(flat('#ffd673', .22)), rim = new Strokes('#2b0a16', 3, root, { bias:.0025, order:4 }); wedge.renderOrder = 7;
const globe = new THREE.Mesh(new THREE.SphereGeometry(1,64,40), enamel('#f3eadb', { transparent:true, opacity:.42, depthWrite:false, clearcoat:.2 })); pivot2.add(globe); globe.geometry.rotateX(Math.PI/2);
const grat = new Strokes('#f3eadb', 1, pivot2, { alpha:.35, order:1 }), image = shape(flat('#ff5a2e', .85), pivot2), rim2 = new Strokes('#fff3d6', 2.4, pivot2, { order:4, bias:.004 }), aN2 = new Arrow(BRASS, pivot2);
{ const l = []; for (let k = 1; k < 6; k++) { const p = []; for (let i = 0; i <= 72; i++) p.push(Math.sin(k*Math.PI/6)*Math.cos(i/72*TAU), Math.sin(k*Math.PI/6)*Math.sin(i/72*TAU), Math.cos(k*Math.PI/6)); l.push({ p, n:73 }); } for (let k = 0; k < 12; k++) { const p = []; for (let i = 0; i <= 36; i++) p.push(Math.sin(i/36*Math.PI)*Math.cos(k*TAU/12), Math.sin(i/36*Math.PI)*Math.sin(k*TAU/12), Math.cos(i/36*Math.PI)); l.push({ p, n:37 }); } grat.set(l); }
const cTube = new Tube(enamel('#ffffff', { vertexColors:true }), 14), evo = new Strokes('#ffd673', 2.2), ribbon = shape(new THREE.MeshStandardMaterial({ color:col('#3b7bee'), roughness:.55, side:THREE.DoubleSide, envMapIntensity:.9 })); ribbon.castShadow = ribbon.receiveShadow = true;
const wipe = () => { [net1,net2].forEach(x => x.o.visible = !curvy() && x.g.instanceCount > 0 && S.lines !== 'grid' && S.lines !== 'none' && linesKey === lineKey()); [raysS,rings,front,locus,rim,evo,tang.e,rim2].forEach(x => x.o.visible = false); [wire,circle,circ1,circ2,loopT,aN,aD,a1,a2,aMove,aStart,aEnd,tang,cTube].forEach(x => x.o.visible = false); [pin,bead,ghost,many,wedge,patch,inner,ribbon].forEach(x => x.visible = false); nl = 0; };

/* labels */
const pool = []; let nl = 0; const label = (s, p) => { let e = pool[nl]; if (!e) { e = document.createElement('span'); $('labels').append(e); pool.push(e); } tex(e, s); e.p = p; nl++; };
function placeLabels() { pool.forEach((e, i) => { e.hidden = i >= nl; if (i < nl) { const q = px(e.p); e.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(8px,-60%)`; } }); }

/* ---------- camera: the model turns, the light stays ---------- */
const view = { rot:0, ph:.45, d:1, trot:0, tph:.45, td:1, vr:0 }; let W = 1, H = 1;
function aim() {
  pivot.rotation.z = pivot2.rotation.z = view.rot; const asp = W/H, d = 6.35*view.d/Math.min(1, asp*.98), t = .17; cam.aspect = asp; cam.position.set(0, -d*Math.cos(view.ph), d*Math.sin(view.ph)+t); cam.lookAt(0,0,t); cam.updateProjectionMatrix();
  cam2.position.set(0, -5.4*Math.cos(view.ph), 5.4*Math.sin(view.ph)); cam2.lookAt(0,0,0); floor.visible = cam.position.z > floor.position.z+.05; scene.updateMatrixWorld(); cam.updateMatrixWorld();
}
const px = p => { const v = tv.set(...p).applyMatrix4(root.matrixWorld).project(cam); return [(v.x+1)*W/2, (1-v.y)*H/2, v.z]; };
function size() { const r = stage.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); gl.setSize(W, H, false); D.draw = 1; }
const facing = p => -Math.PI/2 - Math.atan2(p[1]-C0[1], p[0]-C0[0]);
function fit(lo, hi) { C0 = [0,1,2].map(i => (lo[i]+hi[i])/2); R = Math.max(1e-6, .5*Math.hypot(hi[0]-lo[0], hi[1]-lo[1], hi[2]-lo[2])); unit = R/1.62; root.scale.setScalar(1/unit); root.position.set(-C0[0]/unit, -C0[1]/unit, -C0[2]/unit); floor.position.z = -(hi[2]-lo[2])/2/unit - .16; }

/* ---------- surfaces ---------- */
const full = (d, P) => { const q = { a:0, b:0, c:0, d:0 }; for (const k in d.P) q[k] = d.P[k][0]; return Object.assign(q, P); };
function loadSurf(k, P, keep) {
  const def = SURFACES[k], s = new Engine.Surface(def); s.set(full(def, P)); s.orient(); surf = s; S.surf = k; S.P = s.P; loop = null; S.play = null; linesKey = '';
  if (!keep) { S.pin = [s.u0+def.pin[0]*(s.u1-s.u0), s.v0+def.pin[1]*(s.v1-s.v0)]; S.morph = 0; }
  build(false); if (!keep) { S.len = 1.15*R; S.one = 16*R; S.rad = .3*R; S.patch = .26*R; const p = s.pos(...S.pin), g = s.geom(...S.pin), flatish = Math.hypot(p[0]-C0[0], p[1]-C0[1]) < .3*R; view.trot = flatish ? -.6 : facing(p)+.42; view.td = def.zoom || 1; view.tph = def.ph ?? clamp(Math.asin(clamp(g.nz,-1,1))*.5+.28, .22, .75); if (Math.abs(view.trot-view.rot) > Math.PI) view.rot += TAU*Math.round((view.trot-view.rot)/TAU); }
  U.uGrid.value.set(...(def.grid || [24,16])); D.over = D.lines = D.draw = D.sync = 1;
}
let detail = '', baseP, baseN;
function build(draft) {
  const r = surf.def.res || [160,90], q = draft ? surf.def.draft || [r[0]>>1&~1, r[1]>>1&~1] : r, m = surf.mesh(q[0], q[1]); mesh0 = m; baseP = m.P; baseN = m.N; detail = draft ? 'draft' : 'fine';
  fit(m.lo, m.hi); const g = body.geometry; put(g,'position',m.P,3); put(g,'normal',m.N,3); put(g,'aC',m.C,4); put(g,'aST',m.ST,2); putI(g, m.I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...C0), R*1.2);
  g.boundingBox = null; if (S.morph > 0) morph(); scaleColor();
}
function scaleColor() { // the pigment saturates at the 90th percentile of |value| by area
  const c = { K:0, H:1, k1:2, k2:3 }[S.color] ?? 0, a = []; U.uSel.value.set(+(c===0), +(c===1), +(c===2), +(c===3)); U.uTint.value = S.color === 'none' ? 0 : 1;
  const st = Math.max(1, Math.floor(mesh0.n/4000)); let t = 0; for (let i = 0; i < mesh0.n; i += st) { a.push([Math.abs(mesh0.C[4*i+c]), mesh0.A[i]]); t += mesh0.A[i]; } a.sort((x,y) => x[0]-y[0]); let s = 0, q = 1; for (const [v,w] of a) { s += w; q = v; if (s > .9*t) break; } U.uScale.value = q > 1e-7 ? q : 1; U.flat = q <= 1e-7;
}
// Sheets that share a normal would land at the same depth and flicker, so each is lifted a little by its curvature.
const morphR = (K, u, v) => 1.25*unit*(1 + .05*Math.tanh(K*R*R/3) + (surf.perU ? 0 : .03*((u-surf.u0)/(surf.u1-surf.u0)-.5)) + (surf.perV || surf.colV0 || surf.colV1 ? 0 : .02*((v-surf.v0)/(surf.v1-surf.v0)-.5)));
const morphP = (p, n, r) => { const t = S.morph; return [0,1,2].map(i => lerp(p[i], C0[i]+n[i]*r, t)); };
function morph() { const a = body.geometry.attributes.position, t = S.morph; for (let k = 0; k < mesh0.n; k++) { const r = morphR(mesh0.C[4*k], mesh0.UV[2*k], mesh0.UV[2*k+1]); for (let q = 0; q < 3; q++) { const i = 3*k+q; a.array[i] = baseP[i]+(C0[q]+baseN[i]*r-baseP[i])*t; } } a.needsUpdate = true; }
const lineKey = () => S.surf+JSON.stringify(S.P)+S.lines+(S.surf === 'custom' ? surf.def.x+surf.def.y+surf.def.z : '');
function nets() { linesKey = lineKey(); if (S.lines === 'grid' || S.lines === 'none') return; const l = surf.lines(S.lines, R*(S.surf === 'breather' ? .05 : .075)).map(f => f.map(p => ({ p, n:p.length/3 }))); net1.set(l[0]); net2.set(l[1]); }

/* ---------- curves ---------- */
function loadCurve(k, P, keep) { const def = CURVES[k], c = new Engine.Curve(def), p = full(def, P), s = c.sample(p, S.play ? 700 : 1400); curve = c; smp = s; S.curve = k; S.CP = p;
  const lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9]; s.r.forEach(r => r.forEach((x, i) => { lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); })); fit(lo, hi); if (!keep) { S.t = .14; S.play = null; view.trot = view.rot+.5; view.tph = .5; view.td = 1; }
  const n = s.r.length, C = new Float32Array(n*3), ks = [...s.k].map(Math.abs).sort((a,b) => a-b)[Math.floor(n*.95)] || 1, c0 = PL.clone(); s.flat = s.r.flat(); for (let i = 0; i < n; i++) { c0.copy(PL).lerp(PO, Math.pow(clamp(Math.abs(s.k[i])/ks,0,1), 1.2)); C[3*i]=c0.r; C[3*i+1]=c0.g; C[3*i+2]=c0.b; } s.col = C; s.ks = ks; D.over = D.sync = D.draw = 1; }
const where = t => { const x = t*smp.len, a = smp.s; let lo = 0, hi = a.length-1; while (hi-lo > 1) { const m = (lo+hi)>>1; a[m] > x ? hi = m : lo = m; } const f = clamp((x-a[lo])/(a[hi]-a[lo] || 1), 0, 1), L = k => smp[k][lo].map((q, i) => lerp(q, smp[k][hi][i], f)), n3 = v => { const l = Math.hypot(...v) || 1; return v.map(q => q/l); }; return { p:L('r'), T:n3(L('T')), N:n3(L('N')), B:n3(L('B')), k:lerp(smp.k[lo],smp.k[hi],f), w:lerp(smp.w[lo],smp.w[hi],f), s:x }; };

/* arc of the circle with curvature k through p, heading d, bending away from n */
function arc(p, d, n, k, max) { const q = Math.PI/Math.max(1e-9, Math.abs(k)), full = q < max, r = full ? q : Math.min(max, 1.15*unit), o = [], N = 140; for (let i = 0; i <= N; i++) { const s = lerp(-r, r, i/N), a = Math.abs(k) < 1e-5 ? s : Math.sin(k*s)/k, b = Math.abs(k) < 1e-5 ? k*s*s/2 : (1-Math.cos(k*s))/k; o.push(...add(add(p, d, a), n, -b)); } return [o, N+1, full]; }

/* ---------- overlays ---------- */
let fr, reveal = 1, carryT = 1, tr = null, enc = null, gm = null, stat = null;
function overlay(quick) {
  wipe(); if (curvy()) return curveOverlay();
  body.visible = true; fr = surf.frame(...S.pin); const { p, n, e1, e2 } = fr, d = mix2(e1, Math.cos(S.dir), e2, Math.sin(S.dir));
  if (S.morph < .001) { pin.at(p, .042*unit); ghost.at(p, .03*unit); }
  if (S.mode === 'curvature') {
    const u1 = mix2(e1, Math.cos(fr.phi), e2, Math.sin(fr.phi)), u2 = mix2(e1, -Math.sin(fr.phi), e2, Math.cos(fr.phi)), th = S.dir-fr.phi, k = fr.k1*Math.cos(th)**2+fr.k2*Math.sin(th)**2;
    const put = (T, d, k, r, m) => { const [q, c, f] = arc(p, d, n, k, m*unit); T.set(q, c, r*unit, f); }; if (S.aids) { put(circ1, u1, fr.k1, .0085, .95); put(circ2, u2, fr.k2, .0085, .95); circ1.o.material = fr.k1 >= 0 ? RED : BLUE; circ2.o.material = fr.k2 >= 0 ? RED : BLUE; put(circle, d, k, .015, 2.2);
    tang.set(p, u1, u2, .42*unit, .42*unit); aN.set(p, n, .5*unit, .014*unit); aD.set(p, d, .5*unit, .014*unit);
    label('k_1', add(p, u1, .52*unit)); label('k_2', add(p, u2, .52*unit)); label('\\mathbf N', aN.tip); }
  }
  if (S.mode === 'geodesics') {
    if (S.kind === 'one') { const m = Math.min(6000, Math.ceil(S.one/(R*.018))); F1 = surf.fan({ u:S.pin[0], v:S.pin[1], n:1, L:S.one, m, a0:S.dir }); wire.set(F1.P.subarray(0, 3*(F1.len[0]+1)), F1.len[0]+1, .013*unit); aD.set(p, d, .42*unit, .016*unit); }
    else { const sp = S.spread*Math.PI/180, a0 = S.dir+(S.spread < 360 ? 0 : .0037), m = quick ? 60 : 110; F1 = surf.fan({ u:S.pin[0], v:S.pin[1], n:S.rays, L:S.len, m, a0, spread:sp }); F2 = surf.fan({ u:S.pin[0], v:S.pin[1], n:Math.max(40, Math.round((quick ? 72 : 144)*S.spread/360)), L:S.len, m:quick ? 40 : 80, a0, spread:sp });
      const ser = (F, i) => { const n = F.len[i]+1, s = new Float32Array(n); for (let j = 0; j < n; j++) s[j] = Math.min(F.end[i], j*F.h); return { p:F.P.subarray(3*i*F.w, 3*(i*F.w+n)), n, s }; };
      raysS.set(Array.from({ length:F1.n }, (_, i) => ser(F1, i))); const hop = Math.max(.12*unit, 3.5*S.len/F2.n);
      if (S.rings) { const k = 8, l = []; for (let q = 1; q <= k; q++) l.push(...ringLines(F2, Math.round(q*F2.m/k), hop)); rings.set(l); }
      if (S.conj) { const pt = []; for (let i = 0; i < F2.n; i++) { let f = null; for (let j = 2; j <= F2.len[i]; j++) { const a = F2.J[i*F2.w+j-1], b = F2.J[i*F2.w+j]; if (a > 0 && b <= 0) { const t = a/(a-b), A = at3(F2.P, i*F2.w+j-1), B = at3(F2.P, i*F2.w+j); f = { p:A.map((x,q) => lerp(x,B[q],t)), s:(j-1+t)*F2.h }; break; } } pt.push(f); } const l = []; let c = 0; for (let i = 0; i < pt.length-(F2.full ? 0 : 1); i++) { const a = pt[i], b = pt[(i+1)%pt.length]; if (a) c++; if (a && b && dist(a.p,b.p) < .25*unit) l.push({ p:[...a.p,...b.p], n:2, s:[a.s,b.s] }); } locus.set(l); F2.conj = c ? Math.min(...pt.filter(Boolean).map(a => a.s)) : 0; }
      if (S.spread < 360) aD.set(p, d, .42*unit, .016*unit); }
    setReveal(reveal);
  }
  if (S.mode === 'transport') {
    let L, w; stat = null;
    if (loop) { ({ L, w } = loop); enc = surf.enclosed(L, w); }
    else { const n = quick ? 160 : 300, m = quick ? 30 : 56, f = L => surf.fan({ u:S.pin[0], v:S.pin[1], n, L, m, a0:S.dir+.0037 }); let F = f(S.rad), j = Math.floor(Math.min(1, F.reach/S.rad)*m-1e-6)+(F.reach >= S.rad-1e-9 ? 1 : 0), cut = j < m; for (let k = 2; k <= Math.min(j, m); k++) { let g = 0; for (let i = 0; i < n; i++) g = Math.max(g, Math.abs(F.J[i*F.w+k])); if (g*TAU/n > .09*R) { j = k-1; cut = true; break; } }
      if (cut) F = f(Math.max(.02*R, j/m*S.rad)); if (!quick) F = surf.circle({ u:S.pin[0], v:S.pin[1], n, L:F.L, m, a0:S.dir+.0037 }); F2 = F; F.full = true; stat = surf.discs(F); stat.r = F.L; stat.cut = cut; enc = stat.Q[F.m]; L = surf.ring(F, F.m); w = surf.close(L); fill(inner, F, F.P); inner.visible = true; }
    const q = L[1], s = L[0]; const f0 = surf.frame(...s), c = add([0,0,0], surf.pos(...q), 1), t = [c[0]-f0.p[0], c[1]-f0.p[1], c[2]-f0.p[2]], a0 = Math.atan2(t[0]*f0.e2[0]+t[1]*f0.e2[1]+t[2]*f0.e2[2], t[0]*f0.e1[0]+t[1]*f0.e1[1]+t[2]*f0.e1[2]);
    tr = surf.transport(L, w, a0); tr.a0 = a0; loopT.set(tr.P.flat(), tr.P.length, .011*unit, !w[0] && !w[1]); if (loop) { pin.visible = ghost.visible = false; } setCarry(carryT);
  }
  if (S.mode === 'gauss') {
    let L = S.patch, F = surf.fan({ u:S.pin[0], v:S.pin[1], n:90, L, m:30, a0:.0037 }); if (F.reach < L-1e-9) { L = Math.max(.01*R, F.reach*.995); F = surf.fan({ u:S.pin[0], v:S.pin[1], n:90, L, m:30, a0:.0037 }); }
    F.full = true; const s = surf.discs(F), k = 90*31, Q = new Float32Array(k*3); for (let i = 0; i < k; i++) { const q = morphP(at3(F.P, i), at3(F.N, i), S.morph > 0 ? morphR(F.K[i], F.UV[2*i], F.UV[2*i+1]) : 0); Q.set(q, 3*i); }
    fill(patch, F, Q); patch.visible = true; rim.set(ringLines({ ...F, P:Q }, 30, 1e9)); fill(image, F, F.N); image.visible = true; image.material.color.set(fr.K >= 0 ? '#ff5a2e' : '#3f83ff'); rim2.set(ringLines({ ...F, P:F.N }, 30, 1e9)); aN2.set([0,0,0], n, 1, .02);
    let A = 0; const o = at3(F.N, 0); for (let i = 0; i < 90; i++) for (let j = 0; j < 30; j++) { const v = (a, b) => at3(F.N, (a%90)*31+b); const [a,b,c,d] = [v(i,j),v(i,j+1),v(i+1,j+1),v(i+1,j)]; A += solid(a,b,c)+solid(a,c,d); } gm = { A:s.A[30], I:A, s, F, L, cut:L < S.patch-1e-9 }; if (S.morph < .001) aN.set(p, n, .45*unit, .014*unit);
  }
}
const solid = (a, b, c) => 2*Math.atan2(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]), 1+a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+b[0]*c[0]+b[1]*c[1]+b[2]*c[2]+c[0]*a[0]+c[1]*a[1]+c[2]*a[2]);
function ringLines(F, j, hop) { const l = [], s = j*F.h, m = F.full ? F.n : F.n-1; let run = []; const end = () => { if (run.length > 1) l.push({ p:run.flat(), n:run.length, s }); run = []; }; for (let i = 0; i <= m; i++) { const k = i%F.n; if (F.len[k] < j || F.end[k] < s-1e-9) { end(); continue; } const p = at3(F.P, k*F.w+j); if (run.length && dist(run[run.length-1], p) > hop) end(); run.push(p); } end(); return l; }
function fill(o, F, P) { const I = []; for (let i = 0; i < F.n; i++) { const k = (i+1)%F.n; for (let j = 0; j < F.m; j++) { const a = i*F.w+j, b = k*F.w+j; I.push(a, a+1, b+1); if (j) I.push(a, b+1, b); } } put(o.geometry,'position',P,3); putI(o.geometry, Uint32Array.from(I)); }
function setReveal(t) { reveal = t; if (S.kind === 'one') { wire.to(t); if (F1) { const j = clamp(Math.round(t*F1.m), 0, F1.len[0]); bead.at(at3(F1.P, j), .03*unit); } } else { const s = t*S.len+1e-6; [raysS,rings,locus].forEach(x => x.u.uTo.value = s); if (F2) front.set(ringLines(F2, Math.max(1, Math.round(t*F2.m)), Math.max(.12*unit, 3.5*S.len/F2.n))); front.o.visible = front.g.instanceCount > 0 && S.rings; } D.draw = 1; }
const tm = new THREE.Matrix4(), ts = V3(), tp = V3();
function setCarry(t) { carryT = t; if (!tr) return; const n = tr.P.length-1, N = 30, len = .24*unit; let c = 0;
  for (let i = 1; i < N; i++) { const k = Math.round(i/N*n); if (k > t*n) break; tm.compose(tp.set(...add(tr.P[k], tr.N[k], .012*unit)), tq.setFromUnitVectors(YY, tv.set(...tr.V[k]).normalize()), ts.set(.009*unit, len, .009*unit)); many.setMatrixAt(c++, tm); } many.count = c; many.visible = c > 0; many.instanceMatrix.needsUpdate = true;
  const p0 = add(tr.P[0], tr.N[0], .014*unit); aStart.set(p0, tr.V[0], .42*unit, .015*unit); const k = Math.round(t*n); if (t < 1) { aMove.set(add(tr.P[k], tr.N[k], .014*unit), tr.V[k], .4*unit, .017*unit); aEnd.o.visible = wedge.visible = false; }
  else { aMove.o.visible = false; aEnd.o.material = tr.angle >= 0 ? RED : BLUE; aEnd.set(p0, tr.V[n], .42*unit, .015*unit); const { e1, e2, n:nn } = tr.f0, P = [...add(p0, nn, .006*unit)], m = 40, I = []; for (let i = 0; i <= m; i++) { const a = tr.a0+tr.angle*i/m; P.push(...add(add(add(p0, nn, .006*unit), e1, .27*unit*Math.cos(a)), e2, .27*unit*Math.sin(a))); if (i) I.push(0, i, i+1); } put(wedge.geometry, 'position', P, 3); putI(wedge.geometry, Uint32Array.from(I)); wedge.material.color.set(tr.angle >= 0 ? '#ff5a2e' : '#3f83ff'); wedge.visible = Math.abs(tr.angle) > .002; } D.draw = 1; }
function curveOverlay() {
  body.visible = false; const n = smp.r.length, q = where(S.t), rr = .026*unit; cTube.set(smp.flat, n, rr, smp.closed, smp.col); pin.at(q.p, .05*unit); const L = .5*unit;
  aN.o.material = WHITE; aN.set(q.p, q.T, L, .015*unit); a1.set(q.p, q.N, L, .015*unit); a2.set(q.p, q.B, L, .015*unit); label('\\mathbf T', aN.tip); label('\\mathbf N', a1.tip); label('\\mathbf B', a2.tip);
  if (S.circ) { const [o, c, f] = arc(q.p, q.T, q.N.map(x => -x), q.k, 2.2*unit); circle.set(o, c, .011*unit, f); }
  if (S.evo) { const l = []; let run = []; for (let i = 0; i < n; i++) { const r = 1/smp.k[i]; if (Math.abs(r) < 2.2*unit) run.push(...add(smp.r[i], smp.N[i], r)); else { if (run.length > 3) l.push({ p:run, n:run.length/3 }); run = []; } } if (run.length > 3) l.push({ p:run, n:run.length/3 }); evo.set(l); }
  if (S.rib) { const P = new Float32Array(n*6), N = new Float32Array(n*6), I = []; for (let i = 0; i < n; i++) { P.set(smp.r[i], 6*i); P.set(add(smp.r[i], smp.N[i], .2*unit), 6*i+3); N.set(smp.B[i], 6*i); N.set(smp.B[i], 6*i+3); if (i && smp.N[i].reduce((s,x,k) => s+x*smp.N[i-1][k], 0) > .3) I.push(2*i-2,2*i,2*i-1, 2*i,2*i+1,2*i-1); } put(ribbon.geometry,'position',P,3); put(ribbon.geometry,'normal',N,3); putI(ribbon.geometry, Uint32Array.from(I)); ribbon.visible = true; }
}

/* ---------- plots ---------- */
function plot(id, { x0, x1, ser, mark, xl, xr, zero = true, pad = .12 }) {
  const c = $(id), w = c.clientWidth, h = c.clientHeight; if (!w) return; const r = Math.min(devicePixelRatio || 1, 2); if (c.width !== Math.round(w*r) || c.height !== Math.round(h*r)) { c.width = Math.round(w*r); c.height = Math.round(h*r); }
  const g = c.getContext('2d'); g.setTransform(r,0,0,r,0,0); g.clearRect(0,0,w,h); let lo = zero ? 0 : 1e99, hi = zero ? 0 : -1e99; ser.forEach(s => { if (!s.free) s.y.forEach(y => { if (isFinite(y)) { lo = Math.min(lo,y); hi = Math.max(hi,y); } }); }); if (!(hi-lo > 1e-9)) { hi += 1; lo -= 1; } const e = (hi-lo)*pad; const L = 46, B = 20, T = 6, X = x => L+(x-x0)/(x1-x0)*(w-L-8), Y = y => T+(1-(y-lo+e)/(hi-lo+2*e))*(h-T-B);
  g.font = '14px "Alegreya Sans",sans-serif'; g.fillStyle = '#d3bcbb'; g.textAlign = 'right'; g.textBaseline = 'middle'; const ty = [hi, lo].filter((v, i) => i === 0 || Math.abs(Y(v)-Y(hi)) > 16); if (lo < 0 && hi > 0 && Math.abs(Y(0)-Y(hi)) > 16 && Math.abs(Y(0)-Y(lo)) > 16) ty.push(0); ty.forEach(v => g.fillText(num(v, 2), L-7, Y(v)));
  g.strokeStyle = '#5a2437'; g.lineWidth = 1; g.beginPath(); ty.forEach(v => { g.moveTo(L, Math.round(Y(v))+.5); g.lineTo(w-8, Math.round(Y(v))+.5); }); g.stroke(); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; if (xl) g.fillText(xl, L, h-4); g.textAlign = 'right'; if (xr) g.fillText(xr, w-8, h-4);
  g.save(); g.beginPath(); g.rect(L, 0, w-L, h-B+4); g.clip(); ser.forEach(s => { g.strokeStyle = s.c; g.lineWidth = s.w || 2.2; g.setLineDash(s.dash || []); g.beginPath(); let on = false; s.y.forEach((y, i) => { if (!isFinite(y)) { on = false; return; } const q = X(s.x[i]), z = Y(y); on ? g.lineTo(q,z) : g.moveTo(q,z); on = true; }); g.stroke(); }); g.setLineDash([]);
  if (mark) { g.strokeStyle = '#f0c566'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(mark.x), T); g.lineTo(X(mark.x), h-B); g.stroke(); (mark.y || []).forEach((y, i) => { g.fillStyle = mark.c?.[i] || '#f0c566'; g.beginPath(); g.arc(X(mark.x), Y(y), 4.5, 0, TAU); g.fill(); }); } g.restore(); c._x = q => clamp(x0+(q-L)/(w-L-8)*(x1-x0), x0, x1);
}
const POSC = '#ff7a52', NEGC = '#6ea6ff', IV = '#f6efe4';

/* ---------- readouts ---------- */
const set = (id, v) => { const e = $(id); if (e.tagName === 'DD') v = v.replace('−', '–'); if (e.textContent !== v) e.textContent = v; }, signed = (id, x, s = num(x)) => { set(id, s); $(id).className = Math.abs(x) < 5e-4 ? '' : x > 0 ? 'pos' : 'neg'; };
function read() {
  if (S.mode === 'curvature') {
    signed('r-K', fr.K); signed('r-H', fr.H); signed('r-k1', fr.k1); signed('r-k2', fr.k2); const s = 1/R, f = .004*s, k1 = Math.abs(fr.k1) < f, k2 = Math.abs(fr.k2) < f;
    set('r-type', k1 && k2 ? 'Flat point: no bending in any direction, to first approximation.' : k1 || k2 ? 'Parabolic point: straight in one direction and curved in the other, like a cylinder.' : fr.K > 0 ? (fr.k1-fr.k2 < .012*Math.abs(fr.H) ? 'Umbilic point: it bends equally in every direction, like a sphere.' : 'Elliptic point: it bends the same way in every direction, like a dome.') : Math.abs(fr.H) < f ? 'Hyperbolic point with zero mean curvature: a perfectly balanced saddle.' : 'Hyperbolic point: it bends up one way and down the other, like a saddle.');
    const x = [], y = [], th = ((S.dir-fr.phi)%TAU+TAU)%TAU, k = t => fr.k1*Math.cos(t)**2+fr.k2*Math.sin(t)**2; for (let i = 0; i <= 120; i++) { x.push(i/120*TAU); y.push(k(i/120*TAU)); } plot('p-euler', { x0:0, x1:TAU, ser:[{ x, y, c:IV }], mark:{ x:th, y:[k(th)] }, xl:'0°', xr:'360°' });
    if ($('d-forms').open) { const m = (a,b,c) => `\\begin{pmatrix}${tn(a)}&${tn(b)}\\\\${tn(b)}&${tn(c)}\\end{pmatrix}`; tex($('t-forms'), `\\mathrm I=${m(fr.E,fr.F,fr.G)}\\quad \\mathrm{II}=${m(fr.L,fr.M,fr.N)}`); }
  }
  if (S.mode === 'geodesics') {
    const one = S.kind === 'one', fullc = !one && S.spread >= 360; $('n-fan').hidden = !fullc;
    if (one) { const n = F1.len[0]+1, x = [], y = [], st = Math.max(1, Math.floor(n/500)); for (let i = 0; i < n; i += st) { x.push(i*F1.h); y.push(F1.K[i]); } plot('p-geo', { x0:0, x1:Math.max(F1.end[0],1e-6), ser:[{ x, y, c:IV }], xl:'0', xr:num(F1.end[0],1) }); set('r-geo', 'Gaussian curvature along the path.' + (F1.end[0] < S.one-1e-6 ? ' The path runs off the edge after ' + num(F1.end[0],2) + '.' : '')); }
    else { const D = surf.discs(F2), x = [], y = [], f = [], r = Math.min(S.len, F2.reach), J = clamp(Math.floor(r/F2.h+1e-6), 1, F2.m); for (let j = 0; j <= J; j++) { x.push(j*F2.h); y.push(D.C[j]*S.spread/360); f.push(j*F2.h*TAU*S.spread/360); }
      set('r-C', num(D.C[J],2)); set('r-C0', num(TAU*J*F2.h,2)); plot('p-geo', { x0:0, x1:x[J], ser:[{ x, y:f, c:'#d3bcbb', dash:[4,4], w:1.6 }, { x, y, c:'#f0c566' }], xl:'r = 0', xr:num(x[J],2) });
      set('r-geo', (D.C[J] < f[J]*360/S.spread*.995 ? 'Shorter than on flat paper: here the paths are pulled together.' : D.C[J] > f[J]*360/S.spread*1.005 ? 'Longer than on flat paper: here the paths spread apart.' : 'The same as on flat paper.') + (F2.reach < S.len-1e-6 ? ' Beyond ' + num(F2.reach,2) + ' some paths have left the surface.' : '') + (S.conj && F2.conj ? ' Neighbouring paths first cross on the red curve, ' + num(F2.conj,2) + ' from the pin.' : '')); }
    if ($('d-gam').open) { const G = fr.Gam, m = (a,b,c) => `\\begin{pmatrix}${tn(a)}&${tn(b)}\\\\${tn(b)}&${tn(c)}\\end{pmatrix}`; tex($('t-gam'), `\\Gamma^u=${m(G[0],G[1],G[2])}\\quad\\Gamma^v=${m(G[3],G[4],G[5])}`); }
  }
  if (S.mode === 'transport' && tr) {
    signed('r-ang', tr.angle, deg(tr.angle)); enc === null ? (set('r-enc', '–'), $('r-enc').className = '') : signed('r-enc', enc, deg(enc));
    set('r-tr', enc === null ? 'This loop runs around the surface without cutting out a disc, so there is no single patch of curvature to compare with.' : Math.abs(enc) > Math.PI ? 'Angles repeat every 360°, so these two numbers describe the same rotation.' : Math.abs(tr.angle) < .002 ? 'No net curvature inside, so the arrow returns exactly as it left.' : tr.angle > 0 ? 'It turned in the same sense as the trip: the ground inside is mostly dome-like.' : 'It turned against the trip: the ground inside is mostly saddle-like.');
    $('p-tr').hidden = $('cap-tr').hidden = !stat; if (stat) { const x = [], y = []; for (let j = 0; j < stat.Q.length; j++) { x.push(j*F2.h); y.push(stat.Q[j]*180/Math.PI); } plot('p-tr', { x0:0, x1:stat.r, ser:[{ x, y, c:tr.angle >= 0 ? POSC : NEGC }], xl:'r = 0', xr:num(stat.r,2) }); set('cap-tr', 'Degrees turned as the circle grows.' + (stat.cut ? ' This is the largest circle that fits around the pin.' : '')); }
  }
  if (S.mode === 'gauss' && gm) {
    set('r-A', num(gm.A)); signed('r-A2', gm.I); signed('r-rat', gm.I/gm.A); signed('r-K2', fr.K); const x = [], y = [], q = []; for (let j = 1; j <= 30; j++) { x.push(j*gm.F.h); y.push(gm.s.Q[j]/gm.s.A[j]); q.push(fr.K); } plot('p-ga', { x0:0, x1:gm.L, ser:[{ x:[0,gm.L], y:[fr.K,fr.K], c:'#f0c566', dash:[4,4], w:1.6 }, { x, y, c:IV }], xl:'r = 0', xr:num(gm.L,2) });
    const t = mesh0.total, c = t/TAU; if (detail === 'fine' || S.play) { const e = $('r-gb'); if (surf.closed) { e.innerHTML = '<span></span><span></span>'; tex(e.firstChild, `\\iint K\\,dA=${tn(t)}=2\\pi\\cdot ${tn(Math.abs(c) < .005 ? 0 : c)}`); e.lastChild.textContent = `. However you reshape it, this stays at 2π times ${Math.round(c)}, its Euler characteristic. That is the Gauss–Bonnet theorem.` + (surf.oneSided ? ' This surface has only one side, so its normals never agree on a direction and there is no single map to the sphere.' : ''); } else { e.innerHTML = '<span></span><span></span>'; tex(e.firstChild, `\\iint K\\,dA=${tn(t)}`); e.lastChild.textContent = '. This model has an edge, so the total can change when you reshape it. On a closed surface it cannot.'; } }
  }
  if (curvy()) { const q = where(S.t); set('r-kap', num(q.k)); signed('r-tau', q.w); $('r-kap').className = 'pos'; $('r-tau').className = 'neg'; const n = smp.r.length, st = 3, x = [], y = [], z = []; const c = [...smp.k, ...smp.w].map(Math.abs).sort((a,b) => a-b)[Math.floor(2*n*.985)]*1.15 || 1; for (let i = 0; i < n; i += st) { x.push(smp.s[i]); y.push(clamp(smp.k[i],-c,c)); z.push(clamp(smp.w[i],-c,c)); } plot('p-kt', { x0:0, x1:smp.len, ser:[{ x, y:z, c:NEGC }, { x, y, c:POSC }], mark:{ x:q.s, y:[clamp(q.w,-c,c), clamp(q.k,-c,c)], c:[NEGC,POSC] }, xl:'s = 0', xr:num(smp.len,1) });
    const e = $('r-total'); e.innerHTML = '<span></span><span></span>'; tex(e.firstChild, `\\int|\\kappa|\\,ds=${tn(smp.tk/Math.PI)}\\,\\pi`); e.lastChild.textContent = smp.closed ? '. A closed curve needs at least 2π (Fenchel), and a knotted one always has more than 4π (Fáry–Milnor).' : ' over the whole length. This curve is open, so there is no minimum to beat.'; }
  legend();
}
const tn = x => Math.abs(x) < 5e-4 ? '0' : Math.abs(x) >= 1000 ? x.toExponential(1).replace(/e\+?(-?\d+)/, '\\!\\times\\!10^{$1}') : String(+x.toFixed(3));
const LG = { K:['Gaussian curvature', 'K'], H:['Mean curvature', 'H'], k1:['Largest curvature', 'k1'], k2:['Smallest curvature', 'k2'] };
function legend() { const e = $('legend'); e.hidden = curvy() || S.color === 'none'; if (e.hidden) return; const s = U.uScale.value; set('lg-t', LG[S.color][0]); set('lg-0', U.flat ? '' : num(-s,2)); set('lg-1', U.flat ? '' : num(s,2)); if (!$('lg-b')._d) { const st = []; for (let i = 0; i <= 20; i++) st.push(pigment(i/10-1)); $('lg-b').style.background = `linear-gradient(90deg,${st})`; $('lg-b')._d = 1; } const v = S.color === 'H' && surf.oneSided ? Math.abs(fr.H) : fr[S.color]; $('lg-m').style.left = 50+50*clamp(U.flat ? 0 : v/s,-1,1)+'%'; }

/* ---------- controls ---------- */
const ctl = []; const touch = (k = 'over') => { D[k] = 1; D.over = D.sync = D.draw = 1; lastChange = performance.now(); };
function slider(host, o) { const d = document.createElement('div'); d.className = 'sl'; d.innerHTML = `<label for="${o.id}"></label><output for="${o.id}"></output>${o.play ? `<button type="button" id="${o.id}-play">Animate</button>` : ''}<input type="range" id="${o.id}">`; const [l, out] = d.children, i = d.lastChild, b = d.querySelector('button'); o.tex ? tex(l, o.tex) : l.textContent = o.label; if (o.tex) i.setAttribute('aria-label', 'Parameter ' + o.tex);
  i.oninput = () => { if (S.play && o.play) S.play = null; o.set(+i.value); }; if (b) b.onclick = o.play; host.append(d); const c = { sync() { d.hidden = o.when ? !o.when() : false; const [a, z, st] = o.range(); i.min = a; i.max = z; i.step = st; i.value = o.get(); out.textContent = (o.fmt || (x => num(x,2)))(o.get()); if (b) b.textContent = o.playing() ? 'Pause' : 'Animate'; } }; ctl.push(c); return c; }
function seg(host, o) { const d = document.createElement('div'); d.className = 'seg'; d.setAttribute('role','group'); d.innerHTML = `<span id="${o.id}">${o.label}</span>` + o.opts.map(([v,t]) => `<button type="button" id="${o.id}-${v}" data-v="${v}">${t}</button>`).join(''); d.setAttribute('aria-labelledby', o.id); d.onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) o.set(v); }; host.append(d); ctl.push({ sync() { d.hidden = o.when ? !o.when() : false; d.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === o.get())); } }); }
function tick(host, o) { const l = document.createElement('label'); l.className = 'tick'; l.innerHTML = `<input type="checkbox" id="${o.id}">${o.label}`; const i = l.firstChild; i.onchange = () => { S[o.k] = i.checked; touch(); }; host.append(l); ctl.push({ sync() { l.hidden = o.when ? !o.when() : false; i.checked = S[o.k]; } }); }
const lin = (k, lab, id, a, b, x = {}) => ({ id, label:lab, range:() => [+(a*R).toPrecision(3), +(b*R).toPrecision(3), +(R/200).toPrecision(1)], get:() => S[k], set:v => { S[k] = v; touch(); }, ...x });
seg($('c-geo0'), { id:'kind', label:'Launch', opts:[['fan','A fan of paths'],['one','One long path']], get:() => S.kind, set:v => { S.kind = v; shoot(); touch(); } });
slider($('c-geodesics'), lin('len', 'Distance', 'len', .05, 3.6, { when:() => S.kind === 'fan' })); slider($('c-geodesics'), lin('one', 'Distance', 'one', .3, 60, { when:() => S.kind === 'one' }));
slider($('c-geodesics'), { id:'rays', label:'Paths', range:() => [3,120,1], get:() => S.rays, set:v => { S.rays = v; touch(); }, fmt:x => x, when:() => S.kind === 'fan' });
slider($('c-geodesics'), { id:'spread', label:'Beam width', range:() => [5,360,5], get:() => S.spread, set:v => { S.spread = v; touch(); }, fmt:x => x+'°', when:() => S.kind === 'fan' });
slider($('c-geodesics'), { id:'gdir', label:'Direction', range:() => [0,360,1], get:() => Math.round(((S.dir%TAU+TAU)%TAU)*180/Math.PI), set:v => { S.dir = v*Math.PI/180; touch(); }, fmt:x => x+'°' });
tick($('c-geodesics'), { id:'rings', k:'rings', label:'Wavefronts', when:() => S.kind === 'fan' }); tick($('c-geodesics'), { id:'conj', k:'conj', label:'First crossings', when:() => S.kind === 'fan' });
slider($('c-transport'), lin('rad', 'Circle radius', 'rad', .04, 1.6, { set:v => { S.rad = v; loop = null; touch(); } }));
slider($('c-gauss'), lin('patch', 'Patch radius', 'patch', .02, .8)); slider($('c-gauss'), { id:'morph', label:'Morph onto the sphere', range:() => [0,1,.01], get:() => S.morph, set:v => { S.morph = v; anims.delete('morph'); morph(); touch(); }, fmt:x => Math.round(x*100)+'%', play:() => playMorph(), playing:() => anims.has('morph'), when:() => !surf.oneSided });
tick($('c-curves'), { id:'circ', k:'circ', label:'Osculating circle' }); tick($('c-curves'), { id:'evo', k:'evo', label:'Centres of curvature' }); tick($('c-curves'), { id:'rib', k:'rib', label:'Normal ribbon' });
tick($('c-curvature'), { id:'aids', k:'aids', label:'Show tangent plane and best-fit circles' });
seg($('c-finish'), { id:'color', label:'Colour by', opts:[['K','K'],['H','H'],['k1','k₁'],['k2','k₂'],['none','Plain plaster']], get:() => S.color, set:v => { S.color = v; scaleColor(); touch(); }, when:() => !curvy() });
seg($('c-finish'), { id:'lines', label:'Engraved lines', opts:[['grid','Grid'],['principal','Curvature lines'],['asymptotic','Asymptotic lines'],['none','None']], get:() => S.lines, set:v => { S.lines = S.lm[S.mode] = v; touch('lines'); }, when:() => !curvy() });
const fixed = ctl.length;
function paramRows() { // one slider per parameter the current formula uses
  const h = $('c-params'), def = curvy() ? CURVES[S.curve] : SURFACES[S.surf], used = (curvy() ? curve : surf).used, k = S.mode === 'curves' ? 'CP' : 'P'; h.textContent = ''; ctl.length = fixed;
  used.forEach(n => { const [, a, z, st] = def.P[n] || [1,-3,3,.01]; slider(h, { id:'par-'+n, tex:n, range:() => [a,z,st], get:() => S[k][n], set:v => setPar(n, v), fmt:x => num(x, st >= 1 ? 0 : 2), play:() => { S.play = S.play?.n === n ? null : { n, a, z, st, ph:Math.acos(clamp(1-2*(S[k][n]-a)/(z-a),-1,1)) }; touch(); }, playing:() => S.play?.n === n }); });
}
function setPar(n, v) { if (curvy()) { try { loadCurve(S.curve, { ...S.CP, [n]:v }, true); } catch {} } else { const old = S.P; try { surf.set({ ...old, [n]:v }); S.P = surf.P; } catch { surf.set(old); } D.mesh = 1; } touch(); }

/* ---------- formula panel ---------- */
let edKey = ''; const SF = [['x'],['y'],['z'],['u0','u1','u'],['v0','v1','v']], CF = [['x'],['y'],['z'],['t0','t1','t']], IF = [['k'],['w'],['t0','t1','s']], NM = { k:'κ', w:'τ' };
function defPanel() { const def = curvy() ? CURVES[S.curve] : SURFACES[S.surf], o = curvy() ? curve : surf, T = o.trees.map(Engine.tex), r = o.rng.map(Engine.tex), box = document.createElement('div'); const pm = `\\begin{pmatrix}${T.join('\\\\[2pt] ')}\\end{pmatrix}`;
  tex($('t-def'), curvy() ? (curve.intr ? `\\kappa(s)=${T[0]},\\quad \\tau(s)=${T[1]},\\quad s\\in[${r[0]},${r[1]}]` : `\\mathbf r(t)=${pm},\\; t\\in[${r[0]},${r[1]}]`) : `\\begin{gathered}\\mathbf r(u,v)=${pm}\\\\[4pt] u\\in[${r[0]},${r[1]}],\\;v\\in[${r[2]},${r[3]}]\\end{gathered}`);
  const k = (curvy() ? 'c' : 's')+(curvy() && curve.intr ? 'i' : ''), rows = !curvy() ? SF : curve.intr ? IF : CF, h = $('fields'); if (!h.contains(document.activeElement)) { h.innerHTML = rows.map(f => f.length === 1 ? `<div class="f"><label for="f-${f[0]}">${NM[f[0]] || f[0]}</label><input id="f-${f[0]}" data-f="${f[0]}" spellcheck="false" autocapitalize="off" autocomplete="off"></div>` : `<div class="f r"><label for="f-${f[0]}">${f[2]}</label><input id="f-${f[0]}" data-f="${f[0]}" aria-label="${f[2]} from" spellcheck="false" autocapitalize="off" autocomplete="off"><span>to</span><input id="f-${f[1]}" data-f="${f[1]}" aria-label="${f[2]} to" spellcheck="false" autocapitalize="off" autocomplete="off"></div>`).join(''); h.querySelectorAll('input').forEach(i => i.value = def[i.dataset.f]); set('err', ''); }
  set('ed-help', `Write things like 2cos(3${curvy() ? (curve.intr ? 's' : 't') : 'u'}), sqrt, exp, tanh, pi. Letters a, b, c and d become sliders. Your version is kept under “Your own”.`);
}
let edT; $('fields').oninput = () => { clearTimeout(edT); edT = setTimeout(applyEdit, 320); };
function applyEdit() { const h = $('fields'), src = curvy() ? CURVES[S.curve] : SURFACES[S.surf], def = { name:'Your own', note:'Your own formula. Everything else keeps working on it.', P:{}, res:src.res, draft:src.draft, grid:src.grid, pin:src.pin }; h.querySelectorAll('input').forEach(i => { def[i.dataset.f] = i.value; i.removeAttribute('aria-invalid'); });
  try { const T = curvy() ? new Engine.Curve(def) : new Engine.Surface(def), P0 = curvy() ? S.CP : S.P; T.used.forEach(n => { const r = src.P[n] || [1,-3,3,.01], v = n in src.P ? P0[n] : 1; def.P[n] = [v, r[1], r[2], r[3]]; }); const p = full(def, {}); if (curvy()) T.sample(p, 200); else { T.set(p); const g = [.31,.52,.77].map(f => T.geom(lerp(T.u0,T.u1,f), lerp(T.v0,T.v1,f*.8))); if (!g.some(q => isFinite(q.x+q.y+q.z))) throw Error('This surface is undefined over that range'); if (!g.some(q => q.W > 1e-14)) throw Error('This traces a curve or a point, not a surface. Use both u and v.'); }
    set('err', ''); if (curvy()) { CURVES.custom = def; loadCurve('custom', {}, true); } else { SURFACES.custom = def; loadSurf('custom', {}, S.surf === 'custom'); S.pin = [clamp(S.pin[0], surf.u0, surf.u1), clamp(S.pin[1], surf.v0, surf.v1)]; }
    const m = store.get(); m[curvy() ? 'curve' : 'surf'] = def; store.set(m); thumbs.push([curvy() ? 'c' : 's', 'custom']); after();
  } catch (e) { set('err', e.message + '.'); if (e.field) $('f-'+e.field)?.setAttribute('aria-invalid', 'true'); } }

/* ---------- shelf ---------- */
const thumbs = [], tRoot = new THREE.Group(), tScene = new THREE.Scene(), tCam = new THREE.PerspectiveCamera(28, 92/66, .1, 30); tScene.environment = scene.environment; tScene.add(tRoot); { const l = new THREE.DirectionalLight(0xfff4e4, 1.2); l.position.set(-3,-4,6); tScene.add(l); }
function shelf() { const C = curvy() ? CURVES : SURFACES, h = $('shelf'); h.innerHTML = Object.keys(C).map(k => `<button type="button" id="m-${k}" data-k="${k}"><canvas width="184" height="132"></canvas><span></span></button>`).join(''); thumbs.length = 0; Object.keys(C).forEach(k => { h.querySelector(`[data-k="${k}"] span`).textContent = C[k].name; thumbs.push([curvy() ? 'c' : 's', k]); }); h.scrollLeft = 0; }
$('shelf').onclick = e => { const b = e.target.closest('button'); if (b) go(curvy() ? { curve:b.dataset.k } : { surf:b.dataset.k }); };
const cache = new Map();
function thumb([ty, k]) { const b = document.querySelector(`#shelf [data-k="${k}"] canvas`); if (!b || (ty === 'c') !== curvy()) return; const id = ty+k; if (cache.has(id) && k !== 'custom') { b.getContext('2d').drawImage(cache.get(id), 0, 0); return; }
  try { let o, lo, hi, sv = { s:U.uScale.value, sel:U.uSel.value.clone(), t:U.uTint.value, ga:U.uGA.value, g:U.uGrid.value.clone() }; const g = new THREE.BufferGeometry();
    if (ty === 's') { const d = SURFACES[k], s = new Engine.Surface(d); s.set(full(d, k === 'bend' ? { a:.62 } : {})); s.orient(); const q = d.draft || [Math.min(150, d.res[0]), Math.min(80, d.res[1])], m = s.mesh(...q); ({ lo, hi } = m); for (const [n,a,z] of [['position',m.P,3],['normal',m.N,3],['aC',m.C,4],['aST',m.ST,2]]) g.setAttribute(n, new THREE.BufferAttribute(a,z)); g.setIndex(new THREE.BufferAttribute(m.I,1)); const a = []; for (let i = 0; i < m.n; i += 7) a.push(Math.abs(m.C[4*i])); a.sort((x,y) => x-y); U.uScale.value = a[Math.floor(a.length*.85)] || 1; if (U.uScale.value < 1e-7) U.uScale.value = 1; U.uSel.value.set(1,0,0,0); U.uTint.value = 1; U.uGA.value = 0; o = new THREE.Mesh(g, plaster); }
    else { const d = CURVES[k], s = new Engine.Curve(d).sample(full(d, {}), 500); lo = [1e9,1e9,1e9]; hi = [-1e9,-1e9,-1e9]; s.r.forEach(r => r.forEach((x,i) => { lo[i] = Math.min(lo[i],x); hi[i] = Math.max(hi[i],x); })); const T = new Tube(WHITE, 8, tRoot); T.set(s.r.flat(), s.r.length, .035*Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2, s.closed); o = T.o; }
    const r = .5*Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]); o.position.set(...[0,1,2].map(i => -(lo[i]+hi[i])/2)); tRoot.add(o); tRoot.scale.setScalar(1/r); tRoot.rotation.z = -.6; tCam.up.set(0,0,1); const e = .5, dd = 4.1; tCam.position.set(0,-dd*Math.cos(e),dd*Math.sin(e)); tCam.lookAt(0,0,0);
    const pr = gl.getPixelRatio(), w = 184/pr, h = 132/pr; gl.setScissorTest(true); gl.setViewport(0,0,w,h); gl.setScissor(0,0,w,h); gl.setClearColor(0,0); gl.clear(); gl.render(tScene, tCam); gl.setScissorTest(false); const c = document.createElement('canvas'); c.width = 184; c.height = 132; c.getContext('2d').drawImage(canvas, 0, canvas.height-132, 184, 132, 0, 0, 184, 132); cache.set(id, c); const x = b.getContext('2d'); x.clearRect(0,0,184,132); x.drawImage(c,0,0);
    tRoot.remove(o); o.geometry.dispose(); U.uScale.value = sv.s; U.uSel.value.copy(sv.sel); U.uTint.value = sv.t; U.uGA.value = sv.ga; U.uGrid.value.copy(sv.g);
  } catch (e) { console.warn('thumb', k, e.message); } D.draw = 1; }

/* ---------- animation ---------- */
const anims = new Map(); const ease = t => t*t*(3-2*t);
const run = (k, sec, f, done) => { if (RM) { f(1); done?.(); return; } let t = 0; anims.set(k, dt => { t += dt/sec; f(Math.min(1,t)); if (t >= 1) { anims.delete(k); done?.(); D.sync = 1; } }); D.sync = 1; };
function shoot() { reveal = RM ? 1 : 0; run('shoot', S.kind === 'one' ? 7 : 2.6, t => setReveal(S.kind === 'one' ? t : ease(t))); }
function carry() { carryT = RM ? 1 : 0; run('carry', 5, t => setCarry(t)); }
function playMorph() { if (surf.oneSided) return; if (anims.has('morph')) { anims.delete('morph'); D.sync = 1; return; } const a = S.morph, b = a > .5 ? 0 : 1; run('morph', 3.2, t => { S.morph = lerp(a, b, ease(t)); morph(); D.over = D.sync = D.draw = 1; }); }
$('shoot').onclick = () => shoot(); $('carry').onclick = () => carry();
$('draw').onclick = () => { armed = !armed; anims.delete('carry'); D.sync = 1; hint(armed ? 'Draw a loop on the model. It closes when you let go.' : ''); };
$('ride').onclick = () => { if (anims.has('ride')) anims.delete('ride'); else anims.set('ride', dt => { S.t = (S.t+dt/16)%1; D.over = D.draw = 1; }); D.sync = 1; };
$('spin').onclick = () => { S.spin = !S.spin; D.sync = 1; }; $('home').onclick = () => { const def = curvy() ? {} : surf.def; view.td = def.zoom || 1; view.tph = def.ph || .45; view.trot = curvy() ? 0 : facing(surf.pos(...S.pin))+.42; view.rot = view.trot+(((view.rot-view.trot)%TAU)+TAU+Math.PI)%TAU-Math.PI; view.vr = 0; };
function hint(s) { const h = $('hint'); if (s) h.textContent = s; h.style.opacity = s ? 1 : 0; }

/* ---------- experiments ---------- */
const TRY = {
  curvature:[['Bend a catenoid into a helicoid and watch K refuse to change', { surf:'bend', play:'a', dir:.4, aids:true }], ['Find an umbilic, where the lines of curvature fold around a point', { surf:'ellipsoid', pin:[0,.9322], lines:'principal', aids:false, cam:[-Math.PI/2+.12,.62,.58] }], ['See asymptotic lines, along which a saddle is momentarily straight', { surf:'bend', P:{ a:1.2 }, lines:'asymptotic' }], ['Roll up a sheet of paper: it bends, but K stays zero', { surf:'paper', play:'a', color:'K' }], ['Open the breather, where K is −1 on every petal', { surf:'breather' }]],
  geodesics:[['Find the four-pointed star opposite almost any point of an ellipsoid', { surf:'ellipsoid', P:{ a:1.35, b:1.1, c:.85 }, pin:[.6,1.05], kind:'fan', rays:72, len:4.4, spread:360, conj:true, rings:false, cam:[-Math.PI/2-.6-Math.PI,-.42] }], ['Wrap one path around a torus until it nearly covers it', { surf:'torus', kind:'one', one:190, dir:1.24, lines:'none' }], ['Focus a beam: a dome pulls paths together', { surf:'eggbox', pin:[Math.PI/2,-2.9], kind:'fan', spread:40, rays:25, len:9, dir:Math.PI/2, rings:true, conj:true, cam:[-.75,1.0] }], ['Send paths through the throat between two sheets of space', { surf:'flamm', P:{ a:.6 }, pin:[5.2,1.9], kind:'fan', spread:50, rays:41, len:6.2, dir:Math.PI/2, rings:true, conj:true, cam:[-Math.PI/2-5.2-.2,.42] }]],
  transport:[['Turn an arrow by exactly 90° on a sphere', { surf:'sphere', P:{ a:1 }, rad:Math.acos(.75) }], ['Reverse the turn on a pseudosphere', { surf:'pseudosphere', pin:[5.4,.68], rad:.44 }], ['Get no turn at all on rolled paper', { surf:'paper', P:{ a:1.1 }, pin:[-.3,0], rad:.9 }], ['Straddle the torus where the two signs cancel', { surf:'torus', pin:[5.2,1.5708], rad:.55 }]],
  gauss:[['Wrap a torus over the sphere, once each way', { surf:'torus', morph:1 }], ['Turn a saddle inside out', { surf:'quadric', P:{ a:1, b:-1 }, patch:.55, morph:1 }], ['Squash an ellipsoid while its total curvature stays at 4π', { surf:'ellipsoid', play:'c' }], ['Check Boy’s surface: the total comes to 2π', { surf:'boy', patch:.3 }]],
  curves:[['Ride a trefoil knot', { curve:'trefoil', circ:true, evo:false, rib:false, ride:1 }], ['Twist a ribbon round a torus knot', { curve:'torusknot', rib:true, circ:false, evo:false, ride:1 }], ['Trace the centres of curvature of the tennis-ball seam', { curve:'seam', circ:true, evo:true, rib:false, ride:1 }], ['Grow a curve from nothing but κ and τ', { curve:'waves', circ:false, evo:false, rib:false, play:'b' }]]
};
function go(o) {
  anims.clear(); S.play = null; armed = false;
  if (o.surf) { S.morph = 0; loadSurf(o.surf, o.P); } if (o.curve) loadCurve(o.curve, o.P);
  for (const k of ['dir','color','lines','kind','rays','spread','len','one','rings','conj','rad','patch','circ','evo','rib']) if (k in o) S[k] = o[k];
  if (o.lines) S.lm[S.mode] = o.lines; else if (S.lm[S.mode] === 'principal' || S.lm[S.mode] === 'asymptotic') S.lines = S.lm[S.mode] = 'grid'; if ('aids' in o) S.aids = o.aids; hint('');
  if (o.pin) { S.pin = [...o.pin]; if (!o.cam) view.trot = facing(surf.pos(...S.pin))+.42; } if (o.cam) { [view.trot, view.tph] = o.cam; view.td = o.cam[2] || 1; }
  view.rot = view.trot+(((view.rot-view.trot)%TAU)+TAU+Math.PI)%TAU-Math.PI; scaleColorIf(); after();
  if (o.play && !RM) { const def = curvy() ? CURVES[S.curve] : SURFACES[S.surf], [, a, z, st] = def.P[o.play], v = S[curvy() ? 'CP' : 'P'][o.play]; S.play = { n:o.play, a, z, st, ph:Math.acos(clamp(1-2*(v-a)/(z-a),-1,1)) }; }
  reveal = carryT = 1; if (S.mode === 'geodesics') shoot(); if (S.mode === 'transport') carry(); if (o.morph) playMorph(); if (o.ride && !RM) $('ride').onclick(); touch('lines');
}
const scaleColorIf = () => { if (!curvy()) scaleColor(); };
function after() { const d = curvy() ? CURVES[S.curve] : SURFACES[S.surf]; set('name', d.name); set('note', d.note); paramRows(); defPanel(); D.over = D.sync = D.draw = 1; const b = $('m-'+(curvy() ? S.curve : S.surf)); if (b) { const h = $('shelf'), x = b.offsetLeft-h.offsetLeft; if (x < h.scrollLeft || x+b.offsetWidth > h.scrollLeft+h.clientWidth) h.scrollLeft = x-h.clientWidth/2+60; } }
function mode(m, quiet) { const was = curvy(); S.mode = m; if (!quiet) hint(''); S.lines = S.lm[m]; anims.clear(); S.play = null; armed = false; if (m !== 'gauss' && S.morph) { S.morph = 0; morph(); } MODES.forEach(k => { $('m-'+k).hidden = k !== m; $('tab-'+k).setAttribute('aria-selected', k === m); }); $('inset').hidden = m !== 'gauss';
  $('tries').innerHTML = TRY[m].map((t, i) => `<button type="button" id="try-${i}">${t[0]}</button>`).join(''); [...$('tries').children].forEach((b, i) => b.onclick = () => go(TRY[m][i][1]));
  U.uGA.value = 1; if (was !== curvy() || !$('shelf').children.length) { shelf(); if (curvy()) loadCurve(S.curve, S.CP, true); else { loadSurf(S.surf, S.P, true); } } reveal = carryT = 1; after(); if (m === 'geodesics') shoot(); if (m === 'transport') carry(); $('panel').scrollTop = 0; if (!quiet) try { history.replaceState(null, '', '#'+m); } catch {} touch('lines'); }
document.querySelector('.tabs').onclick = e => { const m = e.target.closest('button')?.dataset.mode; if (m) mode(m); };
document.querySelector('.tabs').onkeydown = e => { const d = { ArrowRight:1, ArrowLeft:-1 }[e.key]; if (d) { const m = MODES[(MODES.indexOf(S.mode)+d+5)%5]; mode(m); $('tab-'+m).focus(); } };
addEventListener('hashchange', () => { const m = location.hash.slice(1); if (MODES.includes(m) && m !== S.mode) mode(m, true); });
['d-forms','d-gam'].forEach(i => $(i).ontoggle = () => D.over = 1);

/* ---------- pointer ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ptr = new Map(); let drag = null, stroke = [];
const loc = e => { const r = canvas.getBoundingClientRect(); return [e.clientX-r.left, e.clientY-r.top]; }, cast = q => { ndc.set(q[0]/W*2-1, 1-q[1]/H*2); ray.setFromCamera(ndc, cam); };
function hit(q) { if (curvy() || S.morph > .001) return null; cast(q); const h = ray.intersectObject(body)[0]; if (!h) return null; const { a, b, c } = h.face, P = body.geometry.attributes.position, l = root.worldToLocal(h.point.clone()), v = i => new THREE.Vector3().fromBufferAttribute(P, i), w = new THREE.Triangle(v(a),v(b),v(c)).getBarycoord(l, V3()), T = mesh0.UV; return [0,1].map(k => w.x*T[2*a+k]+w.y*T[2*b+k]+w.z*T[2*c+k]); }
function grab(q, r) { const near = p => { const s = px(p); return Math.hypot(s[0]-q[0], s[1]-q[1]) < r; }; if (curvy()) return near(where(S.t).p) ? 'slide' : null; if (S.morph > .001) return null; if (aD.o.visible && near(aD.tip)) return 'dir'; if (!loop && near(fr.p)) return 'pin'; return null; }
function nearestT(q) { let b = 1e9, k = 0; for (let i = 0; i < smp.r.length; i += 3) { const s = px(smp.r[i]), d = Math.hypot(s[0]-q[0], s[1]-q[1])+Math.abs(smp.s[i]/smp.len-S.t)*40; if (d < b) { b = d; k = i; } } return smp.s[k]/smp.len; }
canvas.onpointerdown = e => { if (e.button) return; const q = loc(e); ptr.set(e.pointerId, q); try { canvas.setPointerCapture(e.pointerId); } catch {} if (ptr.size === 2) { const [a,b] = [...ptr.values()]; drag = { k:'pinch', d:Math.hypot(a[0]-b[0], a[1]-b[1]), z:view.td }; return; } let k = null; if (armed) { const h = hit(q); if (h) { k = 'draw'; stroke = [h]; } } k ||= grab(q, e.pointerType === 'touch' ? 30 : 18) || 'orbit'; drag = { k, q, q0:q, m:0 }; view.vr = 0; if (k !== 'orbit') { anims.delete('ride'); if (k !== 'draw') { S.play = null; D.sync = 1; } } canvas.classList.toggle('grab', k === 'orbit'); if (!armed) hint(''); };
canvas.onpointermove = e => { const q = loc(e); if (!ptr.has(e.pointerId)) { canvas.className = armed ? 'pen' : grab(q, 18) ? 'pin' : ''; return; } ptr.set(e.pointerId, q); if (!drag) return;
  if (drag.k === 'pinch') { const [a,b] = [...ptr.values()]; if (b) view.td = clamp(drag.z*drag.d/Math.max(20, Math.hypot(a[0]-b[0], a[1]-b[1])), .3, 2.4); D.draw = 1; return; }
  const dx = q[0]-drag.q[0], dy = q[1]-drag.q[1]; drag.m = Math.max(drag.m, Math.hypot(q[0]-drag.q0[0], q[1]-drag.q0[1])); drag.q = q;
  if (drag.k === 'orbit') { view.trot += dx*.0085; view.rot += dx*.0085; view.vr = clamp(dx*.0085, -.045, .045); drag.at = performance.now(); view.tph = view.ph = clamp(view.ph+dy*.007, -1.45, 1.5); D.draw = 1; }
  else if (drag.k === 'pin') { const h = hit(q); if (h) { S.pin = h; if (reveal < 1) { anims.delete('shoot'); reveal = 1; } if (carryT < 1) { anims.delete('carry'); carryT = 1; } touch(); } }
  else if (drag.k === 'dir') { cast(q); const n = new THREE.Vector3(...fr.n).transformDirection(root.matrixWorld), o = new THREE.Vector3(...fr.p).applyMatrix4(root.matrixWorld), t = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, o), V3()); if (t) { root.worldToLocal(t); const d = [t.x-fr.p[0], t.y-fr.p[1], t.z-fr.p[2]], y = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; S.dir = Math.atan2(y(d, fr.e2), y(d, fr.e1)); if (reveal < 1) { anims.delete('shoot'); reveal = 1; } touch(); } }
  else if (drag.k === 'slide') { S.t = nearestT(q); touch(); }
  else if (drag.k === 'draw') { const h = hit(q); if (h) { stroke.push(h); preview(); } } };
function preview() { const p = stroke.map(s => surf.pos(...s)); front.set([{ p:p.flat(), n:p.length }]); front.u.uTo.value = 1e9; D.draw = 1; }
canvas.onpointerup = canvas.onpointercancel = e => { ptr.delete(e.pointerId); if (!drag) return; const d = drag; if (performance.now()-(d.at || 0) > 70) view.vr = 0; drag = null; canvas.className = '';
  if (d.k === 'draw') { armed = false; hint(''); if (stroke.length > 7) finishLoop(); touch(); return; }
  if (d.k === 'orbit' && d.m < 5 && e.type === 'pointerup') { if (curvy()) { const q = d.q, t = nearestT(q), s = px(where(t).p); if (Math.hypot(s[0]-q[0], s[1]-q[1]) < 24) { S.t = t; touch(); } } else { const h = hit(d.q); if (h) { S.pin = h; loop = null; if (S.mode === 'geodesics') shoot(); if (S.mode === 'transport') carry(); touch(); } } } if (d.k !== 'orbit') lastChange = performance.now(), D.over = 1; };
function finishLoop() { const L = stroke, w = surf.close(L), P = L.map(p => surf.pos(...p)), n = 240, s = [0]; const e = [L[0][0]+w[0], L[0][1]+w[1]]; L.push(e); P.push(P[0]); for (let i = 1; i < L.length; i++) s.push(s[i-1]+dist(P[i],P[i-1])); const T = s[s.length-1]; if (T < .15*R) return; let q = [], k = 0; for (let i = 0; i < n; i++) { const x = i/n*T; while (s[k+1] < x) k++; const f = (x-s[k])/(s[k+1]-s[k] || 1); q.push([lerp(L[k][0],L[k+1][0],f), lerp(L[k][1],L[k+1][1],f)]); }
  const g = i => { const m = Math.floor(i/n), p = q[i-m*n]; return [p[0]+m*w[0], p[1]+m*w[1]]; }, o = []; for (let i = 0; i < n; i++) { let a = 0, b = 0, c = 0; for (let j = -9; j <= 9; j++) { const z = Math.exp(-j*j/18), p = g(i+j); a += z*p[0]; b += z*p[1]; c += z; } o.push([a/c, b/c]); }
  let area = 0; for (let i = 0; i < n; i++) { const a = o[i], b = i < n-1 ? o[i+1] : [o[0][0]+w[0], o[0][1]+w[1]]; area += a[0]*b[1]-b[0]*a[1]; } let W2 = w; const rev = !w[0] && !w[1] ? area*surf.sgn < 0 : w[0]*surf.sgn*(surf.colV0 && (!surf.colV1 || o.reduce((s,p) => s+p[1],0)/n < surf.vm) ? -1 : 1) < 0; if (rev) { o.reverse(); W2 = [-w[0], -w[1]]; } loop = { L:o, w:W2 }; carry(); }
canvas.addEventListener('wheel', e => { e.preventDefault(); view.td = clamp(view.td*Math.exp(e.deltaY*.0011), .3, 2.4); D.draw = 1; }, { passive:false });
canvas.onkeydown = e => { const k = { ArrowLeft:[-.15,0], ArrowRight:[.15,0], ArrowUp:[0,.12], ArrowDown:[0,-.12] }[e.key]; if (k) { e.preventDefault(); view.trot += k[0]; view.tph = clamp(view.tph+k[1], -1.45, 1.5); } if (e.key === '+' || e.key === '=') view.td = clamp(view.td*.88, .3, 2.4); if (e.key === '-') view.td = clamp(view.td*1.14, .3, 2.4); };
const scrub = (id, f) => { const c = $(id); let on = false; c.onpointerdown = e => { on = true; try { c.setPointerCapture(e.pointerId); } catch {} f(c._x(e.offsetX)); }; c.onpointermove = e => { if (on) f(c._x(e.offsetX)); }; c.onpointerup = c.onpointercancel = () => on = false; };
scrub('p-euler', x => { S.dir = fr.phi+x; touch(); }); scrub('p-kt', x => { anims.delete('ride'); S.t = clamp(x/smp.len,0,1); touch(); });

/* ---------- loop ---------- */
let last = 0, settle = 0, vis = true; const ro = new ResizeObserver(() => { size(); D.over = 1; }); ro.observe(stage);
function draw() { aim(); gl.getDrawingBufferSize(RES.value); DPR.value = gl.getPixelRatio(); gl.setViewport(0,0,W,H); gl.setClearColor(0,0); gl.clear(); gl.render(scene, cam); placeLabels();
  if (S.mode === 'gauss') { const a = $('inset').getBoundingClientRect(), b = canvas.getBoundingClientRect(), x = a.left-b.left, y = b.bottom-a.bottom; RES.value.set(a.width, a.height).multiplyScalar(gl.getPixelRatio()); gl.setScissorTest(true); gl.setViewport(x,y,a.width,a.height); gl.setScissor(x,y,a.width,a.height); gl.clearDepth(); gl.shadowMap.autoUpdate = false; gl.render(scene2, cam2); gl.shadowMap.autoUpdate = true; gl.setScissorTest(false); } }
function tickFrame(now) {
  const dt = clamp((now-last)/1000 || .016, 0, .05); last = now;
  if (S.play) { const p = S.play; p.ph += dt*TAU/9; let v = lerp(p.a, p.z, .5-.5*Math.cos(p.ph)); v = Math.round(v/p.st)*p.st; setPar(p.n, clamp(v, p.a, p.z)); }
  for (const f of [...anims.values()]) f(dt);
  const quiet = now-lastChange > 170;
  if (D.mesh && !curvy()) { build(true); D.mesh = 0; settle = 1; D.over = 1; } else if (settle && quiet && !curvy()) { build(false); settle = 0; D.over = 1; }
  if (!curvy() && S.lines !== 'grid' && S.lines !== 'none' && quiet && !settle && linesKey !== lineKey()) { nets(); D.over = 1; }
  U.uMorph.value = curvy() ? 0 : S.morph; U.uGA.value = curvy() ? 0 : S.lines === 'grid' ? (S.mode === 'geodesics' && S.kind === 'fan' ? .16 : .42) : 0;
  if (D.over) { const q = !quiet && (drag || S.play); overlay(q); read(); D.over = 0; D.draw = 1; D.late = q ? 1 : 0; } else if (D.late && quiet) { overlay(false); read(); D.late = 0; D.draw = 1; }
  if (D.sync) { ctl.forEach(c => c.sync()); $('spin').setAttribute('aria-pressed', S.spin); $('ride').textContent = anims.has('ride') ? 'Stop' : 'Travel along it'; $('ride').setAttribute('aria-pressed', anims.has('ride')); $('draw').textContent = armed ? 'Cancel drawing' : loop ? 'Draw another' : 'Draw a loop'; document.querySelectorAll('#shelf button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === (curvy() ? S.curve : S.surf))); D.sync = 0; }
  if (S.spin && !drag) { view.trot += dt*.35; } if (!drag && Math.abs(view.vr) > 1e-4) { view.trot += view.vr; view.rot += view.vr; view.vr *= RM ? 0 : Math.exp(-dt*4.6); D.draw = 1; }
  const k = RM ? 1 : 1-Math.exp(-dt*7); for (const [a, b] of [['rot','trot'],['ph','tph'],['d','td']]) if (Math.abs(view[a]-view[b]) > 1e-4) { view[a] = lerp(view[a], view[b], k); D.draw = 1; }
  if (thumbs.length && !drag && !S.play) thumb(thumbs.shift()); if (D.draw) { D.draw = 0; draw(); }
  if (!window.__hold) requestAnimationFrame(tickFrame);
}
window.claude?.hot?.snapshot?.(() => { const { play, ...s } = S; return { s, view:{ ...view } }; });
function start(d = {}) {
  const s = d.s || {}; for (const k in s) if (k in S) S[k] = s[k]; const m = location.hash.slice(1); if (!d.s && MODES.includes(m)) S.mode = m; if (!SURFACES[S.surf]) S.surf = 'torus'; if (!CURVES[S.curve]) S.curve = 'trefoil';
  size(); const pinned = s.pin && [...s.pin]; try { loadSurf(S.surf, s.P); } catch { loadSurf('torus'); } try { loadCurve(S.curve, s.CP && Object.keys(s.CP).length ? s.CP : undefined); } catch { loadCurve('trefoil'); }
  for (const k of ['len','one','rad','patch','t']) if (k in s) S[k] = s[k]; if (pinned) S.pin = pinned; const c = curvy(); if (!c) build(false); mode(S.mode, true); if (d.view) Object.assign(view, d.view); else { if (!c) { const p = surf.pos(...S.pin); view.trot = facing(p)+.42; } view.rot = view.trot-(RM ? 0 : .9); view.ph = view.tph; }
  requestAnimationFrame(tickFrame);
}
window.cabinet = { S, hit, px, go, mode, view, D, draw, gl, scene, step:tickFrame, get surf() { return surf; } };
window.claude?.hot?.ready ? claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
document.fonts?.ready.then(() => { D.over = 1; });
}

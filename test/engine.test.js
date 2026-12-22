const E = require('../src/engine.js'), { SURFACES, CURVES } = require('../src/models.js'), { TAU } = E;
let bad = 0; const ok = (n, a, b, t) => { const p = Math.abs(a-b) <= t; if (!p) bad++; console.log((p ? 'ok   ' : 'FAIL ') + n.padEnd(52), a.toFixed(6), b.toFixed(6)); };
const mk = (k, P = {}) => { const d = SURFACES[k], s = new E.Surface(d), q = { a:0,b:0,c:0,d:0 }; for (const n in d.P) q[n] = d.P[n][0]; Object.assign(q, P); s.set(q); s.orient(); return s; };
// jets against finite differences
for (const k in SURFACES) { const s = mk(k), u = s.u0+.37*(s.u1-s.u0), v = s.v0+.61*(s.v1-s.v0), h = 1e-4, g = { ...s.geom(u, v) }; let w = 0;
  const c = s.pos(u,v), a = s.pos(u+h,v), b = s.pos(u-h,v); const R = s.run(u,v), o = s.T.out; const uu = o.map(i=>R[i+3]), us = o.map(i=>R[i+1]);
  for (let i=0;i<3;i++) w = Math.max(w, Math.abs((a[i]-b[i])/(2*h)-us[i])/(1+Math.abs(us[i])), Math.abs((a[i]+b[i]-2*c[i])/(h*h)-uu[i])/(1+Math.abs(uu[i]))*.1);
  ok(k+' jets vs differences', w, 0, 3e-5); }
// known curvatures
{ const s = mk('torus'); for (const v of [.4,2,3.1]) ok('torus K at v='+v, s.geom(1,v).K, Math.cos(v)/(.7*(1.6+.7*Math.cos(v))), 1e-10);
  ok('sphere R=2 K', mk('sphere',{a:2}).geom(1,1).K, .25, 1e-12); ok('sphere k1 positive', mk('sphere',{a:2}).geom(1,1).k1, .5, 1e-7);
  for (const a of [0,.7,1.57]) ok('bend K at a='+a, mk('bend',{a}).geom(.4,.8).K, -1/Math.cosh(.8)**4, 1e-10);
  for (const k of ['pseudosphere','kuen','breather']) { const s = mk(k); for (const f of [.31,.57]) ok(k+' K', s.geom(s.u0+f*(s.u1-s.u0), s.v0+(f+.07)*(s.v1-s.v0)).K, -1, 1e-6); }
  ok('dini K', mk('dini').geom(2,1).K, -1/1.04, 1e-9);
  { const s = mk('flamm'), r = .6+1.3**2/2.4; ok('flamm K', s.geom(1,1.3).K, -.6/(2*r**3), 1e-10); }
  ok('enneper K', mk('enneper').geom(.5,1).K, -4/16, 1e-10); ok('enneper H', mk('enneper').geom(.5,1).H, 0, 1e-10);
  const q = mk('quadric',{a:1.3,b:-.6}).geom(0,0); ok('quadric k1', q.k1, 1.3, 1e-10); ok('quadric k2', q.k2, -.6, 1e-10);
  ok('paper K', mk('paper').geom(1,.2).K, 0, 1e-12); }
// Gauss-Bonnet
for (const [k, c] of [['sphere',2],['ellipsoid',2],['torus',0],['klein',0],['boy',1]]) { const s = mk(k), r = SURFACES[k].res, m = s.mesh(r[0], r[1]); console.log('   ', k, 'closed', s.closed, 'one-sided', s.oneSided, 'per', s.perU.toFixed(2), s.perV.toFixed(2)); ok(k+' total K / 2pi', m.total/TAU, c, 2e-3); if (!s.closed) { bad++; console.log('FAIL not detected as closed'); } }
for (const k in SURFACES) { const s = mk(k); console.log('    topology', k.padEnd(13), 'U', s.perU ? 'joined' : 'edge', ' V', s.perV ? 'joined' : s.colV0 && s.colV1 ? 'two poles' : s.colV0 ? 'pole' : 'edge', s.oneSided ? 'one-sided' : ''); }
// geodesics
{ const s = mk('sphere'), F = s.fan({ u:.3, v:1.1, n:24, L:3.4, m:200, a0:.0137 }); let w = 0, wj = 0; const p0 = s.pos(.3,1.1);
  for (let i=0;i<24;i++) for (let j=0;j<=200;j+=10) { const c = i*F.w+j, r = j*F.h, q = [F.P[3*c],F.P[3*c+1],F.P[3*c+2]], d = q[0]*p0[0]+q[1]*p0[1]+q[2]*p0[2]; w = Math.max(w, Math.abs(d-Math.cos(r))); wj = Math.max(wj, Math.abs(F.J[c]-Math.sin(r))); }
  ok('sphere geodesics are great circles', w, 0, 2e-4); ok('sphere Jacobi field = sin r', wj, 0, 1e-6);
  const D = s.discs(F), j = 60, r = j*F.h; ok('sphere cap area', D.A[j], TAU*(1-Math.cos(r)), 1e-6); ok('sphere circle length', D.C[j], TAU*Math.sin(r), 1e-6); }
{ const s = mk('torus'), F = s.fan({ u:1, v:.8, n:1, L:80, m:4000, a0:1.1 }); const cl = j => { const v = F.UV[2*j+1], u0 = F.UV[2*(j-1)], u1 = F.UV[2*(j+1)], r = 1.6+.7*Math.cos(v); return r*r*(u1-u0)/(2*F.h); }; ok('torus Clairaut constant over length 80', cl(3990), cl(5), 2e-4); }
// holonomy = enclosed curvature, three ways
for (const [k, r, f] of [['sphere',.7227,[.3,.4]],['sphere',.9,[.3,.08]],['torus',.6,[.2,.05]],['torus',.5,[.2,.5]],['quadric',.7,[.5,.5]],['pseudosphere',.35,[.4,.35]],['klein',.5,[.02,.3]],['boy',.3,[.36,.3]],['bend',.6,[.5,.5]],['monkey',.5,[.3,.2]],['ellipsoid',.8,[.2,.06]],['ellipsoid',.5,[.21,.97]],['sphere',.5,[.1,.01]],['enneper',.6,[.1,.1]],['paper',.8,[.5,.5]]]) {
  const s = mk(k), u = s.u0+f[0]*(s.u1-s.u0), v = s.v0+f[1]*(s.v1-s.v0), F = s.fan({ u, v, n:240, L:r, m:50, a0:.0137 }), D = s.discs(F), L = s.ring(F, 50), w = s.close(L), T = s.transport(L, w, .5), q = D.Q[50], e = s.enclosed(L, w);
  const m = x => x-TAU*Math.round(x/TAU); ok(k+' transport angle vs enclosed K', T.angle, m(q), 1.5e-3); if (e !== null) ok(k+'   and by Green', m(e), m(q), 2.5e-3); else console.log('     (loop winds, no Green check)'); }
ok('sphere cap r=acos(3/4) turns a quarter', TAU*(1-.75), Math.PI/2, 1e-9);
// curves
{ const c = (k, P={}) => { const d = CURVES[k], q = {a:0,b:0,c:0,d:0}; for (const n in d.P) q[n]=d.P[n][0]; return new E.Curve(d).sample({...q,...P}); };
  const h = c('helix'); ok('helix kappa', h.k[500], 1/1.04, 1e-8); ok('helix tau', h.w[500], .2/1.04, 1e-6); ok('helix length', h.len, 6*Math.PI*Math.sqrt(1.04), 1e-8);
  const t = c('trefoil'); console.log('    trefoil total curvature / pi', (t.tk/Math.PI).toFixed(4), 'closed', t.closed); if (!(t.tk > 4*Math.PI && t.closed)) bad++;
  const e = c('eight'); console.log('    figure-eight total curvature / pi', (e.tk/Math.PI).toFixed(4), 'closed', e.closed);
  const v = c('viviani'); const rad = v.r.map(p => Math.hypot(p[0]+1, p[1], p[2])); ok('viviani on sphere of radius 2', Math.max(...rad)-Math.min(...rad), 0, 1e-9);
  const m = c('seam'); const rs = m.r.map(p => Math.hypot(...p)); ok('seam lies on a sphere', Math.max(...rs)-Math.min(...rs), 0, 1e-9);
  const intr = new E.Curve({ k:'1/1.04', w:'0.2/1.04', t0:'0', t1:'10' }).sample({}); const d = Math.hypot(...intr.r[1200]); const th = 10/Math.sqrt(1.04); ok('curve grown from k,w is the helix', d, Math.hypot(2*Math.sin(th/2), .2*th), 1e-8);
  for (const k in CURVES) { const s = c(k); console.log('    ', k.padEnd(10), 'len', s.len.toFixed(2), 'closed', s.closed, 'total k/pi', (s.tk/Math.PI).toFixed(3)); } }
// parser
const pv = (s, e) => E.ev(E.parse(s, ['u','v'], ['a']), e); ok('2u v^2', pv('2u v^2',{u:3,v:2}), 24, 0); ok('-u^2', pv('-u^2',{u:3}), -9, 0); ok('cos^2 u', pv('cos^2 u',{u:1}), Math.cos(1)**2, 1e-12); ok('uv + 3pi', pv('uv + 3pi',{u:2,v:5}), 10+3*Math.PI, 1e-12); ok('1/2u', pv('u/2v',{u:4,v:2}), 4, 0);
for (const s of ['cos(u','q+1','u*','']) try { pv(s,{u:1}); console.log('FAIL accepted', s); bad++; } catch (e) { console.log('     error text:', e.message); }
// random stress: wherever a geodesic disc fits, the transport angle must equal the curvature inside it
{ let n = 0, worst = 0, sd = 7; const rnd = () => (sd = (sd*16807)%2147483647)/2147483647;
  for (const k of ['sphere','ellipsoid','torus','klein','boy','enneper','monkey','eggbox','bend','flamm','mobius']) for (let t = 0; t < 40; t++) {
    const s = mk(k), r = s.size*(.1+.25*rnd()), F = s.circle({ u:s.u0+rnd()*(s.u1-s.u0), v:s.v0+rnd()*(s.v1-s.v0), n:240, L:r, m:50, a0:.0137 }); if (F.reach < r-1e-9) continue;
    const D = s.discs(F), L = s.ring(F, 50), T = s.transport(L, s.close(L), .5); let e = T.angle-D.Q[50]; e -= TAU*Math.round(e/TAU); n++; worst = Math.max(worst, Math.abs(e)); }
  ok(n+' random loops: worst angle error (rad)', worst, 0, .01); }
console.log(bad ? bad+' FAILED' : 'ALL PASS'); process.exitCode = bad ? 1 : 0;

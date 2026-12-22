/* Differential geometry engine.
   Formulas are parsed to a tree, compiled to a small tape, and run on 2-jets:
   every register holds f, f_u, f_v, f_uu, f_uv, f_vv, so all derivatives are exact.
   Sign convention: II = <r_i, N_j> (shape operator S = dN), so a sphere with its
   outward normal has positive principal curvatures. */
const Engine = (() => {
  const TAU = 2 * Math.PI;
  const FNS = ['sin','cos','tan','sinh','cosh','tanh','exp','ln','sqrt','abs','asin','acos','atan','sec','csc','cot','sech','csch','coth'];
  const ALIAS = { log:'ln', arcsin:'asin', arccos:'acos', arctan:'atan' };

  /* ---------- parser ---------- */
  function parse(src, vars, pars) {
    const s = String(src).replace(/[−–]/g,'-').replace(/[·×]/g,'*').replace(/π/g,' pi ').replace(/√/g,' sqrt ')
      .replace(/²/g,'^2').replace(/³/g,'^3').replace(/\*\*/g,'^');
    const toks = []; const re = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|([A-Za-z]+)|([-+*/^(),]))/gy;
    let i = 0;
    while (i < s.length) {
      if (/^\s*$/.test(s.slice(i))) break;
      re.lastIndex = i; const m = re.exec(s);
      if (!m) throw Error('“' + s.slice(i).trim()[0] + '” isn’t something I can read here');
      i = re.lastIndex;
      if (m[1]) toks.push({ k:'n', v:+m[1] });
      else if (m[2]) word(m[2]);
      else toks.push({ k:m[3] });
    }
    function word(w) {
      const l = ALIAS[w] || w;
      if (FNS.includes(l)) return toks.push({ k:'f', v:l });
      if (l === 'pi') return toks.push({ k:'n', v:Math.PI, pi:1 });
      if (vars.includes(l)) return toks.push({ k:'v', v:l });
      if (pars.includes(l)) return toks.push({ k:'p', v:l });
      if (l === 'e') return toks.push({ k:'n', v:Math.E, e:1 });
      if (l.length > 1) {
        for (let n = l.length - 1; n > 0; n--) {
          const h = ALIAS[l.slice(0, n)] || l.slice(0, n);
          if (FNS.includes(h) || h === 'pi' || vars.includes(h) || pars.includes(h)) { word(h); return word(l.slice(n)); }
        }
      }
      throw Error('“' + w + '” isn’t a known name. Use ' + vars.join(', ') + (pars.length ? ', ' + pars.join(', ') : '') + ' or pi');
    }
    let p = 0; const pk = () => toks[p] ? toks[p].k : '';
    const starts = k => k === 'n' || k === 'f' || k === 'v' || k === 'p' || k === '(';
    function expr() { let a = term(); while (pk() === '+' || pk() === '-') { const o = toks[p++].k; a = { t:o === '+' ? 'add' : 'sub', a, b:term() }; } return a; }
    function term() {
      let a = unary();
      for (;;) {
        if (pk() === '*') { p++; a = { t:'mul', a, b:unary() }; }
        else if (pk() === '/') { p++; a = { t:'div', a, b:unary() }; }
        else if (starts(pk())) a = { t:'mul', a, b:power() };
        else return a;
      }
    }
    function unary() { if (pk() === '-') { p++; return { t:'neg', a:unary() }; } if (pk() === '+') { p++; return unary(); } return power(); }
    function power() { const a = atom(); if (pk() === '^') { p++; return { t:'pow', a, b:unary() }; } return a; }
    function atom() {
      const t = toks[p++];
      if (!t) throw Error('The formula stops too early');
      if (t.k === 'n') return { t:'num', v:t.v, pi:t.pi, e:t.e };
      if (t.k === 'v') return { t:'var', n:t.v };
      if (t.k === 'p') return { t:'par', n:t.v };
      if (t.k === '(') { const a = expr(); if (pk() !== ')') throw Error('A closing bracket is missing'); p++; return a; }
      if (t.k === 'f') {
        let ex = null; if (pk() === '^') { p++; ex = atom(); }
        let a; if (pk() === '(') { p++; a = expr(); if (pk() !== ')') throw Error('A closing bracket is missing after ' + t.v); p++; } else a = power();
        const f = { t:'fn', n:t.v, a }; return ex ? { t:'pow', a:f, b:ex } : f;
      }
      throw Error('“' + t.k + '” is in an unexpected place');
    }
    if (!toks.length) throw Error('Type a formula');
    const r = expr(); if (p < toks.length) throw Error('“' + toks[p].k + '” is in an unexpected place');
    return r;
  }

  const M = Math;
  const VAL = { sin:M.sin, cos:M.cos, tan:M.tan, sinh:M.sinh, cosh:M.cosh, tanh:M.tanh, exp:M.exp, ln:M.log, sqrt:M.sqrt, abs:M.abs, asin:M.asin, acos:M.acos, atan:M.atan,
    sec:x=>1/M.cos(x), csc:x=>1/M.sin(x), cot:x=>1/M.tan(x), sech:x=>1/M.cosh(x), csch:x=>1/M.sinh(x), coth:x=>1/M.tanh(x) };
  function ev(n, e) {
    switch (n.t) {
      case 'num': return n.v; case 'var': case 'par': return e[n.n];
      case 'add': return ev(n.a,e) + ev(n.b,e); case 'sub': return ev(n.a,e) - ev(n.b,e);
      case 'mul': return ev(n.a,e) * ev(n.b,e); case 'div': return ev(n.a,e) / ev(n.b,e);
      case 'pow': return M.pow(ev(n.a,e), ev(n.b,e)); case 'neg': return -ev(n.a,e);
      default: return VAL[n.n](ev(n.a,e));
    }
  }
  function uses(n, set = new Set()) { if (!n || typeof n !== 'object') return set; if (n.t === 'par') set.add(n.n); uses(n.a, set); uses(n.b, set); return set; }

  /* ---------- TeX ---------- */
  function tex(n) {
    const P = { add:1, sub:1, neg:1.5, mul:2, div:4, pow:3, fn:2.5, num:5, var:5, par:5 };
    const w = (m, q) => P[m.t] < q ? '\\left(' + tex(m) + '\\right)' : tex(m);
    switch (n.t) {
      case 'num': return n.pi ? '\\pi' : n.e ? 'e' : String(+n.v.toFixed(4));
      case 'var': case 'par': return n.n;
      case 'add': return tex(n.a) + '+' + tex(n.b);
      case 'sub': return tex(n.a) + '-' + w(n.b, 1.9);
      case 'neg': return '-' + w(n.a, 1.9);
      case 'mul': { const r = w(n.b, 2), l = w(n.a, 1.5); return l + (/^[\d.]/.test(r) ? '\\cdot ' : n.a.t === 'fn' || n.b.t === 'fn' || (n.a.t === 'mul' && /\)$|[a-z]$/.test(l)) ? '\\,' : ' ') + r; }
      case 'div': return '\\frac{' + tex(n.a) + '}{' + tex(n.b) + '}';
      case 'pow': if (n.a.t === 'fn' && n.a.n !== 'sqrt' && n.a.n !== 'exp' && n.a.n !== 'abs') return fn(n.a.n) + '^{' + tex(n.b) + '}' + arg(n.a.a);
        return (P[n.a.t] < 5 ? '\\left(' + tex(n.a) + '\\right)' : tex(n.a)) + '^{' + tex(n.b) + '}';
      default:
        if (n.n === 'sqrt') return '\\sqrt{' + tex(n.a) + '}';
        if (n.n === 'exp') return 'e^{' + tex(n.a) + '}';
        if (n.n === 'abs') return '\\left|' + tex(n.a) + '\\right|';
        return fn(n.n) + arg(n.a);
    }
    function fn(f) { return ['sech','csch'].includes(f) ? '\\operatorname{' + f + '}' : f[0] === 'a' ? '\\arc' + f.slice(1) : '\\' + f; }
    function arg(a) { return a.t === 'var' || a.t === 'par' || a.t === 'num' ? ' ' + tex(a) : a.t === 'fn' && a.n !== 'sqrt' ? '\\!\\left(' + tex(a) + '\\right)' : '(' + tex(a) + ')'; }
  }

  /* ---------- compiler: tree -> tape on 2-jets ---------- */
  const OP = { add:1, sub:2, mul:3, neg:10, inv:11, powc:12, sin:13, cos:14, tan:15, sinh:16, cosh:17, tanh:18, exp:19, ln:20, sqrt:21, abs:22, asin:23, acos:24, atan:25 };
  function compile(trees, vars, pars) {
    const regs = [], memo = new Map(), pre = [], main = [], pr = {};
    const alloc = c => { regs.push(0); return { r:(regs.length - 1) * 6, c }; };
    const V = [alloc(false), alloc(false)];
    pars.forEach(n => pr[n] = alloc(true));
    const nums = [];
    const op = (code, a, b) => {
      const k = code + ':' + a.r + ':' + (b ? b.r : ''); if (memo.has(k)) return memo.get(k);
      const o = alloc(a.c && (!b || b.c)); (o.c ? pre : main).push([OP[code], a.r, b ? b.r : 0, o.r]); memo.set(k, o); return o;
    };
    const num = v => { const k = '#' + v; if (memo.has(k)) return memo.get(k); const o = alloc(true); nums.push([o.r, v]); memo.set(k, o); return o; };
    const R2 = { sec:'cos', csc:'sin', cot:'tan', sech:'cosh', csch:'sinh', coth:'tanh' };
    function em(n) {
      switch (n.t) {
        case 'num': return num(n.v);
        case 'var': return V[vars.indexOf(n.n)];
        case 'par': return pr[n.n];
        case 'add': case 'sub': case 'mul': return op(n.t, em(n.a), em(n.b));
        case 'div': return op('mul', em(n.a), op('inv', em(n.b)));
        case 'neg': return op('neg', em(n.a));
        case 'pow': { const b = em(n.b), a = em(n.a); return b.c ? op('powc', a, b) : op('exp', op('mul', b, op('ln', a))); }
        default: return R2[n.n] ? op('inv', op(R2[n.n], em(n.a))) : op(n.n, em(n.a));
      }
    }
    const out = trees.map(t => em(t).r);
    const R = new Float64Array(regs.length * 6);
    nums.forEach(([r, v]) => R[r] = v);
    const pack = l => Int32Array.from(l.flat());
    const T = { R, main:pack(main), pre:pack(pre), out, pr };
    T.set = e => { for (const n in pr) R[pr[n].r] = e[n] ?? 0; exec(R, T.pre); };
    return T;
  }
  function exec(R, C) {
    for (let i = 0; i < C.length; i += 4) {
      const c = C[i], a = C[i+1], b = C[i+2], o = C[i+3];
      if (c === 3) {
        const x = R[a], y = R[b], xu = R[a+1], xv = R[a+2], yu = R[b+1], yv = R[b+2];
        R[o] = x*y; R[o+1] = xu*y + x*yu; R[o+2] = xv*y + x*yv;
        R[o+3] = R[a+3]*y + 2*xu*yu + x*R[b+3]; R[o+4] = R[a+4]*y + xu*yv + xv*yu + x*R[b+4]; R[o+5] = R[a+5]*y + 2*xv*yv + x*R[b+5];
      } else if (c === 1) { for (let k = 0; k < 6; k++) R[o+k] = R[a+k] + R[b+k]; }
      else if (c === 2) { for (let k = 0; k < 6; k++) R[o+k] = R[a+k] - R[b+k]; }
      else if (c === 10) { for (let k = 0; k < 6; k++) R[o+k] = -R[a+k]; }
      else {
        const x = R[a]; let f, g, h;
        switch (c) {
          case 11: f = 1/x; g = -f*f; h = -2*g*f; break;
          case 12: { const p = R[b];
            if (p === 2) { f = x*x; g = 2*x; h = 2; }
            else if (p === 3) { f = x*x*x; g = 3*x*x; h = 6*x; }
            else { f = M.pow(x,p); g = p === 0 ? 0 : p*M.pow(x,p-1); h = p === 0 || p === 1 ? 0 : p*(p-1)*M.pow(x,p-2); } break; }
          case 13: f = M.sin(x); g = M.cos(x); h = -f; break;
          case 14: f = M.cos(x); g = -M.sin(x); h = -f; break;
          case 15: f = M.tan(x); g = 1 + f*f; h = 2*f*g; break;
          case 16: f = M.sinh(x); g = M.cosh(x); h = f; break;
          case 17: f = M.cosh(x); g = M.sinh(x); h = f; break;
          case 18: f = M.tanh(x); g = 1 - f*f; h = -2*f*g; break;
          case 19: f = g = h = M.exp(x); break;
          case 20: f = M.log(x); g = 1/x; h = -g*g; break;
          case 21: f = M.sqrt(x); g = .5/f; h = -.5*g/x; break;
          case 22: f = M.abs(x); g = x < 0 ? -1 : 1; h = 0; break;
          case 23: { const d = 1/(1-x*x); f = M.asin(x); g = M.sqrt(d); h = x*g*d; break; }
          case 24: { const d = 1/(1-x*x); f = M.acos(x); g = -M.sqrt(d); h = x*g*d; break; }
          default: f = M.atan(x); g = 1/(1+x*x); h = -2*x*g*g;
        }
        const p = R[a+1], q = R[a+2];
        R[o] = f; R[o+1] = g*p; R[o+2] = g*q; R[o+3] = h*p*p + g*R[a+3]; R[o+4] = h*p*q + g*R[a+4]; R[o+5] = h*q*q + g*R[a+5];
      }
    }
  }

  /* ---------- surfaces ---------- */
  const PARS = ['a','b','c','d'];
  class Surface {
    constructor(def) {
      this.def = def;
      this.trees = ['x','y','z'].map(k => { try { return parse(def[k], ['u','v'], PARS); } catch (e) { e.field = k; throw e; } });
      this.rng = ['u0','u1','v0','v1'].map(k => { try { return parse(def[k], [], PARS); } catch (e) { e.field = k; throw e; } });
      this.T = compile(this.trees, ['u','v'], PARS);
      this.used = [...new Set([...this.trees, ...this.rng].flatMap(t => [...uses(t)]))].sort();
      this.sgn = 1; this.g = {};
    }
    set(P) {
      this.P = P; this.T.set(P);
      [this.u0, this.u1, this.v0, this.v1] = this.rng.map(t => ev(t, P));
      if (!(this.u1 > this.u0)) throw Object.assign(Error('u must run from a smaller to a larger number'), { field:'u0' });
      if (!(this.v1 > this.v0)) throw Object.assign(Error('v must run from a smaller to a larger number'), { field:'v0' });
      this.um = (this.u0 + this.u1)/2; this.vm = (this.v0 + this.v1)/2;
      this.lu = (this.u1 - this.u0)/TAU; this.lv = (this.v1 - this.v0)/TAU;
      this.topology(); return this;
    }
    run(u, v) { const R = this.T.R; R[0] = u; R[1] = 1; R[6] = v; R[8] = 1; exec(R, this.T.main); return R; }
    pos(u, v) { const R = this.run(u, v), o = this.T.out; return [R[o[0]], R[o[1]], R[o[2]]]; }

    /* How the edges of the chart are glued: joined, joined with a flip, shrunk to a pole, or a real edge. */
    topology() {
      const { u0, u1, v0, v1 } = this, U = u1-u0, V = v1-v0, d = (a,b) => M.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
      let sz = 0; const c = this.pos(this.um, this.vm);
      for (const i of [.13,.37,.71,.93]) for (const j of [.11,.42,.68,.87]) { const q = d(this.pos(u0+U*i, v0+V*j), c); if (q > sz) sz = q; }
      this.size = sz || 1; const tol = 1e-5*this.size, S = [.09,.23,.41,.64,.88], all = f => S.every(f);
      const pu = all(s => d(this.pos(u1+.03*U, v0+V*s), this.pos(u0+.03*U, v0+V*s)) < tol);
      const fu = !pu && all(s => d(this.pos(u1+.03*U, v0+V*s), this.pos(u0+.03*U, v1-V*s)) < tol);
      const pv = all(s => d(this.pos(u0+U*s, v1+.03*V), this.pos(u0+U*s, v0+.03*V)) < tol);
      const fv = !pv && all(s => d(this.pos(u0+U*s, v1+.03*V), this.pos(u1-U*s, v0+.03*V)) < tol);
      const c0 = all(s => d(this.pos(u0+U*s, v0), this.pos(u0, v0)) < tol), c1 = all(s => d(this.pos(u0+U*s, v1), this.pos(u0, v1)) < tol);
      this.colV0 = c0; this.colV1 = c1;
      this.perU = pu ? U : fu ? 2*U : 0; this.perV = pv ? V : fv ? 2*V : 0;
      this.loU = this.perU ? -Infinity : u0; this.hiU = this.perU ? Infinity : u1;
      this.loV = this.perV || (c0 && c1) ? -Infinity : c0 ? v0 - V : v0; this.hiV = this.perV || (c0 && c1) ? Infinity : c1 ? v1 + V : v1;
      this.closed = !!this.perU && (!!this.perV || (c0 && c1)); this.oneSided = fu || fv;
    }
    inside(u, v) { return u >= this.loU && u <= this.hiU && v >= this.loV && v <= this.hiV; }

    /* Everything local at (u,v): forms, curvatures, Christoffel symbols. */
    geom(u, v, nudged) {
      const R = this.run(u, v), o = this.T.out, X = o[0], Y = o[1], Z = o[2], g = this.g, s = this.sgn;
      const xu = R[X+1], yu = R[Y+1], zu = R[Z+1], xv = R[X+2], yv = R[Y+2], zv = R[Z+2];
      const E = xu*xu+yu*yu+zu*zu, F = xu*xv+yu*yv+zu*zv, G = xv*xv+yv*yv+zv*zv, W = E*G-F*F;
      if (!nudged && !(W > 1e-13*(E+G)*(E+G))) { const x = R[X], y = R[Y], z = R[Z]; this.geom(u+(u < this.um ? 1 : -1)*2e-4*this.lu, v+(v < this.vm ? 1 : -1)*2e-4*this.lv, true); g.x = x; g.y = y; g.z = z; return g; }
      const sw = M.sqrt(W), nx = s*(yu*zv-zu*yv)/sw, ny = s*(zu*xv-xu*zv)/sw, nz = s*(xu*yv-yu*xv)/sw;
      const xx = R[X+3], xy = R[X+4], yy = R[X+5], Yx = R[Y+3], Yy = R[Y+4], YY = R[Y+5], Zx = R[Z+3], Zy = R[Z+4], ZZ = R[Z+5];
      const L = -(xx*nx+Yx*ny+Zx*nz), Q = -(xy*nx+Yy*ny+Zy*nz), N = -(yy*nx+YY*ny+ZZ*nz);
      const a1 = xx*xu+Yx*yu+Zx*zu, b1 = xx*xv+Yx*yv+Zx*zv, a2 = xy*xu+Yy*yu+Zy*zu, b2 = xy*xv+Yy*yv+Zy*zv, a3 = yy*xu+YY*yu+ZZ*zu, b3 = yy*xv+YY*yv+ZZ*zv;
      g.x = R[X]; g.y = R[Y]; g.z = R[Z]; g.xu = xu; g.yu = yu; g.zu = zu; g.xv = xv; g.yv = yv; g.zv = zv;
      g.E = E; g.F = F; g.G = G; g.W = W; g.sw = sw; g.nx = nx; g.ny = ny; g.nz = nz; g.L = L; g.M = Q; g.N = N;
      g.K = (L*N-Q*Q)/W; g.H = (E*N-2*F*Q+G*L)/(2*W);
      const D = M.sqrt(M.max(0, g.H*g.H-g.K)); g.D = D; g.k1 = g.H+D; g.k2 = g.H-D;
      g.uuu = (G*a1-F*b1)/W; g.vuu = (E*b1-F*a1)/W; g.uuv = (G*a2-F*b2)/W; g.vuv = (E*b2-F*a2)/W; g.uvv = (G*a3-F*b3)/W; g.vvv = (E*b3-F*a3)/W;
      return g;
    }
    /* Orthonormal frame e1 ~ r_u, e2 = N x e1, and the angle phi of the k1 direction in it. */
    frame(u, v) {
      const g = this.geom(u, v), q = M.sqrt(g.E), f = { p:[g.x,g.y,g.z], n:[g.nx,g.ny,g.nz], e1:[g.xu/q, g.yu/q, g.zu/q], K:g.K, H:g.H, k1:g.k1, k2:g.k2, D:g.D, E:g.E, F:g.F, G:g.G, L:g.L, M:g.M, N:g.N, sw:g.sw,
        Gam:[g.uuu,g.uuv,g.uvv,g.vuu,g.vuv,g.vvv] };
      f.e2 = [f.n[1]*f.e1[2]-f.n[2]*f.e1[1], f.n[2]*f.e1[0]-f.n[0]*f.e1[2], f.n[0]*f.e1[1]-f.n[1]*f.e1[0]];
      f.phi = this.phi(g); return f;
    }
    phi(g) { const { E, F, W, sw, L, N } = g, Q = g.M; return .5*M.atan2(2*this.sgn*(Q*E-L*F)/(E*sw), L/E-(L*F*F-2*Q*E*F+N*E*E)/(E*W)); }
    uvdir(g, th) { const q = M.sqrt(g.E), s = this.sgn*M.sin(th); return [M.cos(th)/q - s*g.F/(q*g.sw), s*q/g.sw]; }

    orient() {
      this.sgn = 1; const n = 26, m = 14; let a = 0, b = 0, c = [0,0,0], pts = [];
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const g = this.geom(this.u0+(i+.5)/n*(this.u1-this.u0), this.v0+(j+.5)/m*(this.v1-this.v0)); if (g.W > 0 && isFinite(g.nx)) { pts.push([g.x,g.y,g.z,g.nx,g.ny,g.nz,g.sw]); } }
      pts.forEach(p => { c[0] += p[0]/pts.length; c[1] += p[1]/pts.length; c[2] += p[2]/pts.length; });
      pts.forEach(p => { a += p[5]*p[6]; b += ((p[0]-c[0])*p[3]+(p[1]-c[1])*p[4]+(p[2]-c[2])*p[5])*p[6]/this.size; });
      this.sgn = (this.closed ? b : a + .3*b) < 0 ? -1 : 1; if (this.def.flip) this.sgn *= -1;
    }

    mesh(nu, nv) {
      const n = (nu+1)*(nv+1), P = new Float32Array(n*3), N = new Float32Array(n*3), C = new Float32Array(n*4), UV = new Float32Array(n*2), ST = new Float32Array(n*2), A = new Float32Array(n);
      const hu = (this.u1-this.u0)/nu, hv = (this.v1-this.v0)/nv; let k = 0, tot = 0, area = 0; const lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9];
      const fin = x => isFinite(x) ? x : 0;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
        const u = this.u0+i*hu, v = this.v0+j*hv, g = this.geom(u, v);
        P[3*k] = fin(g.x); P[3*k+1] = fin(g.y); P[3*k+2] = fin(g.z); N[3*k] = fin(g.nx); N[3*k+1] = fin(g.ny); N[3*k+2] = fin(g.nz);
        const H = this.oneSided ? M.abs(g.H) : g.H;
        C[4*k] = fin(g.K); C[4*k+1] = fin(H); C[4*k+2] = fin(g.k1); C[4*k+3] = fin(g.k2);
        UV[2*k] = u; UV[2*k+1] = v; ST[2*k] = i/nu; ST[2*k+1] = j/nv;
        const w = (i === 0 || i === nu ? .5 : 1)*hu*hv/3*(j === 0 || j === nv ? 1 : j & 1 ? 4 : 2), sw = fin(g.sw); A[k] = sw*w; area += sw*w; tot += fin(g.K)*sw*w;
        for (let q = 0; q < 3; q++) { const x = P[3*k+q]; if (x < lo[q]) lo[q] = x; if (x > hi[q]) hi[q] = x; }
      }
      const I = new Uint32Array(nu*nv*6); let q = 0;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j*(nu+1)+i, b = a+1, c = a+nu+1, d = c+1; if (this.sgn > 0) { I[q++]=a; I[q++]=b; I[q++]=d; I[q++]=a; I[q++]=d; I[q++]=c; } else { I[q++]=a; I[q++]=d; I[q++]=b; I[q++]=a; I[q++]=c; I[q++]=d; } }
      return { P, N, C, UV, ST, A, I, n, lo, hi, total:tot, area };
    }

    /* n geodesics from (u,v), unit speed, each carrying a Jacobi field J'' = -K J. */
    fan({ u, v, n, L, m, a0 = 0, spread = TAU }) {
      const w = m+1, P = new Float32Array(n*w*3), Nn = new Float32Array(n*w*3), UV = new Float64Array(n*w*2), J = new Float64Array(n*w), Jp = new Float64Array(n*w), Kk = new Float32Array(n*w), len = new Int32Array(n), end = new Float64Array(n);
      const full = spread > TAU-1e-6, h0 = L/m, g0 = { ...this.geom(u, v) }, y = new Float64Array(6), k = [0,1,2,3].map(() => new Float64Array(6)), t = new Float64Array(6);
      const f = (y, o) => { const g = this.geom(y[0], y[1]), p = y[2], q = y[3]; o[0] = p; o[1] = q; o[2] = -(g.uuu*p*p+2*g.uuv*p*q+g.uvv*q*q); o[3] = -(g.vuu*p*p+2*g.vuv*p*q+g.vvv*q*q); o[4] = y[5]; o[5] = -g.K*y[4]; return g; };
      const put = (i, j) => { const g = this.geom(y[0], y[1]), c = i*w+j; if (!isFinite(g.x+g.nx+y[4])) return false; P[3*c]=g.x; P[3*c+1]=g.y; P[3*c+2]=g.z; Nn[3*c]=g.nx; Nn[3*c+1]=g.ny; Nn[3*c+2]=g.nz; UV[2*c]=y[0]; UV[2*c+1]=y[1]; J[c]=y[4]; Jp[c]=y[5]; Kk[c]=g.K; return true; };
      for (let i = 0, tries = 0; i < n; i++) {
        const th = a0 + (n === 1 ? 0 : full ? i/n*spread : (i/(n-1)-.5)*spread) + tries*1.7e-3, d = this.uvdir(g0, th); let lost = false; // a ray that runs into a chart pole is re-aimed by a hair
        y[0] = u; y[1] = v; y[2] = d[0]; y[3] = d[1]; y[4] = 0; y[5] = 1; put(i, 0); len[i] = m; end[i] = L;
        step: for (let j = 1; j <= m; j++) {
          let left = h0;
          while (left > 1e-12) {
            const r = M.max(M.abs(y[2])/this.lu, M.abs(y[3])/this.lv), h = M.min(left, M.max(.045/r, h0/80)), pu = y[0], pv = y[1];
            f(y, k[0]); for (let q = 0; q < 6; q++) t[q] = y[q]+.5*h*k[0][q]; f(t, k[1]);
            for (let q = 0; q < 6; q++) t[q] = y[q]+.5*h*k[1][q]; f(t, k[2]); for (let q = 0; q < 6; q++) t[q] = y[q]+h*k[2][q]; f(t, k[3]);
            for (let q = 0; q < 6; q++) y[q] += h/6*(k[0][q]+2*k[1][q]+2*k[2][q]+k[3][q]);
            if (!isFinite(y[0]+y[1]+y[2]+y[3])) { len[i] = j-1; end[i] = (j-1)*h0; lost = true; break step; }
            if (!this.inside(y[0], y[1])) {
              let s = 1; if (y[0] > this.hiU) s = M.min(s, (this.hiU-pu)/(y[0]-pu)); if (y[0] < this.loU) s = M.min(s, (this.loU-pu)/(y[0]-pu));
              if (y[1] > this.hiV) s = M.min(s, (this.hiV-pv)/(y[1]-pv)); if (y[1] < this.loV) s = M.min(s, (this.loV-pv)/(y[1]-pv));
              y[0] = pu+(y[0]-pu)*s; y[1] = pv+(y[1]-pv)*s; end[i] = (j-1)*h0 + (h0-left) + s*h; len[i] = put(i, j) ? j : j-1; break step;
            }
            left -= h;
          }
          const g = this.geom(y[0], y[1]), sp = M.sqrt(g.E*y[2]*y[2]+2*g.F*y[2]*y[3]+g.G*y[3]*y[3]); y[2] /= sp; y[3] /= sp;
          if (!(M.abs(sp-1) < .01) || !put(i, j)) { len[i] = j-1; end[i] = (j-1)*h0; lost = true; break; }
        }
        if (lost && tries < 4) { tries++; i--; } else tries = 0;
      }
      return { n, m, w, L, h:h0, P, N:Nn, UV, J, Jp, K:Kk, len, end, full, reach:M.min(...end) };
    }
    /* A full fan whose outer circle is sampled finely enough: more rays where neighbours have spread apart. */
    circle(o, tol = .012*this.size, most = 1400) {
      const F = this.fan(o); let g = 0; for (let i = 0; i < F.n; i++) g = M.max(g, M.abs(F.J[i*F.w+F.len[i]]));
      const n = M.min(most, M.ceil(g*TAU/tol)); return n > F.n*1.15 ? this.fan({ ...o, n }) : F;
    }
    /* Area, enclosed curvature and circumference of the geodesic disc at every radius of a full fan. */
    discs(F) {
      const { n, m, w, h, J, Jp } = F, dt = TAU/n, A = new Float64Array(w), C = new Float64Array(w), Q = new Float64Array(w); A[0] = C[0] = Q[0] = 0;
      for (let i = 0; i < n; i++) { let s = 0; for (let j = 1; j <= m; j++) { const c = i*w+j; s += .5*h*(J[c-1]+J[c]) - h*h/12*(Jp[c]-Jp[c-1]); A[j] += s*dt; C[j] += M.abs(J[c])*dt; Q[j] += (1-Jp[c])*dt; } }
      return { A, C, Q };
    }
    ring(F, j) { const o = []; for (let i = 0; i < F.n; i++) o.push([F.UV[2*(i*F.w+j)], F.UV[2*(i*F.w+j)+1]]); return o; }

    /* Close a loop of chart points, unwrapping across seams. Returns the winding shift. */
    close(L) {
      if (this.perU && (this.colV0 || this.colV1)) for (const p of L) for (let k = 0; k < 4 && (p[1] < this.v0 || p[1] > this.v1); k++) { p[1] = 2*(p[1] < this.v0 ? this.v0 : this.v1) - p[1]; p[0] += this.perU/2; } // step back over a pole
      const wr = (d, p) => p ? d - p*M.round(d/p) : d;
      for (let i = 1; i < L.length; i++) L[i] = [L[i-1][0]+wr(L[i][0]-L[i-1][0], this.perU), L[i-1][1]+wr(L[i][1]-L[i-1][1], this.perV)];
      const a = L[0], z = L[L.length-1], e = [z[0]+wr(a[0]-z[0], this.perU), z[1]+wr(a[1]-z[1], this.perV)];
      return [e[0]-a[0], e[1]-a[1]].map((x, i) => M.abs(x) < 1e-9 ? 0 : x);
    }
    /* Parallel transport of the unit vector at angle a0 round the closed loop L with shift w. */
    transport(L, w, a0) {
      const n = L.length, f0 = this.frame(L[0][0], L[0][1]); let g = this.geom(L[0][0], L[0][1]); let [a, b] = this.uvdir(g, a0);
      const P = [], V = [], N = []; const rec = g => { P.push([g.x,g.y,g.z]); V.push([a*g.xu+b*g.xv, a*g.yu+b*g.yv, a*g.zu+b*g.zv]); N.push([g.nx,g.ny,g.nz]); };
      rec(g); let ga = { ...g };
      const D = (g, p, q, a, b) => [-(g.uuu*p*a+g.uuv*(p*b+q*a)+g.uvv*q*b), -(g.vuu*p*a+g.vuv*(p*b+q*a)+g.vvv*q*b)];
      for (let i = 0; i < n; i++) {
        const s = L[i], e = i < n-1 ? L[i+1] : [L[0][0]+w[0], L[0][1]+w[1]], P1 = e[0]-s[0], Q1 = e[1]-s[1];
        const m = M.min(80, M.ceil(M.max(M.abs(P1)/this.lu, M.abs(Q1)/this.lv)/.06)) || 1, p = P1/m, q = Q1/m; // short steps where the loop skims a chart pole
        for (let j = 0; j < m; j++) {
          const u = s[0]+j*p, v = s[1]+j*q, gm = { ...this.geom(u+p/2, v+q/2) }, ge = { ...this.geom(u+p, v+q) };
          const k1 = D(ga,p,q,a,b), k2 = D(gm,p,q,a+k1[0]/2,b+k1[1]/2), k3 = D(gm,p,q,a+k2[0]/2,b+k2[1]/2), k4 = D(ge,p,q,a+k3[0],b+k3[1]);
          a += (k1[0]+2*k2[0]+2*k3[0]+k4[0])/6; b += (k1[1]+2*k2[1]+2*k3[1]+k4[1])/6;
          const l = M.sqrt(ge.E*a*a+2*ge.F*a*b+ge.G*b*b); a /= l; b /= l; ga = ge;
        }
        rec(ga);
      }
      const z = V[n], dt = (x, y) => x[0]*y[0]+x[1]*y[1]+x[2]*y[2]; let an = M.atan2(dt(z, f0.e2), dt(z, f0.e1)) - a0; an -= TAU*M.round(an/TAU);
      return { P, V, N, angle:an, f0 };
    }
    /* Integral of K dA inside a loop, by Green's theorem in the chart. null when the loop bounds no disc there. */
    enclosed(L, w) {
      let vr; const n = L.length, mv = L.reduce((s, p) => s+p[1], 0)/n;
      if (!w[0] && !w[1]) vr = mv; else if (!w[1] && M.abs(M.abs(w[0])-this.perU) < 1e-6 && (this.colV0 || this.colV1)) vr = this.colV0 && (!this.colV1 || mv < this.vm) ? this.v0 : this.v1; else return null;
      let t = 0; const X = [-.9602898565,-.7966664774,-.5255324099,-.1834346425,.1834346425,.5255324099,.7966664774,.9602898565], Wt = [.1012285363,.2223810345,.3137066459,.3626837834,.3626837834,.3137066459,.2223810345,.1012285363];
      for (let i = 0; i < n; i++) { const s = L[i], e = i < n-1 ? L[i+1] : [L[0][0]+w[0], L[0][1]+w[1]], du = e[0]-s[0], u = (s[0]+e[0])/2, v = (s[1]+e[1])/2, r = (v-vr)/2; let q = 0; for (let k = 0; k < 8; k++) { const g = this.geom(u, vr+r*(1+X[k])); q += Wt[k]*g.K*g.sw; } t += q*r*du; }
      return -this.sgn*t;
    }

    /* Evenly spaced lines of curvature or asymptotic lines, traced on the surface. */
    lines(kind, sep, cap = 26000) {
      const R = this.size, st = M.min(sep*.22, R*.02), cell = sep, out = [[], []]; let hs = 0, hc = 0;
      for (let i = 0; i < 60; i++) { const g = this.geom(this.u0+((i*.618)%1)*(this.u1-this.u0), this.v0+((i+.5)/60)*(this.v1-this.v0)); if (isFinite(g.D)) { hs += M.min(g.D, 50); hc++; } }
      const flat = 1e-3*hs/(hc||1) + 1e-9;
      const dir = (u, v, fam) => { const g = this.geom(u, v); if (!isFinite(g.K) || g.D < flat) return null; let a = this.phi(g); if (kind === 'asymptotic') { if (g.K > -1e-6/(R*R)) return null; a += (fam ? -1 : 1)*M.atan(M.sqrt(-g.k1/g.k2)); } else if (fam) a += M.PI/2; const d = this.uvdir(g, a); return [d[0], d[1], d[0]*g.xu+d[1]*g.xv, d[0]*g.yu+d[1]*g.yv, d[0]*g.zu+d[1]*g.zv, g.x, g.y, g.z, g.nx, g.ny, g.nz]; };
      for (let fam = 0; fam < 2; fam++) {
        const H = new Map(), key = (x,y,z) => M.floor(x/cell)*73856093 ^ M.floor(y/cell)*19349663 ^ M.floor(z/cell)*83492791; let count = 0;
        const near = (q, r, own) => { const r2 = r*r; for (let i=-1;i<2;i++) for (let j=-1;j<2;j++) for (let k=-1;k<2;k++) { const l = H.get(key(q[5]+i*cell, q[6]+j*cell, q[7]+k*cell)); if (l) for (const p of l) if (p !== own && (p[5]-q[5])**2+(p[6]-q[6])**2+(p[7]-q[7])**2 < r2 && M.abs(p[8]*q[8]+p[9]*q[9]+p[10]*q[10]) > .6) return true; } return false; };
        const walk = (u, v, sg, first) => { const pts = []; let d = dir(u, v, fam); if (!d) return pts; let s = sg, h = [d[2]*s,d[3]*s,d[4]*s];
          for (let i = 0; i < 900; i++) {
            const m = dir(u+.5*st*s*d[0], v+.5*st*s*d[1], fam); if (!m) break; const c1 = m[2]*h[0]+m[3]*h[1]+m[4]*h[2]; if (M.abs(c1) < .7) break; const s2 = c1 < 0 ? -1 : 1;
            u += st*s2*m[0]; v += st*s2*m[1]; if (!this.inside(u, v)) break;
            d = dir(u, v, fam); if (!d) break; const c = d[2]*h[0]+d[3]*h[1]+d[4]*h[2]; if (M.abs(c) < .7) break; s = c < 0 ? -1 : 1; h = [d[2]*s,d[3]*s,d[4]*s];
            if (near(d, sep*.5)) break; d.u = u; d.v = v; pts.push(d);
            if (i > 12 && M.hypot(d[5]-first[5], d[6]-first[6], d[7]-first[7]) < st*1.1) { pts.push(first); pts.loop = 1; break; }
          } return pts; };
        const queue = [], seed = (u, v) => { if (count > cap || !this.inside(u, v)) return; const f = dir(u, v, fam); if (!f || near(f, sep*.92)) return; f.u = u; f.v = v; const a = walk(u, v, 1, f), b = a.loop ? [] : walk(u, v, -1, f), l = [...b.reverse(), f, ...a]; if (l.length*st < sep*1.6) return;
          for (const p of l) { const k = key(p[5],p[6],p[7]); let c = H.get(k); if (!c) H.set(k, c = []); c.push(p); } count += l.length;
          const A = new Float32Array(l.length*3); l.forEach((p, i) => { A[3*i] = p[5]; A[3*i+1] = p[6]; A[3*i+2] = p[7]; }); out[fam].push(A);
          for (let i = 2; i < l.length; i += 5) { const p = l[i], g = this.geom(p.u, p.v); let an = this.phi(g) + (kind === 'asymptotic' ? (fam ? -1 : 1)*M.atan(M.sqrt(M.max(0,-g.k1/g.k2))) : fam ? M.PI/2 : 0) + M.PI/2; const q = this.uvdir(g, an); queue.push([p.u+q[0]*sep, p.v+q[1]*sep], [p.u-q[0]*sep, p.v-q[1]*sep]); } };
        const drain = () => { while (queue.length && count < cap) { const q = queue.shift(); seed(q[0], q[1]); } };
        for (let i = 0; i < 90; i++) { seed(this.u0+((.5+i*.7548776662)%1)*(this.u1-this.u0), this.v0+((.5+i*.5698402910)%1)*(this.v1-this.v0)); drain(); }
      }
      return out;
    }
  }

  /* ---------- space curves ---------- */
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], nrm = a => { const l = M.hypot(...a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
  class Curve {
    constructor(def) {
      this.def = def; this.intr = 'k' in def; const v = this.intr ? 's' : 't', ks = this.intr ? ['k','w'] : ['x','y','z'];
      this.trees = ks.map(k => { try { return parse(def[k], [v], PARS); } catch (e) { e.field = k; throw e; } });
      this.rng = ['t0','t1'].map(k => { try { return parse(def[k], [], PARS); } catch (e) { e.field = k; throw e; } });
      this.T = compile(this.trees, [v], PARS); this.used = [...new Set([...this.trees, ...this.rng].flatMap(t => [...uses(t)]))].sort();
    }
    at(t) { const R = this.T.R; R[0] = t; R[1] = 1; exec(R, this.T.main); return this.T.out; }
    sample(P, n = 1200) {
      this.T.set(P); const [t0, t1] = this.rng.map(t => ev(t, P)), R = this.T.R; if (!(t1 > t0)) throw Object.assign(Error('The range must run from a smaller to a larger number'), { field:'t0' });
      const o = { r:[], T:[], N:[], B:[], k:[], w:[], s:[], n }, h = (t1-t0)/n;
      if (this.intr) {
        let y = [0,0,0, 1,0,0, 0,1,0, 0,0,1]; const kw = s => { const q = this.at(s); return [R[q[0]], R[q[1]]]; };
        const f = (y, [k, w]) => [y[3],y[4],y[5], k*y[6],k*y[7],k*y[8], -k*y[3]+w*y[9],-k*y[4]+w*y[10],-k*y[5]+w*y[11], -w*y[6],-w*y[7],-w*y[8]];
        const ad = (a, b, c) => a.map((x, i) => x+c*b[i]);
        for (let i = 0; i <= n; i++) {
          const s = t0+i*h, a = kw(s); o.r.push(y.slice(0,3)); o.T.push(y.slice(3,6)); o.N.push(y.slice(6,9)); o.B.push(y.slice(9)); o.k.push(a[0]); o.w.push(a[1]); o.s.push(i*h);
          const b = kw(s+h/2), c = kw(s+h), k1 = f(y,a), k2 = f(ad(y,k1,h/2),b), k3 = f(ad(y,k2,h/2),b), k4 = f(ad(y,k3,h),c); y = y.map((x, j) => x+h/6*(k1[j]+2*k2[j]+2*k3[j]+k4[j]));
          const T = nrm(y.slice(3,6)), B = nrm(cross(T, y.slice(6,9))), N = cross(B, T); y = [...y.slice(0,3), ...T, ...N, ...B];
        }
      } else {
        const get = t => { const q = this.at(t); return [0,1,3].map(l => q.map(r => R[r+l])); }, e = 1e-4*(t1-t0); let len = 0, last = null, pn = null, ps = 0;
        for (let i = 0; i <= n; i++) {
          const t = t0+i*h, [r, d, dd] = get(t), p = get(t+e)[2], q = get(t-e)[2], d3 = p.map((x, j) => (x-q[j])/(2*e)), c = cross(d, dd), sp = M.hypot(...d), cl = M.hypot(...c), T = nrm(d);
          if (last) { const md = get(t-h/2)[1]; len += h/6*(ps+4*M.hypot(...md)+sp); } last = r; ps = sp;
          let N; if (cl > 1e-7*sp**3) N = nrm(cross(c, d)); else { const g = pn || (M.abs(T[2]) < .9 ? [0,0,1] : [1,0,0]); N = nrm(g.map((x, j) => x-dot(g,T)*T[j])); } pn = N;
          o.r.push(r); o.T.push(T); o.N.push(N); o.B.push(cross(T, N)); o.k.push(cl/sp**3); o.w.push(cl > 1e-7*sp**3 ? dot(c, d3)/(cl*cl) : 0); o.s.push(len);
        }
      }
      o.len = o.s[n]; const a = o.r[0], z = o.r[n]; o.closed = M.hypot(a[0]-z[0], a[1]-z[1], a[2]-z[2]) < 1e-4*o.len && dot(o.T[0], o.T[n]) > .999;
      o.tk = o.tw = 0; for (let i = 0; i < n; i++) { const ds = o.s[i+1]-o.s[i]; o.tk += .5*ds*(M.abs(o.k[i])+M.abs(o.k[i+1])); o.tw += .5*ds*(o.w[i]+o.w[i+1]); }
      if (!isFinite(o.len+o.tk)) throw Error('This curve is undefined somewhere in its range');
      return o;
    }
  }
  return { parse, tex, ev, Surface, Curve, TAU };
})();
if (typeof module !== 'undefined') module.exports = Engine;

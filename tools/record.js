// Films the real app: stops its draw loop, steps its clock by a fixed amount and saves one JPEG per frame.
// Needs ffmpeg and Chrome. Usage: node tools/record.js [clip ...]
const { chromium } = require('playwright-core'), { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'media'), MOD = path.join(ROOT, 'node_modules'), FPS = 24, W = 1280, H = 800;
const click = s => `document.querySelector('${s}').click()`;

// Each clip is a list of [seconds, what to do at its start, what to do on every frame (t runs 0..1)].
const CLIPS = {
  curvature: [
    [5.5, `cabinet.go({surf:'torus'})`, `{const e=t*t*(3-2*t);cabinet.S.pin=[5.215+.5*Math.sin(e*3.1),.82+e*2.1];cabinet.S.dir=.5+e*2;cabinet.view.trot-=.0035;cabinet.D.over=1}`],
    [6.5, `SURFACES.bend.draft=SURFACES.bend.res;${click('#try-0')}`, `cabinet.view.trot+=.004`]],
  geodesics: [
    [6, `cabinet.mode('geodesics',true);${click('#try-0')};cabinet.view.trot-=.22`, `cabinet.view.trot+=.003`],
    [6, click('#try-1'), `cabinet.view.trot-=.003`]],
  transport: [
    [6.2, `cabinet.mode('transport',true);${click('#try-0')}`, ``],
    [6, click('#try-1'), `cabinet.view.trot+=.002`]],
  gauss: [
    [5.6, `cabinet.mode('gauss',true);${click('#try-0')}`, `cabinet.view.trot+=.004`],
    [5.5, click('#try-2'), ``]],
  curves: [
    [5.5, `cabinet.mode('curves',true);${click('#try-0')}`, `cabinet.view.trot+=.005`],
    [5.5, click('#try-1'), `cabinet.view.trot+=.006`]],
  models: ['klein', 'breather', 'boy', 'kuen', 'eggbox', 'shell'].map((k, i) => [2.4, (i ? '' : `cabinet.mode('curvature',true);cabinet.S.aids=false;`) + `cabinet.go({surf:'${k}'})`, `cabinet.view.trot+=.012`])
};

(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CLIPS);
  const fonts = [['old-standard-tt', 'Old Standard TT', 400, 'normal'], ['old-standard-tt', 'Old Standard TT', 400, 'italic'], ['alegreya-sans', 'Alegreya Sans', 400, 'normal'], ['alegreya-sans', 'Alegreya Sans', 500, 'normal'], ['alegreya-sans', 'Alegreya Sans', 700, 'normal']];
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const name of names) {
    const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', e => { console.error(name, e.message); process.exitCode = 1; });
    // Serve the page and its libraries from disk, so a recording never depends on the network.
    await p.route('**/*', r => { const u = r.request().url(), f = (file, contentType) => r.fulfill({ path: file, contentType });
      if (u.startsWith('http://local/')) return f(path.join(ROOT, 'index.html'), 'text/html');
      if (/three\.min\.js/.test(u)) return f(MOD + '/three/build/three.min.js', 'text/javascript');
      if (/katex\.min\.(js|css)/.test(u)) return f(MOD + '/katex/dist/katex.min.' + (u.endsWith('css') ? 'css' : 'js'), u.endsWith('css') ? 'text/css' : 'text/javascript');
      if (/KaTeX.*\/fonts\//.test(u)) return f(MOD + '/katex/dist/fonts/' + u.match(/fonts\/([^?]*)/)[1], 'font/woff2');
      if (/fonts\.googleapis/.test(u) && fs.existsSync(MOD + '/@fontsource')) return r.fulfill({ contentType: 'text/css', body: fonts.map(([d, n, w, s]) => `@font-face{font-family:'${n}';font-weight:${w};font-style:${s};src:url(data:font/woff2;base64,${fs.readFileSync(`${MOD}/@fontsource/${d}/files/${d}-latin-${w}-${s}.woff2`).toString('base64')})}`).join('') });
      return r.continue(); });
    await p.goto('http://local/', { waitUntil: 'load' });
    await p.evaluate(() => { window.__hold = 1; window.clock = performance.now() + 1e7; document.getElementById('hint').style.display = 'none'; }); await p.waitForTimeout(500);
    // Let the shelf thumbnails draw before filming.
    await p.evaluate(m => { cabinet.mode(m, true); for (let i = 0; i < 26; i++) cabinet.step(clock += 40); }, CLIPS[name][0][1].match(/mode\('(\w+)'/)?.[1] || 'curvature');
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', FPS, '-i', '-', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, name + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now(); let n = 0; const limit = +process.env.LIMIT || 1e9;
    for (const [sec, init, each] of CLIPS[name]) { await p.evaluate(init); const N = Math.round(sec * FPS);
      for (let i = 0; i < N && n < limit; i++, n++) { await p.evaluate(({ each, t, dt }) => { (0, eval)(`(t=>{${each}})(${t})`); cabinet.D.draw = 1; cabinet.step(clock += dt); }, { each, t: i / (N - 1), dt: 1000 / FPS }); const img = await p.screenshot({ type: 'jpeg', quality: 93 }); if (!ff.stdin.write(img)) await new Promise(r => ff.stdin.once('drain', r)); } }
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log(name, n, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + 's', (fs.statSync(path.join(OUT, name + '.mp4')).size / 1e6).toFixed(1) + ' MB'); await p.close();
  }
  await b.close();
})();

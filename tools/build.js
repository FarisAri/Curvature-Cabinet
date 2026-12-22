// Joins the files in src/ into one self-contained index.html.
const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const strip = s => s.replace(/\nif \(typeof module[^\n]*\n/, '\n'); // the CommonJS export is only for the tests
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs';
const libs = `<script src="${CDN}/KaTeX/0.16.9/katex.min.js"></script>\n<script src="${CDN}/three.js/r128/three.min.js"></script>`;
const page = src('page.html')
  .replace('<!--LIBS-->', () => libs)
  .replace('/*ENGINE*/', () => strip(src('engine.js')))
  .replace('/*MODELS*/', () => strip(src('models.js')))
  .replace('/*APP*/', () => src('app.js'));
fs.writeFileSync(path.join(__dirname, '..', 'index.html'), page);
console.log('index.html', (page.length / 1024).toFixed(0) + ' KB');

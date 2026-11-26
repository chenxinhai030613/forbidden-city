// build.mjs — 把 three.js 与全部模块内联为单个自包含 HTML
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const OUT = path.join(ROOT, 'forbidden-city.html');

const MODULES = [
  'src/core.js',
  'src/arch.js',
  'src/env.js',
  'src/outercourt.js',
  'src/innercourt.js',
  'src/citadel.js',
  'src/props.js',
  'src/ui.js',
  'src/main.js',
];

const three = fs.readFileSync(path.join(ROOT, 'vendor/three.min.js'), 'utf8');
const mods = MODULES.map((m) => {
  if (!fs.existsSync(path.join(ROOT, m))) throw new Error('missing module: ' + m);
  const code = fs.readFileSync(path.join(ROOT, m), 'utf8');
  return `\n/* ================= ${m} ================= */\n${code}`;
}).join('\n');

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
if (!html.includes('紫禁城')) throw new Error('shell template broken');
// 去掉开发期 script 标签
html = html.replace(/<script src="[^"]*"><\/script>\s*/g, '');
const bootScript = `<script>\n${three}\n${mods}\n</script>`;
html = html.replace('</body>', () => `${bootScript}\n</body>`);
fs.writeFileSync(OUT, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(0);
console.log(`built ${OUT} (${kb} KB)`);

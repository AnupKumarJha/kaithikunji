// Renders public/preview.png (1200 x 630) in the exact Bahi look using Chromium + our self-hosted fonts & Plate XIII ink.
// Usage: heavy node scripts/make-preview.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const repo = resolve(import.meta.dirname, '..');
// Reuse playwright-core from the system tools or local node_modules if present
const req = createRequire(import.meta.url);
let playwright;
try {
  playwright = req('playwright-core');
} catch {
  // Fallback: locate playwright-core via NODE_PATH or global env
  const alt = process.env.PLAYWRIGHT_CORE_PATH;
  if (!alt) throw new Error('Set PLAYWRIGHT_CORE_PATH to playwright-core/index.js');
  playwright = req(alt);
}

const b64 = (p, mime) => `data:${mime};base64,${readFileSync(p).toString('base64')}`;
const inkUri = b64(resolve(repo, 'public/media/ink/XIII-2336.webp'), 'image/webp');
const tiroDev = b64(
  resolve(
    repo,
    'node_modules/@fontsource/tiro-devanagari-hindi/files/tiro-devanagari-hindi-devanagari-400-normal.woff2',
  ),
  'font/woff2',
);
const tiroLat = b64(
  resolve(
    repo,
    'node_modules/@fontsource/tiro-devanagari-hindi/files/tiro-devanagari-hindi-latin-400-normal.woff2',
  ),
  'font/woff2',
);
const muktaLat = b64(
  resolve(repo, 'node_modules/@fontsource/mukta/files/mukta-latin-600-normal.woff2'),
  'font/woff2',
);

const html = `<!doctype html><html lang="hi"><meta charset="utf-8"><style>
@font-face{font-family:'Tiro';src:url('${tiroDev}') format('woff2');unicode-range:U+0900-097F}
@font-face{font-family:'Tiro';src:url('${tiroLat}') format('woff2');unicode-range:U+0000-00FF}
@font-face{font-family:'Mukta';font-weight:600;src:url('${muktaLat}') format('woff2')}
*{box-sizing:border-box}
body{margin:0;width:1200px;height:630px;overflow:hidden;background:#FFFFFF;color:#15110F;font-family:'Mukta',sans-serif}
header{background:#A4161F;color:#F7EFE3;height:132px;padding:18px 48px 0;position:relative;display:flex;align-items:baseline;gap:28px}
header::after{content:'';position:absolute;left:0;right:0;bottom:10px;height:3px;background:repeating-linear-gradient(90deg,#F7EFE3 0 12px,transparent 12px 21px);opacity:.85}
h1{font:400 66px/1.05 'Tiro',serif;margin:0}
.en-title{font:400 44px/1.1 'Tiro',serif;opacity:.92}
.stage{position:relative;width:1200px;height:418px;overflow:hidden;background:#FFFFFF}
.ink-bg{position:absolute;left:-14px;top:-225px;width:1230px;height:897px;background:#15110F;-webkit-mask:url('${inkUri}') 0 0/100% 100% no-repeat;mask:url('${inkUri}') 0 0/100% 100% no-repeat}
.lens{position:absolute;left:700px;top:40px;width:304px;height:304px;border-radius:50%;overflow:hidden;background:#FFFFFF;box-shadow:0 0 0 8px #4A3512,0 0 0 10px #271B09,0 14px 30px rgba(0,0,0,.30)}
.lens-ink{position:absolute;left:-520px;top:-304px;width:1550px;height:1130px;background:linear-gradient(#15110F 33%,#DEDBD8 33%,#DEDBD8 45%,#15110F 45%);-webkit-mask:url('${inkUri}') 0 0/100% 100% no-repeat;mask:url('${inkUri}') 0 0/100% 100% no-repeat}
.lens-hi{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:400 76px/1 'Tiro',serif;color:#15110F;padding-top:8px}
.handle{position:absolute;left:942px;top:304px;width:22px;height:140px;background:linear-gradient(90deg,#2C1E0B,#4A3512 45%,#36250D);border-radius:3px 3px 10px 10px;transform-origin:50% 0;transform:rotate(-38deg);box-shadow:0 8px 18px rgba(0,0,0,.24)}
.foot{height:80px;border-top:2.5px solid #15110F;padding:18px 48px 0;display:flex;align-items:baseline;justify-content:space-between;background:#FFFFFF}
.tagline{font:400 32px/1.2 'Tiro',serif;color:#15110F}
.url{font:600 22px/1 'Mukta',sans-serif;color:#1E3F94}
</style>
<header><h1>कैथी कुंजी</h1><span class="en-title">Kaithi Kunji</span></header>
<div class="stage">
  <div class="ink-bg"></div>
  <div class="handle"></div>
  <div class="lens"><div class="lens-ink"></div><div class="lens-hi">बदमाशी</div></div>
</div>
<div class="foot">
  <span class="tagline">Move the glass over 1880 handwriting and read it in Hindi.</span>
  <span class="url">kaithikunji.vercel.app</span>
</div></html>`;

const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(200);
await page.screenshot({ path: resolve(repo, 'public/preview.png'), type: 'png' });
await browser.close();
console.log('Wrote public/preview.png (1200x630)');

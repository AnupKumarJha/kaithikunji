// Optional browser regression. Pass a served local build URL and a playwright-core ESM entry.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const base = new URL(process.argv[2]);
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname));
const { chromium } = await import(process.argv[3] ? pathToFileURL(process.argv[3]).href : 'playwright-core');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const context = await browser.newContext({
    viewport: { width: 360, height: 780 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = [],
    traffic = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(new URL('/bench?lang=en', base).href, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    await document.fonts.ready;
  });
  // Turn a real plate sideways so the correct raster must change both dimensions and ink orientation.
  const fixture = await page.evaluate(
    async (src) => {
      const plate = new Image();
      plate.src = src;
      await plate.decode();
      const c = document.createElement('canvas');
      c.width = plate.height;
      c.height = plate.width;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.translate(0, c.height);
      ctx.rotate(-Math.PI / 2);
      ctx.drawImage(plate, 0, 0);
      return { url: c.toDataURL(), ratio: plate.width / plate.height };
    },
    `data:image/webp;base64,${readFileSync(new URL('../public/media/ink/VIII-sample.webp', import.meta.url), 'base64')}`,
  );
  context.on('request', (req) => {
    if (/^https?:/.test(req.url())) traffic.push(req.url());
  });
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'sideways.png',
      mimeType: 'image/png',
      buffer: Buffer.from(fixture.url.split(',')[1], 'base64'),
    });
  await page.getByText('↻ 90° right', { exact: true }).click();
  await page.locator('input[type=range]').first().press('Home');
  await page
    .locator('input[type=range]')
    .first()
    .evaluate((el) => {
      el.value = '0';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  await page.getByText('Find lines →', { exact: true }).click();
  const ratio = await page.getByAltText('Document with line bands').evaluate(async (img) => {
    await img.decode();
    return img.naturalWidth / img.naturalHeight;
  });
  assert.ok(Math.abs(ratio - fixture.ratio) < 0.002);
  assert.deepEqual(traffic, []);
  await context.setOffline(true);
  await page.getByText('Read lines →', { exact: true }).click();
  assert.ok((await page.locator('.line-switch option').count()) > 1);
  await page.getByText('Saved on this device only. Nothing is uploaded.', { exact: true }).waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.line-switch select').first().waitFor();
  assert.deepEqual(errors, []);
  console.log('Deskew, upload privacy and offline reopen passed');
} finally {
  await browser.close();
}

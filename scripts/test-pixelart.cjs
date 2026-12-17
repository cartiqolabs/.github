// Run with Node and Playwright's Chromium installed. Optional argument saves example PNGs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const base = 'http://studio.test/studio/';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (!url.href.startsWith(base)) return route.abort();
      const file = url.pathname.slice('/studio/'.length) || 'index.html';
      if (!/^(vendor\/)?[\w-]+\.(js|html)$/.test(file)) return route.abort();
      return route.fulfill({ path: path.join(__dirname, '../docs', file) });
    });

    const preview = page.locator('#preview');
    async function check(action) {
      const old = await preview.getAttribute('src');
      await action();
      await page.waitForFunction(prev => {
        const img = document.querySelector('#preview');
        return img.src && img.src !== prev && img.complete && img.naturalWidth;
      }, old);
      return preview.evaluate(async img => (await fetch(img.src)).text());
    }
    async function download(name, icon = false) {
      const [file] = await Promise.all([
        page.waitForEvent('download'), page.click(icon ? '#icon-download' : '#download')
      ]);
      const png = await fs.readFile(await file.path());
      assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
      if (icon) {
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [128, 128]);
        assert.equal(file.suggestedFilename(), 'cartiqo-emoji-' + name + '-128.png');
      }
      const pixels = await page.evaluate(async data => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + data;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 64, 64);
        const rgba = ctx.getImageData(0, 0, 64, 64).data;
        return [rgba[3], new Set(new Uint32Array(rgba.buffer)).size];
      }, png.toString('base64'));
      assert.ok(pixels[1] > 4, name + ' appears empty');
      if (icon) assert.equal(pixels[0], 0);
      if (process.argv[2]) await file.saveAs(path.join(process.argv[2], name + '.png'));
    }

    await page.goto(base);
    await page.waitForSelector('#preview[src]');
    const toggle = () => page.click('#pixel-toggle');
    const mode = i => page.locator('.mode label').nth(i).click();
    assert.match(await check(toggle), /data:image\/png;base64,/);
    await download('bot-banner');
    assert.doesNotMatch(await check(toggle), /data:image\/png;base64,/);
    await check(toggle);
    assert.match(await check(() => page.click('[data-world=anchor]')), /data:image\/svg\+xml;base64,/);
    await download('anchor-banner');
    await check(() => mode(1));
    await download('logo');
    await check(() => mode(2));
    await download('anchor-rank');
    await check(() => page.click('[data-world=bot]'));
    await download('bot-rank');
    await check(() => mode(3));
    await page.waitForSelector('#icon-grid button');
    const sprites = await page.locator('[data-sprite]').evaluateAll(items => items.map(i => i.dataset.sprite));
    assert.equal(new Set(sprites).size, 10);
    for (const name of sprites) {
      await check(() => page.click('[data-sprite="' + name + '"]'));
      await download(name, true);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(name => location.hash.includes('pixelSprite=' + name), sprites.at(-1));
    await page.reload();
    await page.waitForSelector('[data-sprite="' + sprites.at(-1) + '"][aria-pressed=true]');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await check(() => page.locator('#icon-grid button').nth(1).click());
    assert.match(await page.locator('#format').innerText(), /^Icon/);
    assert.deepEqual(errors, []);
    console.log('Pixelart passed: four modes, two scenes, ten emojis, PNGs and mobile link restore.');
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });

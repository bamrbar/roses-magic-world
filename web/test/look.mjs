// Quick visual check: start a local all-bot game and screenshot chosen views / spots.
// node test/look.mjs outDir [view ...]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.argv[2];
const views = process.argv.slice(3).length ? process.argv.slice(3) : ['follow', 'board', 'map', 'pov', '3d'];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 800) } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto((process.env.URL || 'http://localhost:5173/') + '?speed=3' + (process.env.QS || ''));
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/menu.png` });
for (let i = 0; i < 4; i++) await page.locator('.seat .kind button[data-k="b"]').nth(i).click();
await page.click('#btn-start');
await page.waitForTimeout(4000);
for (const v of views) {
  if (v.startsWith('at:')) {
    // camera close to a tile: at:36
    const id = v.slice(3);
    await page.click('#views button[data-view="3d"]');
    await page.evaluate((id) => { const { rig, world } = window.__rmw; const p = world.tilePos(id); rig.transition = null; rig.view = 'board'; rig.controls.target.copy(p); rig.persp.position.set(p.x + 5, 5, p.z + 6); }, id);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/tile-${id}.png` });
    continue;
  }
  await page.click(`#views button[data-view="${v}"]`);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${out}/${v}.png` });
}
console.log('errors:', errors.length ? errors.slice(0, 10) : 'none');
await browser.close();

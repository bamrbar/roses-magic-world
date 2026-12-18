// Plays the item cinematics and screenshots them. node test/cine.mjs outDir
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/?speed=1');
await page.waitForTimeout(2000);
await page.click('#btn-start');
await page.waitForTimeout(1500);
// spread the wizards out a bit, then run each effect
await page.evaluate(() => { const g = window.__rmw.game; g.players[1].node = '3'; g.players[2].node = '5'; window.__rmw.world.syncPieces(g); });
const cases = [
  ['sleep', { item: 'potion', kind: 'sleep', text: '💤 Teal: asleep for 2 turns' }, 1],
  ['fire', { item: 'potion', kind: 'fire', text: '🔥 Sunny: on fire for 3 turns' }, 2],
  ['pepper', { item: 'potion', kind: 'pepper', text: '🌶️ Teal: sneezing for 1 turn' }, 1],
  ['cane', { item: 'cane', text: '💫 BONK! Sunny flies back 7 tiles' }, 2],
  ['blocked', { item: 'potion', kind: 'sleep', blocked: true, text: '👑 Blocked by the Crown Shield!' }, 1],
];
for (const [name, info, t] of cases) {
  await page.evaluate(([info, t]) => { const r = window.__rmw; window.__done = false; r.show.spotlight(r.game.players[0], r.game.players[t], info).then(() => { window.__done = true; }); }, [info, t]);
  await page.waitForTimeout(1900);
  await page.screenshot({ path: `${out}/cine-${name}.png` });
  await page.waitForFunction(() => window.__done, null, { timeout: 15000 });
}
await page.screenshot({ path: `${out}/cine-after.png` });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();

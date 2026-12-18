// Two browsers play one online game through the server.
// node test/online.mjs [baseUrl] [outDir]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const base = process.argv[2] || 'http://localhost:8787';
const out = process.argv[3] || 'test/shots';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(name) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  await page.goto(`${base}${base.endsWith("/") ? "" : "/"}?speed=4${process.env.QS || ""}`);
  await page.waitForTimeout(1500);
  await page.click('#tab-online');
  await page.fill('#net-name', name);
  return page;
}
const host = await open('Bahman');
await host.click('#btn-create');
await host.waitForSelector('#lobby:not(.hidden)', { timeout: 30000 });
const code = (await host.textContent('#lobby-code')).trim();
console.log('room code', code);
const guest = await open('Rose');
await guest.fill('#net-code', code);
await guest.click('#btn-join');
await guest.waitForSelector('#lobby:not(.hidden)', { timeout: 30000 });
await host.waitForTimeout(800);
await host.screenshot({ path: `${out}/online-lobby.png` });
console.log('host lobby seats:', (await host.locator('#lobby-seats .who').allTextContents()).join(' | '));
await host.click('#btn-lobby-start');
await host.waitForTimeout(2500);

// Both players keep pressing roll and answering questions until the game ends.
async function drive(page, name) {
  const t0 = Date.now();
  let rolls = 0;
  while (Date.now() - t0 < 240000) {
    const over = await page.evaluate(() => window.__rmw.game && window.__rmw.game.over);
    if (over) return rolls;
    const modal = page.locator('#modal:not(.hidden) button.opt').first();
    if (await modal.count()) { await modal.click({ force: true }).catch(() => {}); await page.waitForTimeout(200); continue; }
    const roll = page.locator('#btn-roll:not([disabled])');
    if (await roll.count() && !(await roll.textContent()).includes('⏳') && !(await roll.textContent()).includes('…')) {
      await roll.click({ force: true }).catch(() => {}); rolls++;
    }
    await page.waitForTimeout(250);
  }
  return rolls;
}
const shot = setInterval(() => {}, 1000);
setTimeout(() => host.screenshot({ path: `${out}/online-host.png` }).catch(() => {}), 20000);
setTimeout(() => guest.screenshot({ path: `${out}/online-guest.png` }).catch(() => {}), 21000);
const [r1, r2] = await Promise.all([drive(host, 'host'), drive(guest, 'guest')]);
clearInterval(shot);
const sum = async (p) => p.evaluate(() => { const g = window.__rmw.game; return { over: g.over, round: g.round, places: g.players.map((x) => `${x.name}:${x.place}@${x.node}`).join(', ') }; });
console.log('host rolls', r1, 'guest rolls', r2);
console.log('host view ', JSON.stringify(await sum(host)));
console.log('guest view', JSON.stringify(await sum(guest)));
await host.screenshot({ path: `${out}/online-end.png` });
console.log('errors:', errors.length ? errors.slice(0, 15) : 'none');
await browser.close();

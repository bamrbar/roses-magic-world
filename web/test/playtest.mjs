// Browser playtest: opens the game in headless Edge/Chrome, plays an all-bot race fast,
// screenshots each camera view on desktop and iPhone sizes, and reports console errors.
// Needs the dev server running (npm run dev). Run: node test/playtest.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
const out = process.argv[2] || 'test/shots';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];

async function session(name, viewport, mobile, human = false) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${name}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] ${e.message}`));
  await page.goto('http://localhost:5173/?speed=10');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${name}-0-setup.png` });
  // all bots
  for (let i = human ? 1 : 0; i < 4; i++) await page.locator('.seat .kind button[data-k="b"]').nth(i).click();
  await page.click('#btn-start');
  await page.waitForTimeout(2500);
  for (const v of ['3d', 'board', 'map', 'pov']) {
    await page.click(`#views button[data-view="${v}"]`);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/${name}-1-${v}.png` });
  }
  await page.click('#views button[data-view="3d"]');
  return page;
}

const desk = await session('desktop', { width: 1280, height: 800 }, false);
const phone = await session('iphone', { width: 390, height: 844 }, true, true);
// play Rose by hand on the phone for a few turns: roll, answer any question with the first choice
for (let turn = 0; turn < 12; turn++) {
  for (let w = 0; w < 60; w++) {
    if (await phone.locator('#modal:not(.hidden) .opt').count()) { await phone.locator('#modal .opt').first().click(); }
    if (await phone.locator('#btn-roll:not([disabled])').count()) break;
    await phone.waitForTimeout(250);
  }
  if (turn === 3) { await phone.click('#btn-bag'); await phone.waitForTimeout(400); await phone.screenshot({ path: `${out}/iphone-3-bag.png` }); await phone.locator('#modal .opt').last().click(); }
  await phone.click('#btn-roll', { force: true });
  await phone.waitForTimeout(400);
}
console.log('phone after 12 human turns:', await phone.evaluate(() => JSON.stringify(window.__rmw.game.players.map((p) => [p.name, p.node, p.swords, p.items.length]))));
// let the desktop game run to the end
const t0 = Date.now();
let state;
while (Date.now() - t0 < 240000) {
  state = await desk.evaluate(() => { const g = window.__rmw.game; return { winner: g.winner && g.winner.name, round: g.round, pos: g.players.map((p) => p.node) }; });
  if (state.winner) break;
  await desk.waitForTimeout(2000);
}
await desk.waitForTimeout(3000);
await desk.screenshot({ path: `${out}/desktop-2-end.png` });
console.log('desktop game:', JSON.stringify(state), `${Math.round((Date.now() - t0) / 1000)}s`);
await phone.screenshot({ path: `${out}/iphone-2-midgame.png` });
console.log('errors:', errors.length ? errors.slice(0, 20) : 'none');
await browser.close();

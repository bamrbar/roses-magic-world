// Screenshot the dragon up close. node test/dragon.mjs out.png
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/');
await page.waitForTimeout(2500);
await page.evaluate(() => {
  const { world, rig } = window.__rmw;
  world.dragon.breathe();
  document.querySelectorAll('.screen').forEach((e) => e.classList.add('hidden'));
  rig.update = () => {
    const p = world.dragon.root.position;
    rig.persp.position.set(p.x + 12, p.y + 3, p.z + 14);
    rig.persp.lookAt(p);
  };
});
await page.waitForTimeout(700);
await page.screenshot({ path: process.argv[2] });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();

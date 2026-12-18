// Close-up of the four wizards at the start gate (front view). node test/face.mjs out.png
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/?speed=0.001');
await page.waitForTimeout(2000);
for (let i = 0; i < 4; i++) await page.locator('.seat .kind button[data-k="b"]').nth(i).click();
await page.click('#btn-start');
await page.waitForTimeout(2500);
await page.click('#views button[data-view="board"]');
await page.waitForTimeout(500);
await page.evaluate(() => {
  const { world, rig } = window.__rmw;
  world.scene.traverse((o) => { if (o.isInstancedMesh) o.visible = false; });
  const ps = world.pieces.filter(Boolean);
  const c = ps.reduce((a, p) => a.add(p.holder.position), ps[0].holder.position.clone().multiplyScalar(0)).multiplyScalar(1 / ps.length);
  ps.forEach((p, i) => { p.holder.position.set(c.x + (i - 1.5) * 1.3, p.holder.position.y, c.z + 2.5); p.model.rotation.y = 0; });
  rig.transition = null;
  rig.controls.target.set(c.x, c.y + 1.3, c.z + 2.5);
  rig.persp.position.set(c.x, c.y + 1.8, c.z + 7.4);
  rig.controls.enabled = false;
  rig.update = () => rig.persp.lookAt(rig.controls.target);
});
await page.waitForTimeout(1200);
await page.screenshot({ path: process.argv[2] });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();

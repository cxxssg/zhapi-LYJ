// 轮回模式真实按键战斗冒烟：node tools/rg-combat.js
const path = require('path');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  const ev = (fn, a) => page.evaluate(fn, a);
  const dbg = () => ev(() => window.__rg.dbg());
  await ev(() => { window.__rg.start(2, 'fist'); });
  await page.waitForTimeout(300);
  await ev(() => window.__rg.pick(0));
  await page.waitForTimeout(200);
  // 等怪出来
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(150); const d = await dbg(); if (d.waveActive && d.enemies > 0) break; }
  console.log('start', JSON.stringify(await dbg()));
  // 向右靠近
  await page.keyboard.down('KeyD'); await page.waitForTimeout(750); await page.keyboard.up('KeyD');
  // 拳打
  let sawDamage = false, sawKill = false, sawEnergyGain = false;
  const before = await ev(() => window.__rg.info());
  for (let round = 0; round < 5; round++) {
    for (let i = 0; i < 14; i++) {
      await page.keyboard.down('KeyJ'); await page.waitForTimeout(55); await page.keyboard.up('KeyJ'); await page.waitForTimeout(55);
      const inf = await ev(() => window.__rg.info());
      if (inf.enemies.some(s => { const m = s.match(/:(\d+)\/(\d+)/); return m && (+m[1]) < (+m[2]); })) sawDamage = true;
      if (inf.enemies.length < 2 && before.enemies.length >= 2) sawKill = true;
      if (errors.length) break;
    }
    await page.keyboard.down('KeyK'); await page.waitForTimeout(220); await page.keyboard.up('KeyK');
    await page.keyboard.down('KeyA'); await page.waitForTimeout(180); await page.keyboard.up('KeyA');
    await page.keyboard.down('KeyD'); await page.waitForTimeout(220); await page.keyboard.up('KeyD');
    const inf = await ev(() => window.__rg.info());
    console.log('r' + round, JSON.stringify({ enemies: inf.enemies, hp: inf.hp, drag: inf.drag, state: inf.state }));
    if (errors.length) break;
  }
  console.log('sawDamage=' + sawDamage, 'sawKill=' + sawKill, 'errors=' + JSON.stringify(errors.slice(0, 4)));
  // 再打一会儿看能否清掉第一波（最多 25 秒）
  const t0 = Date.now(); let cleared = false;
  while (Date.now() - t0 < 25000) {
    await page.keyboard.down('KeyJ'); await page.waitForTimeout(70); await page.keyboard.up('KeyJ'); await page.waitForTimeout(40);
    const d = await dbg();
    if (d.waveIdx >= 1) { cleared = true; break; }
    if (d.state !== 'playing') { console.log('state changed', d.state); break; }
  }
  console.log('first wave cleared by real combat =', cleared, JSON.stringify(await dbg()));
  console.log('errors total =', errors.length, errors.slice(0, 3));
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
// 憋k憋特效验收截图：释放瞬间 + 生效中（1.5 倍体型 + 浑身金光闪烁）
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'rg-shots-buff');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const waitFor = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await wait(150); } return false; };

  await ev(() => window.__rg.start(1, 'fist')); await wait(400);
  await ev(() => window.__rg.pick(0));
  await waitFor(() => window.__rg.info().state === 'playing');
  await wait(800);
  await ev(() => {
    const run = window.__rg.runData();
    run.weapon = 'ruler';
    run.gear = [rgMakeGear(run, 'biek', 'gear')];
    rgApplyStats({ keepHp: true });
    ROG.gearActive = {};
    player.state = 'idle'; player.stateTime = 0;
  });
  await wait(300);
  await shot('c-00-before');

  // 释放瞬间
  await ev(() => { window.__rg.useGear(0); });
  await wait(80);
  await shot('c-01-biek-cast');
  const s1 = await ev(() => ({ scale: biebScaleNow(), glow: biebGlowNow(performance.now() / 1000), left: ROG.gearActive.biek.left }));
  await wait(420);
  await shot('c-02-biek-rising');

  // 生效中：锁到中段，分别抓「金光峰值」与「回落」两帧看闪烁对比
  await ev(() => { ROG.gearActive.biek.left = 4.2; ROG.gearActive.biek.total = 6; });
  const waitGlow = async (pred, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(pred)) return true; await wait(25); } return false; };
  await waitGlow(() => biebGlowNow(performance.now() / 1000) > 0.93);
  const gA = await ev(() => biebGlowNow(performance.now() / 1000));
  await shot('c-03-biek-active-a');
  await ev(() => { ROG.gearActive.biek.left = 4.2; });
  await waitGlow(() => biebGlowNow(performance.now() / 1000) < 0.30);
  const gB = await ev(() => biebGlowNow(performance.now() / 1000));
  await shot('c-04-biek-active-b');
  const s2 = await ev(() => ({ scale: biebScaleNow(), glow: biebGlowNow(performance.now() / 1000) }));
  console.log('glowPeak', gA, 'glowLow', gB);
  console.log('state1', JSON.stringify(s1), 'state2', JSON.stringify(s2));

  // 结束收回
  await ev(() => { ROG.gearActive.biek.left = 0.05; });
  await wait(400);
  const s3 = await ev(() => ({ scale: biebScaleNow(), left: ROG.gearActive.biek.left }));
  console.log('state3', JSON.stringify(s3));
  await shot('c-05-after');

  console.log('errors:', JSON.stringify(errors));
  await browser.close();
})();
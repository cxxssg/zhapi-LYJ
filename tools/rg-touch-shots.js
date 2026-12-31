// 手机横屏触屏版截图（?touch=1）：node tools/rg-touch-shots.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/') + '?touch=1';
const OUT = path.join(__dirname, 'rg-shots-mobile');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  // 常见安卓手机横屏 CSS 视口
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  // 逻辑坐标 → 页面坐标
  const map = await ev(() => { const r = canvas.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
  console.log('canvas rect', JSON.stringify(map));
  const tapLogical = async (lx, ly) => {
    const px = map.l + lx / 1280 * map.w, py = map.t + ly / 720 * map.h;
    await page.touchscreen.tap(px, py);
    return { px, py };
  };
  await shot('mob-01-title');
  // 操作说明（触屏版文案）
  const tapRect = b => tapLogical(b.x + b.w / 2, b.y + b.h / 2);
  await tapRect(await ev(() => TITLE_UI.controlsBtn)); await wait(500);
  console.log('controls modal:', await ev(() => game.titleModal));
  await shot('mob-01b-controls');
  await tapRect(await ev(() => CONTROLS_MODAL_UI.okBtn)); await wait(400);
  // 点「经典横版」
  await tapRect(await ev(() => TITLE_UI.classicBtn)); await wait(600);
  console.log('after tap classic:', await ev(() => ({ modal: game.titleModal, state: game.state })));
  await shot('mob-02-title-modal');
  const hits = await ev(() => window.__rg ? window.__rg.hits().map(h => ({ fn: h.fn, a: h.a, x: h.x, y: h.y, w: h.w, h: h.h })) : []);
  console.log('hits:', JSON.stringify(hits.slice(0, 6)));
  const startHit = hits.find(h => h.fn === 't_start');
  if (startHit) {
    await tapLogical(startHit.x + startHit.w / 2, startHit.y + startHit.h / 2); await wait(700);
    console.log('after tap start:', await ev(() => ({ state: game.state, pick: !!ROG.pick })));
    await shot('mob-03-pick');
    const pk = await ev(() => window.__rg.hits().find(h => h.fn === 'pick'));
    if (pk) { await tapLogical(pk.x + pk.w / 2, pk.y + pk.h / 2); await wait(1200); }
    console.log('after tap pick:', await ev(() => ({ state: game.state, round: ROG.run ? ROG.run.round : -1 })));
    await wait(1500);
    await shot('mob-04-battle');
    // 检查 pad
    console.log('pad:', await ev(() => ({ on: document.body.classList.contains('pad-on'), touch: document.body.classList.contains('touch-ui'), gear: padGearBtns.filter(Boolean).map(b => b.style.display), padRect: document.getElementById('pad').getBoundingClientRect().toJSON() })));
    // 主动装备 + 战斗状态截图
    await ev(() => { const run = window.__rg.runData(); run.weapon = 'ruler'; run.gear = [rgMakeGear(run, 'huw', 'gear'), rgMakeGear(run, 'biek', 'gear')]; run.gold = 345; player.inv = ['beer', 'baijiu']; player.hp = Math.round(player.maxHp * 0.55); });
    await wait(500); await shot('mob-05-battle-gear');
    // 3 个主动装备键全开时的排布（不应与底部道具键/拾取键重叠）
    await ev(() => { const run = window.__rg.runData(); run.gear = [rgMakeGear(run, 'biek', 'gear'), rgMakeGear(run, 'biek', 'gear'), rgMakeGear(run, 'biek', 'gear')].map((g, i) => (Object.assign(g, { uid: 'tdbg' + i }))); });
    await wait(500); await shot('mob-05b-battle-3gear');
    // 主动装备状态（生效中 / 冷却中）
    await ev(() => { rgUseActiveGear(0); });
    await wait(400); await shot('mob-05c-battle-gear-on');
    // 商店
    await ev(() => window.__rg.enterRest(2)); await wait(700);
    console.log('rest state:', await ev(() => ({ state: game.state, on: document.body.classList.contains('pad-on') })));
    await shot('mob-06-shop');
    await ev(() => window.__rg.previewMini('quiz')); await wait(600); await shot('mob-07-mini');
    await ev(() => window.__rg.previewEnd(true)); await wait(500); await shot('mob-08-end');
    console.log('ERRORS:', JSON.stringify(errors));
    await browser.close();
  } else {
    console.log('NO t_start hit'); await browser.close();
  }
})().catch(e => { console.error('CRASH', e); process.exit(2); });
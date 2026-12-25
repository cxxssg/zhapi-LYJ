// 本轮新机制截图验收：憋k憋 HUD / 主动键位 / 新酒 Buff 条 / 高粱大招特写 / 小卖部憋k憋 + 悬停说明 / 经典 HUD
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

  // 开局
  await ev(() => window.__rg.start(1, 'fist')); await wait(400);
  await ev(() => window.__rg.pick(0));
  await waitFor(() => window.__rg.info().state === 'playing');
  await wait(700);

  // 1) 竞技场：装备 憋k憋，按 Z 释放（剩 4.6s），HUD 显示键位徽标 + 主动三槽
  await ev(() => {
    const run = window.__rg.runData();
    run.weapon = 'ruler';
    run.gear = [rgMakeGear(run, 'biek', 'gear'), rgMakeGear(run, 'cuotiben', 'gear')];
    run.gear[1].cheats = ['c_parry2'];
    run.bag = ['c_fist2', 'w_energy', 'c_ult2'];
    run.insights = [{ id: 'lianhuan', lv: 2 }];
    run.gold = 240; run.stars = 5;
    rgApplyStats({ keepHp: true });
    player.inv = ['beer', 'baijiu'];
    player.hp = Math.round(player.maxHp * 0.72); player.energy = 92;
    ROG.gearActive = {};
    rgUseActiveGear(0);
    ROG.gearActive.biek.left = 4.6;
    player.state = 'punch'; player.stateTime = 0.05; player.stateDur = 0.3;
    try { comboCount = 5; } catch (e) {}
  });
  await wait(160);
  await shot('b-01-arena-bieb');

  // 2) 两条新酒 Buff 条 + 主动槽冷却态
  await ev(() => {
    player.buffs.corona.t = 12.3; player.buffs.kaoliang.t = 8.6;
    ROG.gearActive.biek.left = 0; ROG.gearActive.biek.cd = 9.4;
    player.energy = 80;
  });
  await wait(200);
  await shot('b-02-buffs');

  // 3) 金门高粱酒劲下释放问号攻击 → 「莫名」时停特写（先等场上刷出小怪当靶子）
  await waitFor(() => window.__rg.dbg().enemies >= 1, 10000);
  await ev(() => { player.state = 'idle'; player.stateTime = 0; player.energy = player.maxEnergy; player.buffs.kaoliang.t = 14; tryUlt(); });
  await wait(230);
  await shot('b-03-ult-cutin-kaoliang');

  // 4) 小卖部：把第一个货架槽换成 憋k憋，悬停看装备说明浮层
  await wait(1600);
  await ev(() => { player.buffs.kaoliang.t = 0; player.buffs.corona.t = 0; window.__rg.enterRest(3); });
  await wait(800);
  await ev(() => {
    const s = ROG.shop && ROG.shop.slots;
    if (s && s.length) { s[0] = { kind: 'gear', id: 'biek', sold: false, locked: false, price: 80 }; }
  });
  await wait(300);
  await shot('b-04-shop-biek');
  const hit = await ev(() => { const h = window.__rg.hits().find(x => x.fn === 'buy' && x.a === 0); return h ? { x: h.x, y: h.y, w: h.w, h: h.h } : null; });
  if (hit) {
    await page.mouse.move(hit.x - 30, hit.y - 16); await wait(450);
    await shot('b-05-shop-biek-hover');
    await page.mouse.move(4, 4); await wait(200);
  } else console.log('NO buy hit for slot 0');

  // 5) 经典模式：新科罗娜 / 金门高粱 HUD 条
  await ev(() => window.__rg.act('t_close')); await wait(300);
  const ok = await ev(() => { const c = window.__xkbz || window.__test; if (c && typeof c.startRun === 'function') { c.startRun(); return true; } return false; });
  console.log('classic start:', ok);
  await wait(3200);
  await ev(() => { player.hp = player.maxHp; player.energy = player.maxEnergy; player.buffs.corona.t = 11.4; player.buffs.kaoliang.t = 7.8; });
  await wait(260);
  await shot('b-06-classic-hud-buffs');

  console.log('errors:', JSON.stringify(errors));
  await browser.close();
})();
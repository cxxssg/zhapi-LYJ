const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'rg-shots-ui');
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
  const waitFor = async (fn, arg, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn, arg)) return true; await wait(150); } return false; };
  const clickHit = async (fn, a) => {
    const h = await ev(([f, aa]) => window.__rg.hits().find(x => x.fn === f && (aa === null || JSON.stringify(x.a) === JSON.stringify(aa))), [fn, a === undefined ? null : a]);
    if (!h) { console.log('NO HIT', fn, a); return false; }
    await page.mouse.move(h.x + h.w / 2, h.y + h.h / 2);
    await wait(150);
    await page.mouse.click(h.x + h.w / 2, h.y + h.h / 2);
    return true;
  };
  const park = async () => { await page.mouse.move(4, 4); await wait(120); };

  // 1. 标题弹窗
  await ev(() => window.__rg.previewTitle()); await wait(500); await shot('ui-01-title-diff');
  await clickHit('t_tab', 'talent'); await park(); await wait(200); await shot('ui-02-title-talent');
  await clickHit('t_tab', 'unlock'); await park(); await wait(200); await shot('ui-03-title-unlock');

  // 2. 开局顿悟
  await ev(() => window.__rg.start(1, 'fist')); await wait(400);
  await shot('ui-04-pick-opening');
  await ev(() => window.__rg.pick(0));
  await waitFor(() => window.__rg.info().state === 'playing');
  await wait(700);

  // 3. 竞技场 HUD（满配状态）
  await ev(() => {
    const run = window.__rg.runData();
    run.weapon = 'ruler';
    run.gear = [rgMakeGear(run, 'huw', 'gear'), rgMakeGear(run, 'cuotiben', 'gear')];
    run.gear[0].cheats = ['c_parry2']; run.gear[1].cheats = ['c_gold1'];
    run.bag = ['c_fist2', 'w_energy', 'c_ult2', 'c_kick2', 'c_parry3'];
    run.insights = [{ id: 'lianhuan', lv: 2 }, { id: 'quanjiasu', lv: 1 }];
    run.gold = 345; run.stars = 7; run.revives = 1;
    player.inv = ['beer', 'baijiu'];
    player.hp = Math.round(player.maxHp * 0.55); player.energy = player.maxEnergy;
    ROG.bagFlash = 1.4;
    try { comboCount = 6; } catch (e) {}
  });
  await wait(400);
  await shot('ui-05-arena-hud');

  // 4. 酒 Buff 条
  await ev(() => { player.buffs.corona.t = 12.3; player.buffs.corona.draining = false; player.buffs.kaoliang.t = 9.8; player.buffs.kaoliang.atk = 0.4; player.energy = 80; player.inv = [null, 'baijiu']; });
  await wait(250); await shot('ui-05b-buffs');

  // 5. 清场后出口
  await ev(() => { player.buffs.corona.t = 0; player.buffs.kaoliang.t = 0; player.inv = ['beer', 'baijiu']; player.energy = player.maxEnergy; window.__rg.killAll(); });
  let okExit = false;
  for (let k = 0; k < 40 && !okExit; k++) {
    await wait(400);
    await ev(() => { const d = window.__rg.dbg(); if (!d.exitOpen && d.state === 'playing') window.__rg.killAll(); });
    okExit = await ev(() => window.__rg.dbg().exitOpen);
  }
  console.log('exit open:', okExit);
  await wait(400);
  await shot('ui-06-arena-exit');

  // 6. Boss 战 + 拖堂
  await ev(() => window.__rg.enterRound(3));
  const okBoss = await waitFor(() => { const i = window.__rg.info(); return i.state === 'playing' && i.enemies.some(s => s.startsWith('boss')); }, null, 15000);
  console.log('boss spawned:', okBoss);
  await wait(700);
  await shot('ui-07-boss');
  await ev(() => { const b = enemies.find(e => e.isBoss && !e.dead); if (b) { b.hp = b.maxHp * 0.45; b.hpLag = b.maxHp * 0.6; b.poise = 40; ROG.dragBoss = b; ROG.dragActive = true; ROG.dragTimer = 36; } });
  await wait(300); await shot('ui-08-drag');

  // 7. 商店：有摊位（2 个）
  await ev(() => { ROG.dragActive = false; window.__rg.enterRest(3); });
  await wait(600);
  await shot('ui-09-shop-stalls');
  const sh = await ev(() => window.__rg.hits().find(h => h.fn === 'stall'));
  if (sh) {
    await page.mouse.move(sh.x + sh.w / 2, sh.y + sh.h / 2); await wait(200); await shot('ui-09b-stall-hover');
    await page.mouse.click(sh.x + sh.w / 2, sh.y + sh.h / 2); await wait(400); await shot('ui-10-stall-modal');
    await ev(() => window.__rg.clearShopModal()); await wait(200);
  } else console.log('no stall hit');
  // 出售二次确认
  await clickHit('sell', undefined); await wait(300); await shot('ui-11-sell-confirm');
  await ev(() => { ROG.sellConfirm = null; }); await park();

  // 8. 商店：没有摊位
  await ev(() => window.__rg.enterRest(0)); await wait(500); await shot('ui-12-shop-nostall');

  // 9. 商店：5 货位 + 合成台 + 摊位
  await ev(() => { const run = window.__rg.runData(); run.gear = [rgMakeGear(run, 'huiyuanka', 'gear')]; run.gold = 690; run.revives = 2; rgApplyStats({ keepHp: true }); });
  await ev(() => window.__rg.enterRest(6)); await wait(600); await shot('ui-13-shop-5slots');
  await ev(() => { const run = window.__rg.runData(); run.gear = [{ uid: 'ga', kind: 'gear', id: 'cuotiben', cheats: [] }, { uid: 'gb', kind: 'gear', id: 'hongbi', cheats: ['c_gold1'] }]; run.outlines = ['huazhongdian']; run.bag = ['c_fist2', 'c_energy1', 'w_energy', 'c_ult2', 'c_kick2', 'c_parry3', 'c_fist3', 'c_parry5', 'c_bold']; run.insights = [{ id: 'lianhuan', lv: 2 }, { id: 'quanjiasu', lv: 1 }, { id: 'w_energy', lv: 1 }]; window.__rg.prof().unlocks.r_fullpaper = true; });
  await ev(() => window.__rg.enterRest(7)); await wait(600); await shot('ui-14-shop-craft');

  // 10. 小游戏与结算
  await ev(() => window.__rg.previewMini('ring')); await wait(500); await shot('ui-15-mini-ring');
  await ev(() => window.__rg.previewMini('quiz')); await wait(500); await shot('ui-16-mini-quiz');
  await ev(() => window.__rg.previewEnd(true)); await wait(400); await shot('ui-17-end-win');
  await ev(() => window.__rg.previewEnd(false)); await wait(400); await shot('ui-18-end-lose');

  console.log('ERRORS:', JSON.stringify(errors));
  await browser.close();
})().catch(e => { console.error('CRASH', e); process.exit(2); });
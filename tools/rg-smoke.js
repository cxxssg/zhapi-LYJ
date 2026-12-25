// 轮回模式冒烟测试（无头 Chromium）：node tools/rg-smoke.js
// 需要 NODE_PATH 指向包含 playwright-core 的目录
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'rg-shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const results = [];
function check(name, ok, extra) { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); }
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); };
  const info = () => page.evaluate(() => window.__rg.info());
  const dbg = () => page.evaluate(() => window.__rg.dbg());
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const waitUntil = async (pred, ms = 15000, step = 150) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const d = await dbg(); if (pred(d)) return d; await page.waitForTimeout(step); }
    return await dbg();
  };
  const clickHit = async (fn, a) => {
    const h = await ev(([f, aa]) => window.__rg.hits().find(x => x.fn === f && (aa === null || JSON.stringify(x.a) === JSON.stringify(aa))), [fn, a === undefined ? null : a]);
    if (!h) return false;
    await page.mouse.click(h.x + h.w / 2, h.y + h.h / 2);
    return true;
  };
  check('game booted (canvas + __rg)', await ev(() => !!(window.__rg && document.getElementById('game'))));

  // 1) 标题页 → 轮回模式悬浮窗
  await ev(() => window.__rg.previewTitle());
  await page.waitForTimeout(500);
  await shot('01-title-diff');
  let hits = await ev(() => window.__rg.hits().map(h => h.fn + ':' + JSON.stringify(h.a)));
  check('title modal hits include tabs/start', hits.includes('t_start:null') && hits.includes('t_tab:"talent"') && hits.includes('t_tab:"unlock"'));
  check('click 天赋 tab (real mouse)', await clickHit('t_tab', 'talent'));
  await page.waitForTimeout(400);
  await shot('02-title-talent');
  const buyP = await ev(() => window.__rg.hits().find(h => h.fn === 't_buy_point'));
  check('buy talent point button present', !!buyP);
  if (buyP) { await page.mouse.click(buyP.x + buyP.w / 2, buyP.y + buyP.h / 2); await page.waitForTimeout(200); }
  let prof = await ev(() => window.__rg.prof());
  check('talent point purchased', prof.talentPoints === 7, { pts: prof.points, tp: prof.talentPoints });
  // 点一个 + 给天赋加点
  if (await clickHit('t_alloc', { id: 'dizi', d: 1 })) { await page.waitForTimeout(150); }
  prof = await ev(() => window.__rg.prof());
  check('talent alloc worked', prof.talentAlloc.dizi === 3, prof.talentAlloc);
  await clickHit('t_tab', 'unlock');
  await page.waitForTimeout(350);
  await shot('03-title-unlock');
  const unlockHit = await ev(() => window.__rg.hits().find(h => h.fn === 't_unlock'));
  check('unlock tab has purchasable items', !!unlockHit, unlockHit && unlockHit.a);
  if (unlockHit) { await ev(([f, a]) => window.__rg.act(f, a), ['t_unlock', unlockHit.a]); await page.waitForTimeout(200); }
  prof = await ev(() => window.__rg.prof());
  check('unlock purchased', Object.keys(prof.unlocks).length > 0, prof.unlocks);

  // 2) 开局 → 顿悟三选一 → 第 1 轮
  await ev(() => window.__rg.start(2, 'fist'));
  await page.waitForTimeout(600);
  let i = await info();
  check('start opens insight pick', i.state === 'roguePick', i.state);
  await shot('04-pick-opening');
  hits = await ev(() => window.__rg.hits().map(h => h.fn));
  check('pick cards clickable', hits.filter(h => h === 'pick').length >= 3, hits.filter(h => h === 'pick').length);
  check('click pick card (real mouse)', await clickHit('pick', 0));
  await page.waitForTimeout(900);
  i = await info();
  check('round 0 playing after pick', i.state === 'playing' && i.round === 0, { state: i.state, round: i.round, insights: i.insights });
  let d = await waitUntil(x => x.waveActive && x.enemies > 0);
  check('wave 1 spawned', d.enemies >= 2, d.enemies);
  await page.waitForTimeout(1800);
  await shot('05-arena1');
  await ev(() => window.__rg.killAll());
  d = await waitUntil(x => x.waveIdx === 1 && x.waveActive && x.enemies > 0);
  check('wave 2 spawned', d.waveIdx === 1 && d.enemies >= 1, d.enemies);
  await ev(() => window.__rg.killAll());
  d = await waitUntil(x => x.exitOpen);
  check('arena cleared → exit open', d.exitOpen === true && d.state === 'playing', { state: d.state, exitOpen: d.exitOpen });
  await page.waitForTimeout(400);
  await shot('06-arena1-exit');
  i = await info();
  check('stars awarded', i.stars >= 1, i.stars);
  await ev(() => window.__rg.tp(1230));
  d = await waitUntil(x => x.state === 'rogueShop');
  i = await info();
  check('reached rest after exit', i.state === 'rogueShop', { state: i.state, gold: i.gold });
  await page.waitForTimeout(500);
  await shot('07-shop-1');
  const slots = i.shopSlots || [];
  check('shop has 4 slots with special', slots.length === 4 && slots.some(s => s.sp), slots);

  // 3) 商店操作（真实点击购买）
  const goldBefore = i.gold;
  const buyIdx = slots.findIndex(s => !s.sold && s.p <= goldBefore);
  if (buyIdx >= 0) {
    const bh = await ev((k) => window.__rg.hits().find(h => h.fn === 'buy' && h.a === k), buyIdx);
    check('buy button hit present', !!bh);
    if (bh) { await page.mouse.click(bh.x + bh.w / 2, bh.y + bh.h / 2); await page.waitForTimeout(300); }
  }
  i = await info();
  check('buy slot deducts gold / marks sold', i.shopSlots[buyIdx].sold === true && i.gold < goldBefore, { gold: i.gold, slot: i.shopSlots[buyIdx] });
  await shot('08-shop-after-buy');
  const lockIdx = i.shopSlots.findIndex(s => !s.sold);
  await ev((k) => window.__rg.act('slot_lock', k), lockIdx);
  await page.waitForTimeout(200);
  i = await info();
  check('lock slot works', i.shopSlots[lockIdx].sold === false);
  await ev(() => window.__rg.act('next'));
  await page.waitForTimeout(900);
  i = await info();
  check('next from shop → round 1', i.state === 'playing' && i.round === 1, { state: i.state, round: i.round });
  await waitUntil(x => x.waveActive && x.enemies > 0);
  await ev(() => window.__rg.killAll());
  await waitUntil(x => x.waveIdx === 1 && x.waveActive && x.enemies > 0);
  await ev(() => window.__rg.killAll());
  await waitUntil(x => x.exitOpen);
  await ev(() => window.__rg.tp(1230));
  d = await waitUntil(x => x.state === 'rogueShop');
  check('round 1 → rest 2', d.state === 'rogueShop', d.state);

  // 4) 休息点 3（Boss 前）与各摊位
  await ev(() => window.__rg.enterRest(3));
  await page.waitForTimeout(500);
  await shot('09-shop-boss-rest');
  i = await info();
  check('rest 3 has slots', i.state === 'rogueShop' && i.shopSlots.length >= 4, i.shopSlots && i.shopSlots.length);
  await ev(() => window.__rg.openStall('banzhang'));
  await page.waitForTimeout(300);
  await shot('10-stall-banzhang');
  let items = await ev(() => window.__rg.modalItems());
  check('banzhang modal has 3 options', items && items.length === 3, items);
  await ev(() => window.__rg.modalPick(0));
  await page.waitForTimeout(300);
  i = await info();
  check('banzhang gave insight / gold', i.insights.length >= 2 || i.gold > 0, i.insights);
  for (const k of ['xuewei', 'fuyin', 'shoufeipin', 'tongzhuo', 'xiaogong', 'kedaibiao']) {
    await ev(() => window.__rg.clearShopModal());
    await ev((kk) => window.__rg.openStall(kk), k);
    await page.waitForTimeout(150);
    const mi = await ev(() => window.__rg.modalItems());
    if (mi && mi.length) { await ev(() => window.__rg.modalPick(0)); await page.waitForTimeout(200); }
    await ev(() => window.__rg.clearShopModal());
  }
  check('stalls run without exception', errors.length === 0, errors.slice(0, 3));

  // 5) Boss 01（学委）→ 套圈
  await ev(() => window.__rg.enterRound(3));
  d = await waitUntil(x => x.enemies > 0 && x.waveActive, 9000);
  i = await info();
  check('boss xuewei spawned', i.enemies.some(e => e.startsWith('boss_xuewei')), i.enemies);
  await page.waitForTimeout(900);
  await shot('11-boss-xuewei');
  await ev(() => window.__rg.killAll());
  d = await waitUntil(x => x.state === 'rogueMini', 15000);
  i = await info();
  check('boss 1 clear → minigame ring', i.state === 'rogueMini' && i.round === 4, { state: i.state, round: i.round });
  await page.waitForTimeout(400);
  await shot('12-mini-ring');
  for (let k = 0; k < 3; k++) { await ev(() => window.__rg.act('mini_stop')); await page.waitForTimeout(250); }
  await page.waitForTimeout(300);
  await shot('13-mini-ring-done');
  const miniDone = await ev(() => window.__rg.miniInfo ? window.__rg.miniInfo() : null);
  await ev(() => window.__rg.act('mini_next'));
  await page.waitForTimeout(700);
  i = await info();
  check('minigame → rest (shop)', i.state === 'rogueShop', { state: i.state, mini: miniDone });

  // 6) 小游戏 抢答
  await ev(() => window.__rg.previewMini('quiz'));
  await page.waitForTimeout(500);
  await shot('14-mini-quiz');
  await ev(() => window.__rg.act('mini_opt', 0));
  await page.waitForTimeout(300);
  await shot('15-mini-quiz-done');
  await ev(() => window.__rg.act('mini_next'));
  await page.waitForTimeout(500);
  i = await info();
  check('quiz → rest', i.state === 'rogueShop', i.state);

  // 7) 老赵 Boss + 期末 Boss + 拖堂（难度 4）
  await ev(() => window.__rg.start(4, 'ruler'));
  await page.waitForTimeout(500);
  await ev(() => window.__rg.pick(0));
  await page.waitForTimeout(600);
  await ev(() => window.__rg.enterRound(8));
  d = await waitUntil(x => x.enemies > 0 && x.waveActive, 9000);
  i = await info();
  check('boss laozhao spawned', i.enemies.some(e => e.startsWith('boss_laozhao')), i.enemies);
  await page.waitForTimeout(900);
  await shot('16-boss-laozhao');
  await ev(() => window.__rg.killAll());
  d = await waitUntil(x => x.state === 'rogueMini', 15000);
  i = await info();
  check('boss 2 → minigame quiz', i.state === 'rogueMini' && i.round === 9, { state: i.state, round: i.round });

  await ev(() => window.__rg.enterRound(13));
  d = await waitUntil(x => x.enemies > 0 && x.waveActive, 9000);
  i = await info();
  check('final boss spawned with 820 hp', i.enemies.some(e => e.startsWith('boss:820')), i.enemies);
  await page.waitForTimeout(900);
  await shot('17-boss-tietou');
  await ev(() => window.__rg.killAll());
  let dragHit = false;
  for (let k = 0; k < 40; k++) { await page.waitForTimeout(150); const inf = await info(); if (inf.drag && inf.enemies.some(e => e === 'boss:400/400')) { dragHit = true; break; } }
  i = await info();
  check('drag phase triggered (拖堂)', dragHit && i.drag === true && i.enemies.some(e => e === 'boss:400/400'), { drag: i.drag, enemies: i.enemies, state: i.state });
  await page.waitForTimeout(700);
  await shot('18-drag-phase');
  await ev(() => window.__rg.killAll());
  d = await waitUntil(x => x.state === 'rogueWin', 12000);
  i = await info();
  let res = await ev(() => window.__rg.result());
  check('final boss (drag) → win overlay', i.state === 'rogueWin' && res && res.win && res.drag, { state: i.state, res: res && { win: res.win, drag: res.drag, gained: res.gained } });
  await page.waitForTimeout(500);
  await shot('19-win');
  prof = await ev(() => window.__rg.prof());
  check('profile got points & unlock', prof.points > 0 && prof.history.length > 0, { points: prof.points, first: prof.firstClear, unlocked: prof.unlockedDiff });

  // 失败结算
  await ev(() => window.__rg.start(3, 'tri'));
  await page.waitForTimeout(500);
  await ev(() => window.__rg.pick(0));
  await page.waitForTimeout(1200);
  await ev(() => window.__rg.loseRun());
  await page.waitForTimeout(500);
  i = await info();
  let res2 = await ev(() => window.__rg.result());
  check('lose overlay', i.state === 'rogueDead' && res2 && !res2.win, res2 && { gained: res2.gained });
  await shot('20-lose');
  await clickHit('end_title');
  await page.waitForTimeout(500);
  i = await info();
  check('back to title modal', i.state === 'title' && (await ev(() => !!window.__rg.hits().find(h => h.fn === 't_start'))), i.state);
  await shot('21-title-back');

  // 8) 残局存档 / 继续
  await ev(() => window.__rg.start(2, 'fist'));
  await page.waitForTimeout(300);
  await ev(() => window.__rg.pick(0));
  await page.waitForTimeout(700);
  const saved = await ev(() => { try { return !!localStorage.getItem('xkbz_rg_run_v1'); } catch (e) { return false; } });
  check('run saved to localStorage', saved);

  // 9) 经典模式仍可启动（不回归）
  await ev(() => window.__rg.act('t_close'));
  await page.waitForTimeout(300);
  const classic = await ev(() => {
    const cands = [window.__xkbz, window.__test, window.__xkbzTest].filter(Boolean);
    for (const c of cands) { if (typeof c.startRun === 'function') { c.startRun(); return 'startRun:' + cands.length; } if (typeof c.start === 'function') { c.start(); return 'start:' + cands.length; } }
    return 'no-hook:' + Object.keys(window).filter(k => /^__/.test(k)).join(',');
  });
  await page.waitForTimeout(1500);
  i = await info();
  check('classic mode unaffected (mode classic)', i.mode !== 'rogue', { mode: i.mode, state: i.state, classic });
  await page.waitForTimeout(2600);
  await shot('22-classic-after-rogue');
  const classicD = await dbg();
  check('classic mode spawns its own waves', classicD.state === 'playing' && classicD.enemies >= 1, { enemies: classicD.enemies, round: classicD.round });

  check('no console/page errors', errors.length === 0, errors.slice(0, 6));
  const fails = results.filter(r => !r.ok);
  console.log('\n===== ' + (fails.length ? fails.length + ' FAILED' : 'ALL PASSED') + ' (' + results.length + ' checks) =====');
  if (errors.length) console.log('ERRORS:\n' + errors.slice(0, 12).join('\n'));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
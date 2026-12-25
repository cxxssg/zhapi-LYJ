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
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const info = () => ev(() => window.__rg.info());
  const clickHit = async (fn, a) => {
    const h = await ev(([f, aa]) => window.__rg.hits().find(x => x.fn === f && (aa === null || JSON.stringify(x.a) === JSON.stringify(aa))), [fn, a === undefined ? null : a]);
    if (!h) return false;
    await page.mouse.click(h.x + h.w / 2, h.y + h.h / 2);
    return true;
  };

  // 满配小卖部
  await ev(() => window.__rg.previewShop());
  await page.waitForTimeout(700);
  await shot('30-shop-full');
  let i = await info();
  check('previewShop state', i.state === 'rogueShop' && i.gear.length === 2, { gear: i.gear, bag: i.bag });
  // 选书包第 1 张小抄
  check('click bag cheat 0', await clickHit('sel_cheat', 0));
  await page.waitForTimeout(250);
  await shot('31-shop-cheat-selected');
  // 点第一个装备的「镶入」
  const socketHits = await ev(() => window.__rg.hits().filter(h => h.fn === 'socket'));
  check('socket buttons visible after selecting cheat', socketHits.length >= 1, socketHits.length);
  if (socketHits.length) { await page.mouse.click(socketHits[0].x + socketHits[0].w / 2, socketHits[0].y + socketHits[0].h / 2); await page.waitForTimeout(300); }
  i = await info();
  check('cheat socketed into gear', i.gear[0].includes(':c_fist2'), i.gear);
  await shot('32-shop-socketed');
  // 留货
  const lockHit = await ev(() => window.__rg.hits().find(h => h.fn === 'slot_lock'));
  if (lockHit) { await page.mouse.click(lockHit.x + lockHit.w / 2, lockHit.y + lockHit.h / 2); await page.waitForTimeout(200); }
  // 刷新
  const g0 = (await info()).gold;
  await ev(() => window.__rg.act('refresh'));
  await page.waitForTimeout(300);
  i = await info();
  check('refresh re-rolls shop', i.gold < g0 && i.shopSlots.length === 4, { before: g0, after: i.gold });
  // 出售（需二次确认）
  const sellHit = await ev(() => window.__rg.hits().find(h => h.fn === 'sell' && h.a));
  if (sellHit) {
    const gid = sellHit.a;
    await page.mouse.click(sellHit.x + sellHit.w / 2, sellHit.y + sellHit.h / 2); await page.waitForTimeout(200);
    await shot('33-shop-sell-confirm');
    const sellHit2 = await ev((g) => window.__rg.hits().find(h => h.fn === 'sell' && h.a === g), gid);
    if (sellHit2) { await page.mouse.click(sellHit2.x + sellHit2.w / 2, sellHit2.y + sellHit2.h / 2); await page.waitForTimeout(250); }
  }
  i = await info();
  check('sell removes gear & returns cheats to bag', i.gear.length === 1, { gear: i.gear, bag: i.bag });
  await shot('34-shop-after-sell');

  // 合成台：给错题本+红笔+《划重点》
  await ev(() => {
    const run = window.__rg.runData();
    run.gear = [{ uid: 'ga', kind: 'gear', id: 'cuotiben', cheats: [] }, { uid: 'gb', kind: 'gear', id: 'hongbi', cheats: [] }];
    run.outlines = ['huazhongdian'];
    window.__rg.prof().unlocks.r_fullpaper = true;
  });
  await ev(() => window.__rg.enterRest(2));
  await page.waitForTimeout(400);
  const craftHit = await ev(() => window.__rg.hits().find(h => h.fn === 'craft'));
  check('craft button appears when recipe ready', !!craftHit, craftHit && craftHit.a);
  await shot('35-shop-craft-ready');
  if (craftHit) { await page.mouse.click(craftHit.x + craftHit.w / 2, craftHit.y + craftHit.h / 2); await page.waitForTimeout(300); }
  i = await info();
  check('crafted 满分答卷 book', i.gear.some(g => g.startsWith('book:fullpaper') || g.startsWith('fullpaper')), i.gear);
  await shot('36-shop-crafted');

  // 继续上次轮回
  await ev(() => { window.__rg.start(1, 'fist'); });
  await page.waitForTimeout(400);
  await ev(() => window.__rg.pick(0));
  await page.waitForTimeout(1200);
  await ev(() => window.__rg.previewTitle());
  await page.waitForTimeout(400);
  await shot('37-title-with-save');
  const resumeHit = await ev(() => window.__rg.hits().find(h => h.fn === 't_resume'));
  check('resume button enabled with saved run', !!resumeHit);
  if (resumeHit) { await page.mouse.click(resumeHit.x + resumeHit.w / 2, resumeHit.y + resumeHit.h / 2); await page.waitForTimeout(900); }
  i = await info();
  check('resume continues run', i.state === 'playing' && i.round === 0 && i.mode === 'rogue', { state: i.state, round: i.round, mode: i.mode });
  await shot('38-resumed');

  // 暂停/返回标题路径：直接调 rgBackToTitle 不应报错
  await ev(() => { if (window.__rg.act) window.__rg.act('t_close'); });
  await page.waitForTimeout(200);

  // 休息点 1 的随机摊位（tongzhuo/xiaogong/kedaibiao）全走一遍
  await ev(() => { window.__rg.start(2, 'tri'); });
  await page.waitForTimeout(300);
  await ev(() => window.__rg.pick(0));
  await page.waitForTimeout(700);
  await ev(() => window.__rg.enterRest(1));
  await page.waitForTimeout(400);
  i = await info();
  const stallBtns = await ev(() => window.__rg.hits().filter(h => h.fn === 'stall').map(h => h.a));
  check('rest 1 has a stall', stallBtns.length === 1, stallBtns);
  for (const k of stallBtns) {
    await ev((kk) => window.__rg.openStall(kk), k);
    await page.waitForTimeout(250);
    const mi = await ev(() => window.__rg.modalItems());
    check('stall ' + k + ' modal opens', !!mi && mi.length > 0, mi);
    if (mi && mi.length) { await ev(() => window.__rg.modalPick(0)); await page.waitForTimeout(250); }
    await shot('39-stall-' + k);
  }
  check('no errors', errors.length === 0, errors.slice(0, 5));
  const fails = results.filter(r => !r.ok);
  console.log('\n===== ' + (fails.length ? fails.length + ' FAILED' : 'ALL PASSED') + ' (' + results.length + ' checks) =====');
  if (errors.length) console.log(errors.slice(0, 8).join('\n'));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
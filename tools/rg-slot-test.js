// 装备槽逻辑验收：武器不占装备槽 + 武器在 HUD / 小卖部 / 开局选武器 的 UI 展示
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'rg-shots-slot');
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
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const waitFor = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await wait(150); } return false; };

  // 1) 纯逻辑：武器不计入占用
  const logic = await ev(() => {
    const out = {};
    const run = window.__rg.runData() || null;
    return out;
  });
  await ev(() => { window.__rg.previewShop(); ROG.selDiff = 1; });
  await wait(300);
  const l1 = await ev(() => {
    const run = ROG.run;
    run.weapon = 'tri'; run.gear = [];
    const a = rgSlotsUsed(run);
    run.gear.push(rgMakeGear(run, 'huw', 'gear'));
    const b = rgSlotsUsed(run);
    run.gear.push(rgMakeGear(run, 'fengyoujing', 'gear'), rgMakeGear(run, 'cuotiben', 'gear'));
    const c = rgSlotsUsed(run);
    run.gear.push(rgMakeGear(run, 'baowenbei', 'gear'));
    const d = rgSlotsUsed(run);
    return { triEmpty: a, one: b, three: c, four: d };
  });
  check('武器（三角尺 2 格旧设定）不占装备槽：0 件装备 = 0 格', l1.triEmpty === 0, l1);
  check('1 件 1 格装备 = 1 格（与武器无关）', l1.one === 1);
  check('3 件 1 格装备 = 3 格（可装满）', l1.three === 3);
  check('再加 1 件 = 4 格（超上限）', l1.four === 4);

  // 2) 购买流程：拳套 + 已买 2 件 → 仍可买第 3 件；第 4 件被拒
  await ev(() => {
    const run = ROG.run;
    run.weapon = 'fist'; run.gear = []; run.bag = []; run.gold = 999; ROG.selCheat = -1;
    rgApplyStats({ keepHp: true });
    rgBuildShop(ROG.shop.restIdx, true);
    const s = ROG.shop.slots;
    s[0] = { kind: 'gear', id: 'biek', sold: false, locked: false, price: 80 };
    s[1] = { kind: 'gear', id: 'xitice', sold: false, locked: false, price: 60 };
    s[2] = { kind: 'gear', id: 'baowenbei', sold: false, locked: false, price: 60 };
    s[3] = { kind: 'gear', id: 'huw', sold: false, locked: false, price: 50 };
  });
  const buy = (i) => ev((idx) => { rgBuySlot(idx); return { n: ROG.run.gear.length, used: rgSlotsUsed(ROG.run), gold: ROG.run.gold, toast: ROG.toast && ROG.toast.text }; }, i);
  const b1 = await buy(0); const b2 = await buy(1); const b3 = await buy(2); const b4 = await buy(3);
  check('拳套 + 2 件装备：已用 2 格', b2.n === 2 && b2.used === 2, b2);
  check('拳套 + 买第 3 件 1 格装备：成功，3 / 3 格', b3.n === 3 && b3.used === 3, b3);
  check('3 / 3 后再买被拒，提示写明「装备最多 3 格」', b4.n === 3 && /装备槽不够（装备最多 3 格/.test(b4.toast || ''), b4.toast);

  // 3) 截图：小卖部（拳套 + 3 件装备 → 3/3；标题应显示「已用 3 / 3 格」，武器独立卡片）
  await ev(() => {
    const run = ROG.run;
    run.weapon = 'fist'; run.gold = 250; run.stars = 8;
    run.gear = [rgMakeGear(run, 'biek', 'gear'), rgMakeGear(run, 'xitice', 'gear'), rgMakeGear(run, 'baowenbei', 'gear')];
    run.gear[0].cheats = ['c_fist2'];
    rgApplyStats({ keepHp: true });
    rgBuildShop(ROG.shop.restIdx, false);
  });
  await wait(400);
  await shot('s-01-shop-fist-3of3');

  // 4) 三角尺（长描述） + 憋k憋 + 习题册 = 2/3 格
  await ev(() => {
    const run = ROG.run;
    run.weapon = 'tri';
    run.gear = [rgMakeGear(run, 'biek', 'gear'), rgMakeGear(run, 'xitice', 'gear')];
    run.gear[0].cheats = ['c_fist2'];
    run.bag = ['c_parry2', 'c_energy1'];
    rgApplyStats({ keepHp: true });
    rgBuildShop(ROG.shop.restIdx, true);
  });
  await wait(400);
  await shot('s-02-shop-tri-2of3');

  // 5) 教鞭 + 2 件装备，看武器卡长描述
  await ev(() => {
    const run = ROG.run;
    run.weapon = 'ruler';
    rgApplyStats({ keepHp: true });
  });
  await wait(350);
  await shot('s-03-shop-ruler-2of3');

  // 6) 开局选武器弹窗：不再出现「·X格」，改为名字 + 4 段连段
  await ev(() => { ROG.toast = null; ROG.toastT = 0; window.__rg.previewTitle(); }); await wait(450);
  await shot('s-04-title-weapons');

  // 7) 战斗内 HUD：教鞭 + 2 件装备 → 「装备 2 / 3 格」+ 武器行完整描述
  await ev(() => { window.__rg.start(1, 'ruler'); });
  await wait(400);
  await ev(() => window.__rg.pick(0));
  await waitFor(() => window.__rg.info().state === 'playing');
  await ev(() => {
    const run = window.__rg.runData();
    run.gear = [rgMakeGear(run, 'biek', 'gear'), rgMakeGear(run, 'xitice', 'gear')];
    run.gear[0].cheats = ['c_fist2'];
    rgApplyStats({ keepHp: true });
  });
  await wait(600);
  const hud = await ev(() => ({ weapon: ROG.run.weapon, used: rgSlotsUsed(ROG.run), gear: ROG.run.gear.length }));
  check('战斗中：教鞭 + 2 件装备 → 已用 2 / 3 格', hud.weapon === 'ruler' && hud.used === 2 && hud.gear === 2, hud);
  await shot('s-05-hud-ruler-2of3');

  check('无 console / page 报错', errors.length === 0, errors.slice(0, 5));
  const fails = results.filter(r => !r.ok);
  console.log('\n===== ' + (fails.length ? fails.length + ' FAILED' : 'ALL PASSED') + ' (' + results.length + ' checks) =====');
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
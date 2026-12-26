// v1.6 小抄系统测试（无头 Chromium）：node tools/v16-cheat-test.js
// 覆盖：3 槽基础 / 商店装备附带小抄概率 / 购买带上附带 / 买到即选中 / 镶入 / 替换（多张弹窗选择、1 张直换）/ 借你抄限制 / 合订本 / 截图
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'v16-shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function check(name, ok, extra) { if (ok) pass++; else fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); }
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(500);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); };

  // ---------- 1) 槽位规则 ----------
  const slotsInfo = await ev(() => {
    const out = {};
    out.huW = rgGearSlots({ id: 'huw', kind: 'gear', cheats: [] });
    out.honglingjin = rgGearSlots({ id: 'honglingjin', kind: 'gear', cheats: [] });
    out.seat = rgGearSlots({ id: 'sandao', kind: 'gear', cheats: [] });
    out.book = rgGearSlots({ id: 'fullpaper', kind: 'book', cheats: [] });
    out.bookCost = rgGearSlotCost({ id: 'fullpaper', kind: 'book', cheats: [] });
    out.cost3 = rgGearSlotCost({ id: 'sandao', kind: 'gear', cheats: [] });
    out.cost1 = rgGearSlotCost({ id: 'huw', kind: 'gear', cheats: [] });
    out.slot1 = rgGearSlots({ id: 'huw', kind: 'gear', cheats: ['c_slot'] });
    out.slot2multi = rgGearSlots({ id: 'honglingjin', kind: 'gear', cheats: ['c_slot'] });
    out.bookSlot = rgGearSlots({ id: 'fullpaper', kind: 'book', cheats: ['c_slot'] });
    out.blkBook = rgCheatSocketBlock({ id: 'fullpaper', kind: 'book', cheats: [] }, rgCheat('c_slot'));
    out.blkMulti = rgCheatSocketBlock({ id: 'honglingjin', kind: 'gear', cheats: [] }, rgCheat('c_slot'));
    out.blkOk = rgCheatSocketBlock({ id: 'huw', kind: 'gear', cheats: [] }, rgCheat('c_slot'));
    return out;
  });
  check('装备基础小抄槽统一 3（1/2/3 格装备 + 合订本）', slotsInfo.huW === 3 && slotsInfo.honglingjin === 3 && slotsInfo.seat === 3 && slotsInfo.book === 3, slotsInfo);
  check('装备槽占用仍按 def.slots（合订本 1 格 / 三道杠 3 格 / 护腕 1 格）', slotsInfo.bookCost === 1 && slotsInfo.cost3 === 3 && slotsInfo.cost1 === 1);
  check('「借你抄」只给 1 格小装备 +1 槽（多格/合订本不生效）', slotsInfo.slot1 === 4 && slotsInfo.slot2multi === 3 && slotsInfo.bookSlot === 3 && !!slotsInfo.blkBook && !!slotsInfo.blkMulti && slotsInfo.blkOk === null, slotsInfo);

  // ---------- 2) 附带小抄概率（4000 次） ----------
  const dist = await ev(() => {
    const fakeRun = { gear: [], bag: [], diff: 2, seed: 1, flags: {} };
    const counts = [0, 0, 0, 0]; let bad = 0, dup = 0, wrong = 0;
    for (let i = 0; i < 4000; i++) {
      const rng = rgRng(9000 + i * 13);
      const g = rgRollGear(fakeRun, 2, rng, []);
      if (!g) continue;
      const att = g.attached || [];
      counts[att.length]++;
      if (new Set(att).size !== att.length) dup++;
      for (const id of att) { const cd = rgCheat(id); if (!cd) bad++; if (cd && cd.r === 'wrong') wrong++; }
    }
    const tot = counts.reduce((a, b) => a + b, 0);
    return { counts, tot, n0: counts[0] / tot, n1: counts[1] / tot, n2: counts[2] / tot, n3: counts[3] / tot, bad, dup, wrong };
  });
  check('附着小抄数量分布 ≈ 0.50 / 0.35 / 0.10 / 0.05', dist.tot > 3000 && Math.abs(dist.n0 - 0.50) < 0.03 && Math.abs(dist.n1 - 0.35) < 0.03 && Math.abs(dist.n2 - 0.10) < 0.025 && Math.abs(dist.n3 - 0.05) < 0.02, dist);
  check('附着小抄都是合法小抄、不重复、不带错题', dist.bad === 0 && dist.dup === 0 && dist.wrong === 0, dist);

  // ---------- 3) 商店实机：买附带小抄的装备 → 装备带小抄 ----------
  await ev(() => { window.__rg.previewShop(); });
  await page.waitForTimeout(700);
  await shot('10-shop-with-icons');
  const buyGear = await ev(() => {
    const run = window.__rg.runData(), shop = ROG.shop;
    run.gear = []; run.bag = []; run.gold = 2000;
    shop.slots[0] = { kind: 'gear', id: 'huw', sold: false, locked: false, price: 50, attached: ['c_fist1', 'c_parry1'], special: false };
    shop.slots[1] = { kind: 'gear', id: 'honglingjin', sold: false, locked: false, price: 70, attached: ['c_energy2'], special: false };
    window.__rg.act('buy', 0); window.__rg.act('buy', 1);
    return { gear: window.__rg.gearInfo(), gold: run.gold, sold0: shop.slots[0].sold, att0: shop.slots[0].attached };
  });
  check('买到带附带小抄的装备 → 装备自带 2 张小抄（槽 2/3）', buyGear.gear.length === 2 && JSON.stringify(buyGear.gear[0].cheats) === '["c_fist1","c_parry1"]' && buyGear.gear[0].slots === 3, buyGear.gear[0]);
  check('买到带 1 张附带小抄的装备 → 装备带 1 张', JSON.stringify(buyGear.gear[1].cheats) === '["c_energy2"]' && buyGear.gold === 2000 - 50 - 70, buyGear.gear[1]);

  // ---------- 4) 买小抄 → 自动选中；镶入第 3 张；槽满后按钮变「替换」 ----------
  const buyCheat = await ev(() => {
    const run = window.__rg.runData(), shop = ROG.shop;
    shop.slots[2] = { kind: 'cheat', id: 'c_fist3', sold: false, locked: false, price: 60, special: false };
    window.__rg.act('buy', 2);
    return { bag: run.bag.slice(), sel: ROG.selCheat, gold: run.gold };
  });
  check('买到小抄 → 进书包并自动选中', buyCheat.bag.includes('c_fist3') && buyCheat.sel === buyCheat.bag.indexOf('c_fist3') && buyCheat.sel >= 0, buyCheat);
  await page.waitForTimeout(300);
  await shot('11-shop-selected-socket');
  const uid0 = buyGear.gear[0].uid;
  let hits1 = await ev(() => window.__rg.hits().map(h => h.fn));
  check('选中后装备行出现「镶入」按钮（护腕 2/3）', hits1.includes('socket'), hits1.filter(h => h === 'socket' || h === 'replace_pick'));
  await ev((u) => window.__rg.act('socket', u), uid0);
  let g1 = await ev(() => window.__rg.gearInfo()[0]);
  check('镶入成功 → 护腕 3/3', JSON.stringify(g1.cheats) === '["c_fist1","c_parry1","c_fist3"]' && g1.slots === 3, g1);

  // 再买一张 → 护腕满了 → 出现「替换」
  const buyCheat2 = await ev(() => {
    const run = window.__rg.runData(), shop = ROG.shop;
    shop.slots[3] = { kind: 'cheat', id: 'c_ult3', sold: false, locked: false, price: 120, special: false };
    window.__rg.act('buy', 3);
    return { bag: run.bag.slice(), sel: ROG.selCheat };
  });
  await page.waitForTimeout(350);
  await shot('12-shop-full-replace-btn');
  const btnState = await ev(() => ({ socket: window.__rg.hits().filter(h => h.fn === 'socket').map(h => h.a), repl: window.__rg.hits().filter(h => h.fn === 'replace_pick').map(h => h.a) }));
  check('护腕满槽 → 护腕行按钮变「替换」，未满的红领巾仍是「镶入」', btnState.repl.includes(uid0) && btnState.repl.length === 1 && btnState.socket.length === 1, btnState);

  // ---------- 5) 替换：多张 → 弹窗选换哪张 ----------
  await ev((u) => window.__rg.act('replace_pick', u), uid0);
  await page.waitForTimeout(400);
  await shot('13-replace-modal');
  const modal = await ev(() => ({ items: window.__rg.modalItems(), pick: ROG.modal && ROG.modal.pick }));
  check('替换弹窗：3 个槽位选项 + 算了（4 项）', modal.items && modal.items.length === 4 && modal.items[3].indexOf('算了') === 0 && modal.pick === true, modal.items);
  await ev(() => window.__rg.modalPick(1)); // 换下第 2 张 c_parry1
  await page.waitForTimeout(350);
  const afterRep = await ev(() => { const run = window.__rg.runData(); return { g: window.__rg.gearInfo()[0], bag: run.bag.slice(), sel: ROG.selCheat, modal: !!ROG.modal }; });
  check('替换第 2 张：槽位变 c_ult3、换下的 c_parry1 回书包、选中清空', JSON.stringify(afterRep.g.cheats) === '["c_fist1","c_ult3","c_fist3"]' && afterRep.bag.includes('c_parry1') && afterRep.sel === -1 && afterRep.modal === false, afterRep);

  // ---------- 6) 替换：只有 1 张 → 直接换（不弹窗） ----------
  const singleRep = await ev(() => {
    const run = window.__rg.runData();
    const g2 = run.gear[1]; // 红领巾 1 张
    run.bag.push('c_kick3');
    ROG.selCheat = run.bag.length - 1;
    window.__rg.act('replace_pick', g2.uid);
    return { cheats: window.__rg.gearInfo()[1].cheats, bag: run.bag.slice(), modal: !!ROG.modal, sel: ROG.selCheat };
  });
  check('只有 1 张小抄的装备 → 点替换直接换下（不弹窗），旧的回书包', JSON.stringify(singleRep.cheats) === '["c_kick3"]' && singleRep.bag.includes('c_energy2') && singleRep.modal === false && singleRep.sel === -1, singleRep);

  // ---------- 7) 「借你抄」：1 格小装备可镶（变 4 槽），多格装备/合订本被拒 ----------
  const slotRule = await ev(() => {
    const run = window.__rg.runData();
    window.__rg.grantGear('fengyoujing'); window.__rg.grantGear('huxi');
    run.gear.push(rgMakeGear(run, 'fullpaper', 'book'));
    const gs = window.__rg.gearInfo();
    const uFy = gs.find(g => g.id === 'fengyoujing').uid, uBw = gs.find(g => g.id === 'huxi').uid, uBk = gs.find(g => g.kind === 'book').uid;
    run.bag.push('c_slot'); ROG.selCheat = run.bag.length - 1; window.__rg.act('socket', uFy);
    const fy1 = window.__rg.gearInfo().find(g => g.uid === uFy);
    run.bag.push('c_slot'); ROG.selCheat = run.bag.length - 1; window.__rg.act('socket', uBw);
    const bw1 = window.__rg.gearInfo().find(g => g.uid === uBw);
    run.bag.push('c_slot'); ROG.selCheat = run.bag.length - 1; window.__rg.act('socket', uBk);
    const bk1 = window.__rg.gearInfo().find(g => g.uid === uBk);
    return { fy: fy1, bw: bw1, bk: bk1, toast: ROG.toast && ROG.toast.text };
  });
  check('「借你抄」镶进 1 格风油精 → 槽位变 4', slotRule.fy.slots === 4 && slotRule.fy.cheats.includes('c_slot'), { slots: slotRule.fy.slots, cheats: slotRule.fy.cheats });
  check('「借你抄」镶不进 2 格护膝 / 合订本', slotRule.bw.slots === 3 && !slotRule.bw.cheats.includes('c_slot') && slotRule.bk.slots === 3 && !slotRule.bk.cheats.includes('c_slot'), { bw: slotRule.bw.slots, bk: slotRule.bk.slots, bkCost: slotRule.bk.cost });

  // 背包超过 8 张时买入仍可见并选中
  const bagOver = await ev(() => {
    const run = window.__rg.runData(), shop = ROG.shop;
    run.bag = ['c_fist1','c_fist1','c_fist1','c_fist1','c_fist1','c_fist1','c_fist1','c_fist1'];
    shop.slots[0] = { kind: 'cheat', id: 'c_gold1', sold: false, locked: false, price: 30, special: false };
    window.__rg.act('buy', 0);
    return { len: run.bag.length, sel: ROG.selCheat, first: run.bag[0] };
  });
  check('书包 8 张以上时买到的小抄换到最前并选中（列表可见）', bagOver.len === 9 && bagOver.sel === 0 && bagOver.first === 'c_gold1', bagOver);
  await page.waitForTimeout(300);
  await shot('14-shop-bag-overflow');

  // 摊位弹窗（带 NPC 头像 + 选项图标）
  await ev(() => { const shop = ROG.shop; shop.slotDone = {}; window.__rg.openStall('xuewei'); });
  await page.waitForTimeout(350);
  await shot('15-stall-modal-npc');
  const stallModal = await ev(() => ({ t: ROG.modal && ROG.modal.title, npc: ROG.modal && ROG.modal.npc, n: (window.__rg.modalItems() || []).length }));
  check('摊位弹窗带 NPC 头像（学习委员 / 2 个选项）', stallModal.t === '学习委员' && stallModal.npc === 'xuewei' && stallModal.n === 2, stallModal);
  await ev(() => window.__rg.modalPick(0));
  await page.waitForTimeout(300);
  await shot('16-stall-pick-modal');
  const stallPick = await ev(() => ({ t: ROG.modal && ROG.modal.title, npc: ROG.modal && ROG.modal.npc, n: (window.__rg.modalItems() || []).length, ic: (ROG.modal && ROG.modal.items || []).filter(i => i.cheat).length }));
  check('学习委员「小抄升档」弹窗：带 NPC + 每条选项带小抄图标', stallPick.t === '小抄升档' && stallPick.npc === 'xuewei' && stallPick.n > 0 && stallPick.n === stallPick.ic, stallPick);
  await ev(() => { ROG.modal = null; });

  // 图标是否有绘制（程序化必画；贴图可选）
  const iconState = await ev(() => ({ icons: window.UI_ICONS ? Object.keys(window.UI_ICONS).length : 0 }));
  console.log('UI_ICONS count =', iconState.icons);

  check('无 console / page 报错', errors.length === 0, errors);
  console.log('\n===== v1.6 cheat test: ' + (fail ? 'FAILED ' : 'ALL PASSED ') + pass + '/' + (pass + fail) + ' =====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
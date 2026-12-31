// 手机触屏版功能测试（?touch=1，844x390 横屏）：node tools/rg-touch-test.js
const path = require('path');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/') + '?touch=1';
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  let pass = 0, fail = 0;
  const chk = (name, ok, extra) => { if (ok) { pass++; console.log('PASS ' + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); } else { fail++; console.log('FAIL ' + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const rect = await ev(() => { const r = canvas.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
  const toPage = (lx, ly) => ({ x: rect.l + lx / 1280 * rect.w, y: rect.t + ly / 720 * rect.h });
  const tapL = async (lx, ly) => { const p = toPage(lx, ly); await page.touchscreen.tap(p.x, p.y); };

  chk('触屏识别：touch-ui 开启、首页不显示摇杆', await ev(() => document.body.classList.contains('touch-ui') && !document.body.classList.contains('pad-on')));
  // 经典横版的触屏入口
  const classic = await ev(() => TITLE_UI.classicBtn);
  await tapL(classic.x + classic.w / 2, classic.y + classic.h / 2); await wait(500);
  chk('首页点「经典横版」打开弹窗', (await ev(() => game.titleModal)) === 'rogue');
  // 弹窗里小按钮的触屏热区已扩大（t_start 318x62 → h=66; t_alloc 23x30 → 39x46）
  const hp = await ev(() => { const hs = window.__rg.hits(); const st = hs.find(h => h.fn === 't_start'); const al = hs.find(h => h.fn === 't_alloc'); return { st: st && { w: st.w, h: st.h }, al: al && { w: al.w, h: al.h } }; });
  chk('触屏小按钮热区扩大', hp.st && hp.st.h >= 62 && hp.al && hp.al.w >= 39 && hp.al.h >= 44, hp);
  // 切天赋页并点一下 '+'（真实触摸，点偏一点也应命中）
  const tab = await ev(() => window.__rg.hits().find(h => h.fn === 't_tab' && h.a === 'talent'));
  await tapL(tab.x + tab.w / 2, tab.y + tab.h / 2); await wait(300);
  await ev(() => { window.__rg.prof().talentPoints = 2; });
  const al = await ev(() => window.__rg.hits().find(h => h.fn === 't_alloc' && h.a.d === 1));
  await tapL(al.x + 2, al.y + 2); // 点在扩大的热区边缘
  await wait(250);
  chk('触屏点天赋「+」热区边缘也能加点', (await ev(() => window.__rg.prof().talentAlloc.dizi || 0)) >= 1, await ev(() => window.__rg.prof().talentAlloc));
  // 开始轮回
  const st = await ev(() => window.__rg.hits().find(h => h.fn === 't_start'));
  await tapL(st.x + st.w / 2, st.y + st.h / 2); await wait(600);
  chk('点「开始轮回」进入三选一', (await ev(() => game.state)) === 'roguePick');
  const pk = await ev(() => window.__rg.hits().find(h => h.fn === 'pick'));
  await tapL(pk.x + pk.w / 2, pk.y + pk.h / 2); await wait(1200);
  chk('点卡片进入战斗', (await ev(() => window.__rg.info().state)) === 'playing');
  await wait(500);
  chk('战斗中虚拟按键显示', await ev(() => document.body.classList.contains('pad-on')));
  // 跳跃键已移除：右侧不再有「跳」，统一用摇杆上推跳跃
  const padBtns = await ev(() => Array.from(document.querySelectorAll('#pad .tb[data-act]')).map(b => b.dataset.act));
  chk('右侧「跳」键已移除（只保留摇杆上推跳跃）', !padBtns.includes('jump') && padBtns.includes('ult') && padBtns.includes('backstep') && padBtns.includes('punch'), padBtns);
  // 右侧按键互不重叠，也不压到摇杆 / 底部道具行
  const padOverlap = await ev(() => {
    const hit = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    const R = sel => document.querySelector(sel).getBoundingClientRect();
    const acts = ['ult', 'backstep', 'guard', 'punch', 'pickup'];
    const boxes = acts.map(a => [a, R('.tb[data-act="' + a + '"]')]);
    const bad = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (hit(boxes[i][1], boxes[j][1])) bad.push(boxes[i][0] + '+' + boxes[j][0]);
    const jz = R('#joy'), pc = R('#padC');
    boxes.forEach(([n, b]) => { if (hit(b, jz)) bad.push(n + '+joy'); if (hit(b, pc)) bad.push(n + '+padC'); });
    return bad;
  });
  chk('右侧按键排布不重叠（问号/闪/防/拳/拾 与 摇杆/道具行）', padOverlap.length === 0, padOverlap);
  // 问号大招键：未满能量 → 内圈进度环 + 百分比；满能量 → 金色渐变 + 光晕 + 呼吸/扫光动画 + 「就绪!」
  const ultLow = await ev(() => { player.energy = 40; if (typeof updatePadUI === 'function') updatePadUI(); const el = document.querySelector('.tb[data-act="ult"]'); return { cls: el.className, lab: el.querySelector('.ult-lab').textContent, p: el.style.getPropertyValue('--ult-p') }; });
  await wait(120);
  const ultHigh = await ev(() => {
    player.energy = player.maxEnergy; if (typeof updatePadUI === 'function') updatePadUI();
    const el = document.querySelector('.tb[data-act="ult"]'); const cs = getComputedStyle(el);
    return { cls: el.className, lab: el.querySelector('.ult-lab').textContent, p: el.style.getPropertyValue('--ult-p'), anim: cs.animationName, bg: cs.backgroundImage, shadow: cs.boxShadow };
  });
  chk('问号键未满能量时显示进度百分比（无就绪高亮）', !/ult-ready/.test(ultLow.cls) && ultLow.lab === '40%' && ultLow.p === '40%', ultLow);
  chk('能量满 → 问号键金色就绪态：金色渐变 + 光晕 + 呼吸/扫光动画 + 「就绪!」', /ult-ready/.test(ultHigh.cls) && ultHigh.lab === '就绪!' && ultHigh.p === '100%' && /ultBreathe/.test(ultHigh.anim) && /gradient/.test(ultHigh.bg) && ultHigh.shadow !== 'none', { cls: ultHigh.cls, lab: ultHigh.lab, p: ultHigh.p, anim: ultHigh.anim });
  await ev(() => { player.energy = 0; if (typeof updatePadUI === 'function') updatePadUI(); });
  await wait(80);
  // 摇杆：按住右移 → 松开
  const joyR = await ev(() => { const r = document.getElementById('joy').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
  const x0 = await ev(() => player.x);
  await ev(([x, y]) => { const z = document.getElementById('joyZone'); z.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 51, pointerType: 'touch', clientX: x, clientY: y })); z.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 51, pointerType: 'touch', clientX: x + 40, clientY: y })); }, [joyR.x, joyR.y]);
  await wait(500);
  const x1 = await ev(() => player.x);
  const dirR = await ev(() => ({ right: !!input.keys.right, left: !!input.keys.left }));
  await ev(([x, y]) => { const z = document.getElementById('joyZone'); z.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 51, pointerType: 'touch', clientX: x + 40, clientY: y })); }, [joyR.x, joyR.y]);
  await wait(150);
  const dirOff = await ev(() => ({ right: !!input.keys.right, left: !!input.keys.left }));
  chk('摇杆右推 → right 按下并向右移动', dirR.right && x1 > x0 + 5, { x0: Math.round(x0), x1: Math.round(x1), dirR });
  chk('摇杆松开 → 方向键释放', !dirOff.right && !dirOff.left, dirOff);
  // 摇杆上推 → 跳跃键触发
  await ev(([x, y]) => { const z = document.getElementById('joyZone'); z.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 52, pointerType: 'touch', clientX: x, clientY: y })); z.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 52, pointerType: 'touch', clientX: x, clientY: y - 40 })); }, [joyR.x, joyR.y]);
  await wait(120);
  const upJump = await ev(() => !!input.keys.jump || !!input.just.jump || (player && player.vy < 0) || (player && !player.onGround));
  await ev(([x, y]) => { const z = document.getElementById('joyZone'); z.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 52, pointerType: 'touch', clientX: x, clientY: y - 40 })); }, [joyR.x, joyR.y]);
  chk('摇杆上推触发跳跃', upJump, upJump);
  await wait(300);
  // 等落地再测拳
  for (let k = 0; k < 40; k++) { const ok = await ev(() => player && (player.onGround || player.state === 'idle')); if (ok) break; await wait(100); }
  await wait(250);
  // 拳键：真实 pointerdown
  const beforePunch = await ev(() => ({ attacks: (window.__rg.dbg() || {}).attacks || 0, state: player.state }));
  await ev(() => { const b = document.querySelector('.tb[data-act="punch"]'); const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 61, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); });
  let hitAtk = false, atkSeen = '';
  for (let k = 0; k < 10 && !hitAtk; k++) { await wait(50); const s = await ev(() => ({ state: player.state, keys: !!input.keys.punch })); atkSeen += s.state + ','; if (s.state === 'punch' || s.state === 'kick' || s.state === 'punch2' || s.state === 'punch3') hitAtk = true; }
  await ev(() => { const b = document.querySelector('.tb[data-act="punch"]'); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 61, pointerType: 'touch' })); });
  chk('点「拳」触发攻击', hitAtk, atkSeen);
  await wait(500);
  // 主动装备：憋k憋 出现在 #padGear，并能点按释放
  await ev(() => { const run = window.__rg.runData(); run.gear = [rgMakeGear(run, 'biek', 'gear')]; });
  await wait(350);
  const gearInfo = await ev(() => { const el = document.querySelector('#padGear .tb-gear[data-gear="0"]'); const r = el.getBoundingClientRect(); const inC = !!el.closest('#padC'); return { show: el.style.display, cls: el.className, inGearRow: !!el.closest('#padGear'), inC, rect: { x: r.x, y: r.y, w: r.width, h: r.height } }; });
  chk('主动装备键常驻在 #padGear、不再挤在道具行', gearInfo.inGearRow && !gearInfo.inC && gearInfo.show === '', gearInfo);
  chk('主动装备就绪态高亮', /g-ready/.test(gearInfo.cls), gearInfo.cls);
  // 检查装备键和道具键、拾取键不重叠
  const overlap = await ev(() => {
    const R = sel => document.querySelector(sel).getBoundingClientRect();
    const hit = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    const g = R('#padGear .tb-gear[data-gear="0"]'), pc = R('#padC'), pu = R('.tb[data-act="pickup"]');
    return { gearVsPadC: hit(g, pc), gearVsPickup: hit(g, pu), padCvsPickup: hit(pc, pu) };
  });
  chk('装备键与道具键 / 拾取键不重叠', !overlap.gearVsPadC && !overlap.gearVsPickup && !overlap.padCvsPickup, overlap);
  const gr = gearInfo.rect;
  await page.touchscreen.tap(gr.x + gr.w / 2, gr.y + gr.h / 2);
  await wait(300);
  const act = await ev(() => ({ left: ROG.gearActive.biek ? ROG.gearActive.biek.left : 0, cls: document.querySelector('#padGear .tb-gear[data-gear="0"]').className, txt: document.querySelector('#padGear .tb-gear[data-gear="0"] span').textContent }));
  chk('点按 Z 主动装备 → 憋k憋生效并显示剩余时间', act.left > 4 && /g-on/.test(act.cls) && /s$/.test(act.txt), act);
  // 3 个主动装备并排也不与拾取/道具重叠
  await ev(() => { const run = window.__rg.runData(); run.gear = [rgMakeGear(run, 'biek', 'gear'), rgMakeGear(run, 'biek', 'gear'), rgMakeGear(run, 'biek', 'gear')].map((g, i) => Object.assign(g, { uid: 'tt' + i })); });
  await wait(350);
  const overlap3 = await ev(() => {
    const R = sel => document.querySelector(sel).getBoundingClientRect();
    const hit = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    const gs = Array.from(document.querySelectorAll('#padGear .tb-gear')).map(e => e.getBoundingClientRect());
    const pc = R('#padC'), pu = R('.tb[data-act="pickup"]'), jz = R('#joy');
    let bad = 0;
    gs.forEach(g => { if (hit(g, pc) || hit(g, pu) || hit(g, jz)) bad++; });
    return { bad, shown: gs.length };
  });
  chk('3 个主动装备键排布不与道具行/拾取/摇杆重叠', overlap3.bad === 0, overlap3);
  // 暂停键 → 暂停界面 → 点屏幕继续
  await ev(() => { const b = document.querySelector('.tb[data-act="pause"]'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 71, pointerType: 'touch' })); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 71, pointerType: 'touch' })); });
  await wait(300);
  const paused1 = await ev(() => ({ paused: !!game.paused, padOn: document.body.classList.contains('pad-on') }));
  chk('点「暂停」→ 暂停且隐藏按键', paused1.paused && !paused1.padOn, paused1);
  await tapL(640, 360); await wait(400);
  const paused2 = await ev(() => ({ paused: !!game.paused, state: game.state }));
  chk('暂停时点屏幕 → 继续战斗', !paused2.paused, paused2);
  // 进入小卖部：触屏点「购买」应可买（带热区）
  await ev(() => { const run = window.__rg.runData(); run.gear = []; run.gold = 600; window.__rg.enterRest(0); }); await wait(500);
  const shopState = await ev(() => ({ state: game.state, padOn: document.body.classList.contains('pad-on'), hits: window.__rg.hits().filter(h => h.fn === 'buy').length }));
  chk('小卖部隐藏按键、可点货架', shopState.state === 'rogueShop' && !shopState.padOn && shopState.hits > 0, shopState);
  const buyH = await ev(() => { const g = window.__rg.runData().gold; const hs = window.__rg.hits().filter(h => h.fn === 'buy' && !h.disabled); if (!hs.length) return null; const b = hs[0]; const s = ROG.shop.slots[b.a]; return { x: b.x, y: b.y, w: b.w, h: b.h, idx: b.a, price: s.price, gold: g }; });
  if (buyH) {
    const gearBefore = await ev(() => window.__rg.runData().gear.length + window.__rg.runData().bag.length);
    await tapL(buyH.x + buyH.w / 2 + (buyH.w / 2 - 3), buyH.y + buyH.h / 2); // 点在按钮右边缘（原按钮外 0px / 热区内）
    await wait(400);
    const after = await ev(() => ({ gold: window.__rg.runData().gold, n: window.__rg.runData().gear.length + window.__rg.runData().bag.length }));
    chk('触屏点「购买」（边缘）可成交', after.gold === buyH.gold - buyH.price && after.n === gearBefore + 1, { before: buyH.gold, after: after.gold, price: buyH.price });
  }
  // 小卖部点「上课铃响 · 出发」→ 回到战斗并恢复按键
  const go = await ev(() => window.__rg.hits().find(h => h.fn === 'next'));
  if (go) {
    await tapL(go.x + go.w / 2, go.y + go.h / 2); await wait(1000);
    const stt = await ev(() => ({ state: window.__rg.info().state, padOn: document.body.classList.contains('pad-on') }));
    chk('点「出发」回到战斗并恢复虚拟按键', stt.state === 'playing' && stt.padOn, stt);
  } else { chk('找到「出发」按钮', false); }
  chk('无 console / page 报错', errors.length === 0, errors);
  console.log('\n===== ' + (fail ? 'FAILED ' : 'ALL PASSED ') + pass + '/' + (pass + fail) + ' =====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
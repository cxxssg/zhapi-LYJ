// 本轮验收测试：酒 Buff 重做 / 问号特写 / 憋k憋 主动装备 / 3 个主动键位
const path = require('path');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  const wait = ms => page.waitForTimeout(ms);
  const waitFor = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await wait(150); } return false; };

  await page.evaluate(() => window.__rg.start(1, 'fist'));
  await wait(350);
  await page.evaluate(() => window.__rg.pick(0));
  await waitFor(() => window.__rg.info().state === 'playing');
  await wait(400);

  const r = await page.evaluate(() => {
    const out = {};
    game.paused = true;
    try { window.clearTimeout(); } catch (e) {}
    // 清场：放一个血厚的木桩小怪
    for (const e of enemies) e.dead = true;
    enemies.length = 0;
    const dummy = spawnEnemy('juanwang', 620);
    dummy.hp = 99999; dummy.maxHp = 99999; dummy.invincibleTimer = 0; dummy.attack = null;
    const resetP = () => {
      player.dead = false; player.state = 'idle'; player.stateTime = 0; player.vx = 0; player.vy = 0; player.grounded = true; player.y = FLOOR_Y;
      player.x = 400; player.facing = 1; player.invuln = 0; player.iframeSource = null; player.ult = null; player.hp = player.maxHp;
      player.bufferedPunch = false; player.attackHitDone = true; player.backstepCooldown = 0; player.lastHurtAt = -99;
      player.buffs.corona.t = 0; player.buffs.kaoliang.t = 0; player.buffs.kaoliang.atk = 0;
      game.cutin = null; game.hitstop = 0; game.slowmo = 0; comboCount = 0;
    };
    resetP();
    // ---- A. 无 buff 大招不触发「莫名」特写 ----
    player.energy = player.maxEnergy;
    tryUlt();
    out.noBuffCutin = game.cutin ? game.cutin.kind : null;
    out.noBuffCost = Math.round(player.maxEnergy - player.energy);
    resetP();
    // ---- B. 金门高粱：耗能减半 + 特写 + 增伤 ----
    player.buffs.kaoliang.t = 14;
    out.ultCostWithK = Math.round(ultCostNow(PCFG()));
    player.energy = player.maxEnergy;
    tryUlt();
    out.kCutin = game.cutin ? game.cutin.kind : null;
    out.kCost = Math.round(player.maxEnergy - player.energy);
    resetP();
    player.buffs.kaoliang.t = 14;
    dummy.hp = 99999; dummy.invincibleTimer = 0; dummy.attack = null;
    out.dmgKnormal = hitEnemy(dummy, 10, { fromPlayerAttack: true, noEnergy: true });
    dummy.hp = 99999; dummy.invincibleTimer = 0; dummy.attack = null;
    out.dmgKult = hitEnemy(dummy, 10, { fromUlt: true, noEnergy: true });
    player.buffs.kaoliang.t = 0;
    dummy.hp = 99999; dummy.invincibleTimer = 0; dummy.attack = null;
    out.dmgNormal = hitEnemy(dummy, 10, { fromPlayerAttack: true, noEnergy: true });
    dummy.hp = 99999; dummy.invincibleTimer = 0; dummy.attack = null;
    out.dmgUltPlain = hitEnemy(dummy, 10, { fromUlt: true, noEnergy: true });
    // 高粱不足 50 能量也能放大招（耗能减半）
    resetP(); player.buffs.kaoliang.t = 14; player.energy = 60;
    tryUlt();
    out.kUltAt60 = player.state === 'ult' ? Math.round(player.energy) : -1;
    resetP();

    // ---- C. 科罗娜：×1.5 移速 / 攻速、闪避更远、无敌帧更长、不再自动精防 ----
    player.buffs.corona.t = 14;
    out.coronaMuls = [coronaSpeedMul(), coronaAtkSpeedMul(), coronaIframeAdd()];
    startPunch(0, false); out.punchDurK = +player.stateDur.toFixed(3);
    resetP(); player.buffs.corona.t = 14;
    tryBackstep(); out.bsInvulnK = +player.invuln.toFixed(3);
    const x0 = player.x; for (let i = 0; i < 10; i++) updatePlayer(0.01); out.bsDistK = +(x0 - player.x).toFixed(1);
    resetP();
    startPunch(0, false); out.punchDurPlain = +player.stateDur.toFixed(3);
    resetP(); tryBackstep(); out.bsInvulnPlain = +player.invuln.toFixed(3);
    const x1 = player.x; for (let i = 0; i < 10; i++) updatePlayer(0.01); out.bsDistPlain = +(x1 - player.x).toFixed(1);
    resetP(); player.buffs.corona.t = 14; player.hp = 80; player.invuln = 0;
    const pr = resolvePlayerHit(20, { x: player.x + 100, uid: 501 }, { red: false, attackId: 'auto_t', kb: 0 });
    out.coronaAutoParry = pr + ':' + Math.round(80 - player.hp);
    resetP();

    // ---- D. 满血 / 满蓝才触发 ----
    player.hp = player.maxHp - 10; out.wdpBeerLow = willDrinkTriggerOver('beer');
    player.hp = player.maxHp; out.wdpBeerFull = willDrinkTriggerOver('beer');
    player.energy = player.maxEnergy - 1; out.wdpBaiLow = willDrinkTriggerOver('baijiu');
    player.energy = player.maxEnergy; out.wdpBaiFull = willDrinkTriggerOver('baijiu');
    resetP(); player.hp = player.maxHp - 10; applyPickupEffect('beer');
    out.lowBeer = { hp: Math.round(player.hp), corona: player.buffs.corona.t };
    resetP(); player.hp = player.maxHp; applyPickupEffect('beer');
    out.fullBeer = { corona: player.buffs.corona.t, cutin: game.cutin ? game.cutin.kind : null };
    // 续杯：已有科罗娜时满血再喝 → 14 + 10 = 24（上限 24）
    applyPickupEffect('beer'); out.fullBeerStack = player.buffs.corona.t;
    resetP(); player.energy = player.maxEnergy - 5; applyPickupEffect('baijiu');
    out.lowBai = { energy: Math.round(player.energy), k: player.buffs.kaoliang.t };
    resetP(); player.energy = player.maxEnergy; applyPickupEffect('baijiu');
    out.fullBai = { k: player.buffs.kaoliang.t, cutin: game.cutin ? game.cutin.kind : null };
    resetP();

    // ---- E. 憋k憋 主动装备 ----
    const run = ROG.run;
    run.gear.length = 0; run.weapon = 'fist'; ROG.gearActive = {};
    rgApplyStats({ keepHp: true });
    out.grant = window.__rg.grantGear('biek');
    out.actSlots = rgActiveSlots().map((a, i) => a.def.name + ':' + RG_ACTIVE_KEYS[i]);
    resetP();
    input.just.gear1 = true; processPlayerActions(); input.just.gear1 = false;
    const st = ROG.gearActive.biek;
    out.afterZ = { left: +st.left.toFixed(2), cd: +st.cd.toFixed(2), uses: st.uses, bieb: hasBiebBuff() };
    // 冷却中再按无效
    st.left = 0; const uses0 = st.uses;
    const rc = rgUseActiveGear(0);
    out.cdBlock = { rc, usesSame: st.uses === uses0, left0: st.left };
    // 使用次数衰减：6 → 5 → 4 → 3 → 2 → 1 → 1 → 1
    const seq = [6];
    for (let i = 0; i < 7; i++) { st.left = 0; st.cd = 0; resetP(); rgUseActiveGear(0); seq.push(+st.left.toFixed(1)); }
    out.durSeq = seq;
    // 重新开一次 6 秒的
    st.left = 0; st.cd = 0; st.uses = 0; resetP(); rgUseActiveGear(0);
    const mkAtk = uid => ({ x: player.x + 90, uid, isBoss: false });
    const testHit = (dmg, opts, uid) => {
      resetP(); st.left = 6; st.cd = 6;
      const atk = mkAtk(uid);
      const scaled = rgScaleEnemyDmg(dmg, atk);
      const hp0 = player.hp = 1000; player.maxHp = 1000;
      player.state = 'punch'; player.stateTime = 0;
      const res = resolvePlayerHit(dmg, atk, opts);
      return { res, drop: Math.round(hp0 - player.hp), scaled: Math.round(scaled), state: player.state };
    };
    out.biebRed = testHit(100, { red: true, attackId: 'b_red' }, 601);
    out.biebProj = testHit(100, { red: false, projectile: { r: 8 }, attackId: 'b_proj' }, 602);
    out.biebWhite = testHit(50, { red: false, attackId: 'b_white' }, 603);
    // 憋壳期间大招不被打断（state 保持 ult）；喝道具不被打断（state 保持 item）
    resetP(); st.left = 6; st.cd = 6; player.state = 'ult';
    let rr = resolvePlayerHit(50, mkAtk(604), { red: true, attackId: 'b_ult' }); out.biebUltState = rr + ':' + player.state;
    resetP(); st.left = 6; st.cd = 6; player.state = 'item'; player.itemKind = 'beer'; player.itemSlot = 0;
    rr = resolvePlayerHit(50, mkAtk(605), { red: true, attackId: 'b_item' }); out.biebItemState = rr + ':' + player.state + ':' + player.itemKind;
    // 憋壳结束（left=0）后红招恢复 100% 伤害并打断
    resetP(); st.left = 0; st.cd = 6; player.state = 'punch'; player.hp = player.maxHp = 1000;
    const atkEnd = mkAtk(606); const scEnd = rgScaleEnemyDmg(100, atkEnd);
    rr = resolvePlayerHit(100, atkEnd, { red: true, attackId: 'b_end' });
    out.biebEnd = { res: rr, drop: Math.round(1000 - player.hp), scaled: Math.round(scEnd), state: player.state };
    resetP(); st.left = 0; st.cd = 0;
    // 试炼场 tick：left / cd 随时间递减
    st.left = 2; st.cd = 5;
    rgTickCommon(1.0);
    out.tick = { left: +st.left.toFixed(2), cd: +st.cd.toFixed(2) };
    st.left = 0; st.cd = 0;

    // ---- F. 杂项 ----
    out.biekDef = (() => { const d = rgGearDef('biek'); return { name: d.name, price: d.price, slots: d.slots, ch: d.ch, desc: d.desc, lore: d.lore, active: d.active }; })();
    out.lvTexts = RG_INSIGHTS.filter(i => ['qianbei', 'jiabing'].includes(i.id)).map(i => i.lv[3]);
    out.gearCount = RG_GEAR.length;
    out.ultCostClassic = ultCostNow(CFG.player);
    return out;
  });
  await wait(300);

  let pass = 0, fail = 0;
  const chk = (name, cond, info) => { if (cond) { pass++; console.log('PASS ' + name + (info !== undefined ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : '')); } else { fail++; console.log('FAIL ' + name + '  ' + JSON.stringify(info)); } };
  console.log(JSON.stringify(r, null, 0));
  chk('A1 普通大招不触发特写', r.noBuffCutin === null, r.noBuffCutin);
  chk('A2 普通大招耗能 100', r.noBuffCost === 100, r.noBuffCost);
  chk('B1 高粱下大招耗能 50', r.ultCostWithK === 50, r.ultCostWithK);
  chk('B2 高粱下大招触发「莫名」特写', r.kCutin === 'ult', r.kCutin);
  chk('B3 高粱大招只扣 50 能量', r.kCost === 50, r.kCost);
  chk('B4 高粱普通攻击 ×1.5 (10→15)', r.dmgKnormal === 15, r.dmgKnormal);
  chk('B5 高粱大招伤害 ×1.5×1.5 (10→23)', r.dmgKult === 23, r.dmgKult);
  chk('B6 无 buff 普通攻击 10', r.dmgNormal === 10, r.dmgNormal);
  chk('B7 无 buff 大招 10', r.dmgUltPlain === 10, r.dmgUltPlain);
  chk('B8 高粱 60 能量可放大招且剩 10', r.kUltAt60 === 10, r.kUltAt60);
  chk('C1 科罗娜倍率 1.5/1.5/0.12', r.coronaMuls[0] === 1.5 && r.coronaMuls[1] === 1.5 && Math.abs(r.coronaMuls[2] - 0.12) < 1e-6, r.coronaMuls);
  chk('C2 科罗娜拳法攻速 ×1.5 (0.27→0.18)', r.punchDurK === 0.18 && r.punchDurPlain === 0.27, [r.punchDurK, r.punchDurPlain]);
  chk('C3 科罗娜后撤步无敌帧变长 0.22→0.34', r.bsInvulnK === 0.34 && r.bsInvulnPlain === 0.22, [r.bsInvulnK, r.bsInvulnPlain]);
  chk('C4 科罗娜后撤步更远 (×1.35)', Math.abs(r.bsDistK - r.bsDistPlain * 1.35) < 1.5 && r.bsDistK > r.bsDistPlain, [r.bsDistK, r.bsDistPlain]);
  chk('C5 科罗娜不再自动精防', r.coronaAutoParry === 'hit:20', r.coronaAutoParry);
  chk('D1 非满血不触发 / 满血触发', r.wdpBeerLow === false && r.wdpBeerFull === true, [r.wdpBeerLow, r.wdpBeerFull]);
  chk('D2 非满蓝不触发 / 满蓝触发', r.wdpBaiLow === false && r.wdpBaiFull === true, [r.wdpBaiLow, r.wdpBaiFull]);
  chk('D3 不满血喝扎啤只回血不给 buff', r.lowBeer.hp === 100 && r.lowBeer.corona === 0, r.lowBeer);
  chk('D4 满血喝扎啤 → 科罗娜 14s + cutin', r.fullBeer.corona === 14 && r.fullBeer.cutin === 'corona', r.fullBeer);
  chk('D5 科罗娜续杯到 24s 上限', r.fullBeerStack === 24, r.fullBeerStack);
  chk('D6 不满蓝喝白酒只回蓝不给 buff', r.lowBai.energy === 100 && r.lowBai.k === 0, r.lowBai);
  chk('D7 满蓝喝白酒 → 金门高粱 14s + cutin', r.fullBai.k === 14 && r.fullBai.cutin === 'kaoliang', r.fullBai);
  chk('E1 获得憋k憋并占 Z 键位', r.grant === true && r.actSlots.length === 1 && r.actSlots[0].indexOf(':Z') > 0, r.actSlots);
  chk('E2 按 Z 释放 6 秒憋壳，冷却 16', r.afterZ.left === 6 && r.afterZ.cd === 16 && r.afterZ.uses === 1 && r.afterZ.bieb === true, r.afterZ);
  chk('E3 冷却中/生效中不能再按', r.cdBlock.rc === false && r.cdBlock.usesSame === true, r.cdBlock);
  chk('E4 持续时间逐次 -1 最低 1 秒', JSON.stringify(r.durSeq) === JSON.stringify([6, 5, 4, 3, 2, 1, 1, 1]), r.durSeq);
  chk('E5 红光伤害 -90% 且不打断', r.biebRed.res === 'hit' && r.biebRed.drop === Math.max(1, Math.round(r.biebRed.scaled * 0.1)) && r.biebRed.state === 'punch', r.biebRed);
  chk('E6 远程道具伤害 -90% 且不打断', r.biebProj.res === 'hit' && r.biebProj.drop === Math.max(1, Math.round(r.biebProj.scaled * 0.1)) && r.biebProj.state === 'punch', r.biebProj);
  chk('E7 白招不减伤但也不打断', r.biebWhite.res === 'hit' && r.biebWhite.drop === r.biebWhite.scaled && r.biebWhite.state === 'punch', r.biebWhite);
  chk('E8 憋壳期间大招不被红招打断', r.biebUltState === 'ignored:ult', r.biebUltState);
  chk('E9 憋壳期间喝道具不被打断', r.biebItemState === 'hit:item:beer', r.biebItemState);
  chk('E10 憋壳结束后红招恢复全额并打断', r.biebEnd.res === 'hit' && r.biebEnd.drop === r.biebEnd.scaled && r.biebEnd.state === 'hurt', r.biebEnd);
  chk('E11 生效 / 冷却随时间递减', r.tick.left === 1 && r.tick.cd === 4, r.tick);
  chk('F1 装备定义完整（名称/价格/描述/来历文本）', r.biekDef.name === '憋k憋' && r.biekDef.price === 80 && r.biekDef.slots === 1 && r.biekDef.lore.indexOf('faker之力') > 0 && r.biekDef.desc.indexOf('[Z]') >= 0, r.biekDef);
  chk('F2 千杯不醉 / 加冰 文案已同步', r.lvTexts[0].indexOf('续杯') >= 0 && r.lvTexts[1].indexOf('能量') >= 0, r.lvTexts);
  chk('F3 装备总数 15（新增 1）', r.gearCount === 15, r.gearCount);
  chk('F4 经典模式大招 100 能量', r.ultCostClassic === 100, r.ultCostClassic);
  chk('无 console / page 报错', errors.length === 0, errors);

  console.log('\n===== ' + (fail ? 'FAILED' : 'ALL PASSED') + ' ' + pass + '/' + (pass + fail) + ' =====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
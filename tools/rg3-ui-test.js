// RG3 画面和交互回归。只在独立上下文中用测试接口构造满背包、扩容天赋等边界状态。
// 正常开局和无跳关战斗流程另见 rg3-playthrough.js。
const { chromium } = require('playwright-core');
const path = require('node:path'),
  fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const url = pathToFileURL(path.resolve(__dirname, '..', '下课别走.html')).href;
const { CHROME, OUT } = process.env;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const errors = [];
async function verify(browser, touch) {
  const name = touch ? 'mobile' : 'desktop';
  const page = await browser.newPage({
    viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 2 : 1,
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().startsWith('http')) errors.push(r.url().slice(0, 90));
  });
  await page.goto(url);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (fn) => page.waitForFunction(fn, null, { timeout: 7000 });
  const shot = async (id) => {
    if (OUT) await page.screenshot({ path: path.join(OUT, name + '-' + id + '.jpg'), quality: 92 });
  };
  const click = async ({ x, y, w = 0, h = 0 }) => {
    const bounds = await page.locator('#game').boundingBox();
    const cx = bounds.x + ((x + w / 2) * bounds.width) / 1280,
      cy = bounds.y + ((y + h / 2) * bounds.height) / 720;
    if (touch) await page.touchscreen.tap(cx, cy);
    else await page.mouse.click(cx, cy);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  const ui = (fn) => ev(fn).then(click);
  await wait(() => window.__xkbz?.bootDone() && BOOT.fadeIn <= 0);
  await shot('title');
  assert(await ev(() => {
    const { mainBtn, classicBtn } = TITLE_UI;
    return RG3.titleBtn === mainBtn && mainBtn.y + mainBtn.h < classicBtn.y;
  }), '2.5D 主入口和实际触控区应在经典横版上方');
  const selected = () => RG3.active && RG3.G.screen === 'select' && !__xkbz.game.titleModal;
  const title = () => !RG3.active && !__xkbz.game.titleModal && __xkbz.game.state === 'title';
  const classic = () => !RG3.active && __xkbz.game.titleModal === 'rogue' &&
    __rg.hits().some(h => h.fn === 't_start');
  if (!touch) {
    for (const key of ['Enter', 'NumpadEnter', '2']) {
      await page.keyboard.press(key);
      await wait(selected);
      await page.keyboard.press('Escape');
      await wait(title);
    }
    await page.keyboard.press('1');
    await wait(classic);
    await page.keyboard.press('Escape');
    await wait(title);
  }
  await ui(() => TITLE_UI.classicBtn);
  await wait(classic);
  await shot('classic');
  await ui(() => __rg.hits().find(h => h.fn === 't_close'));
  await wait(title);
  await ui(() => TITLE_UI.rosterBtn);
  await wait(() => __xkbz.game.titleModal === 'roster' && !RG3.active);
  if (!touch) {
    await page.keyboard.press('2');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert(await ev(() => !RG3.active && __xkbz.game.titleModal === 'roster'));
  }
  await ui(() => ROSTER_MODAL_UI.closeBtn);
  await wait(title);
  await ui(() => TITLE_UI.controlsBtn);
  await wait(() => __xkbz.game.titleModal === 'controls' && !RG3.active);
  await ui(() => CONTROLS_MODAL_UI.okBtn);
  await wait(title);
  await ui(() => RG3.titleBtn);
  await wait(selected);
  await ui(() => RG3.UI.selBack);
  await wait(title);
  await ui(() => RG3.titleBtn);
  await wait(selected);
  console.log('PASS', name, '新版默认入口、经典横版、换装和帮助独立，返回后可再次选人');
  await shot('select');
  if (!touch) {
    await page.keyboard.press('h');
    await wait(() => RG3.G.hardExam);
  } else {
    await ui(() => RG3.UI.examBtn);
    await wait(() => RG3.G.hardExam);
  }
  await ui(() => RG3.UI.examBtn);
  await wait(() => !RG3.G.hardExam);
  assert.equal(await ev(() => RG3.G.screen), 'select');
  console.log('PASS', name, '选择考试难度与恢复普通模式');
  await ui(() => RG3.UI.book);
  await wait(() => RG3.G.handbook && RG3.UI.bookLinks?.length);
  const book = (id) => ev((id) => RG3.UI.bookLinks.find((b) => b.id === id), id).then(click);
  await book('match');
  await wait(() => RG3.G.handbook?.tab === 1);
  await book('freeze');
  const still = await ev(() => RG3.G.handbook.time);
  await page.waitForTimeout(100);
  assert.equal(await ev(() => RG3.G.handbook.time), still);
  await book('frame');
  assert((await ev(() => RG3.G.handbook.time)) > still);
  await book('next');
  await shot('opponents');
  await book('rooms');
  await book('next');
  await shot('handbook');
  await book('close');
  await wait(() => !RG3.G.handbook);
  await ui(() => RG3.UI.codexSelBtn);
  await wait(() => RG3.G.codexOpen);
  await click({ x: 475, y: 115 });
  await wait(() => RG3.G.codex.tab === 2);
  await shot('guide');
  if (touch) await click({ x: 1140, y: 76 });
  else await page.keyboard.press('Escape');
  await wait(() => RG3.active && !RG3.G.codexOpen && RG3.G.screen === 'select');

  if (!touch) {
    const measured = await ev(() => {
      const { G, UI } = RG3,
        start = G.t;
      const c = document.getElementById('game').getContext('2d'),
        draw = c.drawImage;
      const frames = new Map();
      for (const card of UI.selCards) {
        const actor = SPR.actors[card.id],
          keys = actor.clips.idle.keys;
        for (const key of keys) frames.set(actor.imgs[key], { card, key });
      }
      const seen = new Set(),
        clipped = [];
      c.drawImage = function (img, x, y, w, h) {
        if (frames.has(img) && !seen.has(img)) {
          const { card, key } = frames.get(img);
          const surface = document.createElement('canvas');
          const iw = (surface.width = img.width),
            ih = (surface.height = img.height);
          const ctx = surface.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, iw, ih).data;
          let first = ih,
            last = 0;
          for (let i = 3; i < data.length; i += 4)
            if (data[i] > 40) {
              const row = Math.floor(i / (4 * iw));
              first = Math.min(first, row);
              last = Math.max(last, row);
            }
          if (y + (h * first) / ih < card.y + 24 || y + (h * (last + 1)) / ih > card.y + 238)
            clipped.push(card.id + ' ' + key);
          seen.add(img);
        }
        return draw.apply(this, arguments);
      };
      try {
        for (let i = 0; i < 90; i++) {
          G.t = i / 60;
          RG3.draw(1);
        }
      } finally {
        c.drawImage = draw;
        G.t = start;
      }
      return { n: frames.size, seen: seen.size, clipped };
    });
    assert.equal(measured.n, measured.seen);
    assert.deepEqual(measured.clipped, []);
    console.log('PASS 角色预览头部和脚底留白', measured);
  }
  await ui(() => RG3.UI.selCards[1]);
  await wait(() => RG3.G.charId === 'gojo');
  await ui(() => RG3.UI.selCards[0]);
  await wait(() => RG3.G.charId === 'liyijie');
  await ui(() => RG3.UI.selStart);
  await wait(() => RG3.G.relicGate && !!RG3.UI.chestPrompt);
  await shot('start');
  const labels = await ev(() => {
    const c = document.getElementById('game').getContext('2d'),
      draw = c.fillText,
      strings = [];
    c.fillText = function (txt) {
      strings.push(txt);
      return draw.apply(this, arguments);
    };
    try {
      RG3.draw(c.canvas.width / 1280);
    } finally {
      c.fillText = draw;
    }
    return strings.filter((txt) => String(txt).includes('文具店老板'));
  });
  assert.equal(labels.length, 1, '文具店只能显示一块名牌');
  await ui(() => RG3.UI.chestPrompt);
  await wait(() => RG3.G.relicPick?.t > 0.32);
  await shot('relic');
  // 枚举 32 张卡片的全部文字，文字边缘不能越过各自卡面。
  if (!touch) {
    const failure = await ev(() => {
      const r = RG3,
        g = r.G,
        ctx = document.getElementById('game').getContext('2d'),
        draw = ctx.fillText;
      const pick = g.relicPick,
        keys = Object.keys(r.RELICS),
        prev = pick.options,
        bad = [];
      ctx.fillText = function (s, x, y, w) {
        const point = ctx.getTransform().transformPoint(new DOMPoint(x, y));
        if (
          point.y >= 386 &&
          point.y < 510 &&
          ctx.textAlign === 'center' &&
          [286, 640, 994].some((v) => Math.abs(v - point.x) < 6)
        ) {
          if (Math.min(ctx.measureText(s).width, w || Infinity) > 298) bad.push(s);
        }
        return draw.apply(this, arguments);
      };
      try {
        for (let i = 0; i < keys.length; i += 3) {
          pick.options = [0, 1, 2].map((n) => keys[(i + n) % keys.length]);
          r.draw(1);
        }
      } finally {
        pick.options = prev;
        ctx.fillText = draw;
        r.draw(1);
      }
      return bad;
    });
    assert.deepEqual(failure, []);
  }
  await click({ x: 640, y: 355 });
  await wait(() => !RG3.G.relicGate && !!RG3.G.p.relic);
  if (!touch) {
    const z = await ev(() => RG3.G.p.z);
    await page.keyboard.down('w');
    await page.waitForFunction((start) => RG3.G.p.z < start - 22, z);
    await page.keyboard.up('w');
    assert.equal(await ev(() => RG3.G.p.h), 0);
    await page.keyboard.down('s');
    await page.waitForFunction((start) => RG3.G.p.z > start, z);
    await page.keyboard.up('s');
    await page.keyboard.down('Space');
    await wait(() => RG3.G.p.h > 8);
    await page.keyboard.up('Space');
  } else {
    // 同时按住摇杆和攻击键，再分别抬起。坐标换算含横屏两端的留白。
    const session = await page.context().newCDPSession(page),
      box = await page.locator('#game').boundingBox();
    const pt = (id, x, y) => ({ id, x: box.x + (x / 1280) * box.width, y: box.y + (y / 720) * box.height });
    const send = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const startZ = await ev(() => RG3.G.p.z);
    await send('touchStart', pt(1, 152, 576));
    await send('touchMove', pt(1, 152, 516));
    await page.waitForFunction((z) => RG3.G.p.z < z - 20, startZ, { timeout: 3000 });
    await send('touchStart', pt(1, 152, 516), pt(2, 1150, 622));
    await wait(() => RG3.G.p.state === 'attack' && RG3.IN.joy.on);
    await send('touchEnd');
    await wait(() => !RG3.IN.joy.on && !RG3.IN.k.atk);
    await wait(() => RG3.G.p.state === 'idle');
    await click({ x: 1198, y: 506 });
    await wait(() => RG3.G.p.h > 0);
  }
  await wait(() => RG3.G.p.grounded);

  await click({ x: 994, y: 32 });
  await wait(() => RG3.G.paused);
  const time = await ev(() => [RG3.G.time, RG3.G.runTime, RG3.G.t]);
  await page.waitForTimeout(220);
  assert.deepEqual(await ev(() => [RG3.G.time, RG3.G.runTime, RG3.G.t]), time);
  await shot('pause');
  await ui(() => RG3.UI.book);
  await wait(() => !!RG3.G.handbook);
  if (touch) await book('close');
  else await page.keyboard.press('Escape');
  await wait(() => !RG3.G.handbook);
  assert(await ev(() => RG3.G.paused));
  assert.deepEqual(await ev(() => [RG3.G.time, RG3.G.runTime, RG3.G.t]), time);
  await ui(() => RG3.UI.pauseResume);
  await wait(() => !RG3.G.paused);
  await ui(() => RG3.UI.talentBtn);
  await wait(() => RG3.G.talentOpen);
  if (touch) await ui(() => RG3.UI.talClose);
  else await page.keyboard.press('Escape');
  await wait(() => !RG3.G.talentOpen && !RG3.G.paused);
  // 互相覆盖的上层面板不得触发下层移动、攻击和道具。
  await ev(() => {
    const g = RG3.G;
    g.p.x = g.mlNpcs[0].x - 60;
    g.p.z = g.mlNpcs[0].z + 26;
  });
  await wait(() => !!RG3.UI.npc8Prompts[0]);
  await ui(() => RG3.UI.npc8Prompts[0]);
  await wait(() => RG3.G.npcPanel);
  await shot('npc');
  const npcLabels = await ev(() => {
    const ctx = document.getElementById('game').getContext('2d'),
      draw = ctx.fillText,
      labels = [];
    ctx.fillText = function (s) {
      labels.push(String(s));
      return draw.apply(this, arguments);
    };
    try {
      RG3.draw(ctx.canvas.width / 1280);
    } finally {
      ctx.fillText = draw;
    }
    return labels.filter((t) => t === '文具店老板').length;
  });
  assert.equal(npcLabels, 1, '场景名牌不得显示在对话框之上');
  await ev(() => RG3.test.gold(90));
  await ui(() => RG3.UI.npc8Rows[1]);
  await wait(() => RG3.G.p.gold === 45 && RG3.G.p.scrolls.length > 0);
  await ui(() => RG3.UI.npc8Rows[1]);
  assert.equal(await ev(() => RG3.G.p.gold), 45);

  await ui(() => RG3.UI.npc8Close);
  await wait(() => !RG3.G.npcPanel);
  console.log('PASS', name, '选人、宝箱、走位、暂停及 NPC');
  await ev(() => {
    const r = RG3,
      g = r.G;
    r.test.warpStage(12);
    r.test.gold(9000);
    g.p.scrolls = [];
    const gear = Object.keys(r.EQUIPS).sort((a, b) => r.itemSlots(b) - r.itemSlots(a));
    for (const id of gear.slice(0, 15)) r.test.giveEquip(id);
    const curses = Object.keys(r.SCROLLS).filter(
      (id) => r.SCROLLS[id].evil && r.SCROLLS[id].cost && r.SCROLLS[id + '_c']
    );
    for (let i = 0; i < 10; i++) r.test.giveScroll(curses[i % curses.length]);
    r.test.giveScroll('c_eraser');
    r.test.relic('cuotijiao');
    r.test.relic('shangkel');
    r.test.bag(true);
  });
  await wait(() => RG3.UI.bagPages?.length === 3);
  await shot('bag');
  const next = async (field) =>
    click(await ev((f) => RG3.UI.bagPages.find((q) => q.field === f && q.page === 1), field));
  await next('bagRelic');
  assert.equal(await ev(() => RG3.G.bagRelic), 1);
  await ui(() => RG3.UI.bagUnequip);
  await next('equipPage');
  const gear = await ev(() => RG3.G.p.equips[4].id);
  await ui(() => RG3.UI.bagEquipRows[0]);
  assert.equal(await ev(() => RG3.G.p.equip[0]?.id), gear);
  await ui(() => RG3.UI.bagEraserBtn);
  await next('scrollPage');
  const scroll = await ev(() => RG3.G.p.scrolls[8]);
  await ui(() => RG3.UI.bagScrollRows[0]);
  assert.equal(await ev(() => RG3.G.p.scrolls[8]), scroll + '_c');
  assert(!(await ev(() => RG3.G.p.scrolls.includes('c_eraser'))));
  await ui(() => RG3.UI.bagScrollRows[0]);
  assert.equal(await ev(() => RG3.G.p.equip[0].slips[0]), scroll + '_c');
  await ui(() => RG3.UI.bagAttachedRows[0]);
  assert.equal(await ev(() => RG3.G.p.equip[0].slips.length), 0);
  await ui(() => RG3.UI.bagTabs[1].r);
  await wait(() => RG3.G.bagTab === 'craft');
  await shot('craft');
  await ui(() => RG3.UI.bagClose);
  console.log('PASS', name, '装备、小抄、传家宝翻页和橡皮擦目标');
  await ev(() => {
    const t = RG3.test;
    t.ml.tal.preset('full');
    t.warpStage(4);
    t.shopOpen();
  });
  await wait(() => RG3.UI.shopCards?.length === 10);
  await shot('shop');
  const gold = await ev(() => RG3.G.p.gold);
  await ui(() => RG3.UI.shopReroll);
  assert.equal(await ev(() => RG3.G.p.gold), gold);
  const price = await ev(() => RG3.G.shop.stock[9].price);
  await ui(() => RG3.UI.shopCards[9]);
  assert.equal(await ev(() => RG3.G.shop.sel.idx), 9);
  assert.equal(await ev(() => RG3.G.p.gold), gold);
  await shot('detail');
  await ui(() => RG3.UI.shopDetailOk);
  assert.equal(await ev(() => RG3.G.p.gold), gold - price);
  await ui(() => RG3.UI.shopLeave);
  await ev(() => RG3.test.shopOpen());
  assert(await ev(() => RG3.G.shop.stock[9].sold));
  await ui(() => RG3.UI.shopLeave);
  await ev(() => RG3.test.shopOpen());
  await ui(() => RG3.UI.shopSellRows[0]);
  const sellBefore = await ev(() => RG3.G.p.gold);
  await ui(() => RG3.UI.shopDetailOk);
  assert((await ev(() => RG3.G.p.gold)) > sellBefore);
  await ui(() => RG3.UI.shopLeave);
  await ev(() => {
    const t = RG3.test;
    t.warpStage(1);
    const g = RG3.G;
    g.p.x = g.mlNpcs[0].x - 40;
    g.p.z = g.mlNpcs[0].z + 30;
  });
  await wait(() => !!RG3.UI.npc8Prompts[0] && RG3.G.stageIdx === 1);
  await ui(() => RG3.UI.npc8Prompts[0]);
  await wait(() => RG3.UI.npcPages?.length && RG3.G.npcPanel);
  await ui(() => RG3.UI.npcPages[0]);
  const deposited = await ev(() => RG3.G.p.equips[4].id);
  await ui(() => RG3.UI.npc8Rows[0]);
  assert.equal(await ev(() => RG3.G.p.dcDeposit?.inst.id), deposited);
  await ui(() => RG3.UI.npc8Close);
  console.log('PASS', name, '十格货架、免费进货、购买、售卖、售罄状态和跨页寄存');
  const tally = await ev(() => {
    const r = RG3,
      g = r.G,
      c = document.getElementById('game').getContext('2d');
    const bad = [],
      draw = c.fillText;
    let text = [];
    c.fillText = function (txt) {
      text.push(String(txt));
      return draw.apply(this, arguments);
    };
    try {
      for (let i = 0; i < r.STAGES.length; i++) {
        r.test.warpStage(i);
        text = [];
        r.draw(c.canvas.width / 1280);
        if (
          !g.map.boss &&
          !g.map.bonus &&
          (!g.lesson?.plan || !text.some((t) => t.includes('击退 0 / ' + g.lesson.quota + ' 人放行')))
        )
          bad.push(i + 1);
        if (g.map.boss) {
          const expected = { 4: 'boss_xuewei', 9: 'boss_laozhao', 14: 'boss' }[i];
          const actor = window.SPR.actors[expected];
          if (g.boss.actor !== expected || !actor) bad.push('首领形象 ' + (i + 1));
          else
            for (const clip of ['idle', 'walk', 'atk']) {
              if (!actor.clips[clip]?.keys.every((k) => actor.imgs[k]?.naturalWidth > 0))
                bad.push(expected + ' 缺帧 ' + clip);
            }
        }
        const count = [14, 10, 12, 11, 8, 10, 12, 12, 11, 8, 12, 12, 16, 12, 8][i];
        if (g.crates.length !== count || g.map.loot.length !== count) bad.push('补给件数 ' + (i + 1));
        if (g.cleared || g.shopNpc || g.portal || g.bounds.x1 >= g.map.wx) bad.push('提前开放中庭 ' + (i + 1));
        const fixtures = r.test.th.fixtures();
        const row = [...fixtures, ...g.mlNpcs.map((n) => ({ x: n.x, width: 76, art: n.id }))].sort(
          (a, b) => a.x - b.x
        );
        let right = 0;
        for (const d of row) {
          if (!d.width || !Number.isFinite(d.x) || d.x - d.width / 2 < right + 6 || d.x + d.width / 2 > g.map.wx - 24)
            bad.push('家具或 NPC 间距 ' + (i + 1) + ' ' + d.art + '@' + d.x);
          right = d.x + d.width / 2;
        }
        for (const [j, a] of g.crates.entries()) {
          const rack = fixtures.find((d) => d.group === a.type && Math.abs(d.x - a.x) < d.width / 2);
          if (!rack || a.z !== rack.z + 1 || a.lift <= 0 || a.z < 70 || a.z > 110)
            bad.push('补给脱离支架 ' + (i + 1) + ' ' + j);
          if (a.hp !== 16 || a.loot !== g.map.loot[j]) bad.push('补给参数 ' + (i + 1) + ' ' + j);
          for (const b of g.mlNpcs)
            if (Math.abs(a.x - b.x) < 75 && Math.abs(a.z - b.z) < 80) bad.push('NPC ' + (i + 1));
          for (const b of g.lootChests)
            if (Math.abs(a.x - b.x) < 93 && Math.abs(a.z - b.z) < 80) bad.push('chest ' + (i + 1));
        }
      }
    } finally {
      c.fillText = draw;
    }
    return bad;
  });
  assert.deepEqual(tally, []);
  console.log('PASS', name, '15 关补给架、家具间距、首领和本关计数');

  if (!touch) {
    const checkDrops = await ev(() => {
      const { G: g, test: t } = RG3;
      const results = [];
      const advance = (frames) => {
        for (let i = 0; i < frames; i++) RG3.update(1 / 60);
      };
      for (const [stage, type] of [
        [0, 'files'],
        [0, 'bag'],
        [0, 'parcel'],
        [2, 'balls'],
        [6, 'kit'],
      ]) {
        t.warpStage(stage);
        t.allDead();
        advance(15);
        const target = g.crates.find((c) => c.type === type);
        const p = g.p;
        p.x = target.x - 66;
        p.z = target.z + 16;
        p.drinks = { beer: 0, baijiu: 0 };
        for (let i = 0; i < 150 && !target.dead; i++) {
          if (i % 6 === 0) t.tap('atk');
          advance(1);
        }
        const item = g.drops.find((d) => d.kind === target.loot);
        if (!target.dead || !item || item.vz <= 0 || item.h <= target.lift) throw Error(type + ' 补给无法击落');
        // 暂时离开吸附范围，确认物品落到支架前的地板，再走近领取。
        p.z = 340;
        advance(100);
        if (item.z < target.z + 34 || item.h > 0 || !Number.isFinite(item.x)) throw Error(type + ' 落点异常');
        p.x = item.x;
        p.z = item.z + 42;
        advance(20);
        if (!item.dead || p.drinks[item.kind] < 1) throw Error(type + ' 无法拾取');
        p.x = target.x;
        t.press('up');
        advance(66);
        t.release('up');
        if (p.z <= target.z || p.z > target.z + 24) throw Error(type + ' 支架前的走位不正确');
        results.push(type);
      }
      return results;
    });
    console.log('PASS', name, '击破、落地、拾取', checkDrops);
    const notices = await ev(() => {
      const { G: g, test: t } = RG3;
      t.warpStage(12);
      RG3.update(1 / 60);
      const p = g.p;
      p.drinks = { beer: 7, baijiu: 9 };
      for (const kind of ['beer', 'beer', 'beer', 'baijiu']) {
        g.drops.push({ kind, x: p.x, z: p.z, h: 0, t: 0.5, vy: 0 });
      }
      RG3.update(1 / 60);
      return {
        counts: p.drinks,
        notes: g.texts.filter((note) => note.supply).map((note) => note.text.replace(/\s+/g, '')),
      };
    });
    assert.deepEqual(notices.counts, { beer: 9, baijiu: 9 });
    assert.deepEqual(notices.notes, ['扎啤+2', '白酒已满']);
    console.log('PASS', name, '同类拾取提示合并、满额提示');
  }

  // 用无怪的奖励关走完整条路线。按住方向键从室内穿过楼门，不能借传送直接进店。
  await ev(() => RG3.test.warpStage(12));
  await wait(() => RG3.G.cleared && RG3.G.shopNpc && RG3.G.portal);
  assert(
    await ev(() => {
      const { p, map, shopNpc, portal, bounds } = RG3.G;
      return p.x < map.wx && shopNpc.x > map.wx && portal.x > shopNpc.x && portal.x < bounds.x1;
    })
  );
  const walk = (to) =>
    ev((dest) => {
      const { G: g, test: t } = RG3;
      const target = dest === 'inside' ? g.map.wx - 200 : dest === 'door' ? g.map.wx : g[dest].x;
      const dir = g.p.x < target ? 'right' : 'left';
      t.press(dir);
      try {
        for (let i = 0; i < 960; i++) {
          RG3.update(1 / 60);
          if (Math.abs(target - g.p.x) < 8) break;
        }
      } finally {
        t.release(dir);
      }
      for (let i = 0; i < 40; i++) RG3.update(1 / 60);
      RG3.draw(document.getElementById('game').width / 1280);
      if (Math.abs(target - g.p.x) > 55) throw Error('无法步行到达 ' + dest);
    }, to);
  const interact = async (field) => {
    if (touch) await click(await ev((k) => RG3.UI[k], field));
    else await page.keyboard.press('e');
  };
  await ev(() => {
    // 靠后墙出发，走到柜台时应自动绕到摊位前，不会进到货架后面。
    RG3.test.press('up');
    for (let i = 0; i < 90; i++) RG3.update(1 / 60);
    RG3.test.release('up');
  });
  await walk('door');
  await shot('door');
  await walk('shopNpc');
  await wait(() => RG3.UI.npcPrompt && RG3.UI.portalPrompt);
  assert(await ev(() => RG3.G.p.z > RG3.G.shopNpc.z));
  await shot('courtyard');
  await interact('npcPrompt');
  await wait(() => RG3.G.shop?.t > 0.28 && RG3.UI.shopLeave);
  const readShop = () => ev(() => [RG3.G.stats.shop, RG3.G.shop.stock]);
  const stock = await readShop();
  await ui(() => RG3.UI.shopLeave);
  await wait(() => !RG3.G.shop);
  await walk('inside');
  assert(await ev(() => RG3.G.p.x < RG3.G.map.wx && RG3.G.shopTalked && !RG3.UI.npcPrompt));
  await shot('return');
  await walk('shopNpc');
  await wait(() => !!RG3.UI.npcPrompt);
  await interact('npcPrompt');
  await wait(() => RG3.G.shop?.t > 0.28);
  assert.deepEqual(await readShop(), stock, '重进中庭不能重置货架或重复计算进店次数');
  await ui(() => RG3.UI.shopLeave);
  await walk('portal');
  await wait(() => !!RG3.UI.portalPrompt);
  await shot('portal');
  await interact('portalPrompt');
  await wait(() => RG3.G.stageIdx === 13);
  assert(
    await ev(() => {
      const g = RG3.G;
      return !g.shopNpc && !g.portal && !g.shopMemo && !g.shopTalked && !g.cleared && g.bounds.x1 === g.map.wx - 46;
    }),
    '换关后场地和商店状态应复原'
  );
  // 清场后使用真实按键或触摸指针过门。按住原来的方向，落脚后不用重新按下。
  await wait(() => !RG3.G.passage);
  await ev(() => {
    const { test: t, G: g } = RG3;
    t.start('liyijie');
    t.allDead();
    g.p.x = g.gates[0].x;
    g.p.z = 228;
    g.cam.x = g.p.x + 44;
    for (let i = 0; i < 50; i++) RG3.update(1 / 60);
  });
  let release;
  if (touch) {
    const session = await page.context().newCDPSession(page),
      box = await page.locator('#game').boundingBox();
    const at = (x, y) => ({ id: 1, x: box.x + (x * box.width) / 1280, y: box.y + (y * box.height) / 720 });
    const send = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', at(152, 576));
    await send('touchMove', at(152, 509));
    release = () => send('touchEnd');
  } else {
    await page.keyboard.down('w');
    release = () => page.keyboard.up('w');
  }
  try {
    await wait(() => RG3.G.way?.id === 'bridge' && RG3.G.passage?.dir === 'up');
    await shot('stairs');
    await wait(() => !RG3.G.passage && RG3.G.p.z < 260);
  } finally {
    await release();
  }
  await wait(() => RG3.G.p.state === 'idle' && !RG3.IN.joy.on);
  await shot('bridge');
  await ev(() => {
    const { G: g } = RG3;
    const d = g.gates[0];
    g.p.x = d.x;
    g.p.z = d.z;
    RG3.draw(document.getElementById('game').width / 1280);
  });
  const prompt = () => RG3.UI.roadHits[0];
  await wait(() => RG3.UI.roadHits?.length > 0);
  await ui(prompt);
  await wait(() => !RG3.G.way && !RG3.G.passage);
  assert(await ev(() => RG3.G.stageIdx === 0 && RG3.G.cleared && RG3.G.stats.cleared === 1));
  await ev(() => {
    const { G: g } = RG3;
    const d = g.gates.find((e) => e.dir === 'down');
    g.p.x = d.x;
    g.p.z = d.z;
    g.cam.x = d.x + 44;
    g.cam.z = 192;
    RG3.draw(document.getElementById('game').width / 1280);
  });
  await wait(() => RG3.UI.roadHits?.[0]?.gate?.dir === 'down');
  await ui(prompt);
  await wait(() => RG3.G.stageIdx === 1 && !RG3.G.passage);
  assert(await ev(() => !RG3.G.npcPanel && !RG3.G.shop && !RG3.G.handbook));
  console.log('PASS', name, '按住方向跨层、点按返回与前排下楼');
  if (!touch) {
    const key = async (code) => {
      await page.keyboard.press(code);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    };
    await ev(() => {
      const t = RG3.test;
      t.start('liyijie');
      t.ml.tal.preset('full');
      t.warpStage(4);
      t.gold(1800);
      for (const id of Object.keys(RG3.EQUIPS).slice(0, 14)) t.giveEquip(id);
      for (const id of Object.keys(RG3.SCROLLS).slice(0, 13)) t.giveScroll(id);
      t.shopOpen();
    });
    await wait(() => RG3.G.shop?.t > 0.1);
    const clock = await ev(() => RG3.G.time);
    await key('d');
    await key('s');
    await key('j');
    assert.equal(await ev(() => RG3.G.shop.sel?.idx), 6);
    assert.equal(await ev(() => RG3.G.p.gold), 1800);
    const cost = await ev(() => RG3.G.shop.stock[6].price);
    await key('j');
    assert.equal(await ev(() => RG3.G.p.gold), 1800 - cost);
    await key('a');
    await key('a');
    await key('j');
    assert.equal(await ev(() => RG3.G.shop.sel?.mode), 'sell');
    assert.equal(await ev(() => RG3.G.p.gold), 1800 - cost);
    await key('j');
    assert((await ev(() => RG3.G.p.gold)) > 1800 - cost);
    await key('c');
    await key('ArrowDown');
    await key('j');
    assert.equal(await ev(() => RG3.G.craftSel), 1);
    await key('c');
    await key('d');
    await key('j');
    assert.equal(await ev(() => RG3.G.bagSel), 1);
    await key('Tab');
    await key('Shift+Tab');
    assert.equal(await ev(() => RG3.G.time), clock);
    await key('Escape');
    await ev(() => {
      const t = RG3.test;
      t.warpStage(1);
      t.gold(220);
      t.npc.open('wenju');
    });
    await wait(() => !!RG3.G.npcPanel);
    await key('s');
    await key('j');
    await key('j');
    assert.equal(await ev(() => RG3.G.p.gold), 175);
    await key('e');
    await ev(() => RG3.test.npc.open('dacongming'));
    await wait(() => RG3.UI.npcPages?.length > 0);
    const nth = await ev(() => RG3.G.p.equips[4].id);
    await key('d');
    await key('j');
    assert.equal(await ev(() => RG3.G.p.dcDeposit?.inst.id), nth);
    await key('Escape');
    await ev(() => RG3.test.warpStage(3));
    assert.equal(await ev(() => !!RG3.G.p.dcDeposit), false);
    await ev(() => {
      const t = RG3.test;
      t.warpStage(14);
      t.npc.open('dacongming');
    });
    await key('j');
    assert.equal(await ev(() => !!RG3.G.p.dcDeposit), false, '终关不受理来不及归还的寄存');
    console.log('PASS 键盘货架买卖、合成台、背包焦点、跨页寄存与按期返还');
  }
  await ev(() => {
    const { G: g, test: t } = RG3;
    t.start('liyijie');
    t.warpStage(9);
    g.boss.entry = 0;
    Object.assign(g.boss, { x: 840, z: 232, face: -1 });
    Object.assign(g.p, { x: 677, z: 232, hp: 1, retake: 0, inv: 0, iframe: 0 });
    t.mlb.cast('quake');
  });
  await wait(() => RG3.G.screen === 'dead' && RG3.G.deadT > 0.53);
  await shot('retry');
  if (touch) await ui(() => RG3.UI.book);
  else await page.keyboard.press('m');
  await wait(() => RG3.G.handbook?.mob === 11 && RG3.G.handbook?.sample === 1 && RG3.G.handbook?.tab === 1);
  await book('contact');
  assert(await ev(() => RG3.G.handbook.frozen));
  const stopped = await ev(() => [RG3.G.runTime, RG3.G.deadT]);
  await shot('final-hit');
  if (touch) await book('close');
  else {
    await page.keyboard.press('Tab');
    await wait(() => RG3.G.handbook?.tab === 0);
    await page.keyboard.press('Escape');
  }
  await wait(() => !RG3.G.handbook && RG3.G.screen === 'dead');
  assert.equal(await ev(() => RG3.G.runTime), stopped[0]);
  if (touch) await ui(() => RG3.UI.deadRetry);
  else await page.keyboard.press('Enter');
  await wait(() => RG3.G.screen === 'play' && RG3.G.visit.retries === 1);
  assert(await ev(() => RG3.G.stageIdx === 9 && RG3.G.p.hp === RG3.G.p.maxHp && !RG3.G.lastBlow));
  if (!touch) {
    await page.keyboard.press('p');
    await wait(() => RG3.G.paused);
    await page.keyboard.press('Tab');
    await wait(() => RG3.G.pauseChoice === 1);
    await page.keyboard.press('Enter');
    await wait(() => !RG3.G.paused && RG3.G.visit.retries === 2);
    await page.keyboard.press('p');
    await wait(() => RG3.G.paused);
    await page.keyboard.press('Shift+Tab');
    await wait(() => RG3.G.pauseChoice === 2);
    await page.keyboard.press('Escape');
    await wait(() => !RG3.G.paused && RG3.active);
  }
  console.log('PASS', name, '留堂页复习致命招式、跳到出手帧、返回并重试原关');
  await page.close();
  console.log('PASS', name, '过楼门、中庭进店、折返回室内、再进店、经传送点换关');
}
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
  try {
    await verify(b, false);
    await verify(b, true);
    assert.deepEqual(errors, []);
    console.log('PASS no page, console or network errors');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

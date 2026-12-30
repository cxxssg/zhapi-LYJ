// 在独立浏览器内验证传家宝的卡面和战斗效果。场景用 RG3.test 构造，出招经过正式输入与伤害结算。
const { chromium } = require('playwright-core'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const dir = process.env.OUT;
const game = path.resolve(__dirname, '..', '下课别走.html');
async function verify(b) {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack));
  page.on('request', (q) => {
    if (/^https?:/.test(q.url())) errors.push(q.url());
  });
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) =>
      raf((t) => {
        if (!window.manual) f(t);
      });
    window.AudioContext = window.webkitAudioContext = undefined;
  });
  await page.goto(pathToFileURL(path.resolve(game)).href);
  await page.waitForFunction(() => window.RG3 && __xkbz.bootDone() && BOOT.fadeIn <= 0.004);
  await page.keyboard.press('2');
  await page.waitForFunction(() => RG3.active);
  await page.exposeFunction('writePicture', (name, src) => {
    if (dir) fs.writeFileSync(path.join(dir, name + '.jpg'), Buffer.from(src.split(',')[1], 'base64'));
  });
  const results = await page.evaluate(async (shots) => {
    window.manual = true;
    const r = RG3,
      g = r.G,
      t = r.test,
      cv = document.getElementById('game'),
      c = cv.getContext('2d');
    const draw = () => r.draw(cv.width / 1280);
    const tick = (n = 1) => {
      while (n-- > 0) r.update(1 / 60);
    };
    const snap = async (name) => {
      draw();
      if (shots) await writePicture(name, cv.toDataURL('image/jpeg', 0.95));
    };
    t.start('liyijie', { gate: true });
    draw();
    tick(3);
    t.tap('act');
    tick(44);
    draw();
    const pick = g.relicPick,
      ids = Object.keys(r.RELICS),
      seen = new Map();
    const picture = c.drawImage,
      word = c.fillText;
    let legends = 0;
    c.drawImage = function (img, x, y, w, h) {
      if (arguments.length === 5 && w === h && w >= 100 && w <= 146 && y >= 155 && y <= 250 && img.width === 36) {
        const n = Math.round((x + w / 2 - 286) / 354);
        seen.set(pick.options[n], img);
      }
      return picture.apply(this, arguments);
    };
    c.fillText = function (text, x, y, max) {
      if (y >= 386 && y < 510 && this.textAlign === 'center' && [286, 640, 994].includes(x)) {
        legends++;
        if (this.measureText(text).width > 290) throw Error('卡面文字过长 ' + text);
      }
      return word.apply(this, arguments);
    };
    try {
      for (let i = 0; i < ids.length; i += 3) {
        pick.options = [0, 1, 2].map((n) => ids[(i + n) % ids.length]);
        await snap('card-' + i);
      }
    } finally {
      c.drawImage = picture;
      c.fillText = word;
    }
    const art = [];
    for (const id of ids) {
      const texture = seen.get(id);
      if (!texture) throw Error('图标缺失 ' + id);
      const data = texture.getContext('2d').getImageData(0, 0, texture.width, texture.height).data;
      let pixels = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (!data[i]) continue;
        pixels++;
        const x = (i >> 2) % texture.width,
          y = Math.floor((i >> 2) / texture.width);
        if (!x || !y || x >= texture.width - 1 || y >= texture.height - 1) throw Error('图标超出边缘 ' + id);
      }
      if (pixels < 120) throw Error('图标像素太少 ' + id);
      art.push([id, pixels]);
    }
    if (new Set(seen.values()).size !== ids.length || legends < ids.length) throw Error('存在重复空图或缺少文字');
    const set = (char, items) => {
      t.start(char, { gate: true });
      for (const name of items) t.ml.giveRelic(name);
      t.warpStage(0);
      const p = g.p,
        b = g.lesson;
      Object.assign(b, { started: true, step: 'free', route: 'window' });
      Object.assign(p, { x: 480, z: 230, h: 0, face: 1, inv: 0, iframe: 0 });
      g.deco = [];
      g.crates = [];
      g.enemies = [];
      g.fx = [];
      g.texts = [];
      g.mlNpcs = [];
      g.spawnMarks = [];
      g.banner = null;
      g.cam.x = 640;
      draw();
      return p;
    };
    const enemy = (dx = 70, dz = 0) =>
      Object.assign(t.spawn('ganling', dx, dz), {
        state: 'stun',
        stun: 8,
        hp: 3000,
        maxHp: 3000,
        invuln: 0,
        vx: 0,
        vz: 0,
      });
    const all = [];
    for (const cast of ['red', 'purple']) {
      for (const items of [[], ['liangjiaoqi'], ['liuyan'], ['liangjiaoqi', 'liuyan']]) {
        const p = set('gojo', items);
        p.cd.blue = 3;
        t.tap(cast === 'red' ? 's2' : 's3');
        tick();
        const cd = p.cd.blue,
          active = p.state;
        const hits = [],
          burst = [];
        const e = enemy(cast === 'red' ? 114 : 282),
          off = enemy(-127, 52),
          side = enemy(320, 259);
        for (let i = 1; i < 103; i++) {
          Object.assign(e, { x: p.x + (cast === 'red' ? 114 : 282), z: p.z, h: 0, fh: 0, vx: 0, vz: 0 });
          const before = e.hp;
          tick();
          if (before !== e.hp) hits.push([i, +(before - e.hp).toFixed(2)]);
          if (p.ml.echoes?.length) burst.push(i);
          if (items.length === 1 && items[0] === 'liangjiaoqi' && [38, 66, 74].includes(i)) await snap(cast + '-' + i);
        }
        all.push({ cast, items, active, cd, hits, off: off.hp, side: side.hp, queued: burst.length });
      }
    }
    for (const mode of ['plain', 'relic', 'expired']) {
      const p = set('liyijie', mode === 'plain' ? [] : ['jiechi']);
      t.press('guard');
      tick();
      t.hurt(10);
      t.release('guard');
      const armed = p.ml.critT;
      for (let i = 0; i < 110 && p.state !== 'idle'; i++) tick();
      const ready = p.ml.critT;
      if (mode === 'expired') tick(75);
      const e = enemy(59),
        mate = enemy(63, 14);
      t.tap('atk');
      tick(21);
      const after = [3000 - e.hp, 3000 - mate.hp],
        left = p.ml.critT;
      await snap('critical-' + mode);
      tick(60);
      g.enemies = [];
      const next = enemy(57);
      t.tap('atk');
      tick(21);
      all.push({ mode, after, left, armed, ready, again: 3000 - next.hp });
    }
    const p = set('liyijie', ['hongqi']);
    for (let n = 0; n < 19; n++) t.kill(enemy());
    const tally = [p.ml.hongqiKills];
    t.warpStage(1);
    tally.push(p.ml.hongqiKills);
    t.kill(enemy());
    tally.push(p.ml.hongqiKills, p.ml.hongqiT);
    const owner = set('liyijie', ['xiaomao']),
      target = enemy(254, 30),
      cats = [];
    for (let i = 0; i < 334; i++) {
      const before = target.hp;
      tick();
      draw();
      if (owner.ml.cats?.pair?.length !== 2) throw Error('两只小猫必须同时在场');
      if (before > target.hp) cats.push([i, owner.ml.cats.active, before - target.hp]);
      if (i === 102 || i === 282) await snap('pets-' + i);
    }
    const logs = [];
    for (const mode of ['smash', 'timeout', 'clear', 'again', 'retry', 'noItem', 'final']) {
      t.start('liyijie');
      t.warpStage(mode === 'final' ? 14 : 4);
      const player = g.p;
      tick(89);
      player.hp = 3000;
      player.inv = 20;
      player.scrolls = [];
      const sid = Object.keys(r.SCROLLS)[0];
      if (mode !== 'noItem') player.scrolls.push(sid, sid);
      const cast = () => {
        t.mlb.cast('moshou');
        for (let i = 0; i < 60 && !g.mlBoxes?.length; i++) tick();
      };
      cast();
      if (!g.mlBoxes.length) throw Error('未生成没收盒');
      const b = g.mlBoxes[0],
        counts = [player.scrolls.length];
      if (mode === 'smash') {
        Object.assign(player, { x: b.x - 40, z: b.z, face: 1, inv: 20 });
        b.hp = 1;
        t.tap('atk');
        tick(16);
        await snap('claimed');
      } else if (mode === 'again') {
        t.mlb.cast('moshou');
        tick(41);
      } else if (mode === 'retry') {
        g.paused = true;
        const rect = r.UI.pauseRestart;
        r.IN.click = { x: rect.x + 34, y: rect.y + 18 };
        r.IN.j.click = true;
        tick();
      } else if (mode !== 'clear') {
        for (const b of g.mlBoxes) b.t = b.dur - 0.02;
        tick(3);
      }
      counts.push(player.scrolls.length, player.locked.length);
      t.clear();
      tick();
      counts.push(player.scrolls.length, player.locked.length, g.mlBoxes.length);
      if (mode === 'timeout') {
        t.warpStage(5);
        counts.push(player.scrolls.length, player.locked.length);
        t.allDead();
        counts.push(player.scrolls.length, player.locked.length);
      }
      logs.push({ mode, counts });
    }
    // 暂停重开与失败重试都保留同一间教室的领取记录。
    const requireState = (ok, msg) => {
      if (!ok) throw Error(msg);
    };
    const key = (name) => {
      t.tap(name);
      tick();
      draw();
    };
    const restart = () => {
      key('pause');
      requireState(g.paused, '不能暂停');
      key('right');
      key('ok');
      requireState(!g.paused && g.screen === 'play', '键盘无法重试');
    };
    t.start('liyijie');
    t.relic('cuotijiao');
    t.ml.tal.buy(56);
    g.p.foodCardPending = true;
    g.journal.craneReady = true;
    t.warpStage(1);
    const pupil = g.p;
    pupil.drinks.beer = 4;
    g.mlNpcUsed.recopy = true;
    const entryGold = pupil.gold,
      slips = pupil.scrolls.join('/');
    requireState(entryGold > 0 && slips && g.craneShield && pupil.buff.foodCard, '未能建立重试前的物品记录');
    restart();
    restart();
    requireState(
      g.visit.retries === 2 && pupil.gold === entryGold && pupil.scrolls.join('/') === slips,
      '重试复制了进关奖励'
    );
    requireState(
      pupil.drinks.beer === 4 && pupil.buff.foodCard && g.craneShield && g.mlNpcUsed.recopy,
      '重试吞掉了背包物品或重置了一次性服务'
    );
    t.hurt(10);
    requireState(!g.craneShield, '纸鹤未抵挡伤害');
    t.hurt(2000);
    tick(46);
    requireState(g.screen === 'dead', '致命伤害未触发结算');
    key('ok');
    requireState(!g.craneShield && !g.paused && pupil.hp === pupil.maxHp, '重试重复发放已使用的纸鹤');
    t.allDead();
    tick(60);
    const paid = t.ml.tal.pts(),
      cleared = g.stats.cleared;
    t.shopOpen();
    tick(20);
    const shop = g.shop;
    t.shopReroll();
    key('pause');
    requireState(!g.shop, '无法离开商店');
    restart();
    t.allDead();
    tick(55);
    t.shopOpen();
    requireState(t.ml.tal.pts() === paid && g.stats.cleared === cleared && g.lesson.award === 0, '重复发放清场奖励');
    requireState(g.shop === shop, '重试意外重置本关货架');
    t.warpStage(2);
    requireState(!g.shopMemo && !g.mlNpcUsed.recopy && !g.p.buff.foodCard, '过关后仍在沿用旧的关内状态');
    for (const kind of ['gold', 'relic']) {
      t.start('gojo');
      t.warpStage(12);
      tick(6);
      const a = g.lootChests[1];
      t.forceChestLoot(kind);
      Object.assign(g.p, { x: a.x, z: a.z });
      tick(5);
      requireState(a.opened && a.giveAt != null, '仓库尚未开盖');
      restart();
      tick(3);
      const hasLoot = g.p.gold,
        given = t.ml.relicsOf().join('/');
      requireState(g.lootChests[1].opened && g.lootChests.filter((q) => !q.opened).length === 2, '仓库重开复制奖励箱');
      Object.assign(g.p, { x: a.x, z: a.z });
      tick(62);
      requireState(g.p.gold === hasLoot && t.ml.relicsOf().join('/') === given, '同一个箱子能领取两次');
      t.forceChestLoot(null);
    }
    const reviews = [];
    for (const [index, kind, actor, mob, sample] of [
      [4, 'fan', '学委', 10, 0],
      [4, 'mark', '学委', 10, 1],
      [9, 'jab', '老赵', 11, 0],
      [9, 'quake', '老赵', 11, 1],
      [9, 'gunlun', '老赵', 11, 2],
      [14, 'gunlun', '铁头老师', 12, 4],
      [14, 'fenbitou', '铁头老师', 12, 2],
      [14, 'tuotang', '铁头老师', 12, 0],
      [14, 'shoudiantong', '铁头老师', 12, 1],
      [14, 'retake'],
      [11, 'exam', '座次检查'],
    ]) {
      t.start(index === 9 ? 'liyijie' : 'gojo');
      t.warpStage(index);
      tick(115);
      const p = g.p,
        b = g.boss;
      Object.assign(p, { hp: 1, retake: kind === 'retake' ? 1 : 0, inv: 0, iframe: 0, x: 677, z: 232, h: 0 });
      if (b) {
        Object.assign(b, { x: 840, z: p.z, face: -1 });
        t.mlb.cast(kind === 'retake' ? 'shoudiantong' : kind);
      } else {
        g.enemies = [];
        g.spawnMarks = [];
        g.lesson.waves = [{ z: p.z, t: 0, wind: 0.08, half: 54, damage: 40 }];
      }
      for (let k = 0; k < 360 && g.screen === 'play'; k++) {
        if (g.mlDark) p.x = 150;
        const first = g.mlHaz[0];
        if (first && kind === 'gunlun') p.z = first.z;
        if (first && kind === 'fenbitou') {
          p.x = first.x;
          p.z = first.z;
        }
        tick();
        if (kind === 'retake' && !p.retake) break;
      }
      if (kind === 'retake') {
        requireState(
          g.screen === 'play' && !p.dead && !g.lastBlow && p.hp === Math.round(p.maxHp * 0.5),
          '光圈外补考未能半血复起'
        );
        continue;
      }
      requireState(g.screen === 'dead' && g.lastBlow?.title.includes(actor), '错误的伤害来源 ' + kind);
      tick(55);
      const before = [g.runTime, g.deadT].join('/');
      if (kind === 'quake') await snap('retry-lesson');
      key('guide');
      tick(50);
      draw();
      const f = g.handbook;
      requireState(
        f &&
          f.level === index &&
          f.tab === (mob == null ? 0 : 1) &&
          (!f.tab || (f.mob === mob && f.sample === sample)),
        '复习页定位错误 ' + kind
      );
      if (kind === 'quake') await snap('retry-drill');
      requireState(before === [g.runTime, g.deadT].join('/'), '查阅时计时未暂停');
      reviews.push([kind, g.lastBlow.title, f.mob, f.sample]);
      key('pause');
      requireState(!g.handbook && g.screen === 'dead', '合上手册后没有回到留堂页');
      key('ok');
      requireState(g.screen === 'play' && p.hp === p.maxHp && g.stageIdx === index && !g.lastBlow, '复习后重试异常');
    }
    const bolts = [];
    for (const mode of ['take', 'guard', 'dodge', 'parry', 'crane', 'rear', 'front', 'exam', 'fatal']) {
      t.start('liyijie');
      t.warpStage(1);
      tick(3);
      const hard = g.hardExam;
      g.hardExam = mode === 'exam';
      g.enemies = [];
      g.projs = [];
      g.spawnMarks = [];
      g.lesson.step = 'free';
      g.banner = null;
      const p = g.p;
      Object.assign(p, {
        x: 486,
        z: mode === 'front' ? 353 : mode === 'rear' ? 88 : 232,
        inv: 0,
        iframe: 0,
        retake: 0,
      });
      if (mode === 'fatal') p.hp = 1;
      const hp = p.hp;
      const mob = t.spawn('juanwang', 327, 0, true);
      mob.cd = 3;
      t.ml.setAffix(mob, 'laba');
      mob.af = { t: 2 };
      g.craneShield = mode === 'crane';
      tick(2);
      const h = g.mlHaz.find((q) => q.bolt);
      if (!h) throw Error('未产生预警 ' + mode);
      const labels = [],
        paint = c.fillText;
      c.fillText = function (txt, ...rest) {
        labels.push(txt);
        return paint.call(this, txt, ...rest);
      };
      await snap('thunder-' + mode);
      c.fillText = paint;
      if (!labels.includes('落雷')) throw Error('落点中心看不到提示');
      if (mode === 'front' && !labels.includes('W ↑')) throw Error('前排未提示向上');
      if (mode === 'rear' && !labels.includes('S ↓')) throw Error('后排未提示向下');
      const held = { guard: 'guard', front: 'up', rear: 'down' }[mode];
      if (held) t.press(held);
      tick(48);
      if (mode === 'take') await snap('thunder-warning');
      if (mode === 'dodge') t.tap('dodge');
      if (mode === 'parry') t.press('guard');
      for (let i = 0; !h.done && i < 24; i++) tick();
      if (held) t.release(held);
      t.release('guard');
      t.release('dodge');
      if (!h.done) throw Error('落雷没有结算');
      const loss = +(hp - p.hp).toFixed(2);
      const expected = { take: 24, guard: 6, exam: 27.6, fatal: 1 }[mode] || 0;
      const pin = p.ml.frozen > 0;
      const out = { mode, loss, pin, parry: g.stats.parries, shield: g.craneShield, dead: p.dead };
      bolts.push(out);
      if (
        loss !== expected ||
        pin !== ['take', 'guard', 'exam'].includes(mode) ||
        g.craneShield ||
        (mode === 'parry' && g.stats.parries !== 1) ||
        (mode === 'fatal' && g.lastBlow?.title !== '小喇叭 · 落雷')
      ) {
        throw Error('落雷判定错误 ' + JSON.stringify(out));
      }
      tick(5);
      if (mode === 'take' || mode === 'parry') await snap('thunder-strike-' + mode);
      g.hardExam = hard;
    }
    return { logs, art, legends, all, cats, tally, reviews, bolts };
  }, !!dir);
  assert.equal(results.bolts.length, 9);
  console.log('PASS 落雷落点提示、前后排避让、格挡、闪避、精防、纸鹤和期末考试倍率');
  assert.equal(results.reviews.length, 10);
  console.log('PASS 重试时保留物品、饭卡和纸鹤消耗状态，同一货架与仓库宝箱防重复领取，清场和天赋点只结算一次');
  console.log('PASS 三位首领九种攻击和座次检查的留堂提示、手册定位、重试与光圈外补考');
  const loans = {
    smash: [1, 2, 0, 2, 0, 0],
    timeout: [1, 1, 1, 1, 1, 0, 1, 1, 2, 0],
    clear: [1, 1, 0, 2, 0, 0],
    again: [1, 1, 0, 2, 0, 0],
    retry: [1, 2, 0, 2, 0, 0],
    noItem: [0, 0, 0, 0, 0, 0],
    final: [1, 1, 1, 2, 0, 0],
  };
  for (const { mode, counts } of results.logs) assert.deepEqual(counts, loans[mode], '没收盒 ' + mode);
  assert.equal(results.logs.length, 7);
  console.log('PASS 没收盒击破、重放、超时、空背包、清场、重试和最终关归还');
  assert.equal(results.art.length, 32);
  console.log('PASS 32 件传家宝图标、卡片说明和透明边缘检查');
  for (const q of results.all) {
    if (q.cast) {
      const echo = q.items.includes('liangjiaoqi'),
        cool = q.items.includes('liuyan');
      const expected = q.cast === 'red' ? 30 : 42,
        damage = echo ? [expected, expected / 2] : [expected];
      assert.deepEqual(
        q.hits.map((h) => h[1]),
        damage,
        JSON.stringify(q)
      );
      if (echo) assert.equal(q.hits[1][0] - q.hits[0][0], 36);
      assert.equal(q.off, 3000);
      assert.equal(q.side, 3000);
      assert(Math.abs(q.cd - (3 - 1 / 60 - (cool ? 0.5 : 0))) < 0.00001);
    } else {
      const damage = q.mode === 'relic' ? 12 : 8;
      assert.deepEqual(q.after, [damage, damage]);
      assert.equal(q.left, 0);
      assert.equal(q.again, 8);
      if (q.mode === 'relic') assert(q.ready > 0.95);
    }
  }
  console.log('PASS 六眼、量角器单独与组合生效，原位回波 36 帧，红绳暴击一段、超时失效');
  assert.deepEqual(results.tally, [19, 19, 0, 15]);
  assert.equal(results.cats.length, 2);
  assert.deepEqual(
    results.cats.map((x) => x.slice(1)),
    [
      [1, 40],
      [0, 40],
    ]
  );
  assert(Math.abs(results.cats[1][0] - results.cats[0][0] - 180) < 2);
  console.log('PASS 红旗跨关计数与两只小猫轮换扑击');
  assert.deepEqual(errors, []);
  if (dir) fs.writeFileSync(path.join(dir, '传家宝.json'), JSON.stringify(results, null, 2));
  await page.close();
}
async function main() {
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--mute-audio'] });
  try {
    await verify(browser);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});

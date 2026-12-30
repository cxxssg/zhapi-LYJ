// 校园事件的独立回归。用内置测试入口安排边界状态，实际攻击、碰撞、拾取和过门由游戏更新。
// 连续、无跳关的实战另见 rg3-playthrough.js。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const { CHROME, OUT } = process.env;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const url = pathToFileURL(path.resolve(__dirname, '..', '下课别走.html')).href;
async function main() {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
  try {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.stack));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    p.on('request', (q) => {
      if (/^https?:/.test(q.url())) errors.push(q.url());
    });
    await p.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) =>
        raf((t) => {
          if (!window.manual) fn(t);
        });
      window.AudioContext = window.webkitAudioContext = undefined;
      let seed = 227;
      Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    });
    await p.goto(url);
    await p.waitForFunction(() => window.__xkbz?.bootDone());
    await p.keyboard.press('2');
    await p.waitForFunction(() => RG3.active && RG3.G.screen === 'select');
    const ev = (fn, arg) => p.evaluate(fn, arg);
    await ev(() => {
      window.manual = true;
      window.r = RG3;
      window.g = r.G;
      window.t = r.test;
      window.cv = document.getElementById('game');
      window.frame = () => r.draw(cv.width / 1280);
      window.tick = (n = 1) => {
        for (let i = 0; i < n; i++) r.update(1 / 60);
      };
      window.start = (level = 1) => {
        t.start('liyijie');
        if (level !== 1) t.warpStage(level - 1);
      };
      window.until = (check, n = 420) => {
        for (let i = 0; i < n && !check(); i++) tick();
        if (!check()) throw Error('未到达目标状态 ' + check + ' 关卡 ' + (g.stageIdx + 1) + ' 角色 ' + g.p.state);
      };
      window.walkTo = (x, z) => {
        for (let i = 0; i < 680; i++) {
          const dx = x - g.p.x,
            dz = z - g.p.z;
          const dirs = [dx > 9, dx < -9, dz > 9, dz < -9];
          const ids = ['right', 'left', 'down', 'up'];
          ids.forEach((id, j) => (dirs[j] ? t.press(id) : t.release(id)));
          tick();
          if (Math.abs(dx) <= 9 && Math.abs(dz) <= 9) break;
        }
        for (const k of ['right', 'left', 'up', 'down']) t.release(k);
        tick(20);
        if (Math.hypot(g.p.x - x, g.p.z - z) > 50) throw Error('通道无法抵达 ' + [x, z] + ' 实际 ' + [g.p.x, g.p.z]);
      };
    });
    const snap = async (name) => {
      const jpg = await ev((shots) => {
        frame();
        return shots ? cv.toDataURL('image/jpeg', 0.94) : null;
      }, !!OUT);
      if (jpg) fs.writeFileSync(path.join(OUT, name + '.jpg'), Buffer.from(jpg.split(',')[1], 'base64'));
    };
    const open = await ev(() => {
      t.start('liyijie', { gate: true });
      tick(180);
      if (g.enemies.length || g.spawnMarks.length) throw Error('开箱前不应刷怪');
      t.openChest();
      t.pick(1);
      until(() => g.enemies.some((e) => Math.abs(e.x - g.cam.x) <= 640), 60);
      const first = g.lesson.elapsed;
      tick(54);
      const late = g.enemies.length;
      t.kill(g.enemies[0]);
      tick(60);
      const trace = g.lesson.trace.find((q) => q.id === 'flank');
      const after = g.enemies.filter((e) => !e.dead);
      after.slice(0, -1).forEach((e) => t.kill(e));
      tick(2);
      return {
        first,
        late,
        existing: trace?.alive,
        step: g.lesson.step,
        defeated: g.lesson.defeated,
        remaining: g.enemies.filter((e) => !e.dead).length,
      };
    });
    assert(open.first < 0.8 && open.existing > 0);
    assert.deepEqual([open.late, open.step, open.defeated, open.remaining], [3, 'fork', 4, 1]);
    console.log('PASS 首屏、交叠补兵、留一人放行', open);
    for (const side of ['window', 'rail']) {
      const state = await ev((side) => {
        start();
        tick(63);
        t.kill(g.enemies[0]);
        tick(60);
        g.enemies.filter((e) => !e.dead).forEach((e) => t.kill(e));
        tick();
        g.p.x = g.lesson.fork + 1;
        g.p.z = side === 'window' ? 151 : 311;
        g.cam.x = g.p.x;
        tick();
        g.p.x = g.lesson.end + 1;
        until(() => g.lesson.goal);
        tick(141);
        const b = g.lesson;
        const mode = { route: b.route, backup: b.backup, waves: b.fired, leader: b.goal.name };
        const alive = g.enemies.filter((e) => !e.dead).length;
        const kills = g.stats.kills;
        t.kill(b.goal);
        tick(2);
        if (!g.cleared || b.fled !== alive - 1 || g.stats.kills !== kills + 1 || g.projs.length || g.mlHaz.length)
          throw Error('带队者退场结算异常');
        const gold = g.p.gold;
        t.clear();
        if (g.p.gold !== gold) throw Error('重复发放清场报酬');
        return mode;
      }, side);
      assert.equal(state.route, side);
      assert.equal(state.backup, side === 'window');
      assert.equal(state.waves > 0, side === 'rail');
      assert.equal(state.leader, '广播站长');
    }
    console.log('PASS 两条广播路线、撤退与不重复计奖');
    for (const mode of ['avoid', 'parry', 'smash']) {
      const identity = await ev(() => {
        start(3);
        until(() => g.lesson.cart);
        const c = g.lesson.cart;
        for (const e of g.enemies)
          if (e !== c.pusher) {
            e.stun = 8;
            e.vx = e.vz = 0;
            e.x = 1900;
          }
        g.cam.x = 610;
        return c.pusher.id;
      });
      await snap('cart-' + mode + '-ready');
      const info = await ev((mode) => {
        const c = g.lesson.cart,
          p = g.p;
        const opponent = g.enemies[0];
        if (mode === 'avoid') {
          p.z = 100;
          opponent.x = c.x - 249;
          opponent.z = c.z;
          until(() => !g.lesson.cart, 280);
          if (!opponent.dead && opponent.hp >= opponent.maxHp) throw Error('球车穿过敌人');
        } else {
          until(() => Math.abs(p.x - c.x) < (mode === 'smash' ? 141 : 143));
          if (mode === 'smash') t.tap('atk');
          else t.press('guard');
          tick(18);
          t.release('guard');
        }
        const who = g.enemies.find((e) => e.hallRole === 'pusher');
        return {
          result: g.lesson.cartResult,
          pusher: who?.id,
          detached: !g.lesson.cart?.pusher,
          balls: g.lesson.balls.length,
          dir: g.lesson.cart?.dir,
        };
      }, mode);
      assert.equal(info.result, mode);
      assert.equal(info.pusher, identity);
      assert(info.detached);
      if (mode === 'smash') assert.equal(info.balls, 5);
      if (mode === 'parry') assert.equal(info.dir, 1);
      await snap('cart-' + mode);
    }
    console.log('PASS 球车让行、精防反推、攻击拆轮、推车人状态保留');
    const height = await ev(() => {
      const values = [];
      for (const [air, foe] of [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ]) {
        start();
        const p = g.p,
          e = t.spawn('juanwang', 65, 0);
        p.h = air ? 86 : 0;
        p.vy = air ? 110 : 0;
        p.grounded = !air;
        e.fh = foe ? 86 : 0;
        e.fvy = foe ? 110 : 0;
        if (foe) e.state = 'air';
        e.cd = 10;
        const before = e.hp;
        t.tap('atk');
        until(() => p.hitDone, 12);
        values.push(before - e.hp);
      }
      return values;
    });
    assert(height[0] > 0 && !height[1] && height[2] > 0 && !height[3]);
    console.log('PASS 地面与浮空的四组高度判定', height);
    const launch = await ev(() => {
      start();
      const p = g.p,
        e = t.spawn('juanwang', 59, 0);
      e.hp = e.maxHp = 230;
      e.cd = 12;
      for (let i = 0; i < 99 && !p.chaseTarget; i++) {
        if (i % 6 === 0) t.tap('atk');
        tick();
      }
      if (!p.chaseTarget) throw Error('四连拳未挑飞 ' + [e.hp, e.x, p.x, e.state, p.state]);
      t.tap('jump');
      tick(4);
      t.tap('atk');
      tick(8);
      return { follow: g.journal.pursuits, p: p.h, h: e.fh, delta: e.x - p.x, damage: e.maxHp - e.hp };
    });
    await snap('juggle');
    assert(launch.follow > 0, JSON.stringify(launch));
    console.log('PASS 连打挑飞、跳跃取消和空中追击', launch);
    const defense = await ev(() => {
      start();
      const p = g.p;
      const guard = t.spawn('zhizhou', 51, 0, true);
      t.ml.setAffix(guard, 'zuobi');
      guard.cd = 10;
      const shield = guard.shield;
      tick(4);
      if (guard.shield !== shield || !guard.boardUp) throw Error('登记板与精英护盾串用');
      for (let i = 0; i < 65 && !guard.guardDelay; i++) {
        if (i % 6 === 0) t.tap('atk');
        tick();
      }
      return { broken: guard.guardDelay > 0, shield, now: guard.shield, counters: g.journal.counters };
    });
    assert(
      defense.broken && defense.shield > defense.now && defense.now > 0 && defense.counters === 1,
      JSON.stringify(defense)
    );
    console.log('PASS 值周生正面挡拳、破防与护盾独立结算');
    const swing = await ev(() => {
      start();
      const e = t.spawn('hutou', 60, 0);
      e.cfg = { ...e.cfg, red: null };
      e.cd = 0;
      until(() => e.state === 'windup');
      if (e.atk.kind !== 'swing') throw Error('普通攻击起手异常');
      const lock = e.face;
      g.p.x = e.x - lock * 50;
      const hp = g.p.hp;
      g.p.inv = 0;
      tick(15);
      const same = e.face === lock;
      until(() => e.state === 'strike' || e.state === 'dash');
      return { same, damage: hp - g.p.hp };
    });
    assert(swing.same && swing.damage === 0, JSON.stringify(swing));
    console.log('PASS 敌人普通近战起手后锁朝向，绕背安全');
    const zones = await ev(() => {
      start(13);
      tick(2);
      g.p.inv = 0;
      const before = g.p.hp;
      const add = (x, z) =>
        g.mlHaz.push({
          x: g.p.x + x,
          z: g.p.z + z,
          rx: 100,
          rz: 100,
          wind: 0.01,
          t: 0,
          delay: 0,
          kind: 'strike',
          dmg: 10,
        });
      add(90, 54);
      tick(1);
      const safe = g.p.hp;
      add(30, 20);
      tick(1);
      return { safe: safe === before, hit: g.p.hp < safe };
    });
    assert(zones.safe && zones.hit, '预警椭圆边界异常');
    for (const mode of ['friend', 'map']) {
      const carried = await ev((mode) => {
        start(11);
        const b = g.lesson;
        b.step = 'fork';
        b.started = true;
        g.p.x = b.fork + 1;
        g.p.z = mode === 'map' ? 312 : 155;
        tick();
        if (mode === 'friend') {
          until(() => b.escort);
          while (g.p.x < b.end + 120) {
            g.p.x += 3;
            tick();
            if (g.p.dead || g.time > 6) throw Error('护送失败');
          }
          until(() => b.escort.arrived, 60);
        } else {
          g.p.x = b.end + 50;
          g.p.z = 311;
          tick();
        }
        t.allDead();
        t.warpStage(11);
        const res = { aid: g.journal.examAid, block: g.lesson.backup, map: !!g.lesson.safety };
        tick(10);
        frame();
        return res;
      }, mode);
      assert.equal(carried.aid, mode);
      assert.equal(carried.map, mode === 'map');
      assert.equal(carried.block, mode === 'friend');
    }
    console.log('PASS 第 11 关的护送和座次表分别影响第 12 关');
    const routes = await ev(() => {
      const seen = [];
      for (let i = 0; i < 15; i++) {
        start(i + 1);
        if (g.map.boss || g.map.bonus) continue;
        const b = g.lesson;
        seen.push(b.event);
        if (!b.plan || !b.plan.rear.length) throw Error('关卡缺少目标 ' + i);
        const { front, flank, mid, rear, extra } = b.plan;
        for (const type of [...front, ...flank, ...mid, ...rear, ...extra]) {
          const cfg = r.ECFG[type.replace(/^!/, '')];
          if (!cfg) throw Error(type + ' 缺少配置');
          const actor = SPR.actors[cfg.actor];
          for (const clip of ['idle', 'walk', 'atk'])
            if (!actor.clips[clip].keys.every((k) => actor.imgs[k]?.naturalWidth > 0))
              throw Error(type + ' ' + clip + ' 缺帧');
        }
      }
      return seen;
    });
    assert.equal(new Set(routes).size, 11);
    console.log('PASS 11 张普通地图的独立事件与所有敌人动作帧');
    for (const [level, move] of [
      [5, 'fan'],
      [10, 'jab'],
      [15, 'tuotang'],
    ]) {
      const cue = await ev((level) => {
        start(level);
        until(() => g.boss.entry <= 0, 120);
        until(() => !!g.boss.pat);
        return g.boss.pat.kind;
      }, level);
      assert.equal(cue, move);
      await snap('boss-' + level);
    }
    console.log('PASS 三位首领分别登场并发动独立招式');
    for (const level of [4, 13]) {
      const data = await ev((level) => {
        start(level);
        if (level === 13) {
          g.journal.stamps = ['r01', 'r02'];
          t.warpStage(12);
          tick(5);
          if (g.lesson.extraRoom) throw Error('未达到印章门槛');
          g.journal.stamps.push('r03');
          t.warpStage(12);
        }
        t.allDead();
        walkTo(level === 4 ? 828 : 1350, 148);
        window.outerChests = g.lootChests;
        window.outerBoxes = g.crates;
        window.outerStore = g.shopNpc;
        window.outerPortal = g.portal;
        t.tap('act');
        tick();
        if (g.passage?.kind !== 'annex') throw Error('暗门进入缺少过渡');
        until(() => !g.passage, 65);
        if (!g.annex || g.shopNpc || g.portal) throw Error('暗室与走廊没有隔离');
        walkTo(647, 267);
        tick(57);
        return {
          opened: g.annex.picked,
          secrets: g.journal.secrets.length,
          stamps: g.journal.stamps.length,
          loot: g.p.relics.length,
        };
      }, level);
      assert(data.opened && data.secrets === 1);
      if (level === 4) assert.equal(data.stamps, 1);
      else assert.equal(data.loot, 2);
      await snap('room-' + level);
      const returned = await ev(() => {
        walkTo(1108, 262);
        t.tap('act');
        tick();
        if (g.passage?.kind !== 'annex') throw Error('暗门退出缺少过渡');
        until(() => !g.passage, 60);
        if (
          g.lootChests !== window.outerChests ||
          g.crates !== window.outerBoxes ||
          g.shopNpc !== window.outerStore ||
          g.portal !== window.outerPortal
        )
          throw Error('进出暗室后重置了走廊物件');
        t.tap('act');
        tick(20);
        if (g.annex || g.journal.secrets.length !== 1) throw Error('重复领取了隐藏奖励');
        walkTo(g.portal.x, g.portal.z);
        t.tap('act');
        tick(2);
        return g.stageIdx;
      });
      assert.equal(returned, level, '允许跳过商店直接过关');
    }
    console.log('PASS 旧档案室、三枚印章解锁、领奖和折返、跳过商店换关');
    const waking = await ev(() => {
      start(6);
      const b = g.lesson;
      const a = b.sleepers[0];
      g.p.x = a.x - 65;
      g.p.z = 331;
      tick(6);
      if (b.alarmed) throw Error('远离蓝圈却被发现');
      g.p.z = a.z;
      tick(36);
      const extra = g.enemies.filter((e) => e.hallRole === 'awake').length;
      t.allDead();
      tick(3);
      return { extra, stamp: g.journal.stamps.length };
    });
    assert.deepEqual(waking, { extra: 1, stamp: 0 });
    console.log('PASS 晚自习绕开与惊醒，一名学生只入场一次');
    const crates = await ev(() => {
      start(7);
      const b = g.lesson;
      b.nextWave = 0.08;
      tick(11);
      if (b.splashes.length !== 2) throw Error('关阀前应有两处喷雾');
      const remaining = [];
      for (const box of b.valves) {
        g.p.x = box.x - 56;
        g.p.z = box.z + 4;
        g.p.face = 1;
        for (let i = 0; i < 90 && !box.dead; i++) {
          if (!(i % 7)) t.tap('atk');
          tick();
        }
        tick(8);
        remaining.push(b.splashes.length);
      }
      if (b.valves.some((c) => !c.dead)) throw Error('可见的阀门无法击破');
      b.nextWave = 0.03;
      tick(9);
      t.allDead();
      tick(4);
      const gold = g.p.gold;
      tick(40);
      return { remaining, leaks: b.splashes.length, stamps: g.journal.stamps, repeat: g.p.gold - gold };
    });
    assert.deepEqual(crates, { remaining: [1, 0], leaks: 0, stamps: ['r07'], repeat: 0 });
    console.log('PASS 两个器材箱可分别关阀、撤掉对应喷雾并结算一次');
    const medals = await ev(() => {
      start(8);
      tick(2);
      const b = g.lesson;
      const get = (n) => {
        g.p.x = b.medals[n].x;
        g.p.z = b.medals[n].z;
        tick(3);
      };
      g.p.en = 0;
      get(0);
      get(1);
      if (b.medals[1].got || g.p.x > b.gate) throw Error('放行前穿过关卡门或获得了远处接力标志');
      b.step = 'advance';
      get(1);
      get(0);
      const energy = g.p.en;
      t.allDead();
      tick(3);
      if (g.journal.stamps.length) throw Error('只拿两枚就结算接力');
      const cash = g.p.gold;
      get(2);
      get(1);
      get(2);
      return { energy, stamp: g.journal.stamps, bonus: g.p.gold - cash };
    });
    assert.deepEqual(medals, { energy: 30, stamp: ['r08'], bonus: 18 });
    console.log('PASS 接力标志只计一次，清场后折返还能拿章');
    const patrol = await ev(() => {
      start(9);
      tick(3);
      const b = g.lesson;
      const stay = (n) => {
        for (let i = 0; i < n; i++) {
          g.p.x = b.lamp.x;
          g.p.z = b.lamp.z;
          tick();
        }
      };
      stay(15);
      g.p.x = 160;
      tick(20);
      if (b.lamp.exposure > 0 || b.alarmed) throw Error('短暂经过探照灯不应立即触发');
      stay(100);
      tick(15);
      return { alarmed: b.alarmed, extra: g.enemies.filter((e) => e.hallRole === 'watch').length };
    });
    assert.deepEqual(patrol, { alarmed: true, extra: 1 });
    console.log('PASS 探照灯短暂经过、持续暴露与一次增援');
    for (const mode of ['early', 'safe', 'hit']) {
      const result = await ev((mode) => {
        start(12);
        const b = g.lesson;
        b.started = true;
        b.flank = true;
        b.step = 'approach';
        b.nextWave = 0.03;
        b.safety = true;
        for (let n = 0; n < 2; n++) {
          until(() => b.waves.length);
          const a = b.waves[0];
          if (b.waves.length !== 2 || !a.safeZ || a.wind < 2) throw Error('座次表预警异常');
          g.p.z = mode === 'hit' ? a.z : a.safeZ;
          g.p.inv = 0;
          g.p.iframe = 0;
          if (n === 1 && mode === 'early') break;
          until(() => !b.waves.length);
          b.nextWave = 0.02;
        }
        t.allDead();
        tick(4);
        return { stamps: g.journal.stamps.length, checks: b.resolved, hits: b.hits };
      }, mode);
      assert.equal(result.stamps, mode === 'safe' ? 1 : 0, JSON.stringify(result));
      assert.equal(result.checks, mode === 'early' ? 1 : 2);
      assert.equal(result.hits > 0, mode === 'hit');
    }
    console.log('PASS 模拟考只结算已落下的两轮红带，提前清场和中招都不发章');
    const revival = await ev(() => {
      start(11);
      tick(72);
      t.kill(g.enemies[0]);
      tick(88);
      const b = g.lesson,
        elite = g.enemies.find((e) => e.elite);
      if (!elite) throw Error('缺少第二批精英');
      t.ml.setAffix(elite, 'bukaowang');
      const before = b.frontLeft;
      t.kill(elite);
      tick(8);
      if (before !== b.frontLeft || !elite.revived) throw Error('复活算了两次击退');
      for (const e of g.enemies) if (e !== elite && !e.dead) t.kill(e);
      tick(8);
      return { step: b.step, left: b.frontLeft, count: b.defeated, quota: b.quota };
    });
    assert.equal(revival.step, 'fork');
    assert.equal(revival.left, 1);
    assert.equal(revival.count, revival.quota);
    console.log('PASS 前排精英复活不重复计数，留一人正常放行');
    for (const char of ['liyijie', 'gojo']) {
      const camera = await ev((char) => {
        t.start(char, { gate: true });
        g.p.x = 727;
        g.p.z = 71;
        g.cam.x = 727;
        t.press('up');
        tick(35);
        t.press('jump');
        let least = 720,
          high = 0;
        for (let n = 0; n < 41; n++) {
          tick();
          const p = g.p,
            dz = p.z - g.cam.z;
          high = Math.max(p.h, high);
          least = Math.min(least, 356 + dz - (p.h + p.scale * 416) * (1 + dz * 0.00026));
        }
        t.release('up');
        t.release('jump');
        tick(24);
        frame();
        return { least, high, stamps: g.journal.stamps.length };
      }, char);
      assert(camera.stamps === 0 && camera.least > 74 && camera.high > 96, JSON.stringify(camera));
    }
    console.log('PASS 两名角色的后排完整跳跃留出任务栏空间，新局清空印章');
    const shop = await ev(() => {
      start(4);
      t.allDead();
      tick(6);
      t.setGold(1500);
      t.shopOpen();
      const memo = g.shop;
      const slot = t.shopStock().findIndex((x) => x.price > 0 && x.price < 1500);
      if (slot < 0) throw Error('货架为空');
      t.shopBuy(slot);
      if (!t.shopStock()[slot].sold) throw Error('商店未登记购买');
      const purse = g.p.gold;
      t.tap('pause');
      tick(21);
      if (g.shop) throw Error('未能离开商店');
      g.p.x = 827;
      g.p.z = 142;
      g.cam.x = 827;
      tick(2);
      frame();
      window.tapArea = (box) => {
        if (!box) throw Error('门口缺少交互提示');
        r.IN.click = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
        r.IN.j.click = true;
        tick();
        until(() => !g.passage, 65);
        tick(6);
        frame();
      };
      tapArea(r.UI.annexPrompt);
      if (!g.annex) throw Error('未能点按进暗室');
      g.p.x = 1110;
      tick();
      frame();
      tapArea(r.UI.annexPrompt);
      if (g.annex || g.lesson.visited || g.p.gold !== purse) throw Error('未领奖退出暗室却被消耗');
      tick(26);
      frame();
      tapArea(r.UI.annexDoor);
      if (!g.annex) throw Error('未领奖应能再次进入');
      walkTo(646, 265);
      tick(60);
      walkTo(1112, 265);
      frame();
      tapArea(r.UI.annexPrompt);
      t.shopOpen();
      return { memo: g.shop === memo, sold: t.shopStock()[slot].sold, rooms: g.journal.secrets, visits: g.stats.shop };
    });
    assert.deepEqual(shop, { memo: true, sold: true, rooms: [4], visits: 1 });
    console.log('PASS 暗门点按、未领奖重进与本关已售货架保留');
    // 同一关的场内出口和中庭出口都要可达。只用测试入口布置清场状态，触发由输入完成。
    await ev(() => {
      window.readyExit = (n) => {
        start(n);
        if (g.boss) {
          t.kill(g.boss);
          tick(66);
          if (!g.cleared) t.clear();
        } else t.allDead();
        tick(42);
        frame();
      };
      window.placeAtGate = (e, x = e.x, z = e.z) => {
        g.p.x = x;
        g.p.z = z;
        g.p.vx = g.p.vz = 0;
        g.p.state = 'idle';
        g.p.h = 0;
        g.p.grounded = true;
        g.cam.x = Math.min(g.cb.camXMax, Math.max(g.cb.camXMin, x + 44));
        tick(5);
        frame();
      };
      window.pass = (e) => {
        placeAtGate(e);
        t.tap('act');
        tick();
        if (g.screen !== 'win' && !g.passage) throw Error('出口未触发 ' + [g.stageIdx + 1, e.name]);
        until(() => !g.passage, 155);
        frame();
      };
    });
    const paths = await ev(() => {
      const counts = { up: 0, down: 0, left: 0, right: 0 },
        routeRooms = [];
      for (let n = 1; n <= 15; n++) {
        readyExit(n);
        const total = g.gates.length;
        if (total < 2 || g.gates.filter((q) => q.market).length !== 1) throw Error('必须同时有场内和中庭出口 ' + n);
        for (let i = 0; i < total; i++) {
          if (i) readyExit(n);
          const e = g.gates[i];
          if (e.x < g.bounds.x0 || e.x > g.bounds.x1 || e.z < g.bounds.z0 * 0.6 || e.z > g.bounds.z1 * 0.6)
            throw Error('出口在可走范围之外');
          counts[e.dir]++;
          placeAtGate(e);
          t.tap('act');
          tick();
          if (n === 15) {
            if (g.screen !== 'win') throw Error('最后一关没有进入结算');
            const clock = g.runTime;
            tick(30);
            frame();
            if (g.runTime !== clock) throw Error('结算计时未停');
            continue;
          }
          if (!g.passage || g.passage.dir !== e.dir) throw Error('出入口方向不符 ' + [n, e.name]);
          const time = g.time,
            clock = g.runTime,
            entry = g.boss?.entry,
            life = g.p.hp;
          let frames = 0;
          const chapter = !e.via && [5, 10].includes(n),
            stairs = ['up', 'down'].includes(e.dir);
          const expected = (stairs ? (e.dir === 'up' ? 1.54 : 1.5) : 1.38) + (chapter ? 0.76 : 0);
          if (!!g.passage.chapter !== chapter) throw Error('章名时机有误 ' + n);
          const sentries = g.enemies.filter((e) => e.noticeIn);
          const initial = sentries.map((e) => [e.x, e.z, e.noticeIn]);
          while (g.passage && frames < 150) {
            if (frames % 4 === 0) t.tap('act');
            if (frames === 7) t.tap('bag');
            if (frames === 13) t.tap('guide');
            tick();
            if (frames % 8 === 0) frame();
            if (
              g.runTime !== clock ||
              g.time !== time ||
              g.boss?.entry !== entry ||
              g.p.hp !== life ||
              g.spawnMarks.length
            )
              throw Error('过场中推进了计时、战斗或首领动作 ' + n);
            frames++;
          }
          if (sentries.some((e, k) => e.x !== initial[k][0] || e.z !== initial[k][1] || e.noticeIn !== initial[k][2]))
            throw Error('前排提前行动 ' + n);
          if (Math.abs(frames - expected * 60) > 1) throw Error('实际用时与出口节奏不符 ' + [n, frames, expected]);
          if (g.passage || frames < 75 || g.bagOpen || g.npcPanel || g.handbook || g.shop)
            throw Error('输入穿透或转场未完成');
          if (e.via) {
            if (g.way?.id !== e.via || g.portal || g.shopNpc || g.stageIdx !== n - 1) throw Error('岔道错误');
            routeRooms.push(e.via);
            pass(g.gates.find((q) => !q.back));
          }
          if (g.stageIdx !== n || g.cleared || g.stats.cleared !== 1) throw Error('重复计奖或跳关 ' + n);
          if (e.dir === 'left' && (!g.boss || g.boss.x >= g.p.x || g.p.face !== -1))
            throw Error('西门人物没有从右侧进场');
          tick(4);
          frame();
        }
      }
      return { counts, routeRooms };
    });
    assert.deepEqual(paths.routeRooms, ['bridge', 'rain', 'clock']);
    assert(Object.values(paths.counts).every((n) => n > 0));
    console.log('PASS 15 关的四向出口、时间冻结、连按拦截、西门入场及结算', paths.counts);

    const alt = await ev(() => {
      readyExit(1);
      const back = g.gates[0],
        cr = g.crates,
        store = g.shopNpc;
      const open = () => pass(g.gates.find((e) => e.via));
      const out = () => pass(g.gates.find((e) => !e.back));
      const leave = () => pass(g.gates.find((e) => e.back));
      open();
      const a = g.way;
      for (const [x, z] of a.def.items) walkTo(x, z);
      if (!g.journal.craneReady || !a.progress.won) throw Error('天桥纸鹤未收齐');
      leave();
      if (g.gates[0] !== back || g.crates !== cr || store !== g.shopNpc) throw Error('折返后场地重置');
      open();
      if (g.way.progress.got.length !== 3) throw Error('重入天桥丢失进度');
      out();
      const hp = g.p.hp;
      if (!g.craneShield || t.hurt(10).hp !== hp || t.hurt(10).hp >= hp) throw Error('纸鹤只应挡一次伤害');
      readyExit(5);
      open();
      g.p.en = 0;
      const cash = g.p.gold;
      for (const [x, z] of g.way.def.items) {
        walkTo(x + 53, z);
        g.p.face = -1;
        t.tap('atk');
        tick(34);
      }
      if (!g.way.progress.won || g.p.en < 50 || g.p.gold < cash + 30) throw Error('车棚点灯未结算');
      const gold = g.p.gold;
      leave();
      open();
      if (g.p.gold !== gold || !g.way.progress.won) throw Error('车棚奖励重复');
      out();
      readyExit(10);
      open();
      const hp0 = g.p.hp,
        spare = g.p.retake || 0;
      const towerPixels = () => {
        frame();
        const c = cv.getContext('2d'),
          zoom = cv.width / 1280;
        const y = Math.round((356 - g.cam.z + 7) * zoom);
        return [-46, 0, 46]
          .map((offset) => {
            const x = Math.round((640 + 800 - g.cam.x + offset) * zoom);
            const [r, gc, b] = c.getImageData(x, y, 1, 1).data;
            return gc > 136 ? (gc > r + 30 ? 'won' : 'lit') : 'off';
          })
          .join(' ');
      };
      if (towerPixels() !== 'lit lit lit') throw Error('切磋初始灯错误 ' + towerPixels());
      for (let n = 0; n < 3; n++) {
        t.hurt(40);
        if (towerPixels() !== ['lit lit off', 'lit off off', 'off off off'][n])
          throw Error('切磋灯与失手次数不符 ' + towerPixels());
      }
      tick(8);
      frame();
      if (!g.way.progress.lost || g.p.hp !== hp0 || g.p.dead || g.enemies.length)
        throw Error('切磋失败不能扣血或卡关');
      leave();
      open();
      if (towerPixels() !== 'off off off') throw Error('切磋失败重入天台亮灯错误');
      if (g.way.rival || g.p.retake !== spare) throw Error('切磋失败后可重复领奖');
      out();
      readyExit(10);
      open();
      const v = g.p.retake || 0;
      t.kill(g.way.rival);
      tick(12);
      if (g.p.retake !== v + 1) throw Error('切磋胜利未拿到补考');
      leave();
      open();
      if (towerPixels() !== 'won won won') throw Error('切磋获胜重入天台亮灯错误 ' + towerPixels());
      out();
      return { spare: g.p.retake - v, stage: g.stageIdx };
    });
    assert.deepEqual(alt, { spare: 1, stage: 10 });
    console.log('PASS 纸鹤护身、点灯、切磋胜负与折返不重复发奖');
    const holds = await ev(() => {
      readyExit(2);
      const gate = g.gates[0];
      placeAtGate(gate);
      t.press('up');
      tick(7);
      t.release('up');
      tick(5);
      if (g.passage || gate.charge > 0) throw Error('短按误入或未取消');
      t.press('up');
      until(() => !!g.passage, 42);
      const entryZ = g.p.z;
      until(() => !g.passage, 103);
      tick(4);
      t.release('up');
      if (g.p.z >= entryZ) throw Error('过门后丢失方向');
      readyExit(3);
      placeAtGate(g.gates[0]);
      t.press('down');
      until(() => !!g.passage);
      t.release('down');
      until(() => g.transition < 0.07, 99);
      t.tap('jump');
      tick();
      until(() => !g.passage);
      tick(3);
      if (g.p.h < 1) throw Error('落脚前的短按丢失');
      readyExit(4);
      const west = g.gates.find((e) => e.dir === 'left');
      placeAtGate(west);
      t.press('left');
      until(() => !!g.passage);
      t.release('left');
      t.tap('pause');
      tick();
      until(() => !g.passage, 103);
      const paused = g.paused;
      t.tap('pause');
      tick();
      return { paused, stage: g.stageIdx };
    });
    assert.deepEqual(holds, { paused: true, stage: 4 });
    console.log('PASS 方向长按、松手取消、落脚动作缓冲和过场暂停');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    const reduced = await ev(() => {
      readyExit(1);
      placeAtGate(g.portal);
      t.tap('act');
      tick();
      const type = g.passage?.kind;
      tick(6);
      frame();
      tick(15);
      return type === 'fade' && g.stageIdx === 1 && !g.passage;
    });
    assert(reduced, '减少动态效果应使用短淡化');
    console.log('PASS 系统减少动态效果');
    assert.deepEqual(errors, []);
    console.log('PASS no runtime, console or network errors');
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});

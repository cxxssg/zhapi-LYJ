// 2.5D 轮回闯关全流程回归。默认走浏览器的正常帧循环，--fast 将每个战斗帧按 1/60 秒推进并绘制。
// CHROME 可指定 Chromium 可执行文件。CHAR=liyijie 或 gojo，EXAM=1 可测试期末考试。
// 设 TOUR=1 时额外寻找暗室与座次表或护送同学，LANE=rail 选下路，默认走上路。
// 设 OUT=/path 保存各关截图及 JSON 战报。仅在全新的测试浏览器上下文内运行。
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const path = require('node:path'),
  fs = require('node:fs');
const { OUT, CHROME, CHAR = 'gojo', EXAM, TOUR, LANE = 'window' } = process.env;
const fast = process.argv.includes('--fast');
const url = pathToFileURL(path.resolve(__dirname, '..', '下课别走.html')).href;
const errors = [];
async function main() {
  if (!['gojo', 'liyijie'].includes(CHAR)) throw Error('CHAR 必须是 gojo 或 liyijie');
  if (!['window', 'rail'].includes(LANE)) throw Error('LANE 必须是 window 或 rail');
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => {
      errors.push(e.stack);
      console.error(e.stack);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    if (fast)
      await page.addInitScript(() => {
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (fn) =>
          raf((t) => {
            if (!window.manual) fn(t);
          });
        // 快进不创建超过实时播放速度的音频节点。
        window.AudioContext = window.webkitAudioContext = undefined;
      });
    await page.goto(url);
    await page.waitForFunction(() => window.__xkbz?.bootDone());
    await page.keyboard.press('2');
    await page.waitForFunction(() => RG3.active && RG3.G.screen === 'select');
    if (CHAR === 'gojo') await page.keyboard.press('ArrowRight');
    await page.waitForFunction((char) => RG3.G.charId === char, CHAR);
    if (EXAM === '1') {
      const r = await page.evaluate(() => RG3.UI.examBtn);
      await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
      await page.waitForFunction(() => RG3.G.hardExam);
    }
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => RG3.G.screen === 'play' && RG3.G.relicGate);
    await page.exposeFunction('onPoint', (result) => {
      if (OUT && result.image)
        fs.writeFileSync(path.join(OUT, result.name + '.jpg'), Buffer.from(result.image.split(',')[1], 'base64'));
      if (result.log && /clear|dead|win|stuck/.test(result.name)) console.log(JSON.stringify(result.log));
    });
    await page.addScriptTag({ content: advance.toString() });
    const result = await page.evaluate(
      async (cfg) => {
        window.manual = cfg.fast;
        window.route = {
          upper: cfg.upper,
          awakened: [],
          courtyards: [],
          frame: 0,
          held: new Set(),
          marks: new Set(),
          retries: 0,
          results: [],
          keys: {},
        };
        for (;;) {
          if (!cfg.fast) await new Promise(requestAnimationFrame);
          const r = advance(cfg);
          if (r.name) await onPoint(r);
          if (r.done) return r.done;
        }
      },
      { fast, tour: TOUR === '1', shots: !!OUT, upper: LANE !== 'rail' },
    );
    if (OUT) fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ ...result, errors }, null, 2));
    if (result.screen === 'win') {
      const before = await page.evaluate(() => RG3.G.runTime);
      await page.evaluate(() => {
        if (window.manual) RG3.update(0.05);
      });
      await page.waitForTimeout(120);
      if (before !== (await page.evaluate(() => RG3.G.runTime))) throw Error('结算计时没有停止');
    }
    if (
      result.tour &&
      (!result.journal.secrets.includes(4) || !result.journal.secrets.includes(13) || !result.journal.examAid)
    )
      throw Error('支线路线未完成 ' + JSON.stringify(result.journal));
    if (result.exam && result.awakened.join(',') !== '5,10,15') throw Error('有首领没有觉醒 ' + result.awakened);
    if (result.screen !== 'win' || !result.complete || errors.length)
      throw Error('通关验证失败 ' + JSON.stringify(errors));
    console.log('PASS', result.character, result.stats);
  } finally {
    await browser.close();
  }
}
function advance({ shots, fast, tour }) {
  const rg = window.RG3,
    g = rg.G,
    b = window.route;
  // 只通过 keydown / keyup 送入动作，不访问作弊接口。
  const emit = (code, down) => {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
    if (down) b.keys[code] = (b.keys[code] || 0) + 1;
  };
  const step = (dirs = '', tap = '') => {
    const keys = new Set([...dirs].map((k) => 'Key' + k.toUpperCase()));
    for (const k of b.held) if (!keys.has(k)) emit(k, false);
    for (const k of keys) if (!b.held.has(k)) emit(k, true);
    const code = /^[0-9]$/.test(tap) ? 'Digit' + tap : tap.length === 1 ? 'Key' + tap.toUpperCase() : tap;
    if (tap) emit(code, true);
    if (fast) rg.update(1 / 60);
    if (tap) emit(code, false);
    b.held = keys;
    b.frame++;
    if (fast) rg.draw(1);
  };
  function snap(label, show = true, done = false) {
    const p = g.p,
      name = String(g.stageIdx + 1).padStart(2, '0') + '-' + label;
    const log = {
      name,
      screen: g.screen,
      room: g.map.name,
      at: Math.round(g.runTime),
      s: Math.round(g.time),
      x: Math.round(p.x),
      z: Math.round(p.z),
      hp: Math.ceil(p.hp),
      en: p.en,
      kills: g.stats.kills,
      combo: g.maxCombo,
      boss: g.boss?.hp,
      gold: p.gold,
      state: p.state,
      beer: p.drinks.beer,
      retries: b.retries,
      event: g.lesson?.event,
      route: g.lesson?.route,
      status: g.lesson?.step,
    };
    if (label === 'clear') b.results.push(log);
    let image;
    if (shots && show) {
      image = document.getElementById('game').toDataURL('image/jpeg', 0.9);
    }
    return {
      log,
      image,
      name,
      done: done
        ? {
            screen: g.screen,
            complete:
              b.results.length === 15 && g.stats.cleared === 15 && g.stats.shop === 15 && b.courtyards.length === 15,
            courtyards: b.courtyards,
            stages: b.results,
            stats: g.stats,
            journal: g.journal,
            retries: b.retries,
            seconds: g.runTime,
            maxCombo: g.maxCombo,
            character: p.charId,
            tour,
            frameMode: fast ? 'fixed60' : 'browser',
            frames: b.frame,
            requestedLane: b.upper ? 'window' : 'rail',
            exam: g.hardExam,
            awakened: b.awakened,
            keys: b.keys,
          }
        : null,
    };
  }
  for (let n = 0; n < (fast ? 120 : 1); n++) {
    const p = g.p,
      t = g.time,
      st = g.stageIdx + 1;
    const once = (key) => {
      key = st + ':' + key;
      if (b.marks.has(key)) return false;
      b.marks.add(key);
      return true;
    };
    if (g.screen === 'win') {
      if (g.winT < 1) {
        step();
        continue;
      }
      return snap('win', true, true);
    }
    if (g.screen === 'dead') {
      if (g.deadT < 0.8) {
        step();
        continue;
      }
      b.retries++;
      const end = b.retries > 15,
        report = snap('dead-' + b.retries, true, end);
      if (!end) step('', 'Enter');
      return report;
    }
    if (g.screen !== 'play' || t > 300 || g.runTime > 3200 || b.frame > 500000) return snap('stuck', true, true);
    if (g.boss?.mb?.p2?.state === 'awaken' && once('awaken')) {
      b.awakened.push(st);
      return snap('awaken');
    }
    if (g.boss?.mb?.p2?.state === 'heal' && once('heal')) return snap('heal');
    const active = g.enemies.filter((e) => !e.dead);
    const d = (a) => Math.hypot(a.x - p.x, a.z - p.z);
    const move = (a, bx = 10, bz = 7) => {
      const dx = a.x - p.x,
        dz = a.z - p.z;
      return (Math.abs(dx) > bx ? (dx > 0 ? 'd' : 'a') : '') + (Math.abs(dz) > bz ? (dz > 0 ? 's' : 'w') : '');
    };
    const nearest = (list) => list.slice().sort((a, b) => d(a) - d(b))[0];
    const free = ['idle', 'run', 'guard'].includes(p.state);
    // 通过开局宝箱、每关商店和出口。走近战利品会自动领取。
    if (g.relicPick) {
      if (g.relicPick.t < 0.5) {
        step();
        continue;
      }
      if (once('pick')) return snap('pick');
      step('', '2');
      continue;
    }
    if (g.relicGate) {
      if (t < 0.9) {
        step();
        continue;
      }
      if (once('spawn')) return snap('spawn');
      step('', 'e');
      continue;
    }
    if (g.shop) {
      if (g.shopNpc.x <= g.map.wx || p.x <= g.map.wx || g.portal.x <= g.shopNpc.x || g.portal.x >= g.bounds.x1)
        throw Error('第 ' + st + ' 关中庭商店或传送点越界');
      if (g.shop.t < 0.4) {
        step();
        continue;
      }
      if (once('shop')) return snap('shop');
      step('', 'Escape');
      continue;
    }
    if (g.handbook || g.npcPanel || g.bagOpen || g.paused || g.codexOpen || g.talentOpen) {
      step('', 'Escape');
      continue;
    }
    const scene = g.lesson;
    if (tour && scene && !g.cleared) {
      const s = scene;
      if ((st === 3 || st === 14) && !s.cartResult) {
        const c = s.cart;
        if (!c || c.state === 'ready') {
          step();
          continue;
        }
        const dx = (p.x - c.x) * c.dir;
        if (dx >= 0) {
          if (dx < 167 && Math.abs(p.z - c.z) < 46 && free) step('', 'j');
          else step(Math.abs(p.z - c.z) > 26 ? (p.z > c.z ? 'w' : 's') : '');
          continue;
        }
      }
      // 预警即将结束时，先停止追敌，走到没有被标记的车道。
      const warning = s.waves.find((x) => !x.fired && !x.paper);
      if (warning) {
        const safe = warning.safeZ || (warning.z > 221 ? 111 : 350);
        if (once('alarm')) return snap('alarm');
        if (Math.abs(p.z - safe) > 15) {
          step(p.z > safe ? 'w' : 's');
          continue;
        }
        if (warning.wind - warning.t < 0.66) {
          step();
          continue;
        }
      }
      if (st === 6 && p.x > 804 && p.x < 1920 && p.z < 251 && t < 65) {
        step('s');
        continue;
      }
      if (st === 9 && !s.alarmed && s.lamp?.exposure > 0.18) {
        const escape = p.z > s.lamp.z ? 's' : 'w';
        step(escape, p.dodgeCd <= 0 ? 'l' : '');
        continue;
      }
      if (st === 11 && t < 90) {
        if (s.escort && !s.escort.arrived) {
          const q = s.escort;
          if (once('escort')) return snap('escort');
          const aim = q.wait ? q.x : q.x + 108;
          step(move({ x: Math.min(aim, s.end + 184), z: 150 }));
          continue;
        }
        if (s.paper && !s.paper.got) {
          if (once('collect')) return snap('collect');
          step(move(s.paper));
          continue;
        }
      }
    }
    if (scene && !g.cleared) {
      if (scene.cart?.state === 'roll') {
        if (once('cart')) return snap('cart');
        const c = scene.cart;
        const gap = (p.x - c.x) * c.dir;
        if (free && Math.abs(p.z - c.z) < 42 && gap > 0 && gap < 165) {
          if (p.state !== 'guard') step('k');
          else step(gap > 88 ? 'k' : '');
          continue;
        }
      }
      if (scene.cartResult === 'parry' && once('reverse')) return snap('reverse');
      if (scene.step === 'advance') {
        step('d');
        continue;
      }
      if (scene.step === 'fork') {
        if (p.x > scene.gate - 85 && once('choice')) return snap('choice');
        const zLane = b.upper ? 154 : 311;
        step(
          p.x > scene.fork - 119 && Math.abs(zLane - p.z) > 44
            ? p.z < zLane
              ? 's'
              : 'w'
            : move({ x: scene.fork + 75, z: zLane }),
        );
        continue;
      }
      if (scene.step === 'target' && scene.goal && once('leader')) return snap('leader');
      const danger = scene.waves.find((a) => !a.fired && Math.abs(p.z - a.z) < a.half + 19);
      if (danger && once('alarm')) return snap('alarm');
      if (danger && free && danger.t > 0.17) {
        const safe = danger.safeZ || (danger.z > 219 ? 111 : 356);
        step(p.z > safe ? 'w' : 's');
        continue;
      }
      if (scene.step === 'approach' && (!active.length || (!active.some((e) => d(e) < 160) && p.x < scene.end + 18))) {
        const dest =
          scene.event === 'papers' && !b.upper && !scene.paper?.got
            ? { x: scene.end + 46, z: 311 }
            : { x: scene.end + 84, z: 206 };
        if (tour && st === 6) dest.z = 309;
        step(move(dest));
        continue;
      }
    }
    if (g.boss?.entry > 0) {
      if (g.boss.entry < 0.85 && once('enter')) return snap('enter');
      step('d');
      continue;
    }
    if (g.boss?.state === 'windup' && g.boss.pat?.personal && once(g.boss.pat.kind)) return snap(g.boss.pat.kind);
    if (g.cleared) {
      if (p.x > g.map.wx && once('courtyard')) {
        b.courtyards.push(st);
        return snap('courtyard');
      }
      if (g.clearT > 0.32 && once('clear')) return snap('clear', true);
      if (g.clearT < 0.4) {
        step();
        continue;
      }
      if (p.hp < p.maxHp - 22 && p.drinks.beer > 0 && free) {
        step('', '1');
        continue;
      }
      if (p.en <= 60 && p.drinks.baijiu > 0 && free) {
        step('', '2');
        continue;
      }
      if (tour && g.clearT < 94) {
        const s = g.lesson;
        if (g.annex) {
          if (g.annex.picked) {
            if (once('prize')) return snap('prize');
            if (p.x > 1054 && free) step('', 'e');
            else step('d');
          } else {
            if (once('room')) return snap('room');
            step(move({ x: 640, z: 267 }));
          }
          continue;
        }
        if ((st === 4 || st === 13) && s.extraRoom && !s.visited) {
          const door = { x: st === 4 ? 828 : 1350, z: 153 };
          if (d(door) < 52 && free) step('', 'e');
          else step(move(door));
          continue;
        }
        if ((st === 2 || st === 7 || st === 8) && !g.journal.stamps.includes(g.map.id) && g.clearT < 45) {
          const item = nearest(
            st === 8
              ? s.medals.filter((m) => !m.got)
              : st === 7
                ? s.valves.filter((v) => !v.dead)
                : g.crates.filter((c) => !c.dead && c.type === 'files'),
          );
          if (item) {
            if (st === 8) step(move(item));
            else if (Math.abs(p.x - item.x) > 69 || Math.abs(p.z - item.z) > 26) step(move(item, 36, 6));
            else if ((item.x - p.x) * p.face < 0) step(item.x > p.x ? 'd' : 'a');
            else step('', free ? 'j' : '');
            continue;
          }
        }
        if (st === 13) {
          const c = nearest(g.lootChests.filter((c) => !c.dead && !c.opened));
          if (c) {
            step(move(c));
            continue;
          }
        }
      }
      const chest = nearest(g.lootChests.filter((c) => !c.opened && !c.dead && d(c) < 450 && g.clearT < 4));
      if (chest) {
        step(move(chest));
        continue;
      }
      const dst = g.shopTalked ? g.portal : g.shopNpc;
      if (d(dst) < 44 && free) {
        if (g.shopTalked && once('exit')) return snap('exit');
        step('', 'e');
      } else step(move(dst), d(dst) > 240 && p.dodgeCd <= 0 ? 'l' : '');
      continue;
    }
    if (t > 0.5 && once('intro')) return snap('intro', st > 1);
    if (t > 6 && once('fight')) return snap('fight');
    if (g.boss && g.boss.hp / g.boss.maxHp < 0.45 && once('rage')) return snap('rage');
    if (t > 22 && active.length >= 3 && once('mob')) return snap('mob');
    if (t > 50 && once('50')) return snap('50', true);
    // 战斗：优先首领，沿纵深对齐，技能冷却中就近身连击。
    const mob = nearest(active),
      boss = g.boss && !g.boss.dead ? g.boss : null;
    let target = boss || (scene?.goal && !scene.goal.dead ? scene.goal : mob);
    if (tour && scene?.event === 'radio' && scene.route === 'window' && scene.caught < 2) {
      const help = nearest(active.filter((e) => e.hallRole === 'backup'));
      if (help) target = help;
    }
    const gojo = p.charId === 'gojo';
    if (free && p.hp < p.maxHp - 28 && p.drinks.beer > 0 && (gojo || !mob || d(mob) > 260)) {
      step('', '1');
      continue;
    }
    if (
      free &&
      p.en >= 100 &&
      (boss || active.length >= 3 || active.length >= 2 || (scene?.goal && !scene.goal.dead))
    ) {
      step('', 'r');
      continue;
    }
    if (free && p.en <= 60 && p.drinks.baijiu > 0 && (gojo || !mob || d(mob) > 280)) {
      step('', '2');
      continue;
    }
    if (
      free &&
      gojo &&
      p.cd.purple <= 0 &&
      target &&
      d(target) < 520 &&
      d(target) > 12 &&
      (boss || active.length >= 3 || !g.director.queue.length)
    ) {
      step(move(target), 'o');
      continue;
    }
    if (
      free &&
      gojo &&
      p.cd.blue <= 0 &&
      active.length &&
      (active.length >= 3 || (!g.director.queue.length && !g.spawnMarks.length) || boss)
    ) {
      step(move(target), 'u');
      continue;
    }
    if (
      free &&
      p.inv <= 0.02 &&
      p.iframe <= 0.02 &&
      (active.some((e) => e.state === 'windup' && e.sd - e.st < 0.16 && d(e) < 185) ||
        g.projs.some((e) => !e.dead && d(e) < 55 && e.owner !== 'player'))
    ) {
      step('k');
      continue;
    }
    if (!target) {
      step();
      continue;
    }
    const dx = Math.abs(target.x - p.x),
      dz = Math.abs(target.z - p.z);
    const range = target.cfg.boss ? 94 : 78;
    if (dx <= range && dz < (target.cfg.boss ? 45 : 33)) {
      if (free || (p.state === 'attack' && !p.queued && p.st > 0.055)) step('', 'j');
      else step();
    } else {
      const dst = move(target, 48, 9);
      step(dst, free && p.dodgeCd <= 0 && (dx > 220 || dz > 118) ? 'l' : '');
    }
  }
  return {};
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

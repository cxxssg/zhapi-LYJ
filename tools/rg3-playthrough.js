// 2.5D 轮回闯关全流程回归。默认走浏览器的正常帧循环，--fast 将每个战斗帧按 1/60 秒推进并绘制。
// CHROME 可指定 Chromium 可执行文件。CHAR=liyijie 或 gojo，EXAM=1 可测试期末考试。
// 设 TOUR=1 时额外寻找暗室与座次表或护送同学，LANE=rail 选下路，默认走上路。
// CAMPUS_ROUTE=shop 逐关逛店（默认），direct 走场内直达，explore 走岔道与西门。
// --touch 在模拟手机横屏中点击入口和选人卡，战斗时向游戏画布派发摇杆与按钮的 PointerEvent。
// 设 OUT=/path 保存各关截图及 JSON 战报。仅在全新的测试浏览器上下文内运行。
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const path = require('node:path'),
  fs = require('node:fs');
const { OUT, CHROME, CHAR = 'gojo', EXAM, TOUR, CAMPUS_ROUTE = 'shop', LANE = 'window' } = process.env;
const fast = process.argv.includes('--fast');
const touch = process.argv.includes('--touch');
const url = pathToFileURL(path.resolve(__dirname, '..', '下课别走.html')).href;
const errors = [];
async function main() {
  if (!['gojo', 'liyijie'].includes(CHAR)) throw Error('CHAR 必须是 gojo 或 liyijie');
  if (!['window', 'rail'].includes(LANE)) throw Error('LANE 必须是 window 或 rail');
  if (!['shop', 'direct', 'explore'].includes(CAMPUS_ROUTE))
    throw Error('CAMPUS_ROUTE 必须是 shop、direct 或 explore');
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
  try {
    const page = await browser.newPage(
      touch
        ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }
        : { viewport: { width: 1280, height: 720 } }
    );
    page.on('request', (request) => {
      if (/^https?:/.test(request.url())) errors.push(request.url().slice(0, 140));
    });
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
    await page.waitForFunction(() => window.__xkbz?.bootDone() && window.RG3 && BOOT.fadeIn <= 0);
    const tap = async (fn) => {
      const zone = await page.evaluate(fn),
        box = await page.locator('#game').boundingBox();
      await page.touchscreen.tap(
        box.x + ((zone.x + zone.w / 2) * box.width) / 1280,
        box.y + ((zone.y + zone.h / 2) * box.height) / 720
      );
    };
    if (touch) await tap(() => RG3.titleBtn);
    else await page.keyboard.press('Enter');
    await page.waitForFunction(() => RG3.active && RG3.G.screen === 'select');
    if (touch) {
      if (CHAR === 'gojo') await tap(() => RG3.UI.selCards[1]);
      else await tap(() => RG3.UI.selCards[0]);
    } else if (CHAR === 'gojo') await page.keyboard.press('ArrowRight');
    await page.waitForFunction((char) => RG3.G.charId === char, CHAR);
    if (EXAM === '1') {
      if (touch) await tap(() => RG3.UI.examBtn);
      else await page.keyboard.press('h');
      await page.waitForFunction(() => RG3.G.hardExam);
    }
    if (touch) await tap(() => RG3.UI.selStart);
    else await page.keyboard.press('Enter');
    await page.waitForFunction(() => RG3.G.screen === 'play' && RG3.G.relicGate && RG3.UI.chestPrompt);
    await page.exposeFunction('onPoint', (result) => {
      if (OUT && result.image)
        fs.writeFileSync(path.join(OUT, result.name + '.jpg'), Buffer.from(result.image.split(',')[1], 'base64'));
      if (result.log && /clear|dead|win|stuck/.test(result.name)) console.log(JSON.stringify(result.log));
    });
    await page.addScriptTag({ content: touchStep.toString() + '\n' + advance.toString() });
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
          samples: {},
          blanks: 0,
        };
        for (;;) {
          if (!cfg.fast) await new Promise(requestAnimationFrame);
          const r = advance(cfg);
          if (r.name) await onPoint(r);
          if (r.done) return r.done;
        }
      },
      { fast, touch, pathMode: CAMPUS_ROUTE, tour: TOUR === '1', shots: !!OUT, upper: LANE !== 'rail' }
    );
    if (OUT) fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ ...result, errors }, null, 2));
    if (touch) {
      const q = result.touchEvents;
      if (!q?.pointermove || !q.j || !q.e || q.pointerup !== q.pointerdown)
        throw Error('摇杆、交互或抬手记录异常 ' + JSON.stringify(q));
      console.log('PASS 模拟触控', q.pointerdown, '次按下与抬起', q.pointermove, '次摇杆移动');
    }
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
    if (
      result.pathMode === 'explore' &&
      (!result.journal.ways.bridge?.won ||
        !result.journal.ways.rain?.won ||
        !(result.journal.ways.clock?.won || result.journal.ways.clock?.lost) ||
        ![4, 9, 14].every((n) => result.journal.pages[n - 1]?.exit?.dir === 'left'))
    )
      throw Error('未走完三条岔路或西门');
    if (result.exam && result.awakened.join(',') !== '5,10,15') throw Error('有首领没有觉醒 ' + result.awakened);
    if (result.screen !== 'win' || !result.complete || errors.length)
      throw Error('通关验证失败 ' + JSON.stringify(errors));
    console.log('PASS', result.character, result.stats);
  } finally {
    await browser.close();
  }
}
function touchStep(rg, g, b, fast) {
  // 手机输入对照。使用游戏中的摇杆、触屏按钮和实际提示矩形。
  const cv = document.querySelector('#game'),
    area = cv.getBoundingClientRect(),
    ui = rg.UI;
  const point = (id, kind, x, y) => {
    cv.dispatchEvent(
      new PointerEvent(kind, {
        pointerId: id,
        pointerType: 'touch',
        buttons: kind === 'pointerup' ? 0 : 1,
        bubbles: true,
        cancelable: true,
        clientX: area.left + (x * area.width) / 1280,
        clientY: area.top + (y * area.height) / 720,
      })
    );
    b.samples[kind] = (b.samples[kind] || 0) + 1;
  };
  const buttons = {
    j: [1150, 622],
    k: [1046, 614],
    l: [1052, 512],
    r: [966, 470],
    u: [952, 566],
    i: [928, 638],
    o: [1004, 672],
    Space: [1198, 506],
    1: [63, 104],
    2: [154, 104],
  };
  return (dirs = '', tap = '') => {
    const dx = Number(dirs.includes('d')) - Number(dirs.includes('a')),
      dz = Number(dirs.includes('s')) - Number(dirs.includes('w'));
    if ((dx || dz) && !g.passage && g.screen === 'play') {
      if (!rg.IN.joy.on) {
        if (b.held.delete('joy')) point(7, 'pointerup', 152, 576);
        point(7, 'pointerdown', 152, 576);
      }
      if (b.dirs !== dirs || !b.held.has('joy')) {
        point(7, 'pointermove', 152 + dx * 47, 576 + dz * 47);
        b.dirs = dirs;
        b.held.add('joy');
      }
    } else {
      if (b.held.has('joy')) point(7, 'pointerup', 152, 576);
      b.dirs = '';
      b.held.delete('joy');
    }
    if (dirs.includes('k') && !b.held.has('guard')) {
      point(10, 'pointerdown', ...buttons.k);
      b.held.add('guard');
      b.samples.guard = (b.samples.guard || 0) + 1;
    } else if (!dirs.includes('k') && b.held.has('guard')) {
      point(10, 'pointerup', ...buttons.k);
      b.held.delete('guard');
    }
    if (tap === 'Space') {
      b.jumpUntil = g.runTime + 0.18;
      tap = '';
    }
    if (g.runTime < b.jumpUntil && !b.held.has('jump')) {
      point(8, 'pointerdown', ...buttons.Space);
      b.held.add('jump');
      b.samples.jump = (b.samples.jump || 0) + 1;
    } else if (!(g.runTime < b.jumpUntil) && b.held.has('jump')) {
      point(8, 'pointerup', ...buttons.Space);
      b.held.delete('jump');
    }
    const at = (r) => (r ? [r.x + r.w * 0.5, r.y + r.h * 0.5] : null);
    let q;
    if (tap === 'e') {
      if (g.relicGate) q = at(ui.chestPrompt);
      else if (
        g.annex ||
        (g.lesson?.extraRoom && !g.lesson.visited && g.p.z < 194 && Math.abs(g.p.x - (g.map.bonus ? 1350 : 828)) < 110)
      )
        q = at(ui.annexPrompt);
      else q = at(ui.roadHits?.[0]) || at(ui.npcPrompt) || at(ui.portalPrompt);
    } else if (tap === 'Escape') {
      q = at(
        g.shop
          ? ui.shopLeave
          : g.paused
            ? ui.pauseResume
            : g.npcPanel
              ? ui.npc8Close
              : g.bagOpen
                ? ui.bagClose
                : g.talentOpen
                  ? ui.talClose
                  : g.handbook
                    ? ui.bookLinks?.find((o) => o.id === 'close')
                    : null
      );
    } else if (tap === 'Enter') q = at(ui.deadRetry);
    else if (tap === '2' && g.relicPick) q = [640, 355];
    else if (tap) q = buttons[tap];
    if (tap && !q) {
      if (++b.blanks >= 80)
        throw Error(
          '未定位按钮 ' +
            JSON.stringify([g.stageIdx, tap, g.p.x, g.p.z, !!g.npcPanel, !!g.bagOpen, !!g.shop, !!g.annex, g.screen])
        );
    }
    if (q) {
      b.blanks = 0;
      point(9, 'pointerdown', ...q);
      const name = g.relicPick ? 'pick' : tap;
      b.samples[name] = (b.samples[name] || 0) + 1;
    }
    if (fast) rg.update(1 / 60);
    if (q) point(9, 'pointerup', ...q);
    b.frame++;
    if (fast) rg.draw(cv.width / 1280);
  };
}

function advance({ shots, fast, touch, tour, pathMode }) {
  const rg = window.RG3,
    g = rg.G,
    b = window.route;
  // 两种输入共用同一套走位决策，只读取角色与关卡状态。
  const emit = (code, down) => {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
    if (down) b.keys[code] = (b.keys[code] || 0) + 1;
  };
  const keyStep = (dirs = '', tap = '') => {
    const keys = new Set([...dirs].map((k) => 'Key' + k.toUpperCase()));
    if (tap === 'Space') {
      b.jumpUntil = g.runTime + 0.18;
      tap = '';
    }
    if (g.runTime < b.jumpUntil) keys.add('Space');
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
  const step = touch ? touchStep(rg, g, b, fast) : keyStep;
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
      stamp: !!g.journal?.stamps.includes(g.map?.id),
      cart: g.lesson?.cartResult || undefined,
      checks: g.lesson?.event === 'exam' ? g.lesson?.resolved : undefined,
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
              b.results.length === 15 &&
              g.stats.cleared === 15 &&
              (pathMode === 'shop'
                ? g.stats.shop === 15 && b.courtyards.length === 15
                : g.journal.pages.slice(0, 14).every((info) => info.exit && !info.exit.market)),
            courtyards: b.courtyards,
            stages: b.results,
            stats: g.stats,
            journal: g.journal,
            retries: b.retries,
            seconds: g.runTime,
            maxCombo: g.maxCombo,
            character: p.charId,
            pathMode,
            tour,
            frameMode: fast ? 'fixed60' : 'browser',
            frames: b.frame,
            requestedLane: b.upper ? 'window' : 'rail',
            exam: g.hardExam,
            awakened: b.awakened,
            ...(touch
              ? { touchEvents: b.samples, inputs: 'Chromium 844x390, simulated PointerEvent' }
              : { keys: b.keys }),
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
    if (g.passage) {
      step();
      continue;
    }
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
    // 沿地标控制真实角色，不用测试接口切图。主线计数与岔路挑战分开。
    if (g.way) {
      const a = g.way,
        z = a.progress;
      if (once(a.id)) return snap(a.id);
      if (!z.lost && !z.won && a.elapsed < 42) {
        if (a.id === 'clock') {
          const e = a.rival;
          if (e && !e.dead) {
            if (p.en >= 100 && free) {
              step('', 'r');
              continue;
            }
            if (p.charId === 'gojo' && p.cd.purple <= 0 && free && d(e) < 520) {
              step(move(e), 'o');
              continue;
            }
            if (Math.abs(e.x - p.x) > 69 || Math.abs(e.z - p.z) > 22) {
              step(move(e, 47, 8));
              continue;
            }
            if ((e.x - p.x) * p.face < 0) {
              step(e.x > p.x ? 'd' : 'a');
              continue;
            }
            if (e.state === 'windup' && e.sd - e.st < 0.15 && free) step('k');
            else step('', free || (p.state === 'attack' && !p.queued && p.st > 0.055) ? 'j' : '');
            continue;
          }
        } else {
          const node = a.def.items.find((c, i) => !z.got.includes(i));
          if (node) {
            const [x, z] = node;
            if (a.id === 'bridge') step(move({ x, z }));
            else if (Math.abs(p.x - x) > 70 || Math.abs(p.z - z) > 25) step(move({ x, z }, 43, 8));
            else if ((x - p.x) * p.face < 0) step(x > p.x ? 'd' : 'a');
            else step('', free ? 'j' : '');
            continue;
          }
        }
      }
      if (once(a.id + '-reward')) return snap(a.id + '-reward');
      const out = g.gates.find((q) => !q.back);
      if (d(out) < 35 && free) step('', 'e');
      else step(move(out));
      continue;
    }
    const scene = g.lesson;
    if (tour && scene && !g.cleared) {
      const s = scene;
      if ((st === 3 || st === 14) && !s.cartResult) {
        const c = s.cart;
        if (!c) {
          step();
          continue;
        }
        const dx = (p.x - c.x) * c.dir;
        if (dx >= 0) {
          const lane = Math.abs(p.z - c.z) > 18 ? (p.z > c.z ? 'w' : 's') : '';
          // 车速不同。第三关练反推，最后一道岗在首拳能打到轮子时才出拳。
          if (c.state === 'ready' || lane) step(lane);
          else if (st === 3 && dx < 141 && free) step('k');
          else if (st === 14 && dx < 155 && free) step(c.dir < 0 ? 'd' : 'a', 'j');
          else step();
          continue;
        }
      }
      // 检查线不封住左右移动。近战站稳安全排以后，还需要处理贴身围攻。
      const holdRow = () => {
        if (p.charId !== 'liyijie') {
          step();
          return;
        }
        const inLane = active.filter((e) => Math.abs(e.z - p.z) < 41);
        const foe = nearest(inLane),
          reach = foe ? Math.abs(foe.x - p.x) : Infinity;
        const incoming =
          active.some((e) => e.state === 'windup' && e.sd - e.st < 0.19 && d(e) < 171) ||
          g.projs.some((v) => !v.dead && v.owner === 'enemy' && d(v) < 63);
        if (incoming && free && p.inv <= 0.03) {
          step(p.state === 'guard' && p.guardPress <= 0 ? '' : 'k');
          return;
        }
        if (reach < 86) {
          const side = (foe.x - p.x) * p.face < 0 ? (foe.x < p.x ? 'a' : 'd') : '';
          step(side, free || (p.state === 'attack' && p.st > 0.09 && !p.queued) ? 'j' : '');
          return;
        }
        if (foe && reach < 242) step(foe.x < p.x ? 'a' : 'd');
        else if (free && p.hp < p.maxHp - 38 && p.drinks.beer && (!active.length || d(nearest(active)) > 196))
          step('', '1');
        else step(s.step === 'approach' ? 'd' : '');
      };
      // 预警即将结束时，先停止追敌，走到没有被标记的车道。
      const warning = s.waves.find((x) => !x.fired && !x.paper);
      if (warning) {
        const safe = warning.safeZ || (warning.z > 221 ? 111 : 350);
        if (once('alarm')) return snap('alarm');
        if (Math.abs(p.z - safe) > 15) {
          const dodge = free && warning.safeZ && Math.abs(p.z - safe) > 82 && p.dodgeCd <= 0;
          const leap = free && warning.safeZ && warning.wind - warning.t < 0.23 && Math.abs(p.z - safe) > 64;
          step(p.z > safe ? 'w' : 's', leap ? 'Space' : dodge ? 'l' : '');
          continue;
        }
        if (warning.safeZ || warning.wind - warning.t < 0.66) {
          if (warning.safeZ) holdRow();
          else step();
          continue;
        }
      }
      // 倒计时刚出现时允许中断追敌，不在第一秒退回危险排或接不可取消的连招。
      if (s.event === 'exam' && !warning && s.nextWave < 0.53 && s.nextWave > 0) {
        holdRow();
        continue;
      }
      // 从窗边靠前绕过课桌，不要走到蓝圈边缘再向后闪避。
      const quiet = st === 6 && !s.alarmed && t < 65 && p.x > 724 && p.x < 1990;
      if (quiet && p.z < 289) {
        step('s');
        continue;
      }
      if (st === 9 && !s.alarmed && s.lamp) {
        const beam = s.lamp;
        const dx = p.x - beam.x,
          dz = p.z - beam.z;
        // 快要进入灯光时，先横穿到空的一边，避免在墙边一直向外走。
        if (beam.exposure > 0 || (Math.abs(dx) < 161 && Math.abs(dz) < 87)) {
          const dir = dz < 0 && p.z > 106 ? 'w' : dz >= 0 && p.z < 358 ? 's' : dx > 0 ? 'd' : 'a';
          step(dir, free && p.dodgeCd <= 0 ? 'l' : '');
          continue;
        }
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
            : move({ x: scene.fork + 75, z: zLane })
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
                : g.crates.filter((c) => !c.dead && c.type === 'files')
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
      if (pathMode !== 'shop') {
        const routes = g.gates.filter((q) => !q.market);
        const gate =
          (pathMode === 'explore' && routes.find((q) => q.via || q.dir === 'left')) || routes.find((q) => !q.via);
        if (!gate) throw Error('本关没有可用的场内出口 ' + st);
        if (d(gate) < 38 && free) {
          if (once('gate')) return snap('gate');
          step('', 'e');
        } else step(move(gate), d(gate) > 360 && p.dodgeCd <= 0 ? 'l' : '');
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
    // 首领锁定方向后，先处理直拳和地面招。离开危险排以前不排入下一拳。
    if (boss?.pat && ['windup', 'strike'].includes(boss.state)) {
      const attack = boss.pat,
        remaining = boss.state === 'windup' ? boss.sd - boss.st : -boss.st;
      if (attack.kind === 'jab' && remaining < 0.61 && remaining > -0.31 && !attack.done) {
        const dz = p.z - attack.z;
        if (Math.abs(dz) < 76) {
          const avoid = attack.z > 300 ? 'w' : attack.z < 147 ? 's' : dz > 0 ? 's' : 'w';
          step(avoid, free && p.dodgeCd <= 0 && Math.abs(dz) < 60 ? 'l' : '');
        } else if (remaining > 0) step();
        else step('', p.state === 'idle' && p.hp < p.maxHp - 27 && p.drinks.beer ? '1' : '');
        continue;
      }
      if (attack.kind === 'quake' && remaining < 0.64 && remaining > -0.18 && d(boss) < 290) {
        if (remaining <= 0.345 && remaining > 0 && free) {
          step('', 'Space');
        } else if (!p.grounded && remaining < 0.14 && Math.abs(p.z - boss.z) < 55 && Math.abs(p.x - boss.x) < 101) {
          step('', p.state === 'jump' ? 'j' : '');
        } else if (remaining < 0 && p.grounded) {
          step('', p.hp < p.maxHp - 25 && p.drinks.beer && free ? '1' : '');
        } else step();
        continue;
      }
      if (attack.kind === 'mark' && remaining > 0.04 && remaining < 0.56) {
        const danger = attack.marks.some((q) => Math.abs(q.x - p.x) < 99 && Math.abs(q.z - p.z) < 70);
        if (danger) step(p.z > 220 ? 'w' : 's', free && p.dodgeCd <= 0 ? 'l' : '');
        else step();
        continue;
      }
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
      const quiet = tour && st === 6 && !scene?.alarmed && t < 65 && p.x > 724 && p.x < 1990;
      const aim = quiet && target.z < 290 ? { x: target.x, z: 290 } : target;
      const dst = move(aim, 48, 9);
      step(dst, free && !quiet && p.dodgeCd <= 0 && (dx > 220 || dz > 118) ? 'l' : '');
    }
  }
  return {};
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

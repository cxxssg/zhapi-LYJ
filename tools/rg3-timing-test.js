// 敌人步态、地面预警与真实命中。CHROME 指向 Chromium，可选 OUT 保存数据和截图。
// 用游戏自带的 RG3.test 安排站位，只观察真实 drawImage / 路径和战斗更新，无需修改游戏脚本。
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { pathToFileURL } = require('node:url'),
  { chromium } = require('playwright-core');
const { CHROME, OUT, TOUCH, REDUCED } = process.env;
const game = pathToFileURL(path.resolve(__dirname, '..', '下课别走.html')).href;
async function timing(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack));
  page.on('request', (q) => {
    if (/^https?:/.test(q.url())) errors.push(q.url());
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) =>
      raf((t) => {
        if (!window.manual) fn(t);
      });
    window.AudioContext = window.webkitAudioContext = undefined;
    let seed = 42;
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  });
  await page.goto(game);
  await page.waitForFunction(() => window.RG3 && __xkbz.bootDone() && BOOT.fadeIn <= 0.002);
  await page.keyboard.press('2');
  await page.waitForFunction(() => RG3.active);
  if (OUT) {
    fs.mkdirSync(OUT, { recursive: true });
    await page.exposeFunction('saveSample', (name, data) =>
      fs.writeFileSync(path.join(OUT, name + '.jpg'), Buffer.from(data.split(',')[1], 'base64'))
    );
  }
  const report = await page.evaluate(async () => {
    window.manual = true;
    const r = RG3,
      t = r.test,
      g = r.G,
      cv = document.getElementById('game'),
      ctx = cv.getContext('2d');
    const scale = cv.width / 1280;
    const stats = { rates: [], cases: 0, shapes: 0, shots: 0, punches: [], hero: [], samples: 0, dashes: 0 };
    const ok = (val, ...args) => {
      if (!val) throw Error(args.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' '));
    };
    const same = (a, b) => Math.abs(a - b) < 0.001;
    const tick = (count = 1, dt = 1 / 60) => {
      while (count-- > 0) r.update(dt);
    };
    const until = (check, dt = 1 / 60) => {
      for (let f = 0; f < 300 && !check(); f++) tick(1, dt);
      ok(check(), '超时', String(check), g.p.state, g.screen);
    };
    const at = (x, z) => [x - g.cam.x + 640, z - g.cam.z + 356];
    const near = (a, b) => same(a[0], b[0]) && same(a[1], b[1]);
    const raw = ctx.drawImage;
    const known = new Map();
    for (const id of [...Object.keys(r.ECFG), 'boss_laozhao', 'boss_xuewei', 'liyijie', 'gojo'])
      for (const [key, img] of Object.entries(SPR.actors[id].imgs)) known.set(img, [id, key]);
    let pose, trace, actor;
    ctx.drawImage = function (tex, ...dims) {
      if (dims.length === 4 && known.get(tex)?.[0] === actor) pose = known.get(tex)[1];
      return raw.call(this, tex, ...dims);
    };
    // Canvas 对 NaN 静默丢弃，即使游戏通过了语法检查，也可能整条光束都没画出来。
    for (const key of [
      'translate',
      'rotate',
      'scale',
      'transform',
      'rect',
      'strokeRect',
      'ellipse',
      'lineTo',
      'arc',
      'moveTo',
      'fillRect',
      'quadraticCurveTo',
    ]) {
      const orig = ctx[key];
      ctx[key] = function (...args) {
        if (args.some((v) => typeof v === 'number' && !Number.isFinite(v)))
          throw Error('非法绘图参数 ' + key + ' ' + args);
        if (trace && (key === 'rect' || key === 'strokeRect' || key === 'ellipse' || key === 'arc')) {
          const [x, y, w, h] = args;
          const m = this.getTransform(),
            pt = (a, b) => {
              const v = m.transformPoint(new DOMPoint(a, b));
              return [v.x / scale, v.y / scale];
            };
          trace.push({ key, from: pt(x, y), to: pt(x + w, y + h), w, h, angle: m.a ? Math.atan2(m.b, m.a) : 0 });
        }
        return orig.apply(this, args);
      };
    }
    const paint = (id) => {
      actor = id;
      pose = null;
      g.cam.shake = 0;
      trace = [];
      r.draw(scale);
      stats.samples++;
      return pose;
    };
    const shot = async (name) => {
      if (window.saveSample) await saveSample(name, cv.toDataURL('image/jpeg', 0.96));
    };
    const start = (id = 'liyijie') => {
      t.start(id);
      t.warpStage(0);
      tick(2);
      g.lesson.step = 'free';
      g.lesson.cart = null;
      g.enemies = [];
      g.mlNpcs = [];
      g.crates = [];
      g.spawnMarks = [];
      g.mlHaz = [];
      g.hazards = [];
      g.projs = [];
      g.fx = [];
      g.texts = [];
      g.parts = [];
      g.banner = g.toast = null;
      Object.assign(g.p, { x: g.map.wx / 2, z: 214, face: 1, inv: 0, iframe: 0, en: 100 });
      Object.assign(g.cam, { x: g.p.x + 44, z: 121 });
      return g.p;
    };
    const arm = (type, red, dir, elite = false) => {
      const p = start(),
        c = r.ECFG[type];
      const e = t.spawn(type, -dir * (c.ranged ? 252 : c.range - 1), 0, elite);
      Object.assign(e, { cd: 0, face: dir, affix: null });
      const random = Math.random;
      try {
        Math.random = () => (red ? 0.01 : 0.99);
        tick();
      } finally {
        Math.random = random;
      }
      ok(e.state === 'windup' && e.atk.red === red, '起手', type, e.state, red, e.atk);
      return e;
    };
    for (const fps of [30, 60, 120]) {
      for (const type of [
        'ganling',
        'tiyu',
        'juanwang',
        'yeban',
        'hutou',
        'zhizhou',
        'xunzha',
        'labai',
        'banzhu',
        'daike',
      ]) {
        const p = start();
        p.x = 350;
        const e = t.spawn(type, 827, 0);
        e.cd = 8;
        e.vx = -e.speedX;
        const x = e.x;
        const dt = 1 / fps;
        let steps = 0,
          last = 0;
        const frames = new Set();
        for (let f = 0; f < fps * 2; f++) {
          tick(1, dt);
          const d = (e.stride - last + 1) % 1;
          ok(d * fps < 2.12, '追击频率', type, fps, d * fps);
          steps += d;
          last = e.stride;
          if (type === 'ganling' && fps === 60 && f < 60) frames.add(paint(type));
        }
        ok(Math.abs((x - e.x) / 2 - e.speedX) < 0.005, '追击速度改变', type, x, e.x, e.speedX);
        const rate = steps / 2;
        ok(rate > 0.9 && rate < 1.75, '步频', type, fps, rate);
        if (type === 'ganling' && fps === 60) {
          const walk = SPR.actors[type].clips.walk.keys;
          ok(frames.size >= 8 && [...frames].every((k) => walk.includes(k)), '赶铃人原帧', [...frames]);
        }
        stats.rates.push({ fps, type, speed: e.speedX, cycles: +rate.toFixed(3) });
      }
      const boxer = arm('tiyu', false, 1);
      let previous = null;
      const hits = [];
      for (let n = 0; n < 2 * fps; n++) {
        if (boxer.state === 'strike' && previous !== 'strike') {
          const idx = SPR.actors.tiyu.clips.atk.keys.indexOf(paint('tiyu'));
          hits.push([idx, n]);
          await shot('拳手-' + fps + '-' + hits.length);
        }
        previous = boxer.state;
        tick(1, 1 / fps);
        if (boxer.state === 'recover') break;
      }
      ok(hits.length === 2 && hits[0][0] === 2 && hits[1][0] === 3, '左右手命中', fps, hits);
      stats.punches.push({ fps, hits });
    }
    const types = Object.keys(r.ECFG).filter((s) => !r.ECFG[s].boss);
    for (const type of types)
      for (const red of [false, true])
        for (const dir of [-1, 1]) {
          const c = r.ECFG[type];
          if (!red && c.ranged) continue;
          const shape = red ? c.red.kind : 'swing';
          for (const elite of red && shape !== 'beam' ? [false, true] : [false]) {
            const fpsSet = shape === 'dash' ? [30, 60, 120] : [60];
            for (const fps of fpsSet)
              for (const [where, expected] of [
                ['end', true],
                ['beyond', false],
                ['inside', true],
                ['wide', false],
                ['behind', false],
                ['above', false],
              ]) {
                const e = arm(type, red, dir, elite),
                  p = g.p,
                  dt = 1 / fps;
                const a = e.atk;
                const circle = shape === 'slam',
                  dash = shape === 'dash';
                const half = circle ? a.r * 0.6 : shape === 'beam' ? a.w + p.bz : (dash ? a.zReach : c.zReach) + p.bz;
                const stop = circle
                  ? a.r
                  : shape === 'beam'
                    ? a.len
                    : dash
                      ? a.len + p.bx + e.bx + 8
                      : c.range + 16 + p.bx;
                const rear = circle ? a.r : shape === 'beam' ? 0 : dash ? e.bx + p.bx + 8 : 6 + p.bx;
                const center = circle ? 0 : stop * 0.51;
                const dx =
                  where === 'above' && dash
                    ? 82
                    : where === 'end'
                      ? stop - 0.5
                      : where === 'beyond'
                        ? stop + 0.5
                        : where === 'behind'
                          ? -rear - 0.5
                          : center;
                const dz = where === 'inside' ? half - 0.5 : where === 'wide' ? half + 0.5 : 0;
                p.x = e.x + dir * dx;
                p.z = e.z + dz;
                if (where === 'above') Object.assign(p, { grounded: false, h: 125, vy: 140, state: 'jump' });
                e.st = e.sd - dt * 0.5;
                if (fps === 60) {
                  paint(type);
                  const [x, y] = at(e.x, e.z);
                  const mark = trace.some((q) =>
                    circle
                      ? q.key === 'ellipse' && near(q.from, [x, y]) && same(q.w, stop) && same(q.h, half)
                      : q.key === 'strokeRect' &&
                        near(q.from, [x - dir * rear, y - half]) &&
                        near(q.to, [x + dir * stop, y + half])
                  );
                  ok(mark, '未绘制真实边界', type, shape, where, x, y, half, stop, rear);
                  ok(!!r.UI.risk === expected, '脚底信号', type, shape, where, dir, elite, r.UI.risk);
                  stats.shapes++;
                  if (red && !elite && dir === -1 && where === 'inside') await shot('范围-' + type);
                }
                const hp = p.hp,
                  x0 = e.x;
                tick(1, dt);
                if (dash) {
                  ok(e.state === 'dash', '冲刺未启动', type, e.state);
                  until(() => e.state !== 'dash', dt);
                  ok(
                    same(Math.abs(e.x - x0), a.len),
                    '冲出预告距离',
                    type,
                    elite,
                    fps,
                    where,
                    Math.abs(e.x - x0),
                    a.len
                  );
                  stats.dashes++;
                }
                ok(p.hp < hp === expected, '命中', type, red, dir, fps, where, p.hp, hp, expected, e.x, e.z, p.x, p.z);
                ok(!g.hazards.some((h) => h.follow === e), '残留预警', type, where);
                if (red && where === 'end' && !dash) {
                  until(() => e.state === 'recover', dt);
                  ok(!e.redBusy, '收招后占用红招', type);
                }
                stats.cases++;
              }
          }
        }
    // 先锁定方向再放入目标。避免自动对准把本应位于扇面外的敌人转到正前方。
    const victim = (dx, dz) =>
      Object.assign(t.spawn('tiyu', dx, dz), { hp: 500, maxHp: 500, state: 'stun', stun: 5, cd: 8 });
    const locked = (e) =>
      trace.some((q) => q.key === 'ellipse' && same(q.h, 10) && near(q.from, at(e.x, e.z)) && q.w >= e.bx);
    for (let i = 0; i < 8; i++)
      for (const [name, button, wind] of [
        ['red', 's2', 0.24],
        ['purple', 's3', 0.38],
      ]) {
        const angle = (i * Math.PI) / 4;
        const ax = Math.cos(angle),
          az = Math.sin(angle);
        const keys = [];
        if (Math.abs(ax) > 0.2) keys.push(ax > 0 ? 'right' : 'left');
        if (Math.abs(az) > 0.2) keys.push(az > 0 ? 'down' : 'up');
        for (const inner of [true, false])
          for (const far of i % 4 === 0 ? [true, false] : [false]) {
            const p = start('gojo');
            for (const key of keys) t.press(key);
            t.tap(button);
            tick();
            for (const key of keys) t.release(key);
            ok(p.cast && same(p.cast.aim.x, ax) && same(p.cast.aim.z, az), '施法方向', i, name, p.cast);
            const radius = r.ECFG.tiyu.bx,
              width = r.ECFG.tiyu.bz;
            const eps = inner ? -0.35 : 0.35;
            let dx, dz;
            if (far) {
              dx = ax * ((name === 'red' ? 250 + radius * 0.6 : 920) + eps);
              dz = 0;
            } else if (name === 'red') {
              const dir = angle + 0.95 + (0.85 * radius + eps) / 120;
              dx = Math.cos(dir) * 120;
              dz = Math.sin(dir) * 120;
            } else {
              dx = ax * 86 - az * (18 + width + eps);
              dz = az * 86 + ax * (18 + width + eps);
            }
            const e = victim(dx, dz);
            p.cast.t = wind - 1 / 120;
            paint('gojo');
            const marked = locked(e);
            if (!far) ok(marked === inner, '技能脚标', i, name, inner, marked, e.x, e.z);
            const path = trace.some((q) =>
              name === 'red'
                ? q.key === 'arc' &&
                  near(q.from, at(p.x, p.z)) &&
                  same(q.w, 250) &&
                  same(Math.cos(q.angle), ax) &&
                  same(Math.sin(q.angle), az)
                : q.key === 'rect' &&
                  same(q.w, 930) &&
                  same(q.h, 36) &&
                  near(q.from, at(p.x - 10 * ax + 18 * az, p.z - 10 * az - 18 * ax))
            );
            ok(path, '扇形或光束方向错误', name, i);
            tick();
            ok(e.hp < 500 === inner, '术式实际判定', i, name, far, inner, e.hp, dx, dz);
            paint('gojo');
            if (inner && i === 1) await shot('斜向-' + name);
            stats.shots++;
          }
      }
    for (const fps of [30, 60, 120]) {
      for (const [kind, key, seconds] of [
        ['red', 's2', 0.24],
        ['blue', 's1', 0.3],
        ['purple', 's3', 0.38],
        ['domain', 'ult', 0.55],
      ]) {
        const p = start('gojo'),
          e = victim(121, 6),
          other = victim(-360, 84),
          dt = 1 / fps;
        t.tap(key);
        tick(1, dt);
        let old = 500;
        const hits = [];
        let changes = 0,
          oldArm = -1;
        const duration = kind === 'domain' ? 1.83 : 0.76;
        for (let n = 1; n < duration * fps; n++) {
          tick(1, dt);
          const frame = paint('gojo');
          if (e.hp !== old) {
            hits.push(n / fps);
            old = e.hp;
          }
          if (kind === 'domain' && n / fps > 0.53 && n / fps < 1.58) {
            const idx = SPR.actors.gojo.clips.domain.keys.indexOf(frame);
            const raised = idx >= 14 && idx % 4 < 2;
            if (oldArm !== -1 && raised !== oldArm) changes++;
            oldArm = raised;
          }
        }
        ok(
          hits.length === (kind === 'domain' ? 2 : 1) && Math.abs(hits[0] - seconds) <= dt + 0.0001,
          '施放时机',
          kind,
          fps,
          hits
        );
        if (kind === 'domain')
          ok(changes <= 4 && hits[1] > 1.2 && hits[1] < 1.43, '张臂重复或二段异常', fps, hits, changes);
        ok(other.hp < 500 === (kind === 'blue' || kind === 'domain'), '全场选择', kind, fps, other.hp);
        stats.hero.push({ kind, fps, hits, changes });
      }
    }
    for (const key of ['s1', 'ult']) {
      start('gojo');
      const e = t.spawn('labai', 243, 0);
      e.cd = 0;
      const random = Math.random;
      try {
        Math.random = () => 0.01;
        tick();
      } finally {
        Math.random = random;
      }
      ok(e.haz && e.redBusy, '未开始音波预警');
      t.tap(key);
      until(() => e.state === 'stun');
      paint('gojo');
      ok(!e.redBusy && !e.haz && !g.hazards.length && !r.UI.risk, '术式打断后残留红条', key);
    }
    // 黑闪冲拳的碰撞应与角色实际位置同步。敌人沿路径分开摆放。
    for (const dir of [-1, 1]) {
      const p = start('gojo');
      p.face = dir;
      const foes = [101, 288, 440].map((d) => victim(d * dir, 0)),
        off = victim(322 * dir, 71);
      const xs = foes.map((e) => e.x);
      t.forceProc('rush');
      t.tap('atk');
      tick();
      tick(6);
      paint('gojo');
      ok(foes.every(locked) && !locked(off), '冲拳预告');
      const seen = new Set();
      for (let i = 0; i < 69; i++) {
        const last = p.x;
        tick();
        paint('gojo');
        for (const [j, e] of foes.entries())
          if (e.hp < 500 && !seen.has(j)) {
            ok((xs[j] - last) * dir >= -9 && (xs[j] - p.x) * dir <= 17, '冲拳提前或滞后', j, xs[j], last, p.x);
            seen.add(j);
          }
        if (i === 24) await shot('黑闪-' + dir);
      }
      ok(seen.size === 3 && off.hp === 500, '冲拳范围', seen.size, off.hp);
    }
    for (const id of ['liyijie', 'gojo']) {
      const p = start(id),
        e = victim(64, 0);
      let life = e.hp;
      const indices = [];
      for (let i = 0; i < 74; i++) {
        if (i % 5 === 0) {
          t.forceProc('none');
          t.tap('atk');
        }
        tick();
        const key = paint(id);
        if (life !== e.hp) {
          life = e.hp;
          indices.push(key);
          if (indices.length === (id === 'liyijie' ? 4 : 3)) break;
        }
      }
      const wanted = id === 'liyijie' ? ['p1-5', 'p2-3', 'p3-2', 'p4-5'] : ['attack-5', 'attack-14', 'attack-24'];
      ok(indices.join() === wanted.join(), '拳脚命中帧', id, indices, wanted);
    }

    stats.flights = [];
    // 同排飞行物在进入半秒内给出脚下提示。离开轨迹、跳高和精防弹回会撤销危险提示。
    for (const skin of ['note', 'plane', 'chalk'])
      for (const dir of [-1, 1])
        for (const size of [11, 14]) {
          const p = start(),
            z = p.z;
          const create = (y, owner, high = 79) => ({
            kind: 'note',
            skin,
            x: p.x - dir * 138,
            z: y,
            h: high,
            owner,
            life: 2.5,
            t: 0,
            r: size,
            vx: 396 * dir,
            vz: 0,
            dmg: 4,
            dead: false,
          });
          for (const [d, owner, expected, h] of [
            [16 + 0.85 * size - 0.1, 'enemy', true, 79],
            [16 + 0.85 * size + 0.1, 'enemy', false, 79],
            [0, 'player', false, 79],
            [0, 'enemy', false, 135],
          ]) {
            const pr = create(z + d, owner, h);
            g.projs = [pr];
            paint('liyijie');
            ok(!!r.UI.risk === expected, '飞行物指示', skin, dir, size, d, h, expected, r.UI.risk);
            stats.flights.push([skin, dir, size, d, owner, h, expected]);
          }
          const pr = create(z, 'enemy');
          g.projs = [pr];
          tick(14);
          t.tap('guard');
          until(() => pr.reflected || pr.dead || p.hp < 100);
          paint('liyijie');
          ok(pr.reflected && p.hp === 100 && !r.UI.risk, '反弹未清除提示', skin, dir, size);
        }
    stats.boss = [];
    const boss = (level, move) => {
      t.start('gojo');
      t.warpStage(level - 1);
      until(() => !(g.boss.entry > 0));
      const p = g.p,
        e = g.boss;
      Object.assign(p, { x: 564, z: 223, face: 1, inv: 0, iframe: 0 });
      Object.assign(e, { x: 865, z: 222, face: -1, vx: 0, vz: 0 });
      g.mlHaz = [];
      g.spawnMarks = [];
      g.enemies = [e];
      g.banner = g.toast = null;
      g.texts = [];
      g.parts = [];
      g.fx = [];
      g.crates = [];
      g.cam.x = 640;
      g.cam.z = 118;
      t.mlb.cast(move);
      return e;
    };
    for (const fps of [30, 60, 120]) {
      const b = boss(15, 'tuotang'),
        seen = new Set(),
        dt = 1 / fps;
      const samples = [];
      for (let i = 0; i < fps * 3.5; i++) {
        tick(1, dt);
        if (fps === 60 && i === 41) g.hitstop = 0.08;
        const key = paint('boss');
        for (const h of g.mlHaz) {
          if (h.kind !== 'band' || h.delay > 0 || h.t < h.wind || seen.has(h.index)) continue;
          seen.add(h.index);
          const n = SPR.actors.boss.clips.mop3.keys.indexOf(key);
          ok(Math.abs([3, 11, 11][h.index] - n) <= 1, '横扫与伤害不同步', fps, h.index, n, b.st, h.t);
          samples.push(n);
        }
        if (b.state === 'recover') break;
      }
      ok(samples.length === 3, '漏扫', fps, samples);
      stats.boss.push({ fps, sweep: samples });
    }
    const b = boss(15, 'fenbitou');
    const dust = new Set();
    let step = 0;
    for (let n = 0; n < 141; n++) {
      tick();
      paint('boss');
      for (const f of g.fx.filter((q) => q.kind === 'chalkburst')) dust.add(f);
      const h = g.mlHaz.find((h) => h.from);
      if (h && h.delay <= h.flight - h.wind) {
        ok(
          trace.some(
            (o) => o.key === 'ellipse' && same(o.w, h.rx) && same(o.h, h.rz * 0.6) && near(o.from, at(h.x, h.z))
          ),
          '粉笔落点缺失',
          n
        );
        if (h.index === step) {
          step++;
          await shot('粉笔落点-' + step);
        }
      }
    }
    ok(step === 3 && dust.size === 3, '粉笔弹跳段数', step, dust.size, b.state);
    const lamp = boss(15, 'shoudiantong');
    until(() => !!g.mlDark);
    const d = g.mlDark,
      p = g.p;
    p.x = d.x;
    p.z = d.z;
    const life = p.hp;
    tick(54);
    ok(p.hp === life, '灯内误伤');
    paint('boss');
    ok(SPR.actors.boss.clips.torch.keys.indexOf(pose) === 10, '亮灯后应举在脸侧', pose);
    ok(
      trace.some((o) => o.key === 'ellipse' && near(o.from, at(d.x, d.z)) && same(o.w, d.rx) && same(o.h, d.rz * 0.6)),
      '手电范围'
    );
    p.x = d.x - d.rx - 6;
    tick(34);
    paint('boss');
    await shot('手电筒-圈外');
    ok(p.hp < life, '圈外没有扣血', lamp.state);
    for (const [level, move] of [
      [5, 'fan'],
      [5, 'mark'],
      [10, 'jab'],
      [10, 'quake'],
      [15, 'gunlun'],
    ]) {
      const e = boss(level, move);
      if (move === 'quake') g.p.x = e.x - 183;
      const impact = [];
      let previous = false;
      for (let n = 0; n < (move === 'gunlun' ? 248 : 78); n++) {
        tick();
        paint(e.actor);
        const has = !!r.UI.risk;
        if (has && !previous) impact.push(n);
        previous = has;
        if (n === Math.round(e.sd * 47)) await shot('首领-' + move);
        if (move === 'gunlun' && n === 150) await shot('滚轮入场');
      }
      if (['mark', 'jab', 'quake'].includes(move)) ok(impact.length > 0, '首领缺少脚点预警', move);
      stats.boss.push({ level, move, impact });
    }

    // 赶铃人推车和入场都不能按路程把整套步态压到数帧。
    const tFrames = [];
    for (const length of [115, 280, 470]) {
      const p = start(),
        x = p.x + 128;
      const cfg = r.ECFG.ganling;
      const mark = {
        ent: { type: 'ganling', elite: false },
        dur: 0.5,
        t: 0,
        x,
        z: p.z,
        role: null,
        approach: {
          actor: 'ganling',
          type: 'ganling',
          path: 'side',
          cfg,
          scale: cfg.scale,
          x: x + length,
          z: p.z,
          face: -1,
          span: length,
        },
      };
      g.spawnMarks = [mark];
      const frames = [];
      while (g.spawnMarks.includes(mark) && frames.length < 41) {
        tick();
        const key = paint('ganling');
        if (key) frames.push(key);
      }
      const sequence = frames.filter((v, i) => !i || frames[i - 1] !== v);
      const e = g.enemies.find((q) => q.actor === 'ganling');
      ok(
        e && sequence.length <= 11 && sequence.length >= 5 && frames.length >= 22,
        '入场摆臂次数',
        length,
        frames,
        sequence
      );
      tFrames.push({ length, count: sequence.length, steps: e.stride });
    }
    stats.incoming = tFrames;
    return stats;
  });
  assert.deepEqual(errors, []);
  return report;
}
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--mute-audio'] });
  try {
    const page = await b.newPage({
      viewport: TOUCH ? { width: 844, height: 390 } : { width: 1280, height: 720 },
      hasTouch: !!TOUCH,
      isMobile: !!TOUCH,
      deviceScaleFactor: TOUCH ? 2 : 1,
      reducedMotion: REDUCED ? 'reduce' : 'no-preference',
    });
    const a = await timing(page);
    console.log('PASS 30/60/120 帧步频和移动速度，校队拳手左右拳', JSON.stringify(a.punches));
    console.log('PASS 普攻及红招边界', a.cases, '地面形状', a.shapes, '冲刺', a.dashes, '绘制', a.samples);
    console.log('PASS 八向术式边界', a.shots, '蓄力时机', a.hero.length, '打断、黑闪冲拳和两位主角连击');
    console.log('PASS 飞行物', a.flights.length, '组，反弹、三扫时机、三次弹跳与手电筒安全区');
    if (OUT) fs.writeFileSync(path.join(OUT, '动作与范围.json'), JSON.stringify(a, null, 2));
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});

// 使用独立浏览器的测试接口安排站位。手册按模拟帧检查，过门使用真实键盘或触屏事件。
// 设置 CHROME 指向本地 Chromium。可选 OUT 保存动作截图、时间和出口记录。
const { chromium } = require('playwright-core'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const dir = process.env.OUT;
const game = path.resolve(__dirname, '..', '下课别走.html');
async function moves(b) {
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
  await page.exposeFunction('saveMove', (name, d) =>
    fs.writeFileSync(path.join(dir, name + '.jpg'), Buffer.from(d.split(',')[1], 'base64'))
  );
  const result = await page.evaluate(async (shots) => {
    const r = RG3,
      t = r.test,
      g = r.G,
      cv = document.querySelector('#game'),
      c = cv.getContext('2d');
    window.manual = true;
    const tick = (n = 1) => {
        while (n-- > 0) r.update(1 / 60);
      },
      draw = () => r.draw(cv.width / 1280);
    function click(id, u = 0.5) {
      const f = r.UI.bookLinks.find((o) => o.id === id);
      if (!f) throw Error('missing ' + id);
      r.IN.click = { x: f.x + u * f.w, y: f.y + 0.5 * f.h };
      r.IN.j.click = true;
      tick();
      draw();
    }
    t.start('liyijie');
    draw();
    t.tap('guide');
    tick();
    draw();
    if (!g.handbook) throw Error('handbook failed');
    click('foes');
    const out = [],
      hr = g.time;
    let words = [],
      bbox = [];
    const fill = c.fillText,
      img = c.drawImage;
    c.fillText = function (s) {
      words.push(String(s));
      return fill.apply(this, arguments);
    };
    c.drawImage = function (image, x, y, w, h) {
      if (g.handbook?.tab === 1 && arguments.length === 5 && x > 615 && x < 1050 && y > 82 && y < 300 && w > 95) {
        const actor = [
          'juanwang',
          'ganling',
          'labai',
          'hutou',
          'zhizhou',
          'tiyu',
          'banzhu',
          'yeban',
          'daike',
          'xunzha',
          'boss_xuewei',
          'boss_laozhao',
          'boss',
        ][g.handbook.mob];
        if (Object.values(SPR.actors[actor].imgs).includes(image)) {
          bbox.push([Math.round(x), Math.round(y), Math.round(w), Math.round(h)]);
        }
      }
      return img.apply(this, arguments);
    };
    const save = async (name) => {
      if (shots) await saveMove(name, cv.toDataURL('image/jpeg', 0.96));
    };
    for (let i = 0; i < 13; i++) {
      if (i % 5 === 0 && i) click('next');
      click('row' + i);
      const tabs = r.UI.bookLinks.filter((q) => /^move/.test(q.id));
      for (const [j, q] of tabs.entries()) {
        click(q.id);
        tick(4);
        draw();
        if (g.handbook.sample !== j) throw Error('tab not changed ' + [i, j]);
        words = [];
        bbox = [];
        click('contact');
        if (!g.handbook.frozen || g.handbook.time <= 0.42) throw Error('not paused');
        const pre = g.handbook.time,
          tag = words.find((s) => /起手 .+ 秒/.test(s));
        if (!words.some((s) => ['出手', '放出', '冲刺', '横扫'].includes(s)))
          throw Error('没有停在出手动作 ' + [i, j]);
        if (i === 12 && j === 0 && (!words.includes('横扫') || !tag.includes('0.87')))
          throw Error('拖把第一扫应计入地面预警');
        await save(i + '-' + j + '-hit');
        tick(23);
        if (pre !== g.handbook.time) throw Error('time advanced');
        click('frame');
        if (Math.abs(g.handbook.time - pre - 1 / 60) > 0.0001) throw Error('not single step');
        const loopTime = g.handbook.time;
        click('scrub', 0.3);
        if (g.handbook.time === loopTime) throw Error('scrub');
        await save(i + '-' + j + '-charge');
        click('freeze');
        for (let k = 0; k < 36; k++) {
          tick(4);
          draw();
        }
        if (g.handbook.frozen || hr !== g.time || !tag) throw Error(JSON.stringify({ i, j, hr, now: g.time, tag }));
        out.push([i, j, tag, bbox[0]]);
      }
    }
    c.drawImage = img;
    c.fillText = fill;
    return out;
  }, !!dir);

  assert.equal(result.length, 33);
  assert(
    result.every((x) => x[3]),
    '演示没有使用相应对手的原始动作帧'
  );
  if (dir) fs.writeFileSync(path.join(dir, '动作预览.json'), JSON.stringify(result, null, 2));
  const entrances = await page.evaluate(async (shots) => {
    const { G: g, test: t } = RG3,
      cv = document.getElementById('game'),
      logs = [];
    function frame() {
      RG3.update(1 / 60);
      RG3.draw(cv.width / 1280);
    }
    if (g.handbook) {
      t.tap('guide');
      frame();
    }
    // 预警结束只交付一名敌人。桌后翻出不能选盆栽、衣柜或睡着的同学。
    for (const [n, type, x, z, path] of [
      [9, 'tiyu', 382, 152, 'door'],
      [3, 'ganling', 915, 152, 'stairs'],
      [1, 'juanwang', 775, 152, 'vault'],
      [1, 'zhizhou', 103, 248, 'side'],
      [1, 'labai', 830, 333, 'front'],
      [6, 'yeban', 1030, 138, 'desk'],
    ]) {
      t.start('liyijie');
      t.warpStage(n - 1);
      frame();
      Object.assign(g.lesson, { step: 'free', started: true });
      g.spawnMarks.length = g.enemies.length = 0;
      const sit = path === 'desk';
      g.p.x = sit ? 950 : 416;
      g.p.z = sit ? 138 : 296;
      g.cam.x = sit ? 983 : 640;
      if (sit) {
        frame();
        if (!g.lesson.alarmed) throw Error('没有触发起身');
        frame(); // 起身预警在本轮队列更新之后插入，下一帧才开始计时。
      } else {
        g.spawnMarks.push({ x, z, t: 0, dur: 0.48, ent: { type, elite: false }, role: 'wave' });
        frame();
      }
      const m = g.spawnMarks.find((e) => e.ent.type === type);
      if (m?.approach?.path !== path) throw Error(path + ' 入场来源 ' + m?.approach?.path);
      const mark = m.approach;
      if (path === 'vault' && ['plant', 'lockers', 'studyDesk'].includes(mark.cover?.art)) throw Error('翻越装饰物');
      const start = g.time;
      let frames = 0;
      while (!m.done && frames < 45) {
        if (g.enemies.length) throw Error('尚未落地就进入攻击队列 ' + path);
        if (shots && frames === 14) await saveMove('arrival-' + path, cv.toDataURL('image/jpeg', 0.95));
        frame();
        frames++;
      }
      const mob = g.enemies[0];
      if (
        g.enemies.length !== 1 ||
        mob?.actor !== type ||
        Math.hypot(mob.x - x, mob.z - z) > 10 ||
        !m.done ||
        g.time - start > 0.52 ||
        frames < 26
      )
        throw Error(JSON.stringify({ n, path, frames, type, count: g.enemies.length, x: mob?.x, z: mob?.z }));
      logs.push({ n, type, path, frames, x: mob.x, z: mob.z });
    }
    return logs;
  }, !!dir);
  await paperFlight(page);
  await playerSteps(page);
  await cartAim(page);
  await depthAndSupplies(page);
  assert.equal(entrances.length, 6);
  if (dir) fs.writeFileSync(path.join(dir, '入场.json'), JSON.stringify(entrances, null, 2));
  console.log('PASS 推门、楼梯、翻越、侧翼、前排和起身共 6 类入场，落地时间与人数');
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS 13 位对手的 33 种动作、暂停、逐帧、时间条与实战时钟隔离');
}
// 拦截实际绘制命令，核对起点、预警线、投射物中心和影子是否落在同一条弹道上。
async function paperFlight(page) {
  const list = await page.evaluate(async (shotsEnabled) => {
    const r = RG3,
      t = r.test,
      g = r.G,
      cv = document.getElementById('game');
    const tick = (n = 1) => {
      while (n-- > 0) r.update(1 / 60);
    };
    const draw = () => r.draw(cv.width / 1280);
    const snap = async (name) => {
      if (shotsEnabled) await saveMove(name, cv.toDataURL('image/jpeg', 0.96));
    };
    const c = cv.getContext('2d'),
      detail = [],
      q = cv.width / 1280;
    const old = {};
    let lines, foot, air, pt, last;
    const coord = (x, y) => {
      const u = c.getTransform();
      return [(u.e + x * u.a + y * u.c) / q, (u.f + x * u.b + y * u.d) / q];
    };
    for (const k of ['moveTo', 'lineTo', 'stroke', 'createRadialGradient']) old[k] = c[k];
    c.moveTo = function (x, y) {
      pt = [x, y];
      return old.moveTo.apply(this, arguments);
    };
    c.lineTo = function (x, y) {
      last = [x, y];
      return old.lineTo.apply(this, arguments);
    };
    c.stroke = function () {
      if (
        this.getLineDash()[0] === 11 &&
        Math.abs(Math.hypot(last[0] - pt[0], last[1] - pt[1]) - 606) < 0.1 &&
        this.lineWidth === 2
      )
        lines.push([...coord(...pt), ...coord(...last)]);
      if (pt && last && pt[0] === -19 && pt[1] === -13) air.push(coord(0, 0));
      return old.stroke.apply(this, arguments);
    };
    c.createRadialGradient = function () {
      if (arguments[5] === 1) foot.push(coord(0, 0));
      return old.createRadialGradient.apply(this, arguments);
    };
    const read = () => {
      lines = [];
      foot = [];
      air = [];
      g.cam.shake = 0;
      draw();
    };
    const distance = (a, x, y) => Math.min(9999, ...a.map(([u, v]) => Math.hypot(u - x, v - y)));
    for (const dir of [-1, 1]) {
      t.start('liyijie');
      t.warpStage(4);
      for (let i = 0; i < 550; i++) {
        if (!g.boss.entry) {
          g.p.x = g.boss.x + dir * 340;
          g.p.z = g.boss.z + 57 * dir;
        }
        tick();
        if (g.boss.pat?.kind === 'fan') break;
      }
      if (!g.boss.pat) throw Error('没有起手');
      for (let i = 0; i < 70 && g.boss.st < g.boss.sd - 0.028; i++) tick();
      read();
      await snap('aim-' + dir, false);
      let plans = lines.map(([x, y, xx, yy]) => [x + g.cam.x - 640, y + g.cam.z - 356, Math.atan2(yy - y, xx - x)]);
      for (let i = 0; i < 19 && !g.projs.length; i++) tick();
      const shots = g.projs.filter((v) => v.skin === 'plane');
      const compare = shots.map((v, i) => {
        const p = plans[i];
        if (!p) return -1;
        return [v.x - p[0] - v.t * v.vx, v.z - p[1] - v.t * v.vz, Math.atan2(v.vz, v.vx) - p[2]];
      });
      tick(19);
      read();
      await snap('fly-' + dir, false);
      const errors = shots.map((v) => {
        const x = v.x - g.cam.x + 640,
          y = v.z - g.cam.z + 356,
          height = v.h * Math.max(0.88, Math.min(1.14, 1 + (v.z - g.cam.z) * 0.00026));
        return [distance(air, x, y - height), distance(foot, x + 1.2, y - 1)];
      });
      const row = { dir, angles: plans.map((p) => p[2]), count: shots.length, compare, errors };
      if (
        shots.length !== 3 ||
        plans.length !== 3 ||
        compare.some((v) => v.some((d) => Math.abs(d) > 0.01)) ||
        errors.some((v) => v.some((d) => d > 0.01))
      )
        throw Error('齐发预警或绘制错位 ' + JSON.stringify(row));
      detail.push(row);
    }
    // 粉笔同样使用独立的世界坐标，避免重复应用相机变换。
    for (const sign of [-1, 1]) {
      const v = {
        kind: 'note',
        skin: 'chalk',
        x: g.cam.x + 184 * sign,
        z: 223,
        h: 72,
        t: 0.27,
        vx: 390 * sign,
        vz: 2,
        owner: 'enemy',
      };
      g.projs = [v];
      const x = 640 + 184 * sign,
        y = 356 + v.z - g.cam.z,
        cy = y - v.h * (1 + 0.00026 * (v.z - g.cam.z));
      const rect = c.fillRect;
      c.fillRect = function (left, top, w, h) {
        if (left === -10 && top === -2 && w === 20 && h === 2) air.push(coord(0, 0));
        return rect.apply(this, arguments);
      };
      read();
      c.fillRect = rect;
      const offsets = [distance(air, x, cy), distance(foot, x + 1.2, y - 1)];
      if (offsets.some((v) => v > 0.01)) throw Error('粉笔或地面影子偏移 ' + offsets);
    }
    Object.assign(c, old);
    return detail;
  }, !!dir);
  if (dir) fs.writeFileSync(path.join(dir, '投射物.json'), JSON.stringify(list, null, 2));
  console.log('PASS 学委左右扇形预警、6 架纸飞机及左右粉笔的渲染位置和投影');
}
async function playerSteps(page) {
  const frames = await page.evaluate(() => {
    const r = RG3,
      g = r.G,
      t = r.test,
      cv = document.getElementById('game'),
      c = cv.getContext('2d');
    const frame = () => {
      r.update(1 / 60);
      r.draw(cv.width / 1280);
    };
    const key = (code, pressed = true) =>
      window.dispatchEvent(
        new KeyboardEvent(pressed ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })
      );
    const out = [];
    for (const id of ['liyijie', 'gojo'])
      for (const mode of [
        'tap',
        'high',
        'run',
        'air',
        'guard',
        'sip',
        'interrupt',
        ...(id === 'gojo' ? ['interruptKick', 'interruptRush'] : []),
      ]) {
        t.start(id);
        t.warpStage(2);
        frame();
        g.lesson.step = 'free';
        g.lesson.cart = null;
        g.enemies.length = g.spawnMarks.length = g.crates.length = g.deco.length = g.mlNpcs.length = 0;
        const p = g.p;
        p.drinks.beer = 2;
        p.x = 322;
        p.z = 252;
        const raw = c.drawImage,
          poses = new Set();
        c.drawImage = function (image, x, y, w, h) {
          // 只记录悬空时屏幕上画出的角色主体，排除阴影、灯光叠层和小图标。
          const center = p.x - g.cam.x + 640;
          if (!p.grounded && arguments.length === 5 && w > 136 && w < 460 && x < center && x + w > center && h > 115)
            poses.add(image);
          return raw.apply(this, arguments);
        };
        // 普通出拳、黑闪踢和黑闪冲拳是不同的状态，分别验证，避免随机冲拳漏掉取消判定。
        const interrupt = mode.startsWith('interrupt'),
          sip = mode === 'sip' || interrupt;
        const proc = mode === 'interruptRush' ? 'rush' : mode === 'interruptKick' ? 'kick' : 'none';
        let observed = '';
        if (mode === 'run') key('KeyD');
        const first = sip ? 'Digit1' : mode === 'guard' ? 'KeyK' : 'Space';
        key(first);
        let land = 0,
          peak = 0,
          air = false,
          parry = false,
          cancel = false,
          instant = false;
        for (let f = 0; f < 66; f++) {
          if ((f === 1 && mode === 'tap') || f === 46) key(first, false);
          if (f === 16 && (mode === 'air' || interrupt)) {
            if (interrupt && id === 'gojo') t.forceProc(proc);
            key('KeyJ');
          }
          if (f === 22) key('KeyJ', false);
          if (f === 54) key('KeyD', false);
          frame();
          if (f === 0 && sip) instant = p.drinks.beer === 1;
          if (p.landT > 0 && !land) land = f + 1;
          peak = Math.max(peak, p.h);
          if (p.state === 'attack' && !p.grounded) air = true;
          if (p.state === 'guard' && p.guardPress > 0) parry = true;
          if (interrupt && f >= 16 && f < 25 && (p.state === 'attack' || p.state === 'rush')) {
            observed = p.state === 'rush' ? 'rush' : p.atkKind;
            if (!p.quickSip) cancel = true;
          }
        }
        c.drawImage = raw;
        out.push({
          id,
          mode,
          land,
          peak,
          x: p.x,
          air,
          parry,
          instant,
          cancel,
          observed,
          beer: p.drinks.beer,
          poses: poses.size,
        });
      }
    return out;
  });
  for (const f of frames) {
    const tag = f.id + ' ' + f.mode;
    if (f.mode === 'tap') assert(f.land === 20 && f.peak < 30 && f.poses >= 6, tag);
    if (['high', 'run', 'air'].includes(f.mode)) assert(f.land === 44 && f.peak > 95 && f.poses >= 9, tag);
    if (f.mode === 'run') assert(f.x > 465, tag);
    if (f.mode === 'guard') assert(f.parry, tag);
    if (f.mode === 'air') assert(f.air, tag);
    if (f.mode === 'sip') {
      assert.equal(f.beer, 1, tag);
      assert.equal(f.instant, f.id === 'gojo', tag);
    }
    if (f.mode.startsWith('interrupt') && f.id === 'gojo') {
      const expected = { interrupt: 'punch', interruptKick: 'blackkick', interruptRush: 'rush' }[f.mode];
      assert.equal(f.observed, expected, tag);
      assert(f.instant && f.cancel && f.beer === 1, JSON.stringify(f));
    }
  }
  if (dir) fs.writeFileSync(path.join(dir, '角色动作.json'), JSON.stringify(frames, null, 2));
  console.log('PASS 双角色点按、长按、移动起跳、空中追击、格挡及即时补给可取消');
}
async function depthAndSupplies(page) {
  const log = await page.evaluate(() => {
    const r = RG3,
      g = r.G,
      t = r.test,
      cv = document.querySelector('#game'),
      c = cv.getContext('2d'),
      raw = c.drawImage;
    const draw = () => r.draw(cv.width / 1280),
      tick = () => r.update(1 / 60);
    let person = null,
      caseSprite = null,
      greeter = null;
    const checked = new Set();
    const nativeRuns = new Map(
      ['liyijie', 'gojo'].map((id) => {
        const actor = SPR.actors[id];
        return [id, new Set(actor.clips.run.keys.map((key) => actor.imgs[key]))];
      })
    );
    const activeArt = new Map();
    // 经典模式的角色变体共享图片对象，不能让它们覆盖原始图集的身份。
    for (const id of ['liyijie', 'gojo']) {
      const actor = SPR.actors[id];
      for (const [key, img] of Object.entries(actor.imgs)) activeArt.set(img, { id, key });
    }
    const native = (who) => {
      if (!nativeRuns.get(who).has(person)) throw Error(who + ' 的纵深移动没有使用原侧跑帧');
    };
    c.drawImage = function (image, x, y, w, h) {
      if (arguments.length === 5) {
        if (activeArt.get(image)?.id === g.p.charId) person = image;
        if (image instanceof HTMLImageElement && h === 146 && y === -146 && image.naturalWidth > 0) greeter = image;
        if (image.width === 64 && image.height === 58 && y === -h) caseSprite = image;
      }
      return raw.apply(this, arguments);
    };
    function grounded(img, last, label) {
      if (!img) throw Error('缺帧 ' + label);
      if (checked.has(img)) return;
      const { width: w, height: h } = img;
      const pixels = img.getContext('2d').getImageData(0, 0, w, h).data;
      let top = h,
        base = 0,
        left = w,
        right = 0;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 122) continue;
        const pt = i >> 2,
          x = pt % w,
          y = Math.floor(pt / w);
        top = Math.min(top, y);
        base = Math.max(base, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
      if (top < 1 || base !== last || left < 1 || right >= w - 1)
        throw Error(label + ' 边缘或踩地异常 ' + [left, top, right, base]);
      checked.add(img);
    }
    const crossing = [];
    try {
      for (const who of ['liyijie', 'gojo'])
        for (const key of ['up', 'down']) {
          const up = key === 'up';
          t.start(who);
          t.warpStage(0);
          const p = g.p;
          p.x = 522;
          p.z = up ? 320 : 136;
          const start = p.z,
            face = p.face;
          t.press(key);
          const stride = new Set(),
            stairs = new Set();
          for (let i = 0; i < 35; i++) {
            tick();
            person = null;
            draw();
            if (!p.grounded || p.face !== face) throw Error('纵深走位变成转身或起跳');
            native(who);
            stride.add(person);
          }
          t.release(key);
          if (stride.size < 14 || (p.z - start) * (up ? -1 : 1) < 82) throw Error('走位距离或动作不足');
          t.allDead();
          for (let i = 0; i < 80; i++) tick();
          const gate = g.gates.find((q) => q.dir === key && !q.market);
          p.x = gate.x;
          p.z = gate.z;
          g.cam.x = p.x + 44;
          g.cam.z = up ? 106 : 138;
          t.tap('act');
          tick();
          if (!g.passage) throw Error('未开始过门');
          let n = 0;
          while (g.passage && n < 140) {
            person = null;
            draw();
            const q = g.passage,
              k = q.elapsed / q.duration;
            if (k > 0.08 && k < 0.9) {
              native(who);
              stairs.add(person);
            }
            tick();
            n++;
          }
          if (n > 100 || n < 85 || stairs.size < 12 || g.passage || g.map.id !== (up ? 'bridge' : 'r02'))
            throw Error('楼梯步幅或目的地异常 ' + [who, key, n, stairs.size]);
          crossing.push({ who, key, stills: stride.size, steps: stairs.size, clip: 'run', n });
        }
      const cases = new Set();
      t.start('liyijie', { gate: true });
      const chest = g.relicChest;
      for (const [idx, tag] of ['heir', 'elite', 'boss', 'archive', 'store', 'store', 'store'].entries()) {
        chest.by = idx === 0 ? undefined : tag;
        chest.supply = idx >= 4 ? idx - 4 : undefined;
        for (let i = 0; i <= 10; i++) {
          chest.opened = i > 0;
          chest.openAt = i ? g.t - (i - 0.5) * 0.05 : null;
          caseSprite = null;
          draw();
          grounded(caseSprite, 57, '宝箱 ' + tag + ' ' + i);
          cases.add(caseSprite);
        }
      }
      chest.openAt = g.t - 2;
      caseSprite = null;
      draw();
      if (caseSprite) throw Error('领取后的空箱没有淡出');
      const npcs = [];
      for (const id of t.npc.ids()) {
        t.start('liyijie');
        t.warpStage(t.npc.schedule().findIndex((row) => row.includes(id)));
        const npc = g.mlNpcs.find((q) => q.id === id);
        g.mlNpcs = [npc];
        g.cam.x = Math.max(570, npc.x + 50);
        const frames = new Set();
        for (let j = 0; j < 12; j++) {
          g.p.x = npc.x + 240 - 14 * j;
          g.p.z = npc.z + 26;
          greeter = null;
          draw();
          if (!greeter) throw Error('未找到原始 NPC 立绘 ' + id);
          frames.add(greeter);
        }
        npcs.push({ id, n: frames.size });
      }
      return { crossing, cases: cases.size, npcs, checked: checked.size };
    } finally {
      c.drawImage = raw;
    }
  });
  assert.equal(log.crossing.length, 4);
  assert.equal(log.cases, 77);
  assert.equal(log.npcs.length, 5);
  assert(log.npcs.every((n) => n.n === 1));
  if (dir) fs.writeFileSync(path.join(dir, '纵深走位与场景动作.json'), JSON.stringify(log, null, 2));
  console.log('PASS 双主角前后排与楼梯逐帧匹配原侧跑动画，五位校内人物保留原立绘，77 帧开箱边界与落点正常');
}

async function cartAim(page) {
  const traces = await page.evaluate(() => {
    const r = RG3,
      t = r.test,
      g = r.G;
    const tick = (n = 1) => {
      while (n-- > 0) r.update(1 / 60);
    };
    const traces = [];
    for (const id of ['liyijie', 'gojo'])
      for (const stage of [3, 14])
        for (const steering of [0, 1, -1]) {
          t.start(id);
          t.warpStage(stage - 1);
          for (let z = 0; z < 165 && !g.lesson.cart; z++) tick();
          const m = g.lesson.cart,
            p = g.p;
          g.enemies = g.enemies.filter((e) => e === m.pusher);
          g.lesson.step = 'free';
          g.spawnMarks = [];
          g.lesson.started = true;
          for (let z = 0; z < 330 && Math.abs(m.x - p.x) > 155; z++) tick();
          const e = t.spawn('ganling', -96, 22);
          e.stun = 4;
          p.inv = p.iframe = 0;
          p.face = 1;
          t.forceProc('none');
          const ahead = m.x - p.x,
            dir = steering > 0 ? 'right' : 'left';
          if (steering) t.press(dir);
          t.tap('atk');
          tick();
          const face = p.face,
            atk = p.atkKind;
          if (steering) t.release(dir);
          tick(7);
          tick(16);
          traces.push({ id, stage, steering, face, atk, result: g.lesson.cartResult, ahead });
        }
    return traces;
  });
  for (const sample of traces) {
    assert(sample.ahead > 146 && sample.ahead <= 155, JSON.stringify(sample));
    assert.equal(sample.face, sample.steering === -1 ? -1 : 1, JSON.stringify(sample));
    if (sample.steering !== -1) assert.equal(sample.result, 'smash', JSON.stringify(sample));
  }
  console.log('PASS 两名角色在两处球车关卡无方向、迎车出拳和主动向后攻击共 12 种站位');
}
async function crossings(b) {
  const logs = [];
  for (const mobile of [false, true]) {
    const p = await b.newPage({
      viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
      hasTouch: mobile,
      isMobile: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.stack));
    p.on('request', (q) => {
      if (/^https?:/.test(q.url())) errors.push(q.url());
    });
    await p.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) =>
        raf((t) => {
          if (!window.manual) f(t);
        });
      window.AudioContext = window.webkitAudioContext = undefined;
    });
    await p.goto(pathToFileURL(path.resolve(game)).href);
    await p.waitForFunction(() => window.RG3 && __xkbz.bootDone() && BOOT.fadeIn <= 0.001);
    await p.keyboard.press('2');
    await p.waitForFunction(() => RG3.active);
    await p.evaluate(() => {
      window.manual = true;
      window.r = RG3;
      window.g = r.G;
      window.t = r.test;
      window.cv = document.getElementById('game');
      window.tick = (n = 1) => {
        while (n-- > 0) r.update(1 / 60);
      };
      window.draw = () => r.draw(cv.width / 1280);
    });
    const rect = await p.locator('#game').boundingBox();
    // 触摸点取自按下前看见的第一帧。恢复正常机位时不能把按钮从手指下挪开。
    for (const delay of [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20]) {
      const hit = await p.evaluate((d) => {
        t.start('liyijie');
        t.allDead();
        tick(45);
        const exit = g.gates.find((q) => q.dir === 'down');
        Object.assign(g.p, { x: exit.x, z: exit.z, h: 0, vx: 0, vz: 0, grounded: true, state: 'idle' });
        Object.assign(g.cam, { x: exit.x + 44, z: 192 });
        draw();
        const spot = r.UI.roadHits[0];
        for (let j = 0; j < d; j++) {
          tick();
          draw();
        }
        return { x: spot.x + spot.w / 2, y: spot.y + spot.h / 2 };
      }, delay);
      const sx = rect.x + (hit.x * rect.width) / 1280,
        sy = rect.y + (hit.y * rect.height) / 720;
      if (mobile) await p.touchscreen.tap(sx, sy);
      else await p.mouse.click(sx, sy);
      const started = await p.evaluate(() => {
        tick(3);
        return g.passage?.dir === 'down' || g.stageIdx === 1;
      });
      assert(started, (mobile ? '触屏' : '鼠标') + '滞后 ' + delay + ' 帧点下楼失效');
    }
    console.log('PASS', mobile ? '触屏' : '鼠标', '镜头跟随时 12 档延迟点按');
    for (const kind of ['npc', 'chest', 'shop']) {
      for (const delay of [0, 3, 6, 10, 15, 20]) {
        const point = await p.evaluate(
          ({ kind, delay }) => {
            if (kind === 'npc') {
              t.start('liyijie');
              t.warpStage(1);
              const d = g.mlNpcs[0];
              g.p.x = d.x - 40;
              g.p.z = d.z + 30;
            } else if (kind === 'shop') {
              t.start('liyijie');
              t.allDead();
              tick(55);
              const d = g.shopNpc;
              g.p.x = d.x - 50;
              g.p.z = d.z + 27;
              g.cam.x = g.cb.camXMax;
              g.cam.z = g.cb.camZMin;
            } else {
              t.start('liyijie', { gate: true });
              g.cam.z = g.cb.camZMin;
            }
            draw();
            const d = kind === 'npc' ? r.UI.npc8Prompts[0] : kind === 'shop' ? r.UI.npcPrompt : r.UI.chestPrompt;
            if (!d) throw Error('没有提示 ' + kind);
            for (let i = 0; i < delay; i++) {
              tick();
              draw();
            }
            return { x: d.x + d.w / 2, y: d.y + d.h / 2 };
          },
          { kind, delay }
        );
        const x = rect.x + (point.x * rect.width) / 1280,
          y = rect.y + (point.y * rect.height) / 720;
        if (mobile) await p.touchscreen.tap(x, y);
        else await p.mouse.click(x, y);
        const test = await p.evaluate((kind) => {
          tick(3);
          const matched =
            kind === 'npc' ? g.npcPanel?.id === 'dacongming' : kind === 'shop' ? !!g.shop : !!g.relicPick;
          if (g.npcPanel) t.npc.close();
          if (g.shop) {
            t.tap('act');
            tick();
          }
          return matched;
        }, kind);
        assert(test, [kind, mobile, delay].join(' '));
      }
    }
    console.log('PASS', mobile ? '触屏' : '鼠标', 'NPC、宝箱、小卖部共 18 次延迟点按');
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
      for (const method of mobile ? ['tap'] : ['e', 'hold']) {
        const gate = await p.evaluate((n) => {
          t.start('liyijie');
          t.warpStage(n - 1);
          if (g.boss) {
            t.kill(g.boss);
            tick(85);
            if (!g.cleared) t.clear();
          } else t.allDead();
          const q = g.portal;
          g.p.x = q.x;
          g.p.z = q.z;
          g.p.state = 'idle';
          g.p.vx = g.p.vz = 0;
          g.p.grounded = true;
          g.p.h = 0;
          g.cam.x = g.cb.camXMax;
          tick(55);
          draw();
          const x = 640 + q.x - g.cam.x,
            y = 356 + q.z - g.cam.z;
          return { x, y, dir: q.dir, mark: r.UI.portalPrompt };
        }, n);
        const key = { right: 'd', up: 'w', down: 's' }[gate.dir];
        if (method === 'tap') {
          // 前排台阶位于触屏操作区，使用同一出口分配的提示按钮。
          const tag = gate.mark;
          const useTag = gate.dir === 'down';
          if (useTag) assert(tag, '触屏出口缺少按钮 ' + n);
          const x = useTag ? tag.x + tag.w * 0.5 : gate.x,
            y = useTag ? tag.y + tag.h * 0.5 : gate.dir === 'right' ? gate.y - 114 : gate.y - 53;
          await p.touchscreen.tap(rect.x + (x * rect.width) / 1280, rect.y + (y * rect.height) / 720);
        } else if (method === 'hold') await p.keyboard.down(key);
        else await p.keyboard.press('e');
        const test = await p.evaluate((m) => {
          tick(m === 'hold' ? 29 : 3);
          draw();
          const started = !!g.passage || g.screen === 'win';
          const idx = g.stageIdx;
          tick(162);
          draw();
          return { started, idx, screen: g.screen, travel: g.passage?.dir, shop: !!g.shop, menu: !!g.handbook };
        }, method);
        if (method === 'hold') await p.keyboard.up(key);
        if (
          !test.started ||
          (n < 15 && test.idx !== n) ||
          test.travel ||
          test.menu ||
          test.shop ||
          (n === 15 && test.screen !== 'win')
        )
          throw Error(JSON.stringify({ mobile, n, method, gate, test }));
        if (n === 15) {
          const at = await p.evaluate(() => {
            tick(60);
            draw();
            return g.runTime;
          });
          const open = async (mark, key) => {
            if (mobile) {
              const v = await p.evaluate((k) => r.UI[k], mark);
              await p.touchscreen.tap(
                rect.x + ((v.x + v.w / 2) * rect.width) / 1280,
                rect.y + ((v.y + v.h / 2) * rect.height) / 720
              );
            } else await p.keyboard.press(key);
            await p.evaluate(() => {
              tick(2);
              draw();
            });
          };
          await open('winRoute', 'm');
          assert(await p.evaluate(() => !!g.winReview));
          await open('winRoute', 'Escape');
          assert(await p.evaluate((start) => !g.winReview && r.active && g.runTime === start, at));
          if (mobile || method === 'e') {
            await open('winAgain', 'Enter');
            assert(
              await p.evaluate(
                () => g.screen === 'play' && g.stageIdx === 0 && g.relicGate && !g.journal.stamps.length
              )
            );
          } else {
            await open('winExit', 'Escape');
            assert(await p.evaluate(() => !r.active));
          }
        }
        logs.push({ n, method, dir: gate.dir });
      }
    }
    assert.deepEqual(errors, []);
    await p.close();
  }

  console.log('PASS 结局路线页、结算停表、键盘和触屏再来一次、返回标题');
  assert.equal(logs.length, 45);
  if (dir) fs.writeFileSync(path.join(dir, '中庭出口.json'), JSON.stringify(logs, null, 2));
  console.log('PASS 15 个中庭出口的交互键、长按方向和触屏点击，共 45 次通过');
}
async function main() {
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--mute-audio'] });
  try {
    await moves(browser);
    await crossings(browser);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});

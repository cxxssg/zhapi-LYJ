// v1.6 新动作验收（无头 Chromium）：node tools/v16-anim-test.js
// 覆盖：SPR 新片段 beer/baijiu/backstep 注册 / UI_ICONS 24 张 / 扎啤喝酒精灵 / 白酒喝酒精灵 / 后闪(方向键反方向+默认) / 前闪(同向) / 残影 / 抓帧
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'v16-shots', 'anim');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function check(name, ok, extra) { if (ok) pass++; else fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); }
function saveShot(id, url, prefix) { fs.writeFileSync(path.join(OUT, prefix + '-' + id + '.jpg'), Buffer.from(url.split(',')[1], 'base64')); }

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForFunction(() => window.SPR && window.SPR.ready, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // ---------- 1) 数据注册 ----------
  const info = await ev(() => {
    const L = window.SPR_DATA.liyijie;
    const c = (n) => { const x = L.clips[n]; return x ? { n: x.keys.length, dur: x.dur, first: x.keys[0], last: x.keys[x.keys.length - 1] } : null; };
    const ic = window.UI_ICONS || {};
    const keys = Object.keys(ic);
    return {
      beer: c('beer'), baijiu: c('baijiu'), backstep: c('backstep'), idle: c('idle'),
      has: ['beer', 'baijiu', 'backstep'].map(n => window.SPR.hasPlayerClip(n)),
      iconN: keys.length, iconOk: keys.filter(k => ic[k] && ic[k].complete && ic[k].naturalWidth === 128).length,
      ghost: typeof window.SPR.drawGhost, scale: window.SPR.scale
    };
  });
  check('SPR 数据注册 beer/baijiu/backstep 片段（keys/dur 正确）', !!info.beer && info.beer.n === 14 && Math.abs(info.beer.dur - 1.05) < 1e-6 && !!info.baijiu && info.baijiu.n === 20 && Math.abs(info.baijiu.dur - 2.15) < 1e-6 && !!info.backstep && info.backstep.n === 11 && Math.abs(info.backstep.dur - 0.27) < 1e-6, info);
  check('SPR.hasPlayerClip 三个新片段均为 true', info.has.every(Boolean));
  check('SPR.drawGhost 已挂载', info.ghost === 'function');
  check('UI_ICONS 24 张贴图全部加载（128px）', info.iconN === 24 && info.iconOk === 24, { n: info.iconN, ok: info.iconOk });

  // ---------- 2) 进入经典模式（无敌人干扰） ----------
  await ev(() => { window.__xkbz.startRun(); });
  await page.waitForFunction(() => window.__xkbz.game.state === 'playing', null, { timeout: 15000 });
  await ev(() => { const X = window.__xkbz; X.game.godMode = true; X.game.waveDelay = 9999; X.test.setPlayer({ x: 520, godMode: true, hp: 60 }); X.test.clearWave(); });
  await page.waitForTimeout(500);

  // 页内抓帧器：rAF 记录 SPR.lastPlayerKey / state / dodgeKind / 残影数，按指定毫秒抓 canvas JPEG
  await ev(() => {
    window.__v16 = {
      start(shotTimes) {
        const cv = document.getElementById('game'); const X = window.__xkbz;
        const R = this.R = { on: true, t0: performance.now(), samples: [], shots: [], shotTimes: shotTimes.slice(), lastT: -1 };
        let lastKey = '', lastState = '', lastAi = -1;
        const tick = () => {
          if (!R.on) return;
          const t = performance.now() - R.t0; const p = X.player;
          const key = window.SPR.lastPlayerKey || '';
          const ai = p.afterimages.length;
          // v1.6：位移量测以「闪避前一帧的位置」为起点（否则首帧位移会被漏掉，headless 下只剩 ~63px）
          if (p.state === 'backstep') {
            if (R.bsX0 == null) { R.bsX0 = R.prevX != null ? R.prevX : p.x; R.bsMin = R.bsMax = R.bsX0; }
            R.bsX1 = p.x; R.bsMin = Math.min(R.bsMin, p.x); R.bsMax = Math.max(R.bsMax, p.x);
          }
          R.prevX = p.x;
          if (key !== lastKey || p.state !== lastState || ai !== lastAi || t - R.lastT > 70) {
            R.samples.push({ t: Math.round(t), key, st: p.state, kind: p.dodgeKind || '', dir: p.backstepDir || 0, face: p.facing, item: p.itemKind || '', ai, x: Math.round(p.x) });
            R.lastT = t; lastKey = key; lastState = p.state; lastAi = ai;
          }
          if (R.shotTimes.length && t >= R.shotTimes[0]) {
            R.shotTimes.shift();
            try { R.shots.push({ t: Math.round(t), key, st: p.state, url: cv.toDataURL('image/jpeg', 0.74) }); } catch (e) {}
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      stop() { const R = this.R; R.on = false; return R; }
    };
  });

  async function runSeq(name, body, waitMs, shotTimes) {
    // v1.6 修正：每段抓帧前清掉上一段留下的说台词气泡 / 酒 Buff / 时停特写 / 飘字 / 粒子，避免「白酒截图里出现扎啤台词或科罗娜」的串味
    await ev(() => { const X = window.__xkbz, p = X.player; try { p.say = null; p.buffs.corona.t = 0; p.buffs.kaoliang.t = 0; X.game.cutin = null; X.game.flash = 0; X.game.shake = 0; popups.length = 0; effects.length = 0; } catch (e) {} });
    await page.waitForTimeout(140);
    await ev(([b, st]) => { const T = window.__xkbz.test; window.__v16.start(st); (new Function('T', 'X', b))(T, window.__xkbz); }, [body, shotTimes]);
    await page.waitForTimeout(waitMs);
    const R = await ev(() => window.__v16.stop());
    R.shots.forEach((s, i) => saveShot(i + 1, s.url, name));
    const keys = []; R.samples.forEach(s => { if (keys[keys.length - 1] !== s.key) keys.push(s.key); });
    return { R, keys };
  }
  const isPrefix = (ks, p) => ks.length > 0 && ks.every(k => k.startsWith(p));
  const countDistinct = (ks, p) => new Set(ks.filter(k => k.startsWith(p))).size;

  // ---------- 3) 扎啤（beer） ----------
  let r = await runSeq('beer', "T.resetInv(); T.giveItem('beer'); T.useItem(0);", 1350, [70, 200, 380, 620, 900, 1120]);
  let st = r.R.samples.filter(s => s.st === 'item');
  check('扎啤：item 状态期间精灵播 beer-* 帧（≥6 个不同帧）', st.length > 0 && isPrefix(st.map(s => s.key), 'beer-') && countDistinct(st.map(s => s.key), 'beer-') >= 6, { n: st.length, distinct: countDistinct(st.map(s => s.key), 'beer-'), first: r.keys.slice(0, 4), last: r.keys.slice(-3) });
  check('扎啤：喝完后回到常态（非 beer 帧）', r.R.samples[r.R.samples.length - 1].st !== 'item' && !(r.R.samples[r.R.samples.length - 1].key || '').startsWith('beer-'), r.R.samples[r.R.samples.length - 1]);
  await page.waitForTimeout(250);

  // ---------- 4) 白酒（baijiu） ----------
  // 白酒：把蓝压到非满（40）→ 只走普通回蓝，不触发「金门高粱」时停特写，动画抓帧完整；气泡应是「我从来都不喝酒」
  r = await runSeq('baijiu', "T.resetInv(); X.player.energy = 40; T.giveItem('baijiu'); T.useItem(0);", 2750, [150, 450, 800, 1150, 1400, 1650, 1900, 2100, 2350]);
  st = r.R.samples.filter(s => s.st === 'item');
  check('白酒：item 状态期间精灵播 baijiu-* 帧（≥8 个不同帧）', st.length > 0 && isPrefix(st.map(s => s.key), 'baijiu-') && countDistinct(st.map(s => s.key), 'baijiu-') >= 8, { n: st.length, distinct: countDistinct(st.map(s => s.key), 'baijiu-'), first: r.keys.slice(0, 4), last: r.keys.slice(-3) });
  // v1.6 修正：喝完白酒的台词必须是白酒自己的「我从来都不喝酒」，且不沾科罗娜 Buff（之前抓帧脚本串味暴露过这个问题）
  const sayAfter = await ev(() => { const p = window.__xkbz.player; return { say: p.say ? { text: p.say.text, kind: p.say.kind } : null, corona: +p.buffs.corona.t.toFixed(2), kaoliang: +p.buffs.kaoliang.t.toFixed(2) }; });
  check('白酒：喝完说「我从来都不喝酒」（不是扎啤/科罗娜），且无科罗娜 Buff', !!sayAfter.say && sayAfter.say.kind === 'baijiu' && sayAfter.say.text === '我从来都不喝酒' && sayAfter.corona === 0, sayAfter);
  await page.waitForTimeout(300);

  // ---------- 5) 后闪（按住反方向键 + 闪避：facing=+1 时按左） ----------
  await ev(() => { window.__xkbz.test.setPlayer({ x: 700 }); });
  await page.waitForTimeout(350);
  const b1 = await ev(() => ({ x: window.__xkbz.player.x, face: window.__xkbz.player.facing }));
  r = await runSeq('back-left', "T.press('left'); setTimeout(() => { T.press('backstep'); }, 40); setTimeout(() => { T.release('left'); T.release('backstep'); }, 150);", 1100, [60, 120, 170, 220, 280, 360, 480]);
  let bs = r.R.samples.filter(s => s.st === 'backstep');
  let end = r.R.samples[r.R.samples.length - 1];
  check('后闪(按左键)：dodgeKind=back 且方向朝左，朝向保持向右', bs.length >= 3 && bs.every(s => s.kind === 'back' && s.dir === -1 && s.face === b1.face), { n: bs.length, kinds: [...new Set(bs.map(s => s.kind))], dir: [...new Set(bs.map(s => s.dir))], face: [...new Set(bs.map(s => s.face))] });
  check('后闪：精灵播 backstep-* 帧（≥5 个不同帧），并产生残影', countDistinct(r.R.samples.map(s => s.key), 'backstep-') >= 5 && Math.max(...r.R.samples.map(s => s.ai)) >= 2, { distinct: countDistinct(r.R.samples.map(s => s.key), 'backstep-'), maxAi: Math.max(...r.R.samples.map(s => s.ai)), keys: r.keys.slice(0, 8) });
  check('后闪：位移约 90px（向左）', (r.R.bsMax - r.R.bsMin) >= 78 && (r.R.bsMax - r.R.bsMin) <= 106 && r.R.bsX1 < r.R.bsX0, { from: Math.round(r.R.bsMax), to: Math.round(r.R.bsMin), raw: [Math.round(r.R.bsX0), Math.round(r.R.bsX1)] });
  await page.waitForTimeout(350);

  // ---------- 6) 后闪（不按方向键，默认后撤） ----------
  await ev(() => { window.__xkbz.test.setPlayer({ x: 700 }); const p = window.__xkbz.player; p.facing = 1; });
  await page.waitForTimeout(300);
  r = await runSeq('back-none', "T.press('backstep'); setTimeout(() => T.release('backstep'), 80);", 650, [70, 130, 200, 300, 420]);
  bs = r.R.samples.filter(s => s.st === 'backstep');
  check('后闪(不按方向键)：dodgeKind=back 朝 -facing 方向、播 backstep-* 帧', bs.length >= 3 && bs.every(s => s.kind === 'back' && s.dir === -1) && countDistinct(r.R.samples.map(s => s.key), 'backstep-') >= 4, { n: bs.length, distinct: countDistinct(r.R.samples.map(s => s.key), 'backstep-') });
  await page.waitForTimeout(350);

  // ---------- 7) 前闪（按住同方向键 + 闪避：facing=+1 按右） ----------
  await ev(() => { window.__xkbz.test.setPlayer({ x: 620 }); const p = window.__xkbz.player; p.facing = 1; });
  await page.waitForTimeout(300);
  const f1 = await ev(() => ({ x: window.__xkbz.player.x, face: window.__xkbz.player.facing }));
  r = await runSeq('front-right', "T.press('right'); setTimeout(() => { T.press('backstep'); }, 120); setTimeout(() => { T.release('right'); T.release('backstep'); }, 330);", 1150, [130, 190, 240, 300, 360, 430, 550]);
  bs = r.R.samples.filter(s => s.st === 'backstep');
  const endPos = r.R.bsMax, startPos = r.R.bsMin;
  check('前闪(按右键)：dodgeKind=front 且方向朝右', bs.length >= 3 && bs.every(s => s.kind === 'front' && s.dir === 1), { n: bs.length, kinds: [...new Set(bs.map(s => s.kind))], dir: [...new Set(bs.map(s => s.dir))] });
  check('前闪：精灵播 run-* 帧（不是 backstep）并产生残影', countDistinct(bs.map(s => s.key), 'run-') >= 3 && countDistinct(bs.map(s => s.key), 'backstep-') === 0 && Math.max(...bs.map(s => s.ai)) >= 2, { runFrames: countDistinct(bs.map(s => s.key), 'run-'), maxAi: Math.max(...bs.map(s => s.ai)) });
  check('前闪：位移约 90px（向右）', (endPos - startPos) >= 78 && (endPos - startPos) <= 106 && r.R.bsX1 > r.R.bsX0, { from: Math.round(startPos), to: Math.round(endPos), raw: [Math.round(r.R.bsX0), Math.round(r.R.bsX1)] });

  check('全程无 console/page error', errors.length === 0, errors.slice(0, 4));
  console.log('RESULT pass=' + pass + ' fail=' + fail);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
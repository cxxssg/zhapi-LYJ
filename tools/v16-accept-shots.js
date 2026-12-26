// v1.6 全屏美术验收截图（无头 Chromium）：node tools/v16-accept-shots.js [only=bgs] [extra]
// 覆盖：标题 / 模式弹窗 / 选人 / 14 关轮回实机（新背景 + 角色比例）/ Boss 红光 / 小卖部（真图标） / 摊位弹窗 / 轮回内喝酒/前闪后闪 抓帧
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'v16-shots', 'accept');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.argv[2] || 'all';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForFunction(() => window.SPR && window.SPR.ready, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(700);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };

  if (ONLY === 'all') {
    await shot('01-title');
    await ev(() => window.__rg.previewTitle()); await page.waitForTimeout(550); await shot('02-title-modal');
    await ev(() => window.__rg.previewPick()); await page.waitForTimeout(700); await shot('03-pick');
  }

  // ---------- 14 关轮回实机 ----------
  await ev(() => { window.__rg.start(2, 'fist'); window.__rg.pick(0); });
  await page.waitForTimeout(300);
  const roundNames = await ev(() => (window.RG_ROUNDS || []).map(r => r.name + (r.boss ? '[BOSS]' : '') + (r.mini ? '[MINI:' + r.mini + ']' : '')));
  console.log('rounds', JSON.stringify(roundNames));
  const N = roundNames.length || 14;
  for (let ri = 0; ri < N; ri++) {
    if (ONLY === 'bgs' && ![2, 3, 4, 5, 6].includes(ri)) { /* only= bgs: 只截特定关 */ }
    await ev((ri) => {
      try { window.__rg.enterRound(ri); window.__rg.clearShopModal(); } catch (e) { window.__lastErr = String(e); }
      try { if (window.player) { player.maxHp = 99999; player.hp = 99999; } } catch (e) {}
    }, ri);
    await page.waitForFunction(() => window.__rg.dbg().enemies >= 1, null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(650);
    try { await ev(() => window.__rg.tp(420)); } catch (e) {}
    await page.waitForTimeout(450);
    await shot('r' + String(ri + 1).padStart(2, '0'));
    const isBoss = roundNames[ri] && roundNames[ri].includes('BOSS');
    if (isBoss) {
      const ok = await ev(() => { try { return window.__xkbz.test.forceRed('boss'); } catch (e) { return false; } });
      await page.waitForTimeout(420);
      await shot('r' + String(ri + 1).padStart(2, '0') + '-bossred');
      await page.waitForTimeout(500);
    }
    const st = await ev(() => { const s = window.__rg.state(); return { round: s.round, state: s.state, enemies: s.enemies, hp: s.hp, err: window.__lastErr || null }; });
    if (st.err || st.enemies === 0) console.log('  round', ri + 1, JSON.stringify(st), roundNames[ri]);
  }

  if (ONLY === 'bgs') { console.log('ERRORS', JSON.stringify(errors.slice(0, 5))); await browser.close(); return; }

  // ---------- 小卖部 / 摊位（真图标） ----------
  await ev(() => { window.__rg.previewShop(); });
  await page.waitForTimeout(700); await shot('30-shop');
  await ev(() => { window.__rg.openStall('banzhang'); }); await page.waitForTimeout(450); await shot('31-stall-banzhang');
  await ev(() => { window.__rg.clearShopModal(); window.__rg.openStall('fuyin'); }); await page.waitForTimeout(450); await shot('32-stall-fuyin');
  await ev(() => { window.__rg.clearShopModal(); });

  // ---------- 轮回战斗内：喝酒 / 闪避 抓帧 ----------
  await ev(() => {
    window.__rg.start(2, 'fist'); window.__rg.pick(0);
    window.__rg.enterRound(2); window.__rg.clearShopModal();
    player.maxHp = 99999; player.hp = 99999;
  });
  await page.waitForFunction(() => window.__rg.dbg().enemies >= 1, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  await ev(() => { try { window.__rg.tp(260); } catch (e) {} });
  await page.waitForTimeout(350);
  // 把敌人挪远一点，避免打断喝酒
  await ev(() => { try { for (const e of window.__xkbz.enemies) { e.x = 1050; e.vx = 0; e.stunned = 99; } window.__xkbz.game.godMode = true; } catch (e) {} });
  await ev(() => {
    window.__v16 = {
      start(shotTimes) {
        const cv = document.getElementById('game'); const X = window.__xkbz;
        const R = this.R = { on: true, t0: performance.now(), samples: [], shots: [], shotTimes: shotTimes.slice() };
        const tick = () => {
          if (!R.on) return;
          const t = performance.now() - R.t0; const p = X.player;
          R.samples.push({ t: Math.round(t), key: window.SPR.lastPlayerKey || '', st: p.state, kind: p.dodgeKind || '', ai: p.afterimages.length });
          if (R.shotTimes.length && t >= R.shotTimes[0]) { R.shotTimes.shift(); try { R.shots.push({ t: Math.round(t), key: window.SPR.lastPlayerKey || '', url: cv.toDataURL('image/jpeg', 0.78) }); } catch (e) {} }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      stop() { this.R.on = false; return this.R; }
    };
  });
  async function cap(name, body, waitMs, times) {
    await ev(([b, tm]) => { const X = window.__xkbz, T = X.test; window.__v16.start(tm); (new Function('T', 'X', b))(T, X); }, [body, times]);
    await page.waitForTimeout(waitMs);
    const R = await ev(() => window.__v16.stop());
    R.shots.forEach((s, i) => fs.writeFileSync(path.join(OUT, name + '-' + (i + 1) + '.jpg'), Buffer.from(s.url.split(',')[1], 'base64')));
    const keys = []; R.samples.forEach(s => { if (keys[keys.length - 1] !== s.key) keys.push(s.key); });
    console.log('cap', name, 'shots', R.shots.length, 'keys', keys.join(' '));
  }
  await cap('a-beer', "T.resetInv(); T.giveItem('beer'); T.useItem(0);", 1400, [90, 260, 430, 640, 880, 1100]);
  await page.waitForTimeout(350);
  await cap('a-baijiu', "T.resetInv(); T.giveItem('baijiu'); T.useItem(0);", 2750, [250, 600, 950, 1300, 1650, 1900, 2200]);
  await page.waitForTimeout(350);
  await ev(() => { try { window.__xkbz.test.setPlayer({ x: 600 }); const p = window.__xkbz.player; p.facing = 1; } catch (e) {} });
  await page.waitForTimeout(350);
  await cap('a-back', "T.press('left'); setTimeout(() => { T.press('backstep'); }, 30); setTimeout(() => { T.release('left'); T.release('backstep'); }, 140);", 800, [55, 100, 150, 200, 250, 320, 420]);
  await page.waitForTimeout(400);
  await ev(() => { try { window.__xkbz.test.setPlayer({ x: 560 }); const p = window.__xkbz.player; p.facing = 1; } catch (e) {} });
  await page.waitForTimeout(350);
  await cap('a-front', "T.press('right'); setTimeout(() => { T.press('backstep'); }, 110); setTimeout(() => { T.release('right'); T.release('backstep'); }, 320);", 800, [115, 165, 215, 265, 315, 380, 480]);

  console.log('ERRORS', JSON.stringify(errors.slice(0, 6)));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(2); });
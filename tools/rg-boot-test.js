// v1.5 启动加载页验收（桌面 + 手机触屏）：node tools/rg-boot-test.js
// 验证：新设备打开先显示加载页进度条（不直接进主菜单）→ 进度单调推进 → 100% 后自动跳转主菜单 → 主菜单可点；
//       并且 v1.5 起已彻底移除 3D：页面无 importmap / module / three.js，零外部网络请求，加载页只解码内联的 2D 精灵与背景
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'rg-shots-boot');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function chk(name, ok, extra) { if (ok) { pass++; console.log('PASS ' + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); } else { fail++; console.log('FAIL ' + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function runBootFlow(browser, opts) {
  const { label, url, contextOpts, prefix } = opts;
  const ctx = await browser.newContext(contextOpts || { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  const netReqs = [];
  page.on('request', r => { const u = r.url(); if (!/^(file:|data:|blob:)/.test(u)) netReqs.push(u.slice(0, 100)); });
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootInfo, null, { timeout: 30000 });
  await sleep(450);
  const early = await page.evaluate(() => ({
    boot: window.__xkbz.bootInfo(), state: window.__xkbz.game.state,
    kk3d: typeof window.KK3D, importmaps: document.querySelectorAll('script[type="importmap"]').length,
    modules: document.querySelectorAll('script[type="module"]').length,
    hasTitleBg: !!(window.BG_IMG && window.BG_IMG.title), hasRosterBg: !!(window.BG_IMG && window.BG_IMG.roster)
  }));
  chk('[' + label + '] 打开后先停在加载页（未直接显示主菜单）', early.boot.ready === false && early.boot.prog < 1, early.boot);
  chk('[' + label + '] 3D 已彻底移除（无 KK3D / importmap / module 脚本）', early.kk3d === 'undefined' && early.importmaps === 0 && early.modules === 0, { kk3d: early.kk3d, importmaps: early.importmaps, modules: early.modules });
  chk('[' + label + '] 新背景已内联（BG_IMG.title / BG_IMG.roster）', early.hasTitleBg && early.hasRosterBg, { title: early.hasTitleBg, roster: early.hasRosterBg });
  // 加载中点击主按钮位置应无效（不打开轮回菜单）
  const btn = await page.evaluate(() => { const r = canvas.getBoundingClientRect(); const b = TITLE_UI.mainBtn; return { x: r.left + (b.x + b.w / 2) / 1280 * r.width, y: r.top + (b.y + b.h / 2) / 720 * r.height }; });
  await page.mouse.click(btn.x, btn.y);
  await sleep(200);
  const afterClick = await page.evaluate(() => ({ inRG3: RG3.active, modal: window.__xkbz.game.titleModal, ready: window.__xkbz.bootInfo().ready }));
  chk('[' + label + '] 加载期间点击标题按钮位置不生效', !afterClick.inRG3 && afterClick.modal === null && afterClick.ready === false, afterClick);
  await page.screenshot({ path: path.join(OUT, prefix + '-01-loading-early.png') });

  let last = -1, mono = true, capMid = false, cap100 = false, ready = false, sawSprites = false, sawDone = false;
  const samples = [];
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const s = await page.evaluate(() => (window.__xkbz && window.__xkbz.bootInfo) ? window.__xkbz.bootInfo() : null);
    if (!s) { await sleep(70); continue; }
    if (s.prog + 1e-6 < last) mono = false;
    last = s.prog;
    if (s.phase === 'sprites') sawSprites = true;
    if (s.phase === 'done') sawDone = true;
    samples.push({ t: +((Date.now() - t0) / 1000).toFixed(1), prog: +s.prog.toFixed(2), phase: s.phase });
    if (!capMid && s.prog >= 0.35 && s.prog < 0.95 && !s.ready) {
      capMid = true;
      await page.screenshot({ path: path.join(OUT, prefix + '-02-loading-progress.png') });
    }
    if (!cap100 && s.prog >= 0.999 && !s.ready) {
      cap100 = true;
      await page.screenshot({ path: path.join(OUT, prefix + '-03-loading-complete.png') });
    }
    if (s.ready) { ready = true; break; }
    await sleep(70);
  }
  const loadSec = +((Date.now() - t0) / 1000).toFixed(1);
  chk('[' + label + '] 加载完成后自动跳转主菜单', ready === true && loadSec < 12, { loadSec });
  await sleep(750); // 等主菜单淡出结束
  await page.screenshot({ path: path.join(OUT, prefix + '-04-title.png') });
  const post = await page.evaluate(() => ({
    boot: window.__xkbz.bootInfo(), state: window.__xkbz.game.state, modal: window.__xkbz.game.titleModal,
    spr: !!(window.SPR && window.SPR.ready), kk3d: typeof window.KK3D
  }));
  chk('[' + label + '] 精灵与背景解码完成后进入主菜单（且无 3D 对象）', post.boot.ready === true && post.boot.prog === 1 && post.state === 'title' && post.modal === null && post.spr === true && post.kk3d === 'undefined', post);
  chk('[' + label + '] 进度只增不减并到达 100%', mono && last === 1 && samples.length >= 3, { samples: samples.length, last, mono });
  chk('[' + label + '] 进度条经历真实阶段（装配动作帧 → 完成）', (sawSprites || early.boot.phase === 'sprites') && sawDone, Array.from(new Set(samples.map(s => s.phase))));
  chk('[' + label + '] 零外部网络请求（不再下载 three.js / VRM，纯离线秒开）', netReqs.length === 0, netReqs.slice(0, 5));
  chk('[' + label + '] 无 console / page 报错（忽略 favicon 404）', errors.filter(e => !/favicon/.test(e) && !/Failed to load resource.*404/.test(e)).length === 0, errors);

  // 两种模式只在加载完成后响应各自的入口。
  await page.mouse.click(btn.x, btn.y);
  await page.waitForFunction(() => RG3.active && RG3.G.screen === 'select');
  chk('[' + label + '] 黄色主入口打开 2.5D 选人', await page.evaluate(() => !game.titleModal && RG3.active));
  await page.screenshot({ path: path.join(OUT, prefix + '-05-title-rg3.png') });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !RG3.active && !game.titleModal);
  const classic = await page.evaluate(() => {
    const r = canvas.getBoundingClientRect(), b = TITLE_UI.classicBtn;
    return { x: r.left + (b.x + b.w / 2) / 1280 * r.width, y: r.top + (b.y + b.h / 2) / 720 * r.height };
  });
  await page.mouse.click(classic.x, classic.y);
  await page.waitForFunction(() => game.titleModal === 'rogue' && __rg.hits().some(h => h.fn === 't_start'));
  chk('[' + label + '] 经典横版打开难度选择', await page.evaluate(() => !RG3.active && game.titleModal === 'rogue'));
  await page.screenshot({ path: path.join(OUT, prefix + '-06-title-rogue.png') });
  await ctx.close();
  return { samples, loadSec };
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const d = await runBootFlow(browser, { label: '桌面', url: URL, prefix: 'boot', contextOpts: { viewport: { width: 1280, height: 720 } } });
  console.log('桌面进度采样：', JSON.stringify(d.samples.filter((_, i) => i % Math.max(1, Math.floor(d.samples.length / 8)) === 0 || i === d.samples.length - 1)));
  const m = await runBootFlow(browser, { label: '手机', url: URL + '?touch=1', prefix: 'boot-mobile', contextOpts: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
  console.log('手机进度采样：', JSON.stringify(m.samples.filter((_, i) => i % Math.max(1, Math.floor(m.samples.length / 8)) === 0 || i === m.samples.length - 1)));
  await browser.close();
  console.log('\n===== ' + (fail ? 'FAILED ' : 'ALL PASSED ') + pass + '/' + (pass + fail) + ' =====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
// v1.1 启动加载页验收（桌面 + 手机触屏）：node tools/rg-boot-test.js
// 验证：新设备打开先显示加载页进度条（不直接进主菜单）→ 进度单调推进 → 100% 后自动跳转主菜单 → 主菜单可点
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
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  // 人为把 VRM 下载推迟 2.2s，保证加载页停留足够久，方便断言与截图
  let delayed = false;
  await page.route(/AvatarSample_C\.vrm/, async route => { if (!delayed) { delayed = true; await sleep(2200); } try { await route.continue(); } catch (e) { /* 页面可能已关闭 */ } });
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootInfo, null, { timeout: 30000 });
  await sleep(500);
  const early = await page.evaluate(() => ({ boot: window.__xkbz.bootInfo(), state: window.__xkbz.game.state, kk: !!window.KK3D }));
  chk('[' + label + '] 打开后先停在加载页（未直接显示主菜单）', early.boot.ready === false && early.boot.prog < 1, early.boot);
  // 加载中点击主按钮位置应无效（不打开轮回菜单）
  const btn = await page.evaluate(() => { const r = canvas.getBoundingClientRect(); const b = TITLE_UI.mainBtn; return { x: r.left + (b.x + b.w / 2) / 1280 * r.width, y: r.top + (b.y + b.h / 2) / 720 * r.height }; });
  await page.mouse.click(btn.x, btn.y);
  await sleep(250);
  const afterClick = await page.evaluate(() => ({ modal: window.__xkbz.game.titleModal, ready: window.__xkbz.bootInfo().ready }));
  chk('[' + label + '] 加载期间点击标题按钮位置不生效', afterClick.modal === null && afterClick.ready === false, afterClick);
  await page.screenshot({ path: path.join(OUT, prefix + '-01-loading-early.png') });

  let last = -1, mono = true, sawVrm = false, sawActors = false, capMid = false, cap100 = false, ready = false;
  const samples = [];
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    const s = await page.evaluate(() => {
      if (!window.__xkbz || !window.__xkbz.bootInfo) return null;
      const b = window.__xkbz.bootInfo(), k = window.KK3D;
      return Object.assign(b, { kkPhase: k && k.boot ? k.boot.phase : '', loaded: k && k.boot ? k.boot.loaded : 0, total: k && k.boot ? k.boot.total : 0 });
    });
    if (!s) { await sleep(80); continue; }
    if (s.prog + 1e-6 < last) mono = false;
    last = s.prog;
    samples.push({ t: +((Date.now() - t0) / 1000).toFixed(1), prog: s.prog, phase: s.phase, kkPhase: s.kkPhase });
    if (s.kkPhase === 'download' || s.phase === 'vrm') sawVrm = true;
    if (s.kkPhase === 'actors') sawActors = true;
    // 等到进度条走过约一半（下载阶段）截图：这是新设备最常看到的画面
    if (!capMid && s.prog >= 0.45 && s.prog < 0.95 && !s.ready) {
      capMid = true;
      await page.screenshot({ path: path.join(OUT, prefix + '-02-loading-progress.png') });
    }
    if (!cap100 && s.prog >= 0.999 && !s.ready) {
      cap100 = true;
      await page.screenshot({ path: path.join(OUT, prefix + '-03-loading-complete.png') });
    }
    if (s.ready) { ready = true; break; }
    await sleep(90);
  }
  const loadSec = +((Date.now() - t0) / 1000).toFixed(1);
  chk('[' + label + '] 加载完成后自动跳转主菜单', ready === true, { loadSec });
  await sleep(750); // 等主菜单淡出结束
  await page.screenshot({ path: path.join(OUT, prefix + '-04-title.png') });
  const post = await page.evaluate(() => ({
    boot: window.__xkbz.bootInfo(), state: window.__xkbz.game.state, modal: window.__xkbz.game.titleModal,
    kk: window.KK3D ? { ready: window.KK3D.ready, vrmReady: window.KK3D.vrmReady, chibiReady: window.KK3D.chibiReady } : null
  }));
  chk('[' + label + '] 主菜单只在 3D 模型加载完成后出现', post.boot.ready === true && post.boot.prog === 1 && post.state === 'title' && post.modal === null && !!post.kk && post.kk.ready === true && post.kk.vrmReady === true, post);
  chk('[' + label + '] 进度只增不减并到达 100%', mono && last === 1 && samples.length >= 3, { samples: samples.length, last, mono });
  const phases = Array.from(new Set(samples.map(s => s.phase + ':' + s.kkPhase)));
  chk('[' + label + '] 进度条经历真实阶段（下载 / 解析 / 装配）', sawVrm && sawActors && samples.some(s => s.phase === 'parse' || s.kkPhase === 'parse'), phases);
  chk('[' + label + '] 无 console / page 报错（忽略 favicon 404）', errors.filter(e => !/favicon/.test(e) && !/Failed to load resource.*404/.test(e)).length === 0, errors);

  // 主菜单可交互：点击「轮回校园」主按钮应打开难度选择
  await page.mouse.click(btn.x, btn.y);
  await sleep(450);
  const modal = await page.evaluate(() => ({ modal: window.__xkbz.game.titleModal, hits: window.__rg ? window.__rg.hits().map(h => h.fn) : [] }));
  chk('[' + label + '] 加载完后主菜单「轮回校园」可点击进入', modal.modal === 'rogue' && modal.hits.includes('t_start'), { modal: modal.modal, hits: modal.hits.slice(0, 6) });
  await page.screenshot({ path: path.join(OUT, prefix + '-05-title-rogue.png') });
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
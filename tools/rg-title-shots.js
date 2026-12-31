// 主菜单与经典横版截图：node tools/rg-title-shots.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'rg-shots-title');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' | ' + (e.stack || '').split('\n')[1]));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);

  await ev(() => { try { localStorage.removeItem('xkbz_rogue_v1'); } catch (e) {} });
  await shot('t-01-title');
  const ui = await ev(() => ({ ui: (typeof TITLE_UI !== 'undefined') ? Object.keys(TITLE_UI) : null, modal: game.titleModal, state: game.state }));
  console.log('TITLE_UI', JSON.stringify(ui));
  // 经典横版与原有天赋、解锁页签
  const classic = await ev(() => {
    if (typeof TITLE_UI !== 'undefined') return TITLE_UI.classicBtn;
    return null;
  });
  console.log('classicBtn', JSON.stringify(classic));
  if (classic) {
    await page.mouse.move(classic.x + classic.w / 2, classic.y + classic.h / 2);
    await wait(260);
    await shot('t-02-title-hover-classic');
    await page.mouse.click(classic.x + classic.w / 2, classic.y + classic.h / 2);
    await wait(500);
    const m = await ev(() => ({ modal: game.titleModal, hits: window.__rg ? window.__rg.hits().map(h => h.fn) : [] }));
    console.log('after click classic:', JSON.stringify(m));
    await shot('t-03-rogue-title-modal');
    // 天赋 / 解锁页签
    const tabHits = await ev(() => window.__rg.hits().filter(h => h.fn === 't_tab'));
    if (tabHits.length >= 2) {
      await page.mouse.move(tabHits[0].x + tabHits[0].w / 2, tabHits[0].y + tabHits[0].h / 2);
      await wait(150); await shot('t-04-title-tab-hover');
      await page.mouse.click(tabHits[0].x + tabHits[0].w / 2, tabHits[0].y + tabHits[0].h / 2);
      await page.mouse.move(4, 4); await wait(250); await shot('t-05-title-talent');
      await page.mouse.click(tabHits[1].x + tabHits[1].w / 2, tabHits[1].y + tabHits[1].h / 2);
      await page.mouse.move(4, 4); await wait(250); await shot('t-06-title-unlock');
    }
    // 返回标题
    const back = await ev(() => window.__rg.hits().find(h => h.fn === 't_close'));
    if (back) {
      await page.mouse.click(back.x + back.w / 2, back.y + back.h / 2);
      await wait(400);
      const m2 = await ev(() => ({ modal: game.titleModal, state: game.state }));
      console.log('after close:', JSON.stringify(m2));
      await shot('t-07-title-returned');
    }
  }
  // 回车应打开 2.5D 选人页
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => RG3.active && RG3.G.screen === 'select');
  const m3 = await ev(() => ({ active: RG3.active, state: RG3.G.screen }));
  console.log('after Enter:', JSON.stringify(m3));
  await shot('t-08-enter-opens-rg3');
  console.log('ERRORS:', JSON.stringify(errors));
  await browser.close();
})().catch(e => { console.error('CRASH', e); process.exit(2); });
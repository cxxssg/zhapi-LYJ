// 首页附属悬浮窗截图：选人/换装、操作说明：node tools/rg-modals-shot.js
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
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const ui = await ev(() => ({ roster: TITLE_UI.rosterBtn, controls: TITLE_UI.controlsBtn }));
  // 选人 / 换装
  await page.mouse.move(ui.roster.x + ui.roster.w / 2, ui.roster.y + ui.roster.h / 2); await wait(200);
  await shot('m-01-roster-hover');
  await page.mouse.click(ui.roster.x + ui.roster.w / 2, ui.roster.y + ui.roster.h / 2); await wait(600);
  await shot('m-02-roster-modal');
  console.log('roster modal:', await ev(() => game.titleModal));
  // 关闭
  await page.keyboard.press('Escape'); await wait(400);
  console.log('after esc:', await ev(() => game.titleModal));
  // 操作说明
  await page.mouse.click(ui.controls.x + ui.controls.w / 2, ui.controls.y + ui.controls.h / 2); await wait(500);
  console.log('controls modal:', await ev(() => game.titleModal));
  await shot('m-03-controls-modal');
  console.log('ERRORS:', JSON.stringify(errors));
  await browser.close();
})().catch(e => { console.error('CRASH', e); process.exit(2); });
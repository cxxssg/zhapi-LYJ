// GitHub Pages 入口页本地验证：起临时静态服务器模拟 Pages，验证 index.html 跳转到 下课别走.html：node tools/pages-entry-test.js
const path = require('path');
const fs = require('fs');
const http = require('http');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
(async () => {
  let pass = 0, fail = 0;
  const chk = (n, ok, extra) => { if (ok) { pass++; console.log('PASS ' + n + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); } else { fail++; console.log('FAIL ' + n + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); } };
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  // 静态文件检查
  chk('index.html 存在且含跳转逻辑', fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes("encodeURIComponent('下课别走.html')"));
  chk('.nojekyll 存在', fs.existsSync(path.join(ROOT, '.nojekyll')));
  const pct = '/' + encodeURIComponent('下课别走.html');
  const r1 = await fetch(base + pct); chk('URL 编码后的 下课别走.html 可访问 200', r1.status === 200 && (await r1.text()).includes('下课别走'), r1.status);
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('response', r => { if (r.status() >= 400 && !/favicon\.ico/.test(r.url())) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  const waitBoot = () => page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 180000 });
  await page.goto(base + '/', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootInfo, null, { timeout: 30000 });
  const bootEarly = await page.evaluate(() => window.__xkbz.bootInfo());
  chk('跳转后先显示启动加载页（未直接进主菜单）', bootEarly.ready === false, { phase: bootEarly.phase, prog: bootEarly.prog });
  await waitBoot();
  const info = await page.evaluate(() => ({ url: decodeURI(location.href), hasGame: !!(window.__rg && document.getElementById('game')), state: typeof game !== 'undefined' ? game.state : '', boot: window.__xkbz.bootInfo() }));
  chk('访问根路径自动跳到 下课别走.html，加载完成后进入主菜单', /\/下课别走\.html$/.test(info.url.replace(/\/$/, '')) && info.hasGame && info.state === 'title' && info.boot.ready === true, info);
  await page.goto(base + '/?touch=1', { waitUntil: 'commit' });
  await waitBoot();
  const info2 = await page.evaluate(() => ({ url: decodeURI(location.href), touch: document.body.classList.contains('touch-ui') }));
  chk('根路径带 ?touch=1：跳转后仍保留触屏参数并进入触屏 UI', /\/下课别走\.html\?touch=1$/.test(info2.url) && info2.touch === true, info2);
  chk('无 console / page / HTTP 报错（忽略浏览器自动请求的 favicon.ico）', errors.filter(e => !/favicon/.test(e) && !/Failed to load resource.*404/.test(e)).length === 0 && !errors.some(e => /^HTTP /.test(e)), errors.filter(e => !/favicon/.test(e) && !/Failed to load resource.*404/.test(e)).concat(errors.filter(e => /^HTTP /.test(e))));
  await browser.close(); server.close();
  console.log('\n===== ' + (fail ? 'FAILED ' : 'ALL PASSED ') + pass + '/' + (pass + fail) + ' =====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); server.close(); process.exit(2); });
// iOS 防误触缩放测试（模拟 Safari 的 gesture 事件 / 多指拖动 / 快速双击）：node tools/rg-ios-zoom-test.js
// 说明：Chromium 不会真的捏合缩放，这里用合成事件断言守卫确实取消了这些手势的默认行为，同时确认单指操作与双指按键不被误伤。
const path = require('path');
const { chromium } = require('playwright-core');
const EXE = process.env.CHROME || 'C:\\Users\\10341\\AppData\\Local\\ms-playwright\\chromium-1208\\chrome-win64\\chrome.exe';
const URL = 'file:///' + path.resolve(__dirname, '..', '下课别走.html').replace(/\\/g, '/') + '?touch=1';
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__xkbz && window.__xkbz.bootDone && window.__xkbz.bootDone(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(500);
  let pass = 0, fail = 0;
  const chk = (name, ok, extra) => { if (ok) { pass++; console.log('PASS ' + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); } else { fail++; console.log('FAIL ' + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // 1) 守卫与 viewport
  chk('防缩放守卫已安装（window.__zoomGuard）', await ev(() => !!(window.__zoomGuard && typeof window.__zoomGuard.gesture === 'number')));
  chk('viewport 保持 user-scalable=no / maximum-scale=1.0', await ev(() => { const c = document.querySelector('meta[name="viewport"]').getAttribute('content'); return /user-scalable=no/.test(c) && /maximum-scale=1\.0/.test(c); }));

  // 2) Safari 专有 gesture 事件 → 被 preventDefault
  const g = await ev(() => {
    const out = {};
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) {
      const e = new Event(t, { bubbles: true, cancelable: true });
      document.getElementById('game').dispatchEvent(e);
      out[t] = e.defaultPrevented;
    }
    return { out, stat: window.__zoomGuard.gesture };
  });
  chk('Safari gesturestart/change/end 全部被拦截（捏合缩放失效）', g.out.gesturestart && g.out.gesturechange && g.out.gestureend && g.stat >= 3, g);

  // 3) 多指 touchmove → 被 preventDefault；单指 touchmove → 不拦
  const tm = await ev(() => {
    const c = document.getElementById('game');
    const mk = (id, x, y) => new Touch({ identifier: id, target: c, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, radiusX: 8, radiusY: 8, force: 1 });
    const t1 = mk(1, 200, 200), t2 = mk(2, 260, 200);
    const before = window.__zoomGuard.multiTouch;
    const one = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t1], targetTouches: [t1], changedTouches: [t1] });
    c.dispatchEvent(one);
    const two = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t1, t2], targetTouches: [t1, t2], changedTouches: [t2] });
    c.dispatchEvent(two);
    return { one: one.defaultPrevented, two: two.defaultPrevented, before, after: window.__zoomGuard.multiTouch };
  });
  chk('单指滑动不拦截（摇杆 / 正常拖拽不受影响）', tm.one === false, tm);
  chk('两指同时滑动被拦截（防止被判成捏合）', tm.two === true && tm.after === tm.before + 1, tm);

  // 4) 快速双击同一处 → 第二次 touchend 被拦截；间隔足够久则不拦
  const endAt = (x, y) => ev(([x, y]) => {
    const c = document.getElementById('game');
    const t = new Touch({ identifier: 9, target: c, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, radiusX: 8, radiusY: 8, force: 1 });
    const e = new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t] });
    c.dispatchEvent(e);
    return { prevented: e.defaultPrevented, stat: window.__zoomGuard.doubleTap };
  }, [x, y]);
  const d0 = await ev(() => window.__zoomGuard.doubleTap);
  const e1 = await endAt(400, 200);
  await page.waitForTimeout(70);
  const e2 = await endAt(402, 201);
  chk('快速双击：第一次不拦，第二次被拦截（双击放大失效）', e1.prevented === false && e2.prevented === true && e2.stat === d0 + 1, { e1, e2 });
  await page.waitForTimeout(450);
  const e3 = await endAt(402, 201);
  chk('间隔够久后的单击不拦截', e3.prevented === false && e3.stat === d0 + 1, e3);

  // 4.5) touchstart 层：快速双击的第二次按下同样被拦截（Edge 等浏览器在 touchstart 阶段就可能判定双击）
  const startAt = (x, y) => ev(([x, y]) => {
    const c = document.getElementById('game');
    const t = new Touch({ identifier: 10, target: c, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, radiusX: 8, radiusY: 8, force: 1 });
    const e = new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] });
    c.dispatchEvent(e);
    return { prevented: e.defaultPrevented, stat: window.__zoomGuard.doubleTapStart };
  }, [x, y]);
  const st0 = await ev(() => window.__zoomGuard.doubleTapStart);
  const s1 = await startAt(500, 220);
  await page.waitForTimeout(70);
  const s2 = await startAt(501, 221);
  chk('touchstart 快速双击：第一次不拦，第二次被拦截', s1.prevented === false && s2.prevented === true && s2.stat === st0 + 1, { s1, s2 });
  await page.waitForTimeout(420);
  const s3 = await startAt(501, 221);
  chk('touchstart 间隔够久后的单击不拦截', s3.prevented === false && s3.stat === st0 + 1, s3);
  chk('视觉缩放监控存在（__zoomGuard.zoomed / maxScale）', await ev(() => typeof window.__zoomGuard.zoomed === 'boolean' && typeof window.__zoomGuard.maxScale === 'number'), await ev(() => ({ zoomed: window.__zoomGuard.zoomed, maxScale: window.__zoomGuard.maxScale })));

  // 5) 多指同时按（摇杆 + 拳键）的 Pointer 操作不受影响
  const combo = await ev(async () => {
    const z = document.getElementById('joyZone');
    const p = document.querySelector('.tb[data-act="punch"]');
    const jr = document.getElementById('joy').getBoundingClientRect();
    const pr = p.getBoundingClientRect();
    z.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 71, pointerType: 'touch', clientX: jr.left + jr.width / 2, clientY: jr.top + jr.height / 2 }));
    z.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 71, pointerType: 'touch', clientX: jr.left + jr.width / 2 + 40, clientY: jr.top + jr.height / 2 }));
    p.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 72, pointerType: 'touch', clientX: pr.left + pr.width / 2, clientY: pr.top + pr.height / 2 }));
    const down = { right: !!input.keys.right, punch: !!input.keys.punch };
    p.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 72, pointerType: 'touch', clientX: pr.left + pr.width / 2, clientY: pr.top + pr.height / 2 }));
    z.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 71, pointerType: 'touch', clientX: jr.left + jr.width / 2 + 40, clientY: jr.top + jr.height / 2 }));
    return { down, up: { right: !!input.keys.right, punch: !!input.keys.punch } };
  });
  chk('双指同时操作（方向 + 拳）仍然正常按下 / 释放', combo.down.right && combo.down.punch && !combo.up.right && !combo.up.punch, combo);

  // 6) 无报错
  chk('无 console / page 报错', errors.filter(e => !/favicon/.test(e)).length === 0, errors);

  console.log('\n===== ' + (fail ? 'FAILED ' : 'ALL PASSED ') + pass + '/' + (pass + fail) + ' =====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
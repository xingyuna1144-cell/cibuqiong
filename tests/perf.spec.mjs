import { test, expect } from '@playwright/test';
import http from 'node:http';
import zlib from 'node:zlib';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { targetUrl } from './helpers.mjs';

// 千元安卓机 + 弱网：慢 4G（1.6 Mbps 下行、150 ms 往返）、CPU 慢 4 倍，像 Lighthouse 的手机档。
// 页面从本机一个带 gzip 的小服务器上取（和放到网上一样是边下边画），不碰外网。
// 词库有一百多万字，程序要等它下完才接手（慢 4G 下大约 4 秒）。接手前后页面不能挪一下：
// 第一次来的人、带着上回那句话回来的人、手机、平板、笔记本都一样。
const file = fileURLToPath(targetUrl());
let server, url;
test.beforeAll(async () => {
  const gz = zlib.gzipSync(fs.readFileSync(file), { level: 6 });
  server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip', 'cache-control': 'no-store' });
    res.end(gz);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
});
test.afterAll(() => server && server.close());

const LONG = '帮我写一份给投资人看的商业计划书。我们做的是社区团购，现在有三个城市、两百个团长，每天大概三千单，毛利百分之十二。想融五百万，主要用来扩到十个城市、做自己的冷链。投资人最关心的应该是复购率和团长留存，这两个数据我们都还行，但是冷链成本是个大问题。';

// 打开一次，量首屏时间和整个加载过程里的布局偏移（CLS），连带记下是哪块挪了
async function measure(browser, [w, h], { seed, revisit } = {}) {
  const mobile = w < 800;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  await page.addInitScript((seed) => {
    if (seed && !sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      for (const k in seed) localStorage.setItem(k, JSON.stringify(seed[k]));
    }
    window.__cls = 0;
    window.__shifts = [];
    window.__themes = [];
    const d = (n) => !n ? '?' : n.nodeType === 3 ? '#text' : (n.tagName || '').toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).join('.') : '');
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        if (e.hadRecentInput) continue;
        window.__cls += e.value;
        window.__shifts.push(`${Math.round(e.startTime)}ms ${e.value.toFixed(4)}: ` + (e.sources || []).map((x) => `${d(x.node)} y ${Math.round(x.previousRect.y)}→${Math.round(x.currentRect.y)} x ${Math.round(x.previousRect.x)}→${Math.round(x.currentRect.x)} h ${Math.round(x.previousRect.height)}→${Math.round(x.currentRect.height)}`).join(' | '));
      }
    }).observe({ type: 'layout-shift', buffered: true });
    // 程序接手前每一帧的深浅色
    const loop = () => { if (window.__cbq) return; if (document.body) window.__themes.push(document.documentElement.getAttribute('data-theme') || ''); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }, seed || null);
  if (revisit) {
    // 先正常用一回（程序会把这回的样子记下），再在弱网下重新打开、量这一回
    await page.goto(url);
    await page.waitForFunction(() => !!window.__cbq, null, { timeout: 60_000 });
    await page.waitForTimeout(400);
  }
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => !!(window.__cbq || window.__juye), null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({ fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime, cls: window.__cls, shifts: window.__shifts, themes: [...new Set(window.__themes)], boot: document.documentElement.classList.contains('boot') }));
  await ctx.close();
  test.info().annotations.push({ type: 'first paint', description: `${Math.round(r.fcp)} ms` });
  return r;
}

for (const [w, h, what] of [[360, 780, '小屏手机'], [412, 915, '常见安卓手机'], [768, 1024, '竖着的平板'], [1280, 720, '笔记本'], [1440, 900, '台式机']]) {
  test(`第一次打开（${what} ${w}×${h}）：弱网下首屏 2.5 秒内画出，程序接手时页面一点不跳`, async ({ browser }) => {
    const r = await measure(browser, [w, h]);
    expect(r.cls, r.shifts.join('\n')).toBe(0);
    expect(r.fcp).toBeLessThan(2500);
    expect(r.boot).toBe(false);
  });
}

for (const [w, h, what] of [[412, 915, '手机'], [1024, 768, '平板横放']]) {
  test(`带着上回那句话、改过选项再来（${what} ${w}×${h}）：那句话、「可能相关」、选项从第一帧起就在，接手时不跳`, async ({ browser }) => {
    const r = await measure(browser, [w, h], { revisit: true, seed: { 'cbq-public.draft': LONG, 'cbq-public.ui': { target: '编程智能体', outLang: 'English', concise: true } } });
    expect(r.cls, r.shifts.join('\n')).toBe(0);
    expect(r.fcp).toBeLessThan(2500);
  });
}

test('选过深色的人：第一帧就是深色，不先闪一下浅色', async ({ browser }) => {
  const r = await measure(browser, [412, 915], { seed: { 'cbq-public.cfg': { theme: 'dark', p: {} } } });
  expect(r.themes).toEqual(['dark']);
  expect(r.cls, r.shifts.join('\n')).toBe(0);
});

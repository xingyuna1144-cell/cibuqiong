import { test, expect, openApp, mockModels, rewrite, GOOD, withProvider, trackErrors } from './helpers.mjs';

const marker = 'SYNTHETIC-OLD-VALUE';
const fields = {
  cfg: { provider: 'deepseek', p: { deepseek: { key: marker } }, bg: marker, pref: marker, prefs: [{ t: marker, on: true }], theme: 'dark' },
  draft: marker, live: { v: marker, h: marker }, pv: { t: Array(9).fill(marker), c: Array(9).fill(marker) },
  ui: { target: '写作', card: 'test-card', concise: true },
  records: [{ id: 'test-record', original: marker, turns: [{ raw: marker }], ts: 1, fav: true }],
  cards: [{ id: 'test-card', name: marker, text: marker }],
  presets: [{ name: marker, s: {} }], feedback: [{ id: marker, marks: [], ts: 2 }],
  exlib: [{ id: 'test-example', original: marker, prompt: marker }], exoff: { b1: 1 },
  words: { [marker]: { def: marker, ts: 1 } }, fills: { [marker]: marker },
  trials: { new: 12, raw: 4, tie: 3 }, lexbad: { ['test|' + marker]: 1 },
  lexbadup: { [marker]: 1 }, fbup: { [marker]: 1 },
};
const old = Object.fromEntries(['cbq.', 'juye.'].flatMap(ns => Object.entries(fields).map(([k,v]) => [ns + k, v])));
const names = ['网页', '审论文', '减脂', '项目简介', '雨里的猫', '学英语', '咖啡店', '记账 app'];
const snapshot = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /^(cbq|juye)\./.test(k)).map(([k,v]) => [k, JSON.parse(v)])));

for (const full of [false, true]) {
  test('公开版首次打开不读取、不覆盖旧数据，导出无旧记录' + (full ? '（空间不足）' : ''), async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(({ old, full }) => {
      for (const [k,v] of Object.entries(old)) localStorage.setItem(k, JSON.stringify(v));
      window.oldAccess = [];
      for (const method of ['getItem', 'setItem', 'removeItem', 'clear', 'key']) {
        const real = Storage.prototype[method];
        Storage.prototype[method] = function (...args) {
          if (this === localStorage) {
            if (method === 'clear' || method === 'key' || /^(cbq|juye)\./.test(args[0])) window.oldAccess.push([method,args[0]]);
            if (full && method === 'setItem') throw new DOMException('full', 'QuotaExceededError');
          }
          return real.apply(this, args);
        };
      }
      Object.defineProperty(navigator, 'clipboard', { configurable:true, value: { writeText: async text => { window.copied = text; } } });
    }, { old, full });
    const requests = await mockModels(page, () => GOOD);
    await openApp(page);
    await expect(page.locator('#input')).toHaveValue('');
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).not.toBe('dark');
    expect(await page.evaluate(() => window.__cbq.records)).toEqual([]);
    await page.evaluate(({ old }) => {
      for (const [key, value] of Object.entries(old))
        window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(value), storageArea: localStorage }));
    }, { old });
    await page.locator('#openSet').click();
    await expect(page.locator('#sKey')).toHaveValue('');
    await page.locator('#expCopy').click();
    await page.waitForFunction(() => !!window.copied);
    const data = JSON.parse(await page.evaluate(() => window.copied));
    for (const k of ['records','feedback','cards','exlib','presets']) expect(data[k],k).toEqual([]);
    for (const k of ['words','fills','exoff','lexbad']) expect(data[k],k).toEqual({});
    expect(data.trials).toEqual({ new: 0, raw: 0, tie: 0 });
    expect(JSON.stringify(data)).not.toContain(marker);
    expect(await page.locator('body').innerText()).not.toContain(marker);
    expect(await page.evaluate(() => window.oldAccess)).toEqual([]);
    expect(await snapshot(page)).toEqual(old);
    expect(requests).toHaveLength(0);
    expect(errors).toEqual([]);
  });
}

test('八组范例在首页、范例库和首轮请求一致，旧数据不随请求发送', async ({page}) => {
  const calls = await mockModels(page, () => GOOD);
  await openApp(page, { storage: { ...Object.fromEntries(Object.entries(old).map(([k,v]) => [k, JSON.stringify(v)])), ...withProvider('deepseek', {key:'sk-test'}) } });
  const builtin = await page.evaluate(() => window.__cbq.BUILTIN_EX);
  expect(builtin.map(x => x.tab)).toEqual(names);
  expect(builtin.map(x => x.id)).toEqual(names.map((x,i) => 'b' + (i+1)));
  expect(await page.locator('#exTabs button').allTextContents()).toEqual(names);
  await page.locator('#toolbox > summary').click();
  await page.locator('#openEx').click();
  await expect(page.locator('#exList li')).toHaveCount(8);
  for (const x of builtin) await expect(page.locator('#exList')).toContainText(x.prompt);
  await page.keyboard.press('Escape');
  expect(calls).toHaveLength(0);
  const done = await rewrite(page);
  expect(done.state).toBe('done');
  const msg = calls[0].body.messages.at(-1).content;
  expect(msg.match(/<example>/g)).toHaveLength(8);
  for (const x of builtin) {
    expect(msg).toContain(x.original);
    expect(msg).toContain(x.prompt);
  }
  expect(JSON.stringify(calls)).not.toContain(marker);
  expect(await snapshot(page)).toEqual(old);
  await page.reload();
  await page.waitForFunction(() => !!window.__cbq);
  expect(await page.evaluate(() => window.__cbq.records.map(r => r.original))).toEqual(['我想开一家咖啡店']);
  expect(await snapshot(page)).toEqual(old);
});

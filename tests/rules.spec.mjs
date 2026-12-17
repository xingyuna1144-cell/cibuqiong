import { test, expect } from '@playwright/test';
import { openApp, mockModels, rewrite, withProvider, GOOD } from './helpers.mjs';

// 规则 v21：「再推一层」多一把尺子——换个原话也照样能用的空话，让野心落在具体的东西上，落不下就删。
// 只进第二遍和检查没过的第三遍；第一遍放大、批注、整篇意见不带。空话词照旧只记不拦（第十二版定的）。
const PUSH = '下面是用户的原话和一版改写。逐句看它是不是在让原话那件事更高：另起一件事的、替用户编处境的，删掉；换个原话也照样能用的空话，让野心落在具体的东西上，落不下就删；还被原话的高度或常识框住的，推到顶。照搬原话的、不够内行的说法，换掉。已经到顶的不动。只输出最终版。';
const userText = (c) => { const m = c.body.messages.at(-1).content; return typeof m === 'string' ? m : m.map((x) => x.text || '').join(''); };
const sysText = (c) => c.body.messages.filter((m) => m.role === 'system').map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n');
// 整个请求体里有没有这把尺子：系统提示词、材料、各轮消息都算
const ruled = (c) => JSON.stringify(c.body).includes('换个原话');

/** DeepSeek 模拟：reply(n) 是第 n 次主模型调用的回答（小活一律回 GOOD）。返回主模型的调用。 */
async function runDeepSeek(page, reply = () => GOOD) {
  let MAIN = '', n = 0;
  const calls = await mockModels(page, (body) => (body.model === MAIN ? reply(++n) : GOOD));
  await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
  MAIN = await page.evaluate(() => window.__cbq.PRESETS.deepseek.model);
  const r = await rewrite(page);
  return { r, main: () => calls.filter((c) => c.body.model === MAIN), calls };
}

test('「再推一层」逐字是 v21 那段；宪法、批注、整篇意见等别的段落都不带这把尺子', async ({ page }) => {
  await openApp(page);
  const R = await page.evaluate(() => window.__cbq.RULES);
  expect(R['再推一层']).toBe(PUSH);
  for (const k of ['宪法', '批注', '整篇意见', '行话注释', '背景', '精炼']) {
    expect(R[k], k).toBeTruthy();
    expect(R[k], k).not.toContain('换个原话');
  }
});

test('第二遍带着这把尺子，第一遍放大和小活都不带，系统提示词也不带；主模型照旧只调两次', async ({ page }) => {
  const { r, main, calls } = await runDeepSeek(page);
  expect(r.state).toBe('done');
  expect(r.prompt).toBe(GOOD);
  const m = main();
  expect(m.length).toBe(2);
  expect(calls.filter(ruled).length).toBe(1);
  expect(ruled(m[1])).toBe(true);
  expect(userText(m[1]).startsWith(PUSH + '\n\n')).toBe(true);
  expect(sysText(m[1])).not.toContain('换个原话');
});

test('检查没过的第三遍也带着这把尺子，并写明没过的地方', async ({ page }) => {
  const LISTY = '把这家店做成全城最难订到座位的咖啡馆：\n- 豆子当天烘\n- 杯测分数挂在门口';
  const { r, main, calls } = await runDeepSeek(page, (n) => (n === 2 ? LISTY : GOOD));
  expect(r.state).toBe('done');
  expect(r.prompt).toBe(GOOD);
  const m = main();
  expect(m.length).toBe(3);
  expect(calls.filter(ruled)).toEqual([m[1], m[2]]);
  expect(userText(m[2]).startsWith(PUSH + '\n\n')).toBe(true);
  expect(userText(m[2]).endsWith('检查没过：加了小标题或列表这类格式。这次一并改掉。')).toBe(true);
});

test('空话词照旧只记不拦：不多调模型，结果页不提示', async ({ page }) => {
  const HOLLOW = '把这家店做到极致：豆子当天烘，杯测分数挂在门口，熟客一进门就知道今天喝什么。';
  const { r, main } = await runDeepSeek(page, () => HOLLOW);
  expect(r.state).toBe('done');
  expect(main().length).toBe(2);
  const checks = await page.evaluate(() => window.__cbq.cur.turns.at(-1).checks);
  expect(checks).toEqual({ left: [], hollow: 1 });
  await expect(page.locator('#notice')).toBeHidden();
});

test('发给模型的「这一行的顶」不再以「做到极致是」这类旧标签开头；词库数据不动', async ({ page }) => {
  await openApp(page);
  const ids = ['script', 'shot', 'move', 'lens', 'writing', 'copy', 'media', 'ecom', 'pitch', 'official', 'academic', 'talk', 'law', 'learn', 'music', 'sound'];
  const out = await page.evaluate((list) => Object.fromEntries(list.concat('ui').map((id) => [id, window.__cbq.matBlock({ target: '自动判断', doms: [id], cat: '' }, '')])), ids);
  for (const id of ids) {
    expect(out[id], id).toContain('这一行的顶：');
    expect(out[id], id).not.toMatch(/这一行的顶：[^\n]{0,6}极致是/);
  }
  expect(out.writing).toContain('这一行的顶：读者感觉不到文字');
  expect(out.ui).toContain('这一行的顶：疯是');
  const wild = await page.evaluate(() => JSON.parse(document.getElementById('lex').textContent).domains.find((d) => d.id === 'writing').card.wild);
  expect(wild.startsWith('写作做到极致是')).toBe(true);
});

test('规则版本记成 v21：页脚写着，批注记录也记着；批注那一遍不带这把尺子', async ({ page }) => {
  const { r, main, calls } = await runDeepSeek(page);
  expect(r.state).toBe('done');
  await expect(page.locator('footer .ver')).toContainText('规则 v21');
  const before = calls.length;
  // 用键盘打开批注：点句子中间可能正好点在行话上（那一下是看解释，不是批注）
  await page.locator('#out .sg').first().focus();
  await page.keyboard.press('Enter');
  await page.locator('#annTags .chip', { hasText: '太空泛' }).click();
  await page.locator('#annNow').click();
  await page.waitForFunction(() => {
    const c = window.__cbq.cur;
    const t = c && c.turns.at(-1);
    return c.turns.length >= 2 && t && (t.state === 'done' || t.state === 'error') && !t.glossing;
  }, null, { timeout: 40_000 });
  const fb = await page.evaluate(() => window.__cbq.feedback[0]);
  expect(fb.ver).toBe('v21');
  expect(fb.marks[0].tags).toEqual(['太空泛']);
  const R = await page.evaluate(() => window.__cbq.RULES);
  const ann = main().filter((c) => calls.indexOf(c) >= before);
  expect(ann.length).toBeGreaterThan(0);
  expect(userText(ann[0]).startsWith(R['批注'])).toBe(true);
  for (const c of calls.slice(before)) expect(ruled(c)).toBe(false);
});

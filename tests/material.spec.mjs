import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openApp, mockModels, rewrite, withProvider, GOOD } from './helpers.mjs';

// 写东西的活：材料框收着时唯一看得见的那一行（就在「复制」正上方）点名只有用户有的东西。
// 只换这一行：占位字所有活都是同一句（代码、写东西两半都有）；不展开、不拦复制，复制格式不动，材料和提醒都不发给改写模型。
const DEF_SUM = '要交给 AI 的材料贴在这里，复制时原样接在后面';
const OWN_SUM = '只有你有的贴在这里：写给谁看、你自己的经历和数字、你的看法，复制时原样接在后面';
const PH = '比如报错全文、现在的数据、相关代码；写东西就贴写给谁看、你自己的经历和数字、你的看法。别贴密码和密钥。';

const box = (page) => page.evaluate(() => ({
  sum: document.querySelector('#attBox > summary').textContent,
  ph: document.querySelector('#attText').placeholder,
  open: document.querySelector('#attBox').open,
  shown: !document.querySelector('#attachSec').hidden,
}));
const copied = (page) => page.evaluate(() => window.__copied.at(-1));

async function start(page) {
  const calls = await mockModels(page, () => GOOD);
  await page.addInitScript(() => {
    window.__copied = [];
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } }); } catch {}
  });
  await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
  return calls;
}

test('写东西的活：材料框那一行点名只有你有的三样，框照旧收着，占位字还是那一句', async ({ page }) => {
  await start(page);
  const r = await rewrite(page, '帮我写一封辞职信');
  expect(r.state).toBe('done');
  expect(await box(page)).toEqual({ sum: OWN_SUM, ph: PH, open: false, shown: true });
});

test('别的活：那一行还是原来的字，占位字是带写东西半句的那一句', async ({ page }) => {
  await start(page);
  await rewrite(page, '这个页面加载太慢了你优化下');
  expect(await box(page)).toEqual({ sum: DEF_SUM, ph: PH, open: false, shown: true });
});

test('换一件事、从记录打开：那一行跟着换', async ({ page }) => {
  await start(page);
  await rewrite(page, '帮我写一封辞职信');
  expect((await box(page)).sum).toBe(OWN_SUM);
  await rewrite(page, '这个页面加载太慢了你优化下');
  expect((await box(page)).sum).toBe(DEF_SUM);
  await page.evaluate(() => { const q = window.__cbq; q.restore(q.records.find((x) => x.original === '帮我写一封辞职信')); });
  await expect.poll(async () => (await box(page)).sum).toBe(OWN_SUM);
  expect((await box(page)).ph).toBe(PH);
});

test('算不算写东西：发给选了写作就算，选了编程、出图就不算；自动判断看原话本身', async ({ page }) => {
  await openApp(page);
  const yes = [
    [{}, '帮我写一封辞职信'],
    [{}, '帮我写个项目简介，参加创新创业大赛用的，项目是给独居老人用的智能药盒'],
    [{}, '给客户写一封催款邮件'],
    [{}, '写一篇公众号文章，讲我为什么离开大厂'],
    [{}, '帮我写个小红书笔记，推荐我的咖啡店'],
    [{}, '写一份周报'],
    [{}, '帮我改一下简历'],
    [{}, '我想写一篇小说'],
    // 写东西的词比代码的多：照样算
    [{}, '帮我写一篇公众号文章讲 Python 入门'],
    // 「关于我」写的是程序员，原话是写东西：看原话
    [{ bg: '我是程序员' }, '帮我写一封辞职信'],
    [{ target: '对话AI' }, '帮我写一封辞职信'],
    [{ target: '写作' }, '我想开一家咖啡店'],
    [{ target: '成品' }, '我想开一家咖啡店'],
    // 用户自己点了写作的领域：听他的
    [{ cat: '写作与自媒体' }, '我想开一家咖啡店'],
    [{ doms: ['writing'] }, '把这个接口改写成异步的'],
  ];
  const no = [
    [{}, '这个页面加载太慢了你优化下'],
    [{}, '我想减肥，减个二十斤'],
    [{}, '我想开一家咖啡店'],
    [{}, '帮我写个爬虫'],
    [{}, '写一个 python 脚本批量重命名文件'],
    [{}, '把这段代码改写成 TypeScript'],
    // 「改写」和一个写代码的词打平：只是词库顺序把写作排在前面，不算
    [{}, '把这个接口改写成异步的'],
    [{}, '把这个函数改写得更快'],
    [{}, '帮我把这段 Python 改写成 Go'],
    [{}, '这个页面的标题字体太小了'],
    [{}, '做一个落地页'],
    [{}, '帮我写个 Chrome 插件'],
    [{}, '帮我写个提示词'],
    [{}, '画一只在雨里的猫'],
    // 原话认不出是什么活：不拿档案、「关于我」里的身份去猜
    [{ bg: '我是公众号作者' }, '帮我优化一下'],
    [{ bg: '我在做跨境电商' }, '这个怎么修'],
    [{ card: { name: '公众号', text: '我是公众号作者，写职场' } }, '帮我优化一下'],
    [{ target: '编程智能体' }, '帮我写个 README'],
    [{ target: '图像视频' }, '写个小红书笔记推荐我的咖啡店'],
    [{ doms: ['eng'] }, '帮我写个项目简介'],
  ];
  const judge = (list) => page.evaluate((l) => l.map(([s, t]) => [t + ' ' + JSON.stringify(s), window.__cbq.isWriting({ target: '自动判断', doms: [], cat: '', ...s }, t)]), list);
  for (const [t, v] of await judge(yes)) expect(v, t).toBe(true);
  for (const [t, v] of await judge(no)) expect(v, t).toBe(false);
  expect(await page.evaluate(() => window.__cbq.isWriting(null, '帮我写一封辞职信'))).toBe(false);
});

test('写东西的活不贴材料也照常复制：复制的就是提示词本身，框不弹开', async ({ page }) => {
  await start(page);
  await rewrite(page, '帮我写一封辞职信');
  await page.locator('#copy').click();
  await expect.poll(() => copied(page)).toBe(GOOD);
  expect((await box(page)).open).toBe(false);
});

test('复制时材料原样接在后面；提醒和材料都不发给改写模型，接着改的那一遍也不发', async ({ page }) => {
  const calls = await start(page);
  await rewrite(page, '帮我写一封辞职信');
  if (await page.locator('#resultMore').isHidden()) await page.locator('#toggleActions').click();
  await page.locator('#attBox > summary').click();
  const MINE = '写给带了我三年的组长\n我做了 1200 多单售后，退货纠纷从每月 40 起降到 9 起';
  await page.locator('#attText').fill(MINE);
  await page.locator('#copy').click();
  await expect.poll(() => copied(page)).toBe(GOOD + '\n\n附上的材料：\n' + MINE);
  // 接着改：新的一版会带上这份材料（复制时还接在后面），但发给模型的请求里不能有
  const n0 = calls.length;
  await page.locator('#rinput').fill('更短');
  await page.locator('#rgo').click();
  await page.waitForFunction(() => {
    const c = window.__cbq.cur, t = c && c.turns.at(-1);
    return c.turns.length >= 2 && t && (t.state === 'done' || t.state === 'error') && !t.glossing;
  }, null, { timeout: 40_000 });
  expect(await page.evaluate(() => window.__cbq.cur.turns.at(-1).attText)).toBe(MINE);
  expect(calls.length).toBeGreaterThan(n0);
  for (const c of calls) {
    const s = JSON.stringify(c.body);
    expect(s).not.toContain('只有你有的');
    expect(s).not.toContain('1200 多单');
  }
});

// WCAG 对比度：canvas 把各层背景按顺序叠出实际看到的颜色，占位字再叠上去，任何颜色写法、半透明都算得对
async function placeholderContrast(page) {
  return page.evaluate(() => {
    const el = document.querySelector('#attText');
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const paint = (colors) => { cx.fillStyle = '#fff'; cx.fillRect(0, 0, 1, 1); for (const c of colors) { cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); } return Array.from(cx.getImageData(0, 0, 1, 1).data).slice(0, 3); };
    const chain = []; for (let n = el; n; n = n.parentElement) chain.unshift(getComputedStyle(n).backgroundColor);
    const lum = (rgb) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
    const [a, b] = [lum(paint(chain)), lum(paint([...chain, getComputedStyle(el, '::placeholder').color]))].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
}

for (const scheme of ['light', 'dark']) {
  test(`写东西时的材料框：收着和点开都过 AAA 对比度，占位字也算（${scheme === 'dark' ? '深色' : '浅色'}）`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await start(page);
    await rewrite(page, '帮我写一封辞职信');
    const settle = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
    const scan = async () => (await settle(), await new AxeBuilder({ page }).include('#attachSec').withRules(['color-contrast', 'color-contrast-enhanced']).analyze()).violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`);
    await page.locator('#toggleActions').click();
    expect(await scan()).toEqual([]);
    await page.locator('#attBox > summary').click();
    expect(await scan()).toEqual([]);
    // axe 不查 ::placeholder，自己算
    expect(await placeholderContrast(page)).toBeGreaterThanOrEqual(7);
  });
}

test('320 像素宽：写东西的那一行折行也不出横向滚动条', async ({ page }) => {
  await start(page);
  await rewrite(page, '帮我写一封辞职信');
  await page.setViewportSize({ width: 320, height: 640 });
  if (await page.locator('#resultMore').isHidden()) await page.locator('#toggleActions').click();
  await page.locator('#attBox > summary').click();
  expect((await box(page)).open).toBe(true);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});

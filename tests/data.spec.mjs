import { test, expect } from './helpers.mjs';
import { openApp, withProvider, mockModels, rewrite, guard, LEAKED, GOOD, targetUrl, NAME } from './helpers.mjs';

test('创作选词可按主题和中英文查，保留旧词的新旧状态，能放回输入框', async ({ page }) => {
  await openApp(page);
  await page.locator('#toolbox > summary').click();
  await page.locator('#openWords').click();
  await page.getByRole('checkbox', { name: '创作选词' }).check();
  const list = page.locator('#lList');
  const terms = list.locator('.lx');
  const input = page.locator('#lSearch');
  const count = await page.evaluate(() => {
    const lex = JSON.parse(document.querySelector('#lex').textContent);
    return lex.domains.flatMap(d => d.groups.flatMap(g => g.items)).filter(it => it[5]).length;
  });
  await expect(terms).toHaveCount(count);
  await expect(list).not.toContainText('null');
  await expect(list.locator('h3').last()).toHaveText('备选表达');
  await input.fill('共同进化');
  await expect(terms.first()).toHaveAttribute('data-k', 'think|Co-evolution');
  const hits = await terms.count();
  await input.fill('作者性与共同进化');
  await expect.poll(() => terms.count()).toBeGreaterThan(hits);
  await expect(list.locator('h3')).toHaveCount(1);
  await input.fill('Metacognition');
  await expect(terms).toHaveCount(1);
  await expect(terms).toContainText('元认知');
  await page.locator('#lNewOnly').check();
  await expect(terms).toHaveCount(0);
  await input.fill('人机共生');
  const row = list.locator('[data-k="think|Human-Computer Symbiosis"]');
  await expect(row).toBeVisible();
  await input.fill('Human–Computer Symbiosis');
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: '放进输入框' }).click();
  await expect(page.locator('#input')).toHaveValue('人机共生（Human-Computer Symbiosis）');
  await input.fill('备选表达');
  await expect(list).toContainText('判断为闸');
  await page.locator('#lNewOnly').uncheck();
  await input.fill('作者性 Authorship');
  await expect(terms).toHaveCount(1);
  await expect(terms).toContainText('怎样看世界');
});

test('点名选词优先且只送一次，尊重领域、标记和原有材料上限', async ({ page }) => {
  await openApp(page);
  const mat = (text, opts = {}) => page.evaluate(([t, s]) => window.__cbq.matBlock(s, t), [text, opts]);
  const text = '写一篇关于作者性、人机共生和共同进化的文章，反思元认知与自主性。';
  const sent = await mat(text);
  for (const key of ['作者性', '共同进化', '元认知', '自主性', '人机共生']) {
    expect(sent.split('\n').filter(line => line.split('｜').slice(0, 2).includes(key)), key).toHaveLength(1);
  }
  expect(sent.split('\n').filter(line => line.split('｜').length >= 3 && !line.startsWith('行话（')).length).toBeLessThanOrEqual(60);
  expect(await mat('元认知')).toContain('Metacognition｜元认知');
  expect(await mat('元认知', {doms: ['ui']})).not.toContain('Metacognition｜');
  expect(await mat('作者性', {cat: '声音与音乐'})).not.toContain('作者性｜');
  expect(await mat('写一段文案，谈谈判断为闸和逼到上限')).not.toMatch(/判断为闸｜|逼到上限｜/);
  expect(await mat('帮我给火锅店设计一个吉祥物')).not.toMatch(/人机共生｜|共同进化｜|作者性｜/);
  await page.locator('#toolbox > summary').click();
  await page.locator('#openWords').click();
  await page.locator('#lSearch').fill('元认知');
  await page.locator('[data-k="learn|Metacognition"] .badb').click();
  expect(await mat(text)).not.toContain('Metacognition｜元认知');
});

async function exported(page) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#openSet').click();
  await page.locator('#expCopy').click();
  await expect(page.locator('#dataOut')).toContainText('已复制');
  return JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
}

async function importText(page, text) {
  await page.locator('#openSet').click();
  await page.locator('#impPaste').click();
  await page.locator('#impText').fill(text);
  await page.locator('#impGo').click();
}

test('导出的数据标着词不穷，不含 Key', async ({ page }) => {
  await openApp(page, { storage: { ...withProvider('deepseek', { key: 'sk-secret' }), 'cbq-public.records': [{ id: 'r1', original: '原话', turns: [], ts: 1 }] } });
  const d = await exported(page);
  expect(d.app).toBe('cibuqiong');
  expect(d.records).toHaveLength(1);
  expect(JSON.stringify(d)).not.toContain('sk-secret');
});

test('改名前（巨野）导出的备份照样能导入，试跑记录也接上', async ({ page }) => {
  await openApp(page);
  const old = { app: 'juye', v: 5, ts: 1, records: [{ id: 'r9', original: '旧原话', turns: [{ prompt: 'p', ts: 1 }], ts: 1 }], trials: { juye: 4, raw: 2, tie: 1 } };
  await importText(page, JSON.stringify(old));
  await expect(page.locator('#dataOut')).not.toContainText('不是');
  const r = await page.evaluate(() => ({ records: window.__cbq.records.map((x) => x.id), trials: JSON.parse(localStorage.getItem('cbq-public.trials')) }));
  expect(r.records).toContain('r9');
  expect(r.trials.new).toBe(4);
});

test('别的软件导出的东西：说清楚不是词不穷的数据', async ({ page }) => {
  await openApp(page);
  await importText(page, JSON.stringify({ app: 'other', records: [] }));
  await expect(page.locator('#dataOut')).toContainText(`不是${NAME}导出的数据`);
});

test('导入的数据不能改 Key、服务商和接口地址', async ({ page }) => {
  await openApp(page, { storage: withProvider('deepseek', { key: 'sk-mine' }) });
  await importText(page, JSON.stringify({ app: 'cibuqiong', v: 5, records: [], cfg: { provider: 'custom', p: { custom: { base: 'https://evil.example', key: 'x' } } } }));
  const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')));
  expect(cfg.provider).toBe('deepseek');
  expect(cfg.p.deepseek.key).toBe('sk-mine');
  expect(cfg.p.custom).toBeUndefined();
});

test('两个标签页各改写一句：后改写的那页不会把前一页的记录冲掉', async ({ context }) => {
  const seed = withProvider('deepseek', { key: 'sk-x' });
  const a = await context.newPage();
  const b = await context.newPage();
  await mockModels(a, () => GOOD);
  await mockModels(b, () => GOOD);
  await openApp(a, { storage: seed });
  await openApp(b, { storage: seed });
  expect((await rewrite(a, '甲页的一句话：帮我写个周报')).state).toBe('done');
  await b.waitForFunction(() => window.__cbq.records.some((r) => r.original.startsWith('甲页')));
  expect((await rewrite(b, '乙页的一句话：帮我起个店名')).state).toBe('done');
  const saved = await b.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.records')).map((r) => r.original));
  expect(saved.some((o) => o.startsWith('甲页'))).toBe(true);
  expect(saved.some((o) => o.startsWith('乙页'))).toBe(true);
});

test('导出导入带上自己加的范例和停用的内置范例（换浏览器时不丢）', async ({ page, browser }) => {
  await openApp(page);
  const off = await page.evaluate(() => window.__cbq.BUILTIN_EX[0].id);
  const mine = { id: 'u1abc', original: '帮我写个开业文案', prompt: '你是开过三家店的文案，写一段开业文案：只写门口那块黑板上的三行字。', ts: 5 };
  await page.evaluate(({ mine, off }) => { localStorage.setItem('cbq-public.exlib', JSON.stringify([mine])); localStorage.setItem('cbq-public.exoff', JSON.stringify({ [off]: 1 })); }, { mine, off });
  await page.reload();
  await page.waitForFunction(() => !!window.__cbq);
  const d = await exported(page);
  expect(d.exlib).toEqual([mine]);
  expect(d.exoff).toEqual({ [off]: 1 });

  // 另开的这个浏览器环境不归 test 自带的拦截管：自己装上，最后查一遍
  const ctx = await browser.newContext();
  const leaks = await guard(ctx);
  const other = await ctx.newPage();
  await openApp(other);
  await importText(other, JSON.stringify(d));
  await expect(other.locator('#dataOut')).toContainText('1 条范例');
  const got = await other.evaluate(() => ({ exlib: JSON.parse(localStorage.getItem('cbq-public.exlib')), exoff: JSON.parse(localStorage.getItem('cbq-public.exoff')) }));
  expect(got.exlib.map((x) => x.prompt)).toEqual([mine.prompt]);
  expect(got.exoff[off]).toBe(1);
  // 再导一次不重复加
  await other.keyboard.press('Escape');
  await importText(other, JSON.stringify(d));
  await expect(other.locator('#dataOut')).toContainText('导入好了');
  expect(await other.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.exlib')).length)).toBe(1);
  expect(leaks, LEAKED).toEqual([]);
  await ctx.close();
});

test.describe('在 claude.ai 里打开（用内置 Claude）', () => {
  function fakeClaude(page, { db }) {
    return page.addInitScript((db) => {
      const fake = { collection: () => ({ doc: () => ({ set: async () => {}, delete: async () => {} }) }) };
      window.claude = { use: async (what) => what === 'sample' ? (async () => ({ text: '' })) : what === 'db' ? (db ? fake : null) : what === 'user' ? { id: async () => 'user_1' } : null };
    }, db);
  }

  test('连上了页面自己的数据库：页脚说清楚批注和标了「不好」的词也存进去、页面主人能看到', async ({ page }) => {
    await fakeClaude(page, { db: true });
    await openApp(page);
    await expect(page.locator('#privacy')).toContainText('只存在这台浏览器');
    await page.locator('#openSet').click();
    await page.locator('#shareFeedback').check();
    await page.keyboard.press('Escape');
    await expect(page.locator('#privacy')).toContainText('页面主人和编辑者能看到');
    // 存进去的不只是批注：还连着那一版的原话、用到的项目档案和前后两版
    await expect(page.locator('#privacy')).toContainText('原话');
    await expect(page.locator('#privacy')).toContainText('项目档案');
    await expect(page.locator('#privacy')).not.toContainText('只存在这台浏览器');
  });

  test('没有数据库：页脚照实说记录只存在这台浏览器', async ({ page }) => {
    await fakeClaude(page, { db: false });
    await openApp(page);
    await expect(page.locator('#privacy')).toContainText('内置的 Claude');
    await expect(page.locator('#privacy')).toContainText('只存在这台浏览器');
  });
});

// 同一条记录在两页都开着：这一页之后再存它（贴材料、填空、收藏都会存）时，不能拿手上的旧版把另一页的改动冲掉
test('浏览器不让存东西（比如禁了网站数据）：设置里的说明照实说关掉页面就没了', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }));
  await openApp(page);
  expect(await page.evaluate(() => document.querySelector('#storeNote').hidden)).toBe(false);
  await page.locator('#openSet').click();
  await expect(page.locator('#dataNote')).toContainText('只留在这个页面里，关掉页面就没了');
  await expect(page.locator('#dataNote')).not.toContainText('换浏览器或清缓存');
});

test.describe('两个标签页开着同一条记录', () => {
  async function twoTabs(context, reply = () => GOOD) {
    const seed = withProvider('deepseek', { key: 'sk-x' });
    const a = await context.newPage();
    const b = await context.newPage();
    await mockModels(a, reply);
    await mockModels(b, reply);
    await openApp(a, { storage: seed });
    await openApp(b, { storage: seed });
    expect((await rewrite(a, '帮我写个周报')).state).toBe('done');
    const id = await a.evaluate(() => window.__cbq.cur.id);
    await b.waitForFunction((id) => window.__cbq.records.some((r) => r.id === id), id);
    return { a, b, id };
  }
  const stored = (p, id) => p.evaluate((id) => JSON.parse(localStorage.getItem('cbq-public.records')).find((r) => r.id === id), id);
  async function typeMaterial(p, text) {
    if (await p.locator('#resultMore').isHidden()) await p.locator('#toggleActions').click();
    await p.locator('#attBox > summary').click();
    await p.locator('#attText').fill(text);
  }

  test('另一页收藏了：这一页的收藏按钮跟着亮；这一页之后贴材料再存，收藏还在', async ({ context }) => {
    const { a, b, id } = await twoTabs(context);
    await b.locator('#openHist').click();
    await b.locator(`#hList li[data-k="${id}"] .star`).click();
    await expect(a.locator('#favBtn')).toHaveAttribute('aria-pressed', 'true');
    await typeMaterial(a, '上周做了三件事');
    await expect.poll(async () => (await stored(a, id)).turns[0].attText).toBe('上周做了三件事');
    expect((await stored(a, id)).fav).toBe(true);
  });

  test('另一页在这条记录上又改了一版：这一页也看得到第 2 版；之后贴材料再存，那一版还在', async ({ context }) => {
    const { a, b, id } = await twoTabs(context);
    await b.evaluate((id) => window.__cbq.restore(window.__cbq.records.find((r) => r.id === id)), id);
    await b.locator('#rinput').fill('再短一点');
    await b.locator('#rgo').click();
    await b.waitForFunction(() => { const c = window.__cbq.cur; const t = c.turns[c.turns.length - 1]; return c.turns.length === 2 && t.state === 'done' && !t.glossing; });
    await a.waitForFunction(() => window.__cbq.cur.turns.length === 2);
    await expect(a.locator('#vers button')).toHaveCount(2);
    await typeMaterial(a, '数字在附件里');
    await expect.poll(async () => (await stored(a, id)).turns.map((t) => t.attText || '')).toEqual(['数字在附件里', '']);
  });

  test('另一页按意见改出来的新一版和原来一字不差：这一页也是两版，原来那版和它的批注都还在', async ({ context }) => {
    // 行话注释什么也没找到：第 1 版不会多出注释那一段，两版的文字就完全一样
    const { a, b, id } = await twoTabs(context, (body) => (JSON.stringify(body).includes('列出下面这段话里的行话') ? '（无）' : GOOD));
    const tid0 = await a.evaluate(() => window.__cbq.cur.turns[0].tid);
    await b.evaluate((id) => window.__cbq.restore(window.__cbq.records.find((r) => r.id === id)), id);
    await b.locator('#rinput').fill('再短一点');
    await b.locator('#rgo').click();
    await b.waitForFunction(() => { const c = window.__cbq.cur; const t = c.turns[c.turns.length - 1]; return c.turns.length === 2 && t.state === 'done' && !t.glossing; });
    await a.waitForFunction(() => window.__cbq.cur.turns.length === 2, null, { timeout: 15_000 });
    await expect(a.locator('#vers button')).toHaveCount(2);
    const got = await a.evaluate(() => window.__cbq.cur.turns.map((t) => ({ tid: t.tid, raw: t.raw, marks: (t.marks || []).length })));
    expect(got[1].raw).toBe(got[0].raw);
    expect(got[0].tid).toBe(tid0);
    expect(got[0].marks).toBe(1);
    await typeMaterial(a, '数字在附件里');
    await expect.poll(async () => (await stored(a, id)).turns.map((t) => t.tid)).toEqual([tid0, got[1].tid]);
  });

  test('这一页的批注框开着，另一页在同一版记了一条批注；这一页再记一条——两条都在', async ({ context }) => {
    const { a, b, id } = await twoTabs(context);
    // 用键盘打开批注框：点句子中间可能正好点在行话上
    await a.locator('#out .sg').first().focus();
    await a.keyboard.press('Enter');
    await expect(a.locator('#annPop')).toBeVisible();
    await b.evaluate((id) => window.__cbq.restore(window.__cbq.records.find((r) => r.id === id)), id);
    await b.locator('#out .sg').first().focus();
    await b.keyboard.press('Enter');
    await b.locator('#annWhy').fill('乙：这句太空');
    await b.locator('#annWhy').press('Enter');
    await a.waitForFunction(() => (window.__cbq.cur.turns[0].marks || []).length === 1, null, { timeout: 15_000 });
    await expect(a.locator('#annPop')).toBeVisible();
    await a.locator('#annWhy').fill('甲：写清楚给谁看');
    await a.locator('#annWhy').press('Enter');
    await expect.poll(async () => ((await stored(a, id)).turns[0].marks || []).map((m) => m.why)).toEqual(['乙：这句太空', '甲：写清楚给谁看']);
    const fb = await a.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.feedback')));
    expect(fb.find((r) => r.rec === id).marks.map((m) => m.why)).toEqual(['乙：这句太空', '甲：写清楚给谁看']);
  });

  test('这一页贴的材料已经存好、光标还在框里，另一页在同一版改了材料：这一页跟着换、光标还在；之后收藏，存的是另一页的', async ({ context }) => {
    const { a, b, id } = await twoTabs(context);
    await typeMaterial(a, '甲的材料');
    await expect.poll(async () => (await stored(a, id)).turns[0].attText).toBe('甲的材料');
    // 光标放在中间（第 2 个字后面）
    await a.locator('#attText').evaluate((e) => e.setSelectionRange(2, 2));
    await b.evaluate((id) => window.__cbq.restore(window.__cbq.records.find((r) => r.id === id)), id);
    // 有材料的记录打开时，材料框是展开的
    await b.locator('#attText').fill('乙的材料，改长了一点');
    await expect(a.locator('#attText')).toHaveValue('乙的材料，改长了一点');
    expect(await a.evaluate(() => { const e = document.activeElement; return [e.id, e.selectionStart, e.selectionEnd]; })).toEqual(['attText', 2, 2]);
    await a.locator('#favBtn').click();
    await expect.poll(async () => (await stored(a, id)).fav).toBe(true);
    expect((await stored(a, id)).turns[0].attText).toBe('乙的材料，改长了一点');
  });

  test('这一页刚贴完材料、还没到存的时候，另一页正好存了这条记录：贴的材料不丢', async ({ context }) => {
    const { a, b, id } = await twoTabs(context);
    await typeMaterial(a, '刚贴的材料');
    // 这一页要等一会儿才存；另一页这时候存了它那份（收藏了，材料还是空的）
    await b.evaluate((id) => { const rs = JSON.parse(localStorage.getItem('cbq-public.records')); rs.find((r) => r.id === id).fav = true; localStorage.setItem('cbq-public.records', JSON.stringify(rs)); }, id);
    await expect(a.locator('#favBtn')).toHaveAttribute('aria-pressed', 'true');
    await expect(a.locator('#attText')).toHaveValue('刚贴的材料');
    await expect.poll(async () => (await stored(a, id)).turns[0].attText).toBe('刚贴的材料');
    expect((await stored(a, id)).fav).toBe(true);
  });

  test('这一页光标在材料框里，另一页把这一版的材料删空了：这一页跟着空，框不收起来，光标还在框里', async ({ context }) => {
    const { a, b, id } = await twoTabs(context);
    await typeMaterial(a, '甲的材料');
    await expect.poll(async () => (await stored(a, id)).turns[0].attText).toBe('甲的材料');
    await b.evaluate((id) => window.__cbq.restore(window.__cbq.records.find((r) => r.id === id)), id);
    await b.locator('#attText').fill('');
    await expect(a.locator('#attText')).toHaveValue('');
    expect(await a.evaluate(() => [document.activeElement.id, document.querySelector('#attBox').open])).toEqual(['attText', true]);
  });

  test('这一页在填【】里的空，另一页改了同一个空：这一页跟着换，光标还在原处', async ({ context }) => {
    const REPLY = '把这份周报写给【目标读者】看：只写这周推进了哪三件事、各自卡在哪、下周要谁拍板。';
    const { a, b, id } = await twoTabs(context, (body) => (JSON.stringify(body).includes('列出下面这段话里的行话') ? '（无）' : REPLY));
    await a.locator('#out .ph').fill('产品经理');
    await a.locator('#out .ph').evaluate((e) => e.setSelectionRange(2, 2));
    await expect.poll(async () => ((await stored(a, id)).turns[0].fills || {})['目标读者']).toBe('产品经理');
    await b.evaluate((id) => { const rs = JSON.parse(localStorage.getItem('cbq-public.records')); rs.find((r) => r.id === id).turns[0].fills = { 目标读者: '运营同事' }; localStorage.setItem('cbq-public.records', JSON.stringify(rs)); }, id);
    await expect(a.locator('#out .ph')).toHaveValue('运营同事');
    expect(await a.evaluate(() => { const e = document.activeElement; return [e.matches('#out .ph'), e.selectionStart, e.selectionEnd]; })).toEqual([true, 2, 2]);
  });

  test('另一页清空了全部记录：两页开着的这条都不再存回去，这一页正在改的那一版改完也不存、改完就关掉', async ({ context }) => {
    const { a, b, id } = await twoTabs(context);
    // 这一页开始再改一版，回话先压着
    let reached, release;
    const hit = new Promise((r) => { reached = r; });
    const gate = new Promise((r) => { release = r; });
    let glosses = 0;
    await a.route(/\/chat\/completions$/, async (route) => {
      if ((route.request().postData() || '').includes('列出下面这段话里的行话')) glosses++;
      reached(); await gate; await route.fallback();
    });
    await a.locator('#rinput').fill('再短一点');
    await a.locator('#rgo').click();
    await hit;
    await b.evaluate((id) => window.__cbq.restore(window.__cbq.records.find((r) => r.id === id)), id);
    await b.locator('#openSet').click();
    await b.locator('#clearAll').click();
    await b.locator('#clearAll').click();
    await expect(b.locator('#clearAll')).toHaveText('已清空');
    // 清空的那一页：开着的这条关掉了
    expect(await b.evaluate(() => window.__cbq.cur)).toBeNull();
    await a.waitForFunction(() => window.__cbq.records.length === 0);
    // 这一页那条还在跑，先开着：这时候按 S 收藏，不能说收藏好了
    await a.evaluate(() => document.activeElement && document.activeElement.blur());
    await a.keyboard.press('s');
    await expect(a.locator('#toast')).toHaveText('这条记录已经清空了，收藏不了');
    release();
    // 跑完就关掉、回到开头；不再另外配行话注释，词本也不记
    await a.waitForFunction(() => window.__cbq.cur === null, null, { timeout: 15_000 });
    expect(await a.evaluate(() => [JSON.parse(localStorage.getItem('cbq-public.records')), JSON.parse(localStorage.getItem('cbq-public.words') || '{}')])).toEqual([[], {}]);
    expect(glosses).toBe(0);
  });
});

// 行话注释是结果出来以后另外发的（最多等 30 秒），不算「正在跑」：这时候清空全部记录，注释晚回来也不能把清掉的写回去
for (const leave of [false, true]) {
  test(`行话注释还没回来${leave ? '、已经回到开头' : ''}，清空了全部记录：注释回来以后，清掉的记录和词都不回来`, async ({ page }) => {
    let reached, release;
    const hit = new Promise((r) => { reached = r; });
    const gate = new Promise((r) => { release = r; });
    await mockModels(page, () => GOOD);
    await page.route(/\/chat\/completions$/, async (route) => {
      if ((route.request().postData() || '').includes('列出下面这段话里的行话')) { reached(); await gate; }
      await route.fallback();
    });
    await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
    await page.locator('#input').fill('帮我写个周报');
    await page.locator('#go').click();
    await hit;
    await page.waitForFunction(() => { const t = window.__cbq.cur && window.__cbq.cur.turns[0]; return !!t && t.state === 'done' && t.glossing; });
    await page.evaluate(() => { window.__t = window.__cbq.cur.turns[0]; });
    if (leave) await page.locator('#home').click();
    await page.locator('#openSet').click();
    await page.locator('#clearAll').click();
    await page.locator('#clearAll').click();
    await expect(page.locator('#clearAll')).toHaveText('已清空');
    expect(await page.evaluate(() => window.__cbq.cur)).toBeNull();
    release();
    await page.waitForFunction(() => !window.__t.glossing, null, { timeout: 15_000 });
    expect(await page.evaluate(() => [JSON.parse(localStorage.getItem('cbq-public.records')), JSON.parse(localStorage.getItem('cbq-public.words') || '{}')])).toEqual([[], {}]);
  });
}

test('试跑正在跑的时候清空了全部记录：跑完这条就关掉，不再存回去', async ({ page }) => {
  await mockModels(page, () => GOOD);
  await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
  expect((await rewrite(page, '帮我写个周报')).state).toBe('done');
  let reached, release;
  const hit = new Promise((r) => { reached = r; });
  const gate = new Promise((r) => { release = r; });
  await page.route(/\/chat\/completions$/, async (route) => { reached(); await gate; await route.fallback(); });
  if (await page.locator('#resultMore').isHidden()) await page.locator('#toggleActions').click();
  await page.locator('#trialBtn').click();
  await page.getByRole('button', { name: '开始试跑' }).click();
  await hit;
  await page.locator('#openSet').click();
  await page.locator('#clearAll').click();
  await page.locator('#clearAll').click();
  await expect(page.locator('#clearAll')).toHaveText('已清空');
  // 试跑还没完：这条先开着
  expect(await page.evaluate(() => !!window.__cbq.cur && window.__cbq.cur.dropped)).toBe(true);
  release();
  await page.waitForFunction(() => window.__cbq.cur === null, null, { timeout: 15_000 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.records')))).toEqual([]);
});

test('两个标签页：这页正在写档案，另一页改了别的档案——这页打的字和另一页的改动都留着，光标不跳', async ({ context }) => {
  const seed = { 'cbq-public.cards': [{ id: 'c1', name: '店', text: '咖啡店', ts: 1 }, { id: 'c2', name: '号', text: '公众号', ts: 1 }] };
  const a = await context.newPage();
  const b = await context.newPage();
  await openApp(a, { storage: seed });
  await openApp(b, { storage: seed });
  await a.locator('#tuneMore').click();
  await a.locator('.pill[data-p=Card]').click();
  await a.locator('#cardMgr').click();
  await a.locator('#ct_c1').click();
  await a.locator('#ct_c1').press('End');
  await a.keyboard.type('，早上七点开门');
  // 光标挪回开头：重画以后要还在开头（重画的框光标默认在末尾）
  await a.keyboard.press('Home');
  // 另一页存了它那份档案（它那份里第一张还是旧的）
  await b.evaluate(() => localStorage.setItem('cbq-public.cards', JSON.stringify([{ id: 'c1', name: '店', text: '咖啡店', ts: 1 }, { id: 'c2', name: '号', text: '公众号：每周三更新', ts: 2 }])));
  await expect(a.locator('#ct_c2')).toHaveValue('公众号：每周三更新');
  await expect(a.locator('#ct_c1')).toHaveValue('咖啡店，早上七点开门');
  expect(await a.evaluate(() => [document.activeElement.id, document.activeElement.selectionStart, document.activeElement.value.length])).toEqual(['ct_c1', 0, 10]);
  const texts = () => a.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cards')).map((c) => c.text));
  await expect.poll(texts).toEqual(['咖啡店，早上七点开门', '公众号：每周三更新']);
  // 这一页的已经存好了，另一页又拿它的旧档案存了一次（第二张是新改的）：这一页再存一次，两边新的都留下
  await b.evaluate(() => localStorage.setItem('cbq-public.cards', JSON.stringify([{ id: 'c1', name: '店', text: '咖啡店', ts: 1 }, { id: 'c2', name: '号', text: '公众号：每周三、周六更新', ts: 3 }])));
  await expect(a.locator('#ct_c2')).toHaveValue('公众号：每周三、周六更新');
  await expect.poll(texts).toEqual(['咖啡店，早上七点开门', '公众号：每周三、周六更新']);
});

test('两个标签页：这页开着记录、焦点在第二条上，另一页改写完一句——列表跟着更新，焦点还在那一条上', async ({ context }) => {
  const rec = (id, ts, o) => ({ id, ts, original: o, fav: false, turns: [{ tid: 't' + id, user: o, raw: '<prompt>' + o + '的提示词</prompt>', label: '', parent: -1, s: { target: '自动判断', level: '野', len: '精炼', outLang: '跟随原文' } }] });
  const seed = { ...withProvider('deepseek', { key: 'sk-x' }), 'cbq-public.records': [rec('r1', 3000, '第一句'), rec('r2', 2000, '第二句'), rec('r3', 1000, '第三句')] };
  const a = await context.newPage();
  const b = await context.newPage();
  await mockModels(b, () => GOOD);
  await openApp(a, { storage: seed });
  await openApp(b, { storage: seed });
  await a.locator('#openHist').click();
  await a.locator('#hList li[data-k="r2"] button.rec').focus();
  expect((await rewrite(b, '乙页新的一句')).state).toBe('done');
  await expect(a.locator('#hList li')).toHaveCount(4);
  expect(await a.evaluate(() => { const e = document.activeElement; return [e.classList.contains('rec'), e.closest('li') && e.closest('li').dataset.k]; })).toEqual([true, 'r2']);
});

test('两个标签页：这页开着词库、焦点在一条的「不好」上，另一页标了上面另一条不好——那一条跟着划掉，列表不重画，焦点还在原处', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await openApp(a);
  await openApp(b);
  await a.locator('#toolbox > summary').click();
  await a.locator('#openWords').click();
  await expect(a.locator('#lList > .lx').nth(5)).toBeVisible();
  const k = await a.locator('#lList > .lx').nth(2).evaluate((e) => e.dataset.k);
  // 记下焦点所在的那个按钮本身：整张重画的话，它会被换成新的
  await a.locator('#lList > .lx').nth(5).locator('.badb').focus();
  await a.evaluate(() => { window.__was = document.activeElement; });
  await b.evaluate((k) => localStorage.setItem('cbq-public.lexbad', JSON.stringify({ [k]: 1 })), k);
  const state = () => a.evaluate((k) => {
    const el = [...document.querySelectorAll('#lList > .lx')].find((e) => e.dataset.k === k), btn = el.querySelector('.badb');
    return [el.classList.contains('bad'), btn.getAttribute('aria-pressed'), btn.textContent];
  }, k);
  await expect.poll(state).toEqual([true, 'true', '已标不好']);
  await expect(a.locator('#lBadN')).toContainText('1 条');
  expect(await a.evaluate(() => document.activeElement === window.__was && window.__was.isConnected)).toBe(true);
});

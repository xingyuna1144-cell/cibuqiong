import { test, expect } from './helpers.mjs';
import { openApp, mockModels, rewrite, withProvider, trackFetch, GOOD } from './helpers.mjs';

// 每种常见的失败，页面上说的话要让用的人知道下一步怎么办；不该重试的不重试（省他的钱）
const CASES = [
  {
    name: 'Key 不对（401），而且这个 Key 看着是别家的',
    provider: 'deepseek', key: 'sk-ant-api03-xxx',
    reply: { status: 401, body: { error: { message: 'Authentication Fails, Your api key is invalid', type: 'authentication_error' } } },
    says: ['不认这个 Key', '看着是Anthropic'], calls: 1,
  },
  {
    name: 'DeepSeek 余额不足（402）',
    provider: 'deepseek', key: 'sk-x',
    reply: { status: 402, body: { error: { message: 'Insufficient Balance', type: 'unknown_error' } } },
    says: ['余额不足'], calls: 1,
  },
  {
    name: 'OpenAI 额度用完（429 insufficient_quota）：不再重试',
    provider: 'openai', key: 'sk-proj-x',
    reply: { status: 429, body: { error: { message: 'You exceeded your current quota, please check your plan and billing details.', type: 'insufficient_quota', code: 'insufficient_quota' } } },
    says: ['余额不足'], calls: 1,
  },
  {
    name: '限速（429）：等一会儿自动再试一次',
    provider: 'deepseek', key: 'sk-x',
    reply: { status: 429, body: { error: { message: 'Rate limit reached', type: 'rate_limit_error' } } },
    says: ['限速'], calls: 2,
  },
  {
    name: '地区不开放（403 unsupported_country_region_territory）',
    provider: 'openai', key: 'sk-proj-x',
    reply: { status: 403, body: { error: { message: 'Country, region, or territory not supported', type: 'request_forbidden', code: 'unsupported_country_region_territory' } } },
    says: ['不对你所在的地区开放'], calls: 1,
  },
  {
    name: '模型名不对（404 model_not_found）',
    provider: 'openai', key: 'sk-proj-x',
    reply: { status: 404, body: { error: { message: 'The model `gpt-x` does not exist or you do not have access to it.', type: 'invalid_request_error', code: 'model_not_found' } } },
    says: ['找不到模型', '测试连接'], calls: 1,
  },
  {
    name: 'DeepSeek 的模型名不对（400 Model Not Exist）',
    provider: 'deepseek', key: 'sk-x',
    reply: { status: 400, body: { error: { message: 'Model Not Exist', type: 'invalid_request_error' } } },
    says: ['找不到模型'], calls: 1,
  },
  {
    name: '内容太长，超过模型能读的长度',
    provider: 'deepseek', key: 'sk-x',
    reply: { status: 400, body: { error: { message: "This model's maximum context length is 8192 tokens.", type: 'invalid_request_error', code: 'context_length_exceeded' } } },
    says: ['一次能读的长度'], calls: 1,
  },
  {
    name: '服务商临时出错（500）：自动再试一次',
    provider: 'deepseek', key: 'sk-x',
    reply: { status: 500, body: { error: { message: 'Internal error' } } },
    says: ['暂时出错'], calls: 2,
  },
  {
    name: '连不上（网络失败或不允许网页调用）：自动再试一次，再说清楚',
    provider: 'deepseek', key: 'sk-x',
    reply: { abort: true },
    says: ['连不上DeepSeek'], calls: 2,
  },
  {
    name: '连不上 OpenAI：提示国内网络可以换 DeepSeek',
    provider: 'openai', key: 'sk-proj-x',
    reply: { abort: true },
    says: ['连不上OpenAI', '换 DeepSeek'], calls: 2,
  },
  {
    name: 'Anthropic 余额不足（400 credit balance）：不去掉附加功能再发',
    provider: 'anthropic', key: 'sk-ant-x',
    reply: { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.' } } },
    says: ['余额不足'], calls: 1,
  },
  {
    name: 'Anthropic 地区不开放（403 forbidden）',
    provider: 'anthropic', key: 'sk-ant-x',
    reply: { status: 403, body: { type: 'error', error: { type: 'forbidden', message: 'Request not allowed' } } },
    says: ['不对你所在的地区开放'], calls: 1,
  },
];

for (const c of CASES) {
  test(c.name, async ({ page }) => {
    const calls = await mockModels(page, () => c.reply);
    await openApp(page, { storage: withProvider(c.provider, { key: c.key }) });
    const r = await rewrite(page);
    expect(r.state).toBe('error');
    for (const s of c.says) expect(r.err.msg).toContain(s);
    expect(calls.length).toBe(c.calls);
    // 页面上看得到这句话，原话还在
    await expect(page.locator('#notice')).toContainText(c.says[0]);
    await expect(page.locator('#input')).toHaveValue('我想开一家咖啡店');
  });
}

test('Anthropic 的 400（比如账号没开联网搜索）：去掉联网、兜底再发一次就成', async ({ page }) => {
  const calls = await mockModels(page, (body, n) => n === 1
    ? { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'web search is not enabled for this organization' } } }
    : GOOD);
  await openApp(page, { storage: withProvider('anthropic', { key: 'sk-ant-x' }) });
  const r = await rewrite(page);
  expect(r.state).toBe('done');
  expect(calls[1].body.tools).toBeUndefined();
  expect(calls[1].body.fallbacks).toBeUndefined();
  expect(calls[1].headers['anthropic-beta']).toBeUndefined();
});

test('没接模型就点改写：先弹出填 Key 的卡片，不发请求', async ({ page }) => {
  const calls = await mockModels(page, GOOD);
  await openApp(page);
  await page.locator('#input').fill('我想开一家咖啡店');
  await page.locator('#go').click();
  await expect(page.locator('#keycard')).toBeVisible();
  expect(calls.length).toBe(0);
});

test('填 Key 的卡片：粘贴带空格和「Bearer」的 Key 也能直接用', async ({ page }) => {
  const calls = await mockModels(page, GOOD);
  await openApp(page);
  await page.locator('#input').fill('我想开一家咖啡店');
  await page.locator('#go').click();
  await page.locator('#kcProv').selectOption('deepseek');
  await page.locator('#kcKey').fill('  Bearer sk-abc123  ');
  await page.locator('#kcSave').click();
  await page.waitForFunction(() => { const c = window.__cbq.cur; const t = c && c.turns.at(-1); return t && t.state === 'done' && !t.glossing; });
  expect(calls[0].headers.authorization).toBe('Bearer sk-abc123');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')).p.deepseek.key);
  expect(saved).toBe('sk-abc123');
});

test('接口地址是局域网里的 http 地址：这个网页连不了，不发请求、不白等重试，直接说只能连 https', async ({ page }) => {
  const calls = await mockModels(page, () => GOOD);
  // 网页的安全规则会在请求出门前拦下它，模拟的接口根本看不到：直接看页面有没有去连
  const fetched = await trackFetch(page);
  await openApp(page, { storage: withProvider('custom', { base: 'http://192.168.1.20:8000/v1', key: 'k', model: 'm' }) });
  const r = await rewrite(page);
  expect(r.state).toBe('error');
  expect(r.err.msg).toContain('只能连 https');
  expect(r.err.msg).not.toContain('下载');
  expect(calls.length).toBe(0);
  expect((await fetched()).filter((u) => u.includes('192.168.'))).toEqual([]);
  await expect(page.locator('#notice')).toContainText('只能连 https');
});

test('本地模型填成别的机器的 http 地址：说只能连本机，不说「去设置 OLLAMA_ORIGINS」', async ({ page }) => {
  await mockModels(page, () => GOOD);
  const fetched = await trackFetch(page);
  await openApp(page, { storage: withProvider('local', { base: 'http://192.168.1.20:11434/v1', model: 'qwen3' }) });
  const r = await rewrite(page);
  expect(r.state).toBe('error');
  expect(r.err.msg).toContain('127.0.0.1');
  expect(r.err.msg).not.toContain('OLLAMA_ORIGINS');
  expect((await fetched()).filter((u) => u.includes('192.168.'))).toEqual([]);
});

// 用中文输入法打网址，点常打成句号（。）：浏览器照样把它当成点，这就是个普通的 https 网址
test('接口地址里的点打成了中文句号（api。relay。test/v1）：当普通网址补上 https://，照常连', async ({ page }) => {
  const calls = await mockModels(page, () => GOOD);
  await openApp(page, { storage: withProvider('custom', { base: 'api。relay。test/v1', key: 'k', model: 'm' }) });
  const r = await rewrite(page);
  expect(r.state).toBe('done');
  expect(calls[0].url).toBe('https://api.relay.test/v1/chat/completions');
});

// 本机的地址换个写法（中文句号、127.1、全角字母），浏览器连的照样是 127.0.0.1、localhost：认得是本机，照常连
for (const base of ['127。0。0。1:11434/v1', '127.1:11434/v1', 'http://ｌｏｃａｌｈｏｓｔ:11434/v1']) {
  test(`本地模型的地址写成 ${base}：认得是本机，照常连`, async ({ page }) => {
    const calls = await mockModels(page, () => GOOD);
    await openApp(page, { storage: withProvider('local', { base, model: 'qwen3' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(calls[0].url).toMatch(/^http:\/\/(127\.0\.0\.1|localhost):11434\/v1\/chat\/completions$/);
  });
}

test('自定义填了本机地址、点打成中文句号（127。0。0。1:8000/v1），连不上：按本机的服务说怎么办', async ({ page }) => {
  await mockModels(page, () => ({ abort: true }));
  await openApp(page, { storage: withProvider('custom', { base: '127。0。0。1:8000/v1', key: 'k', model: 'm' }) });
  const r = await rewrite(page);
  expect(r.state).toBe('error');
  expect(r.err.msg).toContain('OLLAMA_ORIGINS');
});

// 从聊天软件、网页复制的地址常带看不见的零宽字符；中文输入法打的冒号是全角的：洗掉、换回来，照常连
for (const [what, base, url] of [
  ['开头带着看不见的零宽字符', '\u200bhttps://api.relay.test/v1', 'https://api.relay.test/v1/chat/completions'],
  ['冒号是全角的（https：//）', 'https：//api.relay.test/v1', 'https://api.relay.test/v1/chat/completions'],
  ['端口前的冒号是全角的', 'api.relay.test：8443/v1', 'https://api.relay.test:8443/v1/chat/completions'],
]) {
  test(`接口地址${what}：照常连`, async ({ page }) => {
    const calls = await mockModels(page, () => GOOD);
    await openApp(page, { storage: withProvider('custom', { base, key: 'k', model: 'm' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(calls[0].url).toBe(url);
  });
}

test('本地模型地址结尾多一个点（localhost.:11434/v1）：照样说只能连本机，不发请求', async ({ page }) => {
  const calls = await mockModels(page, () => GOOD);
  const fetched = await trackFetch(page);
  await openApp(page, { storage: withProvider('local', { base: 'localhost.:11434/v1', model: 'qwen3' }) });
  const r = await rewrite(page);
  expect(r.state).toBe('error');
  expect(r.err.msg).toContain('127.0.0.1');
  expect(r.err.msg).not.toContain('OLLAMA_ORIGINS');
  expect(calls.length).toBe(0);
  expect((await fetched()).filter((u) => u.includes(':11434'))).toEqual([]);
});

test('被限速、正等着自动再试的那几秒里点停止：马上停，不再发', async ({ page }) => {
  const calls = await mockModels(page, () => ({ status: 429, body: { error: { message: 'Rate limit reached', type: 'rate_limit_error' } } }));
  // 第一下就是改写本身（放大）
  await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
  await page.locator('#input').fill('我想开一家咖啡店');
  await page.locator('#go').click();
  await expect.poll(() => calls.length).toBe(1);
  await page.waitForTimeout(300);
  await expect(page.locator('#goLabel')).toHaveText('停止');
  await page.locator('#go').click();
  await expect(page.locator('#goLabel')).toHaveText('优化提示词', { timeout: 1000 });
  await page.waitForTimeout(3000);
  expect(calls.length).toBe(1);
});

// 局域网里的机器（Ollama、自己搭的中转）常写成「IP:端口」不带 http://：照样认出来是这个网页连不了的地址
for (const [prov, base, extra] of [['custom', '192.168.1.20:8000/v1', { key: 'k', model: 'm' }], ['local', '192.168.1.20:11434/v1', { model: 'qwen3' }]]) {
  test(`接口地址填成局域网地址、没写 http://（${prov === 'local' ? '本地模型' : '自定义'}）：照样直接说只能连 https 和本机，不发请求`, async ({ page }) => {
    const calls = await mockModels(page, () => GOOD);
    const fetched = await trackFetch(page);
    await openApp(page, { storage: withProvider(prov, { base, ...extra }) });
    const r = await rewrite(page);
    expect(r.state).toBe('error');
    expect(r.err.msg).toContain('只能连 https');
    expect(r.err.msg).toContain('127.0.0.1');
    expect(r.err.msg).not.toContain('OLLAMA_ORIGINS');
    expect(calls.length).toBe(0);
    expect((await fetched()).filter((u) => u.includes('192.168.'))).toEqual([]);
  });
}

// 有的中转会把收到的 Key 写进报错。报错很长时页面只显示前一段：Key 正好跨在截断的地方，也一个字都不能露
test.describe('服务商的报错里带着 Key：页面上不露 Key', () => {
  const KEY = 'sk-' + 'MockOnly4a'.repeat(4);
  const LONG = 'sk-proj-' + 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z'.repeat(5);
  const ANT = 'sk-ant-api03-' + 'x9Yz'.repeat(24);
  const pad = (n) => 'The upstream service rejected this call. '.repeat(12).slice(0, n);
  const err = (message) => ({ type: 'error', error: { type: 'invalid_request_error', message } });
  const CASES = [
    { name: '400，Key 正好跨过第 300 个字', prov: 'custom', key: KEY, reply: { status: 400, body: err(pad(266) + ' token=' + KEY) } },
    { name: '400，很长的 Key 从第 140 个字开始', prov: 'custom', key: LONG, reply: { status: 400, body: err(pad(140) + LONG + ' is not valid') } },
    { name: '422（页面说「出错了」那一种），Key 从第 150 个字开始', prov: 'custom', key: LONG, reply: { status: 422, body: err(pad(150) + LONG) } },
    { name: 'Claude 流到一半报错，Key 从第 250 个字开始', prov: 'anthropic', key: ANT, reply: { sse: `event: error\ndata: ${JSON.stringify(err(pad(250) + ANT))}\n\n` } },
    // 自己搭的中转、本机服务常用很短的 Key
    { name: '400，很短的 Key（7 个字）', prov: 'custom', key: 'sk-1234', reply: { status: 400, body: err('key sk-1234 may not use model m') } },
  ];
  for (const c of CASES) {
    test(c.name, async ({ page }) => {
      await mockModels(page, () => c.reply);
      const entry = c.prov === 'custom' ? { base: 'https://api.relay.test/v1', key: c.key, model: 'm' } : { key: c.key };
      await openApp(page, { storage: withProvider(c.prov, entry) });
      const r = await rewrite(page);
      expect(r.state).toBe('error');
      expect(r.err.msg).toContain('（你的 Key）');
      expect(r.err.msg).not.toContain(c.key.slice(0, 8));
      await expect(page.locator('#notice')).toContainText('（你的 Key）');
      await expect(page.locator('#notice')).not.toContainText(c.key.slice(0, 8));
    });
  }
  test('很短的 Key 只遮单独的那一段，别的词里的同样几个字不动', async ({ page }) => {
    await mockModels(page, () => ({ status: 400, body: err('use the latest model; key test rejected') }));
    await openApp(page, { storage: withProvider('custom', { base: 'https://api.relay.test/v1', key: 'test', model: 'm' }) });
    const r = await rewrite(page);
    expect(r.err.msg).toContain('use the latest model; key （你的 Key） rejected');
  });
});

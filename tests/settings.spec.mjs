import { test, expect } from './helpers.mjs';
import { openApp, mockModels, mockModelList, withProvider, rewrite, trackErrors, GOOD } from './helpers.mjs';

test('测试连接：只发一句「只回复 OK」，不带改写规则；成功后把这个 Key 能用的模型放进下拉', async ({ page }) => {
  const calls = await mockModels(page, 'OK');
  // deepseek-v4-lite 不在内置的那几个里：下拉里有它，才说明放进去的是这个 Key 拿回来的
  const listed = await mockModelList(page, ['deepseek-v4-pro', 'deepseek-v4-lite', 'deepseek-embedding-x']);
  await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
  await page.locator('#openSet').click();
  await page.locator('#sTest').click();
  await expect(page.locator('#sTestOut')).toContainText('连上了');
  expect(calls).toHaveLength(1);
  expect(calls[0].body.messages).toEqual([{ role: 'user', content: '只回复 OK' }]);
  await expect.poll(() => listed.length).toBe(1);
  expect(listed[0].headers.authorization).toBe('Bearer sk-x');
  const options = () => page.locator('#sModels option').evaluateAll((os) => os.map((o) => o.value));
  await expect.poll(options).toContain('deepseek-v4-lite');
  expect(await options()).not.toContain('deepseek-embedding-x');
});

test('测试连接（Anthropic）：不带思考档、兜底和联网；问模型列表带上网页直连的请求头', async ({ page }) => {
  const calls = await mockModels(page, 'OK');
  const listed = await mockModelList(page, ['claude-opus-5-5', 'claude-haiku-5-5']);
  await openApp(page, { storage: withProvider('anthropic', { key: 'sk-ant-x' }) });
  await page.locator('#openSet').click();
  await page.locator('#sTest').click();
  await expect(page.locator('#sTestOut')).toContainText('连上了');
  const b = calls[0].body;
  expect(b.system).toBeUndefined();
  expect(b.output_config).toBeUndefined();
  expect(b.fallbacks).toBeUndefined();
  expect(b.tools).toBeUndefined();
  await expect.poll(() => listed.length).toBe(1);
  expect(listed[0].url).toBe('https://api.anthropic.com/v1/models?limit=100');
  expect(listed[0].headers['anthropic-dangerous-direct-browser-access']).toBe('true');
});

test('模型名填错：测试连接时说找不到，并列出这个 Key 能用的模型', async ({ page }) => {
  await mockModels(page, () => ({ status: 404, body: { error: { message: 'The model `gpt-9` does not exist', code: 'model_not_found' } } }));
  await mockModelList(page, ['gpt-6.2-sol', 'gpt-6-luna']);
  await openApp(page, { storage: withProvider('openai', { key: 'sk-proj-x', model: 'gpt-9' }) });
  await page.locator('#openSet').click();
  await page.locator('#sTest').click();
  await expect(page.locator('#sTestOut')).toContainText('找不到模型');
  await expect(page.locator('#sTestOut')).toContainText('gpt-6-luna');
});

test('设置里粘贴的 Key 存之前会洗掉空格和引号', async ({ page }) => {
  await openApp(page, { storage: withProvider('deepseek', {}) });
  await page.locator('#openSet').click();
  await page.locator('#sKey').fill(' "sk-pasted" ');
  await page.locator('#sKey').dispatchEvent('change');
  const key = await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')).p.deepseek.key);
  expect(key).toBe('sk-pasted');
});

test('两个标签页：一页刚存的 Key，不会被另一页之后存设置时盖掉', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await openApp(a);
  await openApp(b);
  // A 页：在设置里选 DeepSeek、填 Key
  await a.locator('#openSet').click();
  await a.locator('#sProv').selectOption('deepseek');
  await a.locator('#sKey').fill('sk-from-tab-a');
  await a.locator('#sKey').dispatchEvent('change');
  // B 页：之后改了一下主题（会把整份设置再存一次）
  await b.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('cbq-public.cfg')).p.deepseek.key === 'sk-from-tab-a'; } catch { return false; } });
  await b.waitForTimeout(100);
  await b.locator('#openSet').click();
  await b.locator('#sTheme').selectOption({ index: 1 });
  const saved = await b.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')));
  expect(saved.p.deepseek.key).toBe('sk-from-tab-a');
  expect(saved.provider).toBe('deepseek');
});

test('存着已经停用的 DeepSeek 模型名（deepseek-chat）：打开时自动换成现在的名字', async ({ page }) => {
  const calls = await mockModels(page, 'OK');
  await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x', model: 'deepseek-chat' }) });
  const model = await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')).p.deepseek.model);
  expect(model).toBe('deepseek-flash');
  expect(calls).toHaveLength(0);
});

test('以前选的是 OpenRouter（这一版不单列了）：挪到「自定义」，地址、Key、模型照旧，改写照常', async ({ page }) => {
  const errors = trackErrors(page);
  const calls = await mockModels(page, GOOD);
  await openApp(page, { storage: withProvider('openrouter', { key: 'sk-or-abc', model: 'anthropic/claude-opus-5.5' }) });
  const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')));
  expect(cfg.provider).toBe('custom');
  expect(cfg.p.custom).toMatchObject({ base: 'https://openrouter.ai/api/v1', key: 'sk-or-abc', model: 'anthropic/claude-opus-5.5' });
  const r = await rewrite(page);
  expect(r.state).toBe('done');
  expect(calls[0].url).toBe('https://openrouter.ai/api/v1/chat/completions');
  expect(calls[0].headers.authorization).toBe('Bearer sk-or-abc');
  await page.locator('#openSet').click();
  await expect(page.locator('#sProv')).toHaveValue('custom');
  expect(errors).toEqual([]);
});

test('以前选的是智谱、自定义里也已经填了别的地址：不盖掉，也不悄悄换到那一家，让人重新选', async ({ page }) => {
  await openApp(page, { storage: { 'cbq-public.cfg': { provider: 'zhipu', p: { zhipu: { key: 'zp-key' }, custom: { base: 'https://relay.example.com/v1', key: 'sk-relay', model: 'gpt-x' } } } } });
  const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')));
  expect(cfg.provider).toBe('');
  expect(cfg.p.custom).toEqual({ base: 'https://relay.example.com/v1', key: 'sk-relay', model: 'gpt-x' });
  expect(cfg.p.zhipu.key).toBe('zp-key');
});

test('存着认不出的服务商：当没选，设置页照常打开，点改写先弹填 Key 的卡片', async ({ page }) => {
  const errors = trackErrors(page);
  const calls = await mockModels(page, GOOD);
  await openApp(page, { storage: withProvider('gemini', { key: 'AIza-x' }) });
  // 存着的那家不动（可能是别的版本的页面选的），这一页只是当没选
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')).provider)).toBe('gemini');
  await page.locator('#openSet').click();
  await expect(page.locator('#sProv')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#input').fill('我想开一家咖啡店');
  await page.locator('#go').click();
  await expect(page.locator('#keycard')).toBeVisible();
  expect(calls).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('服务商只剩 DeepSeek、OpenAI、Claude、本地模型和自定义；新用户填 Key 的卡片默认选 DeepSeek', async ({ page }) => {
  await openApp(page);
  expect(await page.evaluate(() => Object.keys(window.__cbq.PRESETS))).toEqual(['deepseek', 'openai', 'anthropic', 'local', 'custom']);
  await page.locator('#input').fill('我想开一家咖啡店');
  await page.locator('#go').click();
  await expect(page.locator('#kcProv')).toHaveValue('deepseek');
  const opts = await page.locator('#kcProv option').evaluateAll((os) => os.map((o) => o.textContent));
  expect(opts.join()).not.toMatch(/OpenRouter|智谱|硅基/);
});

test('设置刚打开就按 Esc（手机上常见）：关上以后背后的页面照样能点，不会卡住', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    document.querySelector('#openSet').click();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => [...document.querySelectorAll('#top, #main, .foot')].some((el) => el.inert))).toBe(false);
  await page.locator('#input').fill('我想开一家咖啡店');
  await page.locator('#go').click({ timeout: 3000 });
  await expect(page.locator('#keycard')).toBeVisible();
});

test('存着没写 https:// 的接口地址：照样发到那个地址，不会发到放网页的服务器', async ({ page }) => {
  const calls = await mockModels(page, () => GOOD);
  await openApp(page, { storage: withProvider('custom', { base: 'api.relay.test/v1', key: 'k', model: 'm' }) });
  const r = await rewrite(page);
  expect(r.state).toBe('done');
  expect(calls.length).toBeGreaterThan(0);
  for (const c of calls) expect(c.url).toBe('https://api.relay.test/v1/chat/completions');
});

test('设置里填接口地址没写 https://：存的时候补上（本机地址补 http://），框里也显示补好的', async ({ page }) => {
  const calls = await mockModels(page, () => 'OK');
  await mockModelList(page, ['m1']);
  await openApp(page);
  await page.locator('#openSet').click();
  await page.locator('#sProv').selectOption('custom');
  for (const [id, v] of [['#sBase', 'api.relay.test/v1'], ['#sModel', 'm1'], ['#sKey', 'k1']]) {
    await page.locator(id).fill(v);
    await page.locator(id).dispatchEvent('change');
  }
  await expect(page.locator('#sBase')).toHaveValue('https://api.relay.test/v1');
  await page.locator('#sTest').click();
  await expect(page.locator('#sTestOut')).toContainText('连上了');
  expect(calls[0].url).toBe('https://api.relay.test/v1/chat/completions');
  await page.locator('#sProv').selectOption('local');
  await page.locator('#sBase').fill('localhost:1234/v1');
  await page.locator('#sBase').dispatchEvent('change');
  await expect(page.locator('#sBase')).toHaveValue('http://localhost:1234/v1');
});

test('设置里给本地模型填局域网地址、没写 http://：框里补成 http://，测试连接直接说只能连 https 和本机，不发请求', async ({ page }) => {
  const calls = await mockModels(page, () => 'OK');
  await openApp(page, { storage: withProvider('local', { model: 'qwen3' }) });
  await page.locator('#openSet').click();
  await page.locator('#sBase').fill('192.168.1.20:11434/v1');
  await page.locator('#sBase').dispatchEvent('change');
  await expect(page.locator('#sBase')).toHaveValue('http://192.168.1.20:11434/v1');
  await page.locator('#sTest').click();
  await expect(page.locator('#sTestOut')).toContainText('只能连 https');
  expect(calls.length).toBe(0);
});

test('自定义还没填模型：测试连接先列出这个 Key 能用的模型，不花钱发改写', async ({ page }) => {
  const calls = await mockModels(page, () => 'OK');
  const listed = await mockModelList(page, ['relay-model-a', 'relay-model-b']);
  await openApp(page, { storage: withProvider('custom', { base: 'https://api.relay.test/v1', key: 'k1' }) });
  await page.locator('#openSet').click();
  await page.locator('#sTest').click();
  await expect(page.locator('#sTestOut')).toContainText('还没填模型');
  await expect(page.locator('#sTestOut')).toContainText('relay-model-a');
  expect(calls.length).toBe(0);
  expect(listed.length).toBe(1);
  const opts = await page.locator('#sModels option').evaluateAll((os) => os.map((o) => o.value));
  expect(opts).toContain('relay-model-b');
});

test('本地模型还没填模型、也没填 Key：测试连接先列出本机能用的模型，不发改写', async ({ page }) => {
  const calls = await mockModels(page, () => 'OK');
  const listed = await mockModelList(page, ['qwen3:8b', 'llama4:scout']);
  await openApp(page, { storage: withProvider('local', {}) });
  await page.locator('#openSet').click();
  await page.locator('#sTest').click();
  // 先等模型名出来（「还没填模型，正在问…」那一句也带着「还没填模型」）
  await expect(page.locator('#sTestOut')).toContainText('qwen3:8b');
  await expect(page.locator('#sTestOut')).toContainText('还没填模型');
  expect(calls.length).toBe(0);
  expect(listed.length).toBe(1);
  expect(listed[0].url).toBe('http://localhost:11434/v1/models');
  expect(listed[0].headers.authorization).toBeUndefined();
});

test('接口地址是别的机器的 http 地址：测试连接直接说只能连 https，不发请求', async ({ page }) => {
  const calls = await mockModels(page, () => 'OK');
  await openApp(page, { storage: withProvider('custom', { base: 'http://10.0.0.8:8000/v1', key: 'k1', model: 'm' }) });
  await page.locator('#openSet').click();
  await page.locator('#sTest').click();
  await expect(page.locator('#sTestOut')).toContainText('只能连 https');
  expect(calls.length).toBe(0);
});

test('两个标签页：这页设置一直开着，另一页换了 Key；回来点测试连接用的是新 Key，旧 Key 不会被存回去', async ({ context }) => {
  const seed = withProvider('deepseek', { key: 'sk-old' });
  const a = await context.newPage();
  const b = await context.newPage();
  const calls = await mockModels(b, () => 'OK');
  const listed = await mockModelList(b, ['deepseek-v4-pro']);
  await openApp(a, { storage: seed });
  await openApp(b, { storage: seed });
  await b.locator('#openSet').click();
  await expect(b.locator('#sKey')).toHaveValue('sk-old');
  await a.locator('#openSet').click();
  await a.locator('#sKey').fill('sk-new');
  await a.locator('#sKey').dispatchEvent('change');
  await expect(b.locator('#sKey')).toHaveValue('sk-new');
  await b.locator('#sTest').click();
  await expect(b.locator('#sTestOut')).toContainText('连上了');
  expect(calls[0].headers.authorization).toBe('Bearer sk-new');
  await expect.poll(() => listed.length).toBe(1);
  expect(listed[0].headers.authorization).toBe('Bearer sk-new');
  const saved = await b.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')));
  expect(saved.p.deepseek.key).toBe('sk-new');
});

test('两个标签页：这页正在填 Key 还没填完，另一页改了颜色——这页打了一半的 Key 还在、光标还在，颜色跟着换', async ({ context }) => {
  const seed = withProvider('deepseek', { key: 'sk-x' });
  const a = await context.newPage();
  const b = await context.newPage();
  await openApp(a, { storage: seed });
  await openApp(b, { storage: seed });
  await a.locator('#openSet').click();
  await a.locator('#sKey').fill('');
  await a.keyboard.type('sk-typing');
  await b.locator('#openSet').click();
  await b.locator('#sTheme').selectOption('dark');
  await expect(a.locator('#sTheme')).toHaveValue('dark');
  await expect(a.locator('#sKey')).toHaveValue('sk-typing');
  expect(await a.evaluate(() => document.activeElement.id)).toBe('sKey');
  // 还没离开那一格，就还没存
  expect(await a.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')).p.deepseek.key)).toBe('sk-x');
});

test('两个标签页：另一页（别的版本）存了这一版不认识的服务商——这页设置照常显示、还能再打开，接着用原来那家', async ({ context }) => {
  const seed = withProvider('deepseek', { key: 'sk-x' });
  const a = await context.newPage();
  const b = await context.newPage();
  const errors = trackErrors(a);
  await openApp(a, { storage: seed });
  await openApp(b, { storage: seed });
  await a.locator('#openSet').click();
  await b.evaluate(() => localStorage.setItem('cbq-public.cfg', JSON.stringify({ provider: 'gemini', p: { deepseek: { key: 'sk-x' }, gemini: { key: 'g', model: 'gemini-9' } } })));
  await expect(a.locator('#sProv')).toHaveValue('deepseek');
  await expect(a.locator('#setStatus')).toContainText('DeepSeek');
  await a.keyboard.press('Escape');
  await expect(a.locator('#dSet')).toBeHidden();
  await a.locator('#openSet').click();
  await expect(a.locator('#dSet')).toBeVisible();
  await expect(a.locator('#sProv')).toHaveValue('deepseek');
  await expect(a.locator('#sKey')).toHaveValue('sk-x');
  // 这一页改了别的设置（颜色）：另一页选的那家照样存着，不被这一页冲掉
  const storedCfg = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')));
  await a.locator('#sTheme').selectOption('dark');
  await expect.poll(async () => (await storedCfg(a)).theme).toBe('dark');
  expect((await storedCfg(a)).provider).toBe('gemini');
  // 重新打开这一页也一样
  await a.reload();
  await a.waitForFunction(() => !!window.__cbq);
  expect((await storedCfg(a)).provider).toBe('gemini');
  // 在这一页自己选了一家，才换成这一家
  await a.locator('#openSet').click();
  await a.locator('#sProv').selectOption('openai');
  await expect.poll(async () => (await storedCfg(a)).provider).toBe('openai');
  expect(errors).toEqual([]);
});

// 「我的背景」每打一个字就存（存的时候去掉首尾空格），框里多出来的只有首尾的空格
test('两个标签页：这页的「我的背景」末尾多打了个空格，另一页改了背景——这页跟着换成另一页的', async ({ context }) => {
  const seed = withProvider('deepseek', { key: 'sk-x' });
  const a = await context.newPage();
  const b = await context.newPage();
  await openApp(a, { storage: seed });
  await openApp(b, { storage: seed });
  await a.locator('#openSet').click();
  await a.locator('#sBg').fill('我开咖啡店 ');
  await expect.poll(() => a.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')).bg)).toBe('我开咖啡店');
  await b.evaluate(() => { const c = JSON.parse(localStorage.getItem('cbq-public.cfg')); c.bg = '我开花店'; localStorage.setItem('cbq-public.cfg', JSON.stringify(c)); });
  await expect(a.locator('#sBg')).toHaveValue('我开花店');
  expect(await a.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')).bg)).toBe('我开花店');
});

test('两个标签页：这页的「我的背景」末尾多打了个空格，另一页只改了颜色——这页打的字原样留着，光标还在', async ({ context }) => {
  const seed = withProvider('deepseek', { key: 'sk-x' });
  const a = await context.newPage();
  const b = await context.newPage();
  await openApp(a, { storage: seed });
  await openApp(b, { storage: seed });
  await a.locator('#openSet').click();
  await a.locator('#sBg').fill('我开咖啡店 ');
  await expect.poll(() => a.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')).bg)).toBe('我开咖啡店');
  await b.evaluate(() => { const c = JSON.parse(localStorage.getItem('cbq-public.cfg')); c.theme = 'dark'; localStorage.setItem('cbq-public.cfg', JSON.stringify(c)); });
  await expect(a.locator('#sTheme')).toHaveValue('dark');
  await expect(a.locator('#sBg')).toHaveValue('我开咖啡店 ');
  expect(await a.evaluate(() => document.activeElement.id)).toBe('sBg');
});

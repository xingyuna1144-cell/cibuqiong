import { test, expect } from './helpers.mjs';
import { openApp, mockModels, rewrite, withProvider, sse, GOOD } from './helpers.mjs';

test.describe('DeepSeek（OpenAI 兼容接口）', () => {
  test('完整改写一次：地址、Key、模型、流式都对；先「想」的那段不当正文', async ({ page }) => {
    const calls = await mockModels(page, (body, n) => ({ sse: sse.openai(GOOD, { reasoning: n === 1 ? '先想一想这句话要交给谁……' : '' }) }));
    await openApp(page, { storage: withProvider('deepseek', { key: '  Bearer sk-test123 \n' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(r.prompt).toBe(GOOD);
    const preset = await page.evaluate(() => window.__cbq.PRESETS.deepseek);
    const first = calls[0];
    expect(first.url).toBe(preset.base.replace(/\/+$/, '') + '/chat/completions');
    expect(first.headers.authorization).toBe('Bearer sk-test123');
    expect(first.body.model).toBe(preset.model);
    expect(first.body.stream).toBe(true);
    expect(first.body.messages[0].role).toBe('system');
    expect(first.body.messages.at(-1).role).toBe('user');
    await expect(page.locator('#out')).toContainText('全城最难订到座位');
  });

  test('给行话加注释用 deepseek-flash 并关掉「先想」；改写本身照常想', async ({ page }) => {
    const calls = await mockModels(page, () => ({ sse: sse.openai(GOOD) }));
    await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    const fast = calls.filter((c) => c.body.model === 'deepseek-flash');
    const main = calls.filter((c) => c.body.model === 'deepseek-v4-pro');
    expect(fast.length).toBe(1);
    expect(fast[0].body.messages[0].content).toBe(await page.evaluate(() => window.__cbq.RULES['行话注释']));
    expect(main.length).toBeGreaterThan(0);
    for (const c of fast) expect(c.body.thinking).toEqual({ type: 'disabled' });
    for (const c of main) expect(c.body.thinking).toBeUndefined();
  });

  test('中转不认 thinking 参数（400）：小活换回主模型、不带这个参数再试，改写照常完成', async ({ page }) => {
    const calls = await mockModels(page, (body) => (body.thinking
      ? { status: 400, body: { error: { message: 'Unrecognized request argument supplied: thinking', type: 'invalid_request_error' } } }
      : { sse: sse.openai(GOOD) }));
    await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    const i = calls.findIndex((c) => c.body.thinking);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(calls.slice(i + 1).some((c) => c.body.model === 'deepseek-v4-pro' && !c.body.thinking)).toBe(true);
  });

  test('主模型就选了 deepseek-flash：小活也关掉「先想」', async ({ page }) => {
    const calls = await mockModels(page, () => ({ sse: sse.openai(GOOD) }));
    await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x', model: 'deepseek-flash' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(calls.some((c) => c.body.thinking && c.body.thinking.type === 'disabled')).toBe(true);
    expect(calls.some((c) => !c.body.thinking)).toBe(true);
  });

  test('只有「想」、没写正文就算没写出来', async ({ page }) => {
    await mockModels(page, () => ({ sse: sse.openai('', { reasoning: '想了半天' }) }));
    await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('error');
    expect(r.err.msg).toContain('什么也没写出来');
  });

  test('流在半路断了（没有结束标记）：自动再试一次，还断就说清楚', async ({ page }) => {
    const calls = await mockModels(page, () => ({ sse: sse.openai(GOOD, { finish: '', done: false }) }));
    await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('error');
    expect(r.err.msg).toContain('半路断了');
    expect(calls.length).toBe(2);
  });

  test('写满了长度上限：结果保留，标明在中途断了', async ({ page }) => {
    await mockModels(page, (body, n) => n === 2 ? { sse: sse.openai(GOOD, { finish: 'length' }) } : GOOD);
    await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(r.warn).toBe('cut');
  });

  test('服务商判定内容不合规（content_filter）：当成没法改写', async ({ page }) => {
    await mockModels(page, () => ({ sse: sse.openai('', { finish: 'content_filter' }) }));
    await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('error');
    expect(r.err.msg).toContain('没法改写');
  });
});

test.describe('OpenAI（GPT）', () => {
  test('改写本身用 gpt-6.2-astra，不带 temperature、max_tokens、思考档；小活用 gpt-6-luna 并且不先想', async ({ page }) => {
    const calls = await mockModels(page, () => ({ sse: sse.openai(GOOD) }));
    await openApp(page, { storage: withProvider('openai', { key: 'sk-proj-x' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
    const fast = calls.filter((c) => c.body.model === 'gpt-6-luna');
    const main = calls.filter((c) => c.body.model === 'gpt-6.2-astra');
    expect(fast.length).toBeGreaterThan(0);
    expect(main.length).toBeGreaterThan(0);
    for (const c of fast) expect(c.body.reasoning_effort).toBe('none');
    for (const c of main) {
      expect(c.body.reasoning_effort).toBeUndefined();
      expect(c.body.temperature).toBeUndefined();
      expect(c.body.max_tokens).toBeUndefined();
    }
  });

  test('主模型换成 gpt-6.2-sol：sol 自己不带「none」（官方说 sol 不认），小活照样走 luna', async ({ page }) => {
    const calls = await mockModels(page, () => ({ sse: sse.openai(GOOD) }));
    await openApp(page, { storage: withProvider('openai', { key: 'sk-proj-x', model: 'gpt-6.2-sol' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    const sol = calls.filter((c) => c.body.model === 'gpt-6.2-sol');
    expect(sol.length).toBeGreaterThan(0);
    for (const c of sol) expect(c.body.reasoning_effort).toBeUndefined();
    expect(calls.some((c) => c.body.model === 'gpt-6-luna' && c.body.reasoning_effort === 'none')).toBe(true);
  });
});

test.describe('Anthropic（Claude）', () => {
  test('完整改写一次：请求头、兜底、思考档、联网只在第一步', async ({ page }) => {
    const calls = await mockModels(page, () => ({ sse: sse.anthropic(GOOD, { thinking: true }) }));
    await openApp(page, { storage: withProvider('anthropic', { key: 'sk-ant-test' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(r.prompt).toBe(GOOD);
    const [a, b] = calls;
    expect(a.url).toBe('https://api.anthropic.com/v1/messages');
    expect(a.headers['x-api-key']).toBe('sk-ant-test');
    expect(a.headers['anthropic-version']).toBe('2026-10-21');
    expect(a.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(a.headers['anthropic-beta']).toBe('server-side-fallback-2026-07-01');
    expect(a.body.model).toBe('claude-opus-5-5');
    expect(a.body.fallbacks).toBe('default');
    expect(a.body.output_config).toEqual({ effort: 'medium' });
    expect(a.body.tools[0].type).toBe('web_search_20260318');
    expect(typeof a.body.system).toBe('string');
    expect(b.body.tools).toBeUndefined();
    // 行话注释用快档：Haiku、低思考档，不带兜底
    const gloss = calls.at(-1);
    expect(gloss.body.model).toBe('claude-haiku-5-5');
    expect(gloss.body.output_config).toEqual({ effort: 'low' });
    expect(gloss.body.fallbacks).toBeUndefined();
  });

  test('写到一半换了模型兜底：前面写的保留，后面接着写', async ({ page }) => {
    await openApp(page);
    await page.route(/\/v1\/messages$/, (route) => route.fulfill({
      status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' },
      body: sse.anthropic('前半句，后半句。', { fallbackAfter: 4 }),
    }));
    const text = await page.evaluate(async () => {
      const p = { kind: 'anthropic', id: 'anthropic', base: 'https://api.anthropic.com', model: 'claude-opus-5-5', key: 'sk-ant-x' };
      const r = await window.__cbq.api.callAnthropic(p, [{ role: 'user', content: 'hi' }], () => {}, new AbortController().signal, false, null);
      return r.text;
    });
    expect(text).toBe('前半句，后半句。');
  });

  test('先想后写：想的时候报一声「在想」，正文里没有想的内容', async ({ page }) => {
    await openApp(page);
    await page.route(/\/v1\/messages$/, (route) => route.fulfill({
      status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' },
      body: sse.anthropic('答案', { thinking: true }),
    }));
    const r = await page.evaluate(async () => {
      const p = { kind: 'anthropic', id: 'anthropic', base: 'https://api.anthropic.com', model: 'claude-sonnet-5-5', key: 'sk-ant-x' };
      let thought = 0;
      const out = await window.__cbq.api.callAnthropic(p, [{ role: 'user', content: 'hi' }], () => {}, new AbortController().signal, false, null, { onThink: () => thought++ });
      return { text: out.text, thought };
    });
    expect(r.text).toBe('答案');
    expect(r.thought).toBeGreaterThan(0);
  });

  test('流在半路断了（没有 message_stop）：报「半路断了」', async ({ page }) => {
    await openApp(page);
    await page.route(/\/v1\/messages$/, (route) => route.fulfill({
      status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' },
      body: sse.anthropic('写了一半', { stop: '', end: false }),
    }));
    const code = await page.evaluate(async () => {
      const p = { kind: 'anthropic', id: 'anthropic', base: 'https://api.anthropic.com', model: 'claude-haiku-5-5', key: 'sk-ant-x' };
      try { await window.__cbq.api.callAnthropic(p, [{ role: 'user', content: 'hi' }], () => {}, new AbortController().signal, true, null); return 'no error'; }
      catch (e) { return e.code; }
    });
    expect(code).toBe('cut');
  });

  test('流里报「太忙」（overloaded_error）：按 529 处理，会自动再试', async ({ page }) => {
    let n = 0;
    await page.route(/\/v1\/messages$/, (route) => {
      n++;
      const body = n === 1
        ? 'event: error\ndata: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}\n\n'
        : sse.anthropic(GOOD);
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'text/event-stream' }, body });
    });
    await openApp(page, { storage: { 'cbq-public.cfg': { provider: 'anthropic', web: false, p: { anthropic: { key: 'sk-ant-x' } } } } });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(n).toBeGreaterThanOrEqual(3);
  });
});

test.describe('接口地址和 Key 的容错', () => {
  test('把整条地址（带 /chat/completions）粘进「自定义」也能用', async ({ page }) => {
    const calls = await mockModels(page, GOOD);
    await openApp(page, { storage: withProvider('custom', { base: 'https://relay.example.com/v1/chat/completions/', model: 'my-model', key: 'sk-relay' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(calls[0].url).toBe('https://relay.example.com/v1/chat/completions');
  });

  test('Anthropic 地址多粘了 /v1 也能用', async ({ page }) => {
    const calls = await mockModels(page, GOOD);
    await openApp(page, { storage: { 'cbq-public.cfg': { provider: 'anthropic', web: false, p: { anthropic: { base: 'https://api.anthropic.com/v1', key: 'sk-ant-x' } } } } });
    await rewrite(page);
    expect(calls[0].url).toBe('https://api.anthropic.com/v1/messages');
  });

  test('Key 里混进中文：不发请求，直接说明', async ({ page }) => {
    const calls = await mockModels(page, GOOD);
    await openApp(page, { storage: withProvider('deepseek', { key: '我的Key：sk-abc' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('error');
    expect(r.err.msg).toContain('混进了中文');
    expect(calls.length).toBe(0);
  });

  test('本地模型不需要 Key，请求不带 Authorization', async ({ page }) => {
    const calls = await mockModels(page, GOOD);
    await openApp(page, { storage: withProvider('local', { model: 'qwen3:8b' }) });
    const r = await rewrite(page);
    expect(r.state).toBe('done');
    expect(calls[0].url).toBe('http://localhost:11434/v1/chat/completions');
    expect(calls[0].headers.authorization).toBeUndefined();
  });
});

test.describe('读流式回答', () => {
  // 在页面里把 fetch 换成按指定位置分块的假回答，直接调 callOpenAI
  async function chunked(page, body, cuts) {
    return page.evaluate(async ({ body, cuts }) => {
      const bytes = new TextEncoder().encode(body);
      const p = { id: 'custom', kind: 'openai', name: '测试', base: 'https://relay.test/v1', model: 'm', key: 'k' };
      const out = [];
      for (const cut of cuts) {
        window.fetch = async () => new Response(new ReadableStream({
          start(c) { c.enqueue(bytes.slice(0, cut)); c.enqueue(bytes.slice(cut)); c.close(); },
        }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
        try { out.push((await window.__cbq.api.callOpenAI(p, [{ role: 'user', content: 'x' }], () => {}, new AbortController().signal, null)).text); }
        catch (e) { out.push('ERR ' + (e.status || e.code || e.message)); }
      }
      return out;
    }, { body, cuts });
  }

  test('用 \\r\\n 换行的服务（有的本地模型服务这么发）：网络分块正好断在 \\r 和 \\n 中间，也一个字不丢', async ({ page }) => {
    await openApp(page);
    const text = '豆子当天烘，杯测分数挂在门口。';
    const body = sse.openai(text, { chunkSize: 3 }).replace(/\n/g, '\r\n');
    const len = new TextEncoder().encode(body).length;
    const cuts = Array.from({ length: len - 1 }, (_, i) => i + 1);
    const got = await chunked(page, body, cuts);
    const bad = got.map((t, i) => [cuts[i], t]).filter(([, t]) => t !== text);
    expect(bad).toEqual([]);
  });

  test('智谱说推理中途出错（finish_reason 是 network_error）：当服务商出错，不把半截当完整回答', async ({ page }) => {
    await openApp(page);
    const body = sse.openai('前半段', { finish: 'network_error' });
    const got = await chunked(page, body, [body.length]);
    expect(got[0]).toBe('ERR 503');
  });
});

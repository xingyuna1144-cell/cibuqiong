import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test as base, expect } from '@playwright/test';
import { readConfig } from '../scripts/build.mjs';

/**
 * Stop every http(s) request in this browser context that no mock answered, before it reaches the network.
 * Returns the list of what was stopped, for the test to check at the end. Mocks added with page.route() run first.
 */
export async function guard(context) {
  const leaks = [];
  await context.route(/^https?:\/\//i, (route) => {
    const r = route.request();
    leaks.push(`${r.method()} ${r.url()}`);
    return route.abort('failed');
  });
  return leaks;
}
export const LEAKED = '这些请求没在测试里模拟（差点真的发出去）';

/**
 * Playwright's `test`, with guard() on the test's own context: the test fails and names any request that would have
 * gone out. Only tests that import `test` from this file get it. A context the test opens itself
 * (browser.newContext()) is not covered: call guard() on it and check the list before closing it.
 */
export const test = base.extend({
  context: async ({ context }, use) => {
    const leaks = await guard(context);
    await use(context);
    expect(leaks, LEAKED).toEqual([]);
  },
});
export { expect };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The name in site.config.mjs (词不穷 in the original; a fork's own name after it renames). */
export const NAME = (await readConfig()).name;

/** URL of the page under test: the single-file build, dist/<name>.html. */
export function targetUrl() {
  const file = process.env.TARGET || path.join(ROOT, 'dist', `${NAME}.html`);
  return pathToFileURL(file).href;
}

/** Collect console errors and uncaught exceptions for a page. */
export function trackErrors(page) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|net::ERR_FAILED/.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

/** Open the page with seeded storage (written once, before the app boots) and wait until it has booted. */
export async function openApp(page, { storage } = {}) {
  if (storage) {
    await page.addInitScript((entries) => {
      if (sessionStorage.getItem('__seeded')) return;
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      sessionStorage.setItem('__seeded', '1');
    }, storage);
  }
  await page.goto(targetUrl());
  await page.waitForFunction(() => !!(window.__cbq || window.__juye));
}

/**
 * Record every address the page hands to fetch(), also the ones the page's own security rules (CSP) stop before
 * they reach the network, which page.route() never sees. Call before openApp; returns a function that reads the list.
 */
export async function trackFetch(page) {
  await page.addInitScript(() => {
    const real = window.fetch, seen = (window.__fetched = []);
    window.fetch = function (input) {
      seen.push(String(input && typeof input === 'object' && 'url' in input ? input.url : input));
      return real.apply(this, arguments);
    };
  });
  return () => page.evaluate(() => window.__fetched.slice());
}

/** A saved provider config, as the app stores it. */
export function withProvider(provider, entry = {}) {
  return { 'cbq-public.cfg': { provider, p: { [provider]: entry } } };
}

/** Server-sent-event bodies in each wire format. */
export const sse = {
  openai(text, { reasoning = '', finish = 'stop', done = true, chunkSize = 7 } = {}) {
    let out = '';
    for (const r of split(reasoning, chunkSize)) out += data({ choices: [{ index: 0, delta: { reasoning_content: r } }] });
    for (const t of split(text, chunkSize)) out += data({ choices: [{ index: 0, delta: { content: t } }] });
    if (finish) out += data({ choices: [{ index: 0, delta: {}, finish_reason: finish }] });
    if (done) out += 'data: [DONE]\n\n';
    return out;
  },
  anthropic(text, { thinking = false, fallbackAfter = -1, stop = 'end_turn', end = true, chunkSize = 7 } = {}) {
    let out = ev('message_start', { type: 'message_start', message: { id: 'msg_test', content: [] } });
    let idx = 0;
    if (thinking) {
      out += ev('content_block_start', { type: 'content_block_start', index: idx, content_block: { type: 'thinking', thinking: '' } });
      out += ev('content_block_stop', { type: 'content_block_stop', index: idx++ });
    }
    const parts = fallbackAfter >= 0 ? [text.slice(0, fallbackAfter), text.slice(fallbackAfter)] : [text];
    parts.forEach((part, k) => {
      if (k > 0) {
        out += ev('content_block_start', { type: 'content_block_start', index: idx, content_block: { type: 'fallback', from: { model: 'claude-opus-5-5' }, to: { model: 'claude-opus-5' } } });
        out += ev('content_block_stop', { type: 'content_block_stop', index: idx++ });
      }
      out += ev('content_block_start', { type: 'content_block_start', index: idx, content_block: { type: 'text', text: '' } });
      for (const t of split(part, chunkSize)) out += ev('content_block_delta', { type: 'content_block_delta', index: idx, delta: { type: 'text_delta', text: t } });
      out += ev('content_block_stop', { type: 'content_block_stop', index: idx++ });
    });
    if (stop) out += ev('message_delta', { type: 'message_delta', delta: { stop_reason: stop } });
    if (end) out += ev('message_stop', { type: 'message_stop' });
    return out;
  },
};

/**
 * Answer every model call (OpenAI-compatible /chat/completions or Anthropic /v1/messages).
 * `reply(body, n, url)` may return: a string (normal streamed answer), `{status, body}` (an HTTP error),
 * `{sse: '...'}` (a raw event stream), or `{abort: true}` (a network failure).
 * Returns the list of calls, each `{url, headers, body}`.
 */
export async function mockModels(page, reply) {
  const calls = [];
  await page.route(/\/(chat\/completions|v1\/messages)(\?.*)?$/, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors() });
    let body = {};
    try { body = JSON.parse(req.postData() || '{}'); } catch {}
    calls.push({ url: req.url(), headers: req.headers(), body });
    const anthropic = /\/v1\/messages/.test(req.url());
    const r = typeof reply === 'function' ? reply(body, calls.length, req.url()) : reply;
    if (r && typeof r === 'object') {
      if (r.abort) return route.abort('failed');
      if (r.status) return route.fulfill({ status: r.status, headers: { ...cors(), 'content-type': 'application/json' }, body: JSON.stringify(r.body || {}) });
      if (typeof r.sse === 'string') return route.fulfill({ status: 200, headers: { ...cors(), 'content-type': 'text/event-stream' }, body: r.sse });
    }
    await route.fulfill({
      status: 200,
      headers: { ...cors(), 'content-type': 'text/event-stream' },
      body: anthropic ? sse.anthropic(String(r)) : sse.openai(String(r)),
    });
  });
  return calls;
}

/** Answer GET {base}/models (OpenAI-compatible) and GET /v1/models (Anthropic) with these ids. */
export async function mockModelList(page, ids) {
  const calls = [];
  await page.route(/\/models(\?.*)?$/, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors() });
    calls.push({ url: req.url(), headers: req.headers() });
    await route.fulfill({ status: 200, headers: { ...cors(), 'content-type': 'application/json' }, body: JSON.stringify({ data: ids.map((id) => ({ id })) }) });
  });
  return calls;
}

/** Type a request and press 改写; resolves when the turn has finished (done or error). */
export async function rewrite(page, text = '我想开一家咖啡店') {
  if (await page.locator('#composer').isHidden()) await page.locator('#backToText').click();
  await page.locator('#input').fill(text);
  await page.locator('#go').click();
  await page.waitForFunction(() => {
    const c = window.__cbq.cur;
    const t = c && c.turns[c.turns.length - 1];
    return t && (t.state === 'done' || t.state === 'error') && !t.glossing;
  }, null, { timeout: 40_000 });
  return page.evaluate(() => {
    const t = window.__cbq.cur.turns[window.__cbq.cur.turns.length - 1];
    return { state: t.state, prompt: t.parsed ? t.parsed.prompt : '', err: t.err, warn: t.parsed ? t.parsed.warn : '' };
  });
}

/** A neutral answer that passes the app's own checks (no lists, no copying the request). */
export const GOOD = '把这家店做成全城最难订到座位的咖啡馆：豆子当天烘，杯测分数挂在门口，熟客一进门就知道今天喝什么。';

function* split(text, n) {
  for (let i = 0; i < text.length; i += n) yield text.slice(i, i + n);
}
function data(o) { return `data: ${JSON.stringify(o)}\n\n`; }
function ev(name, o) { return `event: ${name}\ndata: ${JSON.stringify(o)}\n\n`; }
function cors() {
  return { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
}

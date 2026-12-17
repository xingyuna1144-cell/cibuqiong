/* ---------- 调用模型 ---------- */
// 浏览器直接连用的人自己选的服务商，用他自己的 Key，中间没有别的服务器。
// Anthropic 走它自己的 Messages 接口；其余各家走 OpenAI 兼容的 /chat/completions。
function prov() {
  if (cfg.provider === 'claude') return sample ? {kind: 'sample', name: 'claude.ai 内置 Claude'} : null;
  const base = PRESETS[cfg.provider];
  if (!base) return null;
  const p = Object.assign({id: cfg.provider}, base, cfg.p[cfg.provider] || {});
  p.key = cleanKey(p.key);
  p.base = fullBase(p.base);
  return p;
}
// 接口地址没写 https:// 时补上。不补的话浏览器会把它当成这个网页下面的一个路径，Key 和内容发到放网页的那台服务器去。
// 本机、局域网这类地址（IP、没有点的机器名、.local 这类）一般只开了 http：补 http://，这个网页连不了的就直接说清楚，不补成 https 去白等。
// 按浏览器真正会连的那个主机名来认：中文句号、全角点照样算点，结尾多出来的点不算。
// 从聊天软件、网页复制的地址常带看不见的零宽字符，中文输入法打的冒号、斜杠是全角的：先洗掉、换回来
function fullBase(v) {
  v = String(v || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/[\uff1a\ufe55]/g, ':').replace(/\uff0f/g, '/').trim();
  if (!v || /^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return v;
  v = v.replace(/^\/+/, '');
  let host = (v.match(/^(\[[^\]]*\]|[^:\/?#]*)/) || [''])[0];
  try { host = new URL('http://' + v).hostname; } catch (_) {}
  host = host.toLowerCase().replace(/\.$/, '');
  const plain = host.startsWith('[') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || !host.includes('.') || /\.(local|lan|internal|home\.arpa|localhost)$/.test(host);
  return (plain ? 'http://' : 'https://') + v;
}
// 这个网页自己的安全设置（index.html 开头的 connect-src）只许连 https 地址和本机的 http://localhost、http://127.0.0.1。
// 本机按浏览器解析出来的主机名认：127。0。0。1、127.1 这些写法，浏览器连的也是 127.0.0.1
const loopHost = b => { try { const u = new URL(b); return u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname); } catch (_) { return false; } };
const allowedBase = b => /^https:\/\//i.test(b) || loopHost(b);
function ready() {
  const p = prov();
  if (!p) return false;
  if (p.kind === 'sample') return true;
  return !!(p.base && p.model && (p.key || p.nokey));
}
// 粘贴来的 Key 常带空格、换行、引号、零宽字符或「Bearer 」前缀，统一洗掉
const cleanKey = k => String(k || '').trim()
  .replace(/^(?:authorization\s*:\s*)?bearer\s+/i, '').replace(/^x-api-key\s*:\s*/i, '')
  .replace(/[\s\u200b-\u200f\u2028\u2029\u2060\ufeff]+/g, '').replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '');
// Key 只会是英文字母、数字和符号。混进中文（比如连说明文字一起复制了）浏览器会直接拒发，看起来像连不上
const badKey = k => /[^\x21-\x7e]/.test(k || '');
// 看 Key 的开头认是哪家的（只认很确定的几种），Key 不对时提醒一句
function keyOwner(k) {
  if (/^sk-ant-/.test(k)) return 'anthropic';
  if (/^sk-(proj|svcacct)-/.test(k)) return 'openai';
  return '';
}
// 接口地址：去掉结尾的斜杠；整条地址（带 /v1/messages 或 /chat/completions）粘进来也认
function apiBase(p) {
  const b = (p.base || '').trim().replace(/\/+$/, '');
  return p.kind === 'anthropic' ? b.replace(/\/v1(?:\/messages)?$/i, '') : b.replace(/\/chat\/completions$/i, '');
}
const isLocal = p => !!p && (p.id === 'local' || loopHost(p.base || ''));
// 等待上限：发出去这么久还没回应就算连不上（本地模型第一次要先载入，给长一点）；开始回答以后，隔这么久没有任何新内容就算断了
const NET = {head: 90000, headLocal: 300000, idle: 180000};
const AV = '2026-10-21';
// 这几个 Claude 模型偶尔会拒答，带上 fallbacks 由 Anthropic 自动换一个模型接着写
const FALLBACK = /^claude-(fable-5-[12]|opus-5|opus-5-5|sonnet-5-5)$/;
// Anthropic 的错误类型对应的状态码：流到一半报的错不带状态码，按类型补上，好判断要不要重试
const ETYPE = {invalid_request_error: 400, authentication_error: 401, billing_error: 402, permission_error: 403, forbidden: 403, not_found_error: 404, request_too_large: 413, rate_limit_error: 429, api_error: 500, timeout_error: 504, overloaded_error: 529};
// 报错里的 Key 换成「（你的 Key）」。长 Key 在哪都换；短 Key（本机服务常填 ollama、sk-1234 这类）只换单独成段的，免得把报错里的普通字也换掉
function hideKey(m, k) {
  m = String(m || '');
  if (!k) return m;
  if (k.length > 7) return m.split(k).join('（你的 Key）');
  const re = new RegExp('(^|[^A-Za-z0-9_-])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9_-])', 'g');
  return m.replace(re, (_, a) => a + '（你的 Key）');
}
function httpErr(status, body, res, key) {
  let msg = body || '', type = '', code = '';
  try {
    const j = JSON.parse(body);
    const e = j && j.error !== undefined ? j.error : j;
    if (typeof e === 'string') msg = e;
    else if (e && typeof e === 'object') {
      msg = e.message || (j && j.message) || body;
      type = typeof e.type === 'string' ? e.type : '';
      code = String(e.code || (e.details && e.details.error_code) || '');
    }
  } catch (_) {}
  // 有的中转会把收到的 Key 写进报错：先遮掉再截短，免得正好截在 Key 中间、漏出前半截
  const err = new Error(hideKey(msg, key).slice(0, 300));
  err.status = status || ETYPE[type] || (/^\d{3}$/.test(code) ? +code : 0);
  err.type = type; err.ecode = code;
  const ra = res && res.headers ? +res.headers.get('retry-after') : 0;
  if (ra > 0) err.retryAfter = ra;
  return err;
}
// 网络层面的失败单独标出来，和 Key、余额这类问题分开说
function netErr(code, cause) { const e = new Error(code); e.code = code; e.net = true; if (cause) e.cause = cause; return e; }
function keyErr() { const e = new Error('badkey'); e.code = 'badkey'; return e; }
// 发请求：用的人点停止就停；等回应头超过上限就算连不上
async function send(p, url, init, signal) {
  // 浏览器肯定不让连的地址就不发了（发了也是白等一回再白试一回），直接告诉用的人为什么
  if (!allowedBase(url)) throw netErr('blocked');
  const ac = new AbortController();
  if (signal) { if (signal.aborted) ac.abort(); else signal.addEventListener('abort', () => ac.abort(), {once: true}); }
  let late = false;
  const timer = setTimeout(() => { late = true; ac.abort(); }, isLocal(p) ? NET.headLocal : NET.head);
  try {
    const res = await fetch(url, Object.assign({}, init, {signal: ac.signal}));
    return {res, ac, signal};
  } catch (e) {
    if (signal && signal.aborted) throw e;
    throw netErr(late ? 'timeout' : 'network', e);
  } finally { clearTimeout(timer); }
}
// 读流式回答（SSE）。隔太久没有新内容就当断了；提前不读了也把连接关掉
async function* sse(conn) {
  const rd = conn.res.body.getReader(), dec = new TextDecoder();
  const take = s => s.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
  let buf = '';
  try {
    for (;;) {
      let idle = false;
      const timer = setTimeout(() => { idle = true; conn.ac.abort(); }, NET.idle);
      let r;
      try { r = await rd.read(); }
      catch (e) { if (conn.signal && conn.signal.aborted) throw e; throw netErr(idle ? 'stall' : 'cut', e); }
      finally { clearTimeout(timer); }
      if (r.done) break;
      // 换行统一成 \n 要在拼上以后做：一块正好断在 \r 和 \n 中间时，单独换会把两条消息粘成一条、两条都丢。末尾单个 \r 先留着等下一块
      buf = (buf + dec.decode(r.value, {stream: true})).replace(/\r\n|\r(?!$)/g, '\n');
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const data = take(buf.slice(0, i)); buf = buf.slice(i + 2);
        if (data) yield data;
      }
    }
    const tail = take(buf);
    if (tail) yield tail;
  } finally { rd.cancel().catch(() => {}); }
}
// opt.web：带联网搜索；opt.onSearch：搜了一次；opt.onThink：模型在想、还没开始写
async function callAnthropic(p, messages, onText, signal, plain, sys, opt) {
  if (sys === undefined) sys = META;
  if (badKey(p.key)) throw keyErr();
  const fb = !plain && FALLBACK.test(p.model);
  const headers = {'content-type': 'application/json', 'x-api-key': p.key, 'anthropic-version': AV, 'anthropic-dangerous-direct-browser-access': 'true'};
  const body = {model: p.model, max_tokens: 64000, messages, stream: true};
  if (sys) body.system = sys;
  if (p.effort) body.output_config = {effort: p.effort};
  else if (!plain) body.output_config = {effort: 'medium'};
  if (fb) { headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
  if (opt && opt.web && !plain) body.tools = [{type: 'web_search_20260318', name: 'web_search', max_uses: 3}];
  const conn = await send(p, apiBase(p) + '/v1/messages', {method: 'POST', headers, body: JSON.stringify(body)}, signal);
  const res = conn.res;
  if (!res.ok) {
    const err = httpErr(res.status, await res.text().catch(() => ''), res, p.key);
    // 400 多半是这个账号没开联网搜索或兜底这类附加功能：去掉附加的再发一次。余额不足不用再试
    if (!plain && res.status === 400 && !isBilling(err)) return callAnthropic(p, messages, onText, signal, true, sys, opt);
    throw err;
  }
  let text = '', stop = '', end = false;
  for await (const d of sse(conn)) {
    let e; try { e = JSON.parse(d); } catch (_) { continue; }
    const cb = e.type === 'content_block_start' ? e.content_block : null;
    if (cb && (cb.type === 'thinking' || cb.type === 'redacted_thinking')) { if (!text && opt && opt.onThink) opt.onThink(); }
    else if (cb && (cb.type === 'server_tool_use' || cb.type === 'web_search_tool_result')) {
      // 搜之前写的那几句是「我去查一下」这类过渡话，不要
      if (cb.type === 'server_tool_use' && opt && opt.onSearch) opt.onSearch();
      text = ''; onText(text);
    }
    // 换模型兜底（fallback 块）：已经写出的字保留，后面的模型接着往下写，所以这里什么也不用做
    else if (e.type === 'content_block_delta' && e.delta && e.delta.type === 'text_delta') { text += e.delta.text; onText(text); }
    else if (e.type === 'message_delta' && e.delta && e.delta.stop_reason) stop = e.delta.stop_reason;
    else if (e.type === 'message_stop') end = true;
    else if (e.type === 'error') throw httpErr(0, JSON.stringify(e), null, p.key);
  }
  if (!end && !stop) throw netErr('cut');
  if (stop === 'refusal') { const er = new Error('refusal'); er.code = 'refusal'; throw er; }
  if (stop === 'pause_turn' && !plain) return callAnthropic(p, messages, onText, signal, true, sys, opt);
  return {text, truncated: stop === 'max_tokens' || stop === 'model_context_window_exceeded'};
}
async function callOpenAI(p, messages, onText, signal, sys, opt) {
  if (sys === undefined) sys = META;
  if (p.key && badKey(p.key)) throw keyErr();
  const headers = {'content-type': 'application/json'};
  if (p.key) headers.authorization = 'Bearer ' + p.key;
  const body = Object.assign({model: p.model, stream: true, messages: (sys ? [{role: 'system', content: sys}] : []).concat(messages)}, p.body || {});
  const conn = await send(p, apiBase(p) + '/chat/completions', {method: 'POST', headers, body: JSON.stringify(body)}, signal);
  const res = conn.res;
  if (!res.ok) throw httpErr(res.status, await res.text().catch(() => ''), res, p.key);
  let text = '', fin = '', done = false;
  for await (const d of sse(conn)) {
    if (d.trim() === '[DONE]') { done = true; break; }
    let e; try { e = JSON.parse(d); } catch (_) { continue; }
    if (e.error) throw httpErr(0, JSON.stringify(e), null, p.key);
    const c = e.choices && e.choices[0];
    if (!c) continue;
    const dl = c.delta || {};
    let t = dl.content;
    if (Array.isArray(t)) t = t.map(x => typeof x === 'string' ? x : (x && typeof x.text === 'string' ? x.text : '')).join('');
    if (typeof t === 'string' && t) { text += t; onText(text); }
    // DeepSeek、通义、智谱等在 reasoning_content 里先「想」，OpenRouter 叫 reasoning：只用来提示在想，不当正文
    else if (!text && (dl.reasoning_content || dl.reasoning) && opt && opt.onThink) opt.onThink();
    if (c.finish_reason) fin = c.finish_reason;
  }
  if (!done && !fin) throw netErr('cut');
  if (fin === 'content_filter' || fin === 'sensitive') { const er = new Error('refusal'); er.code = 'refusal'; throw er; }
  // network_error：智谱说这是模型推理中途出错，写出来的只是半截，不能当完整回答
  if (fin === 'insufficient_system_resource' || fin === 'error' || fin === 'network_error') throw httpErr(503, '服务商那边出错，回答被打断了。');
  return {text, truncated: fin === 'length'};
}
async function callLLM(messages, onText, signal, bare) {
  const p = prov();
  if (!p) { const er = new Error('noprov'); er.code = 'noprov'; throw er; }
  if (p.kind === 'sample') {
    const input = bare ? messages : messages.map((m, i) => i === 0 ? {role: 'user', content: '<改写规则>\n' + META + '\n</改写规则>\n\n' + m.content} : m);
    const opts = {onText: ({text}) => onText(text || ''), signal, cache: false};
    if (cfg.tier) opts.modelTier = cfg.tier;
    try {
      const r = await sample(input, opts);
      return {text: r.text || '', truncated: !!r.truncated};
    } catch (e) {
      if (signal.aborted || !opts.modelTier || opts.modelTier === 'default' || (e && (e.code === 'not_granted' || e.code === 'refusal'))) throw e;
      delete opts.modelTier;
      onText('');
      const r = await sample(input, opts);
      return {text: r.text || '', truncated: !!r.truncated};
    }
  }
  const sys = bare ? null : META;
  return p.kind === 'anthropic' ? callAnthropic(p, messages, onText, signal, false, sys) : callOpenAI(p, messages, onText, signal, sys);
}
// 这个 Key 能用哪些模型（不花钱）。只在点「测试连接」时问一次，拿不到就算了
async function listModels(p, signal) {
  const anth = p.kind === 'anthropic';
  const headers = anth ? {'x-api-key': p.key, 'anthropic-version': AV, 'anthropic-dangerous-direct-browser-access': 'true'} : (p.key ? {authorization: 'Bearer ' + p.key} : {});
  try {
    const res = await fetch(apiBase(p) + (anth ? '/v1/models?limit=100' : '/models'), {headers, signal});
    if (!res.ok) return [];
    const j = await res.json();
    const list = Array.isArray(j.data) ? j.data : Array.isArray(j.models) ? j.models : Array.isArray(j) ? j : [];
    return list.map(m => typeof m === 'string' ? m : m && (m.id || m.name)).filter(x => typeof x === 'string' && x)
      .filter(id => !/embed|tts|whisper|dall-e|davinci|babbage|moderation|transcri|realtime|audio|image|rerank|speech|ocr|sora|veo|imagen/i.test(id));
  } catch (e) { return []; }
}
const errText = err => (String(err.ecode || '') + ' ' + String(err.type || '') + ' ' + String(err.message || '')).toLowerCase();
const isBilling = err => err.status === 402 || err.type === 'billing_error' || /insufficient_quota|exceeded_current_quota|credit_balance_exhausted|insufficient.?balance|credit balance|spend.?limit|billing|arrearage|余额|欠费/.test(errText(err));
const isRegion = err => /unsupported_country|country, region, or territory|not available in your (country|region)|unsupported.{0,12}region/.test(errText(err)) || (err.status === 403 && err.type === 'forbidden');
const isTooLong = err => err.status === 413 || /context.?length|maximum context|prompt is too long|too many tokens|context_length_exceeded|超出.{0,8}长度/.test(errText(err));
const isNoModel = err => err.ecode === 'model_not_found' || /model.{0,40}(not.?exist|not.?found|does not exist|不存在)|(no such|unknown|invalid) model|模型.{0,6}不存在/.test(errText(err)) || (err.status === 404 && err.type === 'not_found_error');
// 连不上时，按是哪家给不同的建议
const FAR = {anthropic: 1, openai: 1};
function explain(err) {
  const p = prov(), name = p ? p.name : '服务商';
  const s = err.status, code = err.code;
  // 照搬服务商原话时再遮一遍 Key（httpErr 已经遮过；这里兜住别处来的报错）
  const said = m => hideKey(m, p && p.key);
  if (code === 'not_granted') return {msg: '需要你允许本页调用 Claude，才能免 Key 使用。', act: 'retry'};
  if (code === 'noprov') return {msg: '还没接上模型。选一个服务商，填上 Key。', act: 'settings'};
  if (code === 'badkey') return {msg: 'Key 里混进了中文或别的字符。重新复制一次，只要那一串英文和数字。', act: 'settings'};
  if (code === 'refusal') return {msg: '这句话没法改写，换个说法再试。', act: null};
  if (code === 'empty') return {msg: '模型这次什么也没写出来。', act: 'retry'};
  if (code === 'timeout') return {msg: name + '等了很久没有回应：网络慢，或者它这会儿太忙。点重试。', act: 'retry'};
  if (code === 'stall') return {msg: '写到一半停住了：' + name + '好一会儿没有新内容。点重试。', act: 'retry'};
  if (code === 'cut') return {msg: '回答在半路断了，多半是网络不稳。点重试。', act: 'retry'};
  // 在线版和下载到电脑上的单文件版是同一个页面、同一套安全设置，别的 http 地址两边都连不上
  const blocked = {msg: '这个网页只能连 https 开头的地址，或者这台电脑上的 http://localhost、http://127.0.0.1。别的地址浏览器不让连，接口地址换成 https 的再试。', act: 'settings'};
  if (code === 'blocked') return blocked;
  if (code === 'network' || err instanceof TypeError) {
    if (navigator.onLine === false) return {msg: '网断了，连上网再试。', act: 'retry'};
    if (p && p.base && !allowedBase(apiBase(p))) return blocked;
    if (isLocal(p)) return {msg: '连不上本地模型：确认它正在运行，并且允许网页调用（Ollama 要设置 OLLAMA_ORIGINS）。', act: 'settings'};
    if (p && FAR[p.id]) return {msg: '连不上' + name + '：网络连不到它（在国内常见），也可能是网断了。国内网络可以换 DeepSeek 试试。', act: 'settings'};
    return {msg: '连不上' + name + '：可能是网络问题，也可能它不允许网页直接调用。换一家试试，或者在「自定义」里填它的中转地址。', act: 'settings'};
  }
  if (isBilling(err)) return {msg: '这个 Key 余额不足或额度用完了，去' + name + '充值后再试。', act: 'settings'};
  if (isRegion(err)) return {msg: name + '不对你所在的地区开放。换一家国内能直接用的，比如 DeepSeek。', act: 'settings'};
  if (code === 'rate_limited' || s === 429) return {msg: '请求太频繁，被限速了，等一会儿再试。', act: 'retry'};
  if (s === 401 && /cors requests are not allowed/.test(errText(err))) return {msg: '这个 Anthropic 账号不允许网页直接调用（组织开了零数据保留之类的设置）。换一个个人账号的 Key。', act: 'settings'};
  if (s === 401) {
    const o = p ? keyOwner(p.key) : '';
    return {msg: name + '不认这个 Key：可能复制少了、已经删了或过期了。' + (o && p && o !== p.id && p.id !== 'custom' && PRESETS[o] ? '这个 Key 看着是' + PRESETS[o].name + '的，在设置里换到那一家。' : ''), act: 'settings'};
  }
  if (s === 403) return {msg: '这个 Key 没有权限用这个模型或这项功能。', act: 'settings'};
  if (isNoModel(err)) return {msg: '找不到模型「' + (p && p.model || '') + '」：检查模型名。设置里点「测试连接」，能看到这个 Key 能用的模型。', act: 'settings'};
  if (s === 404) return {msg: '找不到接口：检查接口地址。', act: 'settings'};
  if (isTooLong(err)) return {msg: '这次发的内容超过了这个模型一次能读的长度，换个能读长文的模型。', act: 'settings'};
  if (s === 400) return {msg: '请求被拒绝了：' + said(err.message), act: 'settings'};
  if (s === 529 || s === 503) return {msg: name + '这会儿太忙，稍后再试。', act: 'retry'};
  if (s >= 500) return {msg: name + '暂时出错，稍后再试。', act: 'retry'};
  return {msg: '出错了：' + said(err.message || String(err)).slice(0, 200), act: 'retry'};
}
// 哪些错误值得自动再试一次：限速、服务商太忙或临时出错、还没开始写就断了的网络错误。余额不足、Key 不对不再试
const retryable = e => !!e && !isBilling(e) && (e.code === 'rate_limited' || [429, 500, 502, 503, 504, 529].includes(e.status) || e.code === 'network' || e.code === 'cut');

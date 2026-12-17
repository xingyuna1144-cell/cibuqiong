/* ---------- v18：放大 → 再推一层 → 检查；批注只重写被标的句子 ---------- */
const EX_MAX = 10, MAT_CAP = 60;
let exlib = load('exlib', []).filter(x => x && x.original && x.prompt);
let exoff = load('exoff', {});
function exActive() {
  const mine = exlib.slice().sort((a, b) => b.ts - a.ts);
  return mine.concat(BUILTIN_EX.filter(x => !exoff[x.id])).slice(0, EX_MAX);
}
function webOn() { const p = prov(); return p.kind === 'anthropic' && cfg.web !== false; }
const constText = web => web ? RULES['宪法'] : RULES['宪法'].replace('，能联网就查当下最前沿的', '');
// 选了档案才附规则「背景」，开了精炼才附规则「精炼」；都没有时和第十四版一字不差
const sysFor = (s, web) => [constText(web), s && s.card ? RULES['背景'] : '', s && s.concise ? RULES['精炼'] : ''].filter(Boolean).join('\n\n');
const TO_LINE = {'编程智能体': '接手的是编程智能体。', '对话AI': '接手的是对话 AI。', '写作': '接手的是写作 AI。', '图像视频': '接手的是图像视频模型。'};
function ctxLines(s) {
  const out = [];
  if (TO_LINE[s.target]) out.push(TO_LINE[s.target]);
  if (s.outLang === 'English') out.push('用英文写。'); else if (s.outLang === '中文') out.push('用中文写。');
  const bg = oneLine(s.bg != null ? s.bg : cfg.bg);
  if (bg) out.push('用户的背景：' + bg);
  return out.join('\n');
}
// 原话点名的创作选词可能跨领域。只取该词，沿用用户指定的领域和「不好」标记。
function namedTerms(s, text) {
  const q = (text || '').trim().toLowerCase().replace(/[–‑]/g, '-');
  if (!q) return [];
  const category = s.cat && !s.doms?.length && LEX.cats.find(c => c.name === s.cat);
  const allowed = s.doms?.length ? s.doms : category?.ids;
  const hits = [];
  for (const x of LEXCOLLECTED) {
    if (x.topic === '备选表达' || (allowed && !allowed.includes(x.dom)) || isBad(x.dom, x.t)) continue;
    let start = Infinity;
    for (const term of [x.t, x.zh]) {
      if (!term) continue;
      if (term.toLowerCase() === q) { start = 0; break; }
      if (term.length < 3) continue;
      const pos = findAll(q, term.toLowerCase(), isAsc(term), false)[0];
      if (pos != null) start = Math.min(start, pos);
    }
    if (Number.isFinite(start)) hits.push({start, item: [x.t, x.zh, x.d, x.n]});
  }
  return hits.sort((a, b) => a.start - b.start).map(h => h.item);
}
// 备料：只发标杆、这一行的顶和行话；格式模板、常见坑、工具清单不发
// 第十七版起「行家在乎」也不发：它是领域通用的做法清单，模型会整张搬进改写、逐条写成小问题（往宽处铺）；行家的关键让模型按这句原话自己挑
function matBlock(s, text) {
  const ds = lexPick(LEX, text, s.target || '自动判断', bgOf(s), {doms: s.doms, cat: s.cat});
  const named = namedTerms(s, text);
  if (!ds.length && !named.length) return '';
  let out = '<材料>\n';
  for (const d of ds) {
    const c = d.card || {};
    out += '# ' + d.name + '\n';
    if (c.std && c.std.length) out += '标杆：' + c.std.slice(0, 6).map(x => x[0]).join('；') + '\n';
    // 「这一行的顶」只发具体的那半句：16 个领域的卡片以「做到极致是」「这一行的极致是」这类旧标签开头，模型会照抄成「做到极致」这种空话。词库数据和抽屉里的显示不动
    if (c.wild) out += '这一行的顶：' + c.wild.replace(/^[^：，。]{0,6}?(?:做到)?极致是/, '') + '\n';
  }
  const terms = ds.length ? pickTerms(ds, null, text, MAT_CAP, true).flatMap(x => x.groups.flatMap(g => g.items)) : [];
  const seen = new Set(named.flatMap(it => it.slice(0, 2).filter(Boolean).map(lexKey)));
  const items = named.concat(terms.filter(it => !seen.has(lexKey(it[0])) && !seen.has(lexKey(it[1])))).slice(0, MAT_CAP);
  if (items.length) out += '行话（名字｜中文｜解释）：\n' + items.map(lexLine).join('');
  return out + '</材料>';
}
const exBlock = list => list.length ? '<范例>\n' + list.map(x => '<example>\n<原话>' + x.original + '</原话>\n<改写>' + x.prompt + '</改写>\n</example>').join('\n') + '\n</范例>' : '';
// 项目档案接在原话后面，标成「背景」：只用来对准行话、标准和对手（规则「背景」）
function cardFull(c) {
  if (!c) return '';
  const n = (c.name || '').trim(), t = (c.text || '').trim();
  if (!t) return n;
  return n && !t.startsWith(n) ? n + '：' + t : t;
}
const safeBg = t => t.replace(/<\/?(背景|原话)>/g, m => m.replace('<', '＜').replace('>', '＞'));
const bgBlock = s => s && s.card && cardFull(s.card) ? '<背景>\n' + safeBg(cardFull(s.card)) + '\n</背景>' : '';
// 认领域的兜底：原话一个领域都认不出时，先看档案，再看「关于我」（lexPick 只在原话认不出时才用 bg）
const bgOf = s => [s.card ? oneLine(cardFull(s.card), 600) : '', oneLine(s.bg != null ? s.bg : cfg.bg)].filter(Boolean).join(' ');
const origBlock = (sess, s) => [ctxLines(s), '<原话>\n' + safeText(sess.original) + '\n</原话>', bgBlock(s)].filter(Boolean).join('\n');
function ampMsg(sess, s) { return [exBlock(exActive()), matBlock(s, sess.original), origBlock(sess, s)].filter(Boolean).join('\n\n'); }
function pushMsg(sess, s, draft, probs) {
  return RULES['再推一层'] + '\n\n' + origBlock(sess, s) + '\n\n<改写>\n' + draft + '\n</改写>' + (probs && probs.length ? '\n\n检查没过：' + probs.join('；') + '。这次一并改掉。' : '');
}
// 检查：只查老毛病。原话里本来就有的不算
const ADD_PAT = [
  [/(给|出|写|做|拿|列)(我)?(一份|一套|一个|份|套)?[^。！？\n]{0,8}方案/, '替用户要了一份方案'],
  [/以下几点|讲清以下|包括以下/, '加了「以下几点」这类格式'],
  [/结论先行/, '加了「结论先行」这类格式'],
  [/第一步/, '加了「第一步」'],
  [/先问|先向我确认|先跟我确认|先和我确认/, '让 AI 先来问用户'],
  [/几个方向|几种方向|两三个方向|几条路|两三条路|几个选项/, '要了几个方向'],
  [/附上|一并附/, '加了「附上」清单']
];
const HOLLOW = /极致|顶级|最强|颠覆/g;
const squash = x => (x || '').replace(/\s+/g, '');
function echoSpans(a, b, n) {
  const A = squash(a), B = squash(b), out = [];
  for (let i = 0; i + n <= A.length; i++) {
    if (!B.includes(A.slice(i, i + n))) continue;
    let j = i + n; while (j < A.length && B.includes(A.slice(i, j + 1))) j++;
    out.push(A.slice(i, j)); i = j - 1;
  }
  return out;
}
// 精炼的兜底：比原话长出两倍以上（短原话另给 60 个字的余地）才算太长，只在生成时查，批注时不查。中文按字，英文按词（一个词算 1.5 个字）
const units = x => ((x || '').match(/[\u3400-\u9fff]/g) || []).length + 1.5 * ((x || '').match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || []).length + ((x || '').match(/\d+(?:\.\d+)?/g) || []).length;
const tooLong = (text, original) => { const n = units(original); return units(text) > Math.max(3 * n, n + 60); };
// 第十七版：原话没有、改写里却出现小标题或列表，算加了格式（宪法：不加做法、选项、格式和限制）。小数、1/8000 秒这类不算
const FMT = /^[ \t]*(?:[-*•]\s|\d{1,2}(?:[、)）]|\.\s)|#{1,6}\s)|\*\*[^*\n]{1,40}\*\*/m;
function checkText(text, original, s, gen) {
  const probs = [];
  for (const [re, msg] of ADD_PAT) if (re.test(text) && !re.test(original)) probs.push(msg);
  if (/【[^】\n]{1,40}】/.test(text)) probs.push('留了【】空位');
  const echo = echoSpans(original, text, 12);
  if (echo.length) probs.push('照抄了原话「' + echo[0].slice(0, 30) + '」');
  for (const x of exActive()) { const e = echoSpans(x.prompt, text, 12); if (e.length) { probs.push('照抄了范例「' + e[0].slice(0, 30) + '」'); break; } }
  const bgt = s && s.card ? cardFull(s.card) : '';
  if (bgt) { const o = squash(original), e = echoSpans(bgt, text, 12).filter(x => !o.includes(x)); if (e.length) probs.push('照抄了背景「' + e[0].slice(0, 30) + '」'); }
  if (gen && FMT.test(text) && !FMT.test(original)) probs.push('加了小标题或列表这类格式');
  if (gen && s && s.concise && tooLong(text, original)) probs.push('篇幅比原话长出太多，删掉不推高结果的字');
  return probs;
}
const hollowN = text => (text.match(HOLLOW) || []).length;
function cleanOut(raw) {
  let t = noThink(raw || '').trim();
  t = t.replace(/^```[\w-]*\n?/, '').replace(/\n?```\s*$/, '').trim();
  const m = t.match(/<改写>([\s\S]*?)(<\/改写>|$)/); if (m) t = m[1].trim();
  return t.replace(/^(改写后的话|改写|最终版本|最终版|重写后的整篇)[：:]\s*/, '').trim();
}
const wrapRaw = (text, words) => '<prompt>\n' + text + '\n</prompt>' + (words ? '\n<words>\n' + words + '\n</words>' : '');
async function callStep(sys, content, signal, onText, opt) {
  const p = prov();
  for (let attempt = 0; ; attempt++) {
    try {
      if (p.kind === 'sample') {
        const opts = {onText: ({text}) => onText(text || ''), signal, cache: false};
        if (cfg.tier) opts.modelTier = cfg.tier;
        const input = [{role: 'user', content: sys + '\n\n' + content}];
        try { const r = await sample(input, opts); return {text: r.text || '', truncated: !!r.truncated}; }
        catch (e) {
          if (signal.aborted || !opts.modelTier || opts.modelTier === 'default' || (e && (e.code === 'not_granted' || e.code === 'refusal'))) throw e;
          delete opts.modelTier; onText('');
          const r = await sample(input, opts); return {text: r.text || '', truncated: !!r.truncated};
        }
      }
      const msgs = [{role: 'user', content}];
      return p.kind === 'anthropic' ? await callAnthropic(p, msgs, onText, signal, false, sys, opt) : await callOpenAI(p, msgs, onText, signal, sys, opt);
    } catch (e) {
      // 限速、服务商临时出错、网络抖一下：等一会儿自动再试一次（服务商说了等多久就按它的，最多 20 秒）
      // 等的时候点了停止，马上停，不用等到时间到
      if (attempt === 0 && !signal.aborted && retryable(e)) {
        await new Promise(r => { const tm = setTimeout(r, Math.min(20000, Math.max(2500, (e.retryAfter || 0) * 1000))); signal.addEventListener('abort', () => { clearTimeout(tm); r(); }, {once: true}); });
        if (signal.aborted) throw e;
        continue;
      }
      throw e;
    }
  }
}
const noEmpty = () => { const er = new Error('empty'); er.code = 'empty'; return er; };
async function runGen(sess, t, signal) {
  const web = webOn(), s = t.s, sys = sysFor(s, web);
  const live = txt => { t.live = cleanOut(txt); if (t.live) t.thinking = false; if (sess === cur) schedule(); };
  // 推理模型先「想」一阵才开始写：标出来，免得看着像卡住了
  const onThink = () => { if (!t.live && !t.thinking) { t.thinking = true; if (sess === cur) schedule(); } };
  t.phase = 0; t.searched = 0; t.live = ''; t.thinking = false;
  const a = await callStep(sys, ampMsg(sess, s), signal, live, web ? {web: true, onThink, onSearch: () => { t.searched++; if (sess === cur) schedule(); }} : {onThink});
  // cut 记的是最后留下的那一版有没有写到一半被截断（「回答在中途断了」的提醒跟着它走）
  let text = cleanOut(a.text), cut = !!a.truncated;
  if (!text) throw noEmpty();
  t.phase = 1; t.live = ''; t.thinking = false;
  if (sess === cur) render();
  const b = await callStep(sys, pushMsg(sess, s, text, null), signal, live, {onThink});
  if (cleanOut(b.text)) { text = cleanOut(b.text); cut = !!b.truncated; }
  let probs = checkText(text, sess.original, s, true);
  if (probs.length) {
    t.phase = 2; t.live = ''; t.thinking = false;
    if (sess === cur) render();
    const c = await callStep(sys, pushMsg(sess, s, text, probs), signal, live, {onThink});
    const again = cleanOut(c.text);
    // 被截断的半截不去换掉一版完整的（截断的字少，挑出的毛病往往也少，看着像更好）
    if (again && (!c.truncated || cut)) { const p2 = checkText(again, sess.original, s, true); if (p2.length <= probs.length) { text = again; probs = p2; cut = !!c.truncated; } }
  }
  t.checks = {left: probs, hollow: hollowN(text)};
  t.truncated = cut; t.thinking = false;
  return text;
}
function parseNumbered(out, n) {
  const t = cleanOut(out), res = new Array(n).fill('');
  let k = -1;
  for (const ln of t.split('\n')) {
    const m = ln.match(/^\s*[（(【\[]?(\d{1,2})[)）】\].、:：]\s*(.*)$/);
    if (m && +m[1] >= 1 && +m[1] <= n) { k = +m[1] - 1; res[k] = m[2].trim(); }
    else if (k >= 0 && ln.trim()) res[k] += ln.trim();
  }
  if (n === 1 && !res[0]) res[0] = t.trim();
  return res.map(x => x.replace(/^[「“"]+|[」”"]+$/g, '').replace(/\s*意见[：:].*$/, '').trim());
}
const opinion = m => [m.tags.join('、'), m.why].filter(Boolean).join('：') || '不满意';
async function runAnn(sess, t, signal) {
  const s = t.s, sys = sysFor(s, false), base = t.base || '', marks = t.marksUsed || [];
  const whole = marks.filter(m => !m.q || !base.includes(m.q));
  const sents = marks.filter(m => m.q && base.includes(m.q));
  t.phase = 0; t.live = '';
  const ctx = origBlock(sess, s) + '\n\n<当前版本>\n' + base + '\n</当前版本>';
  let text = base;
  if (whole.length) {
    const ops = marks.map((m, i) => (i + 1) + '. ' + (m.q ? '「' + m.q + '」：' : '整篇：') + opinion(m)).join('\n');
    const r = await callStep(sys, RULES['整篇意见'] + '\n\n' + ctx + '\n\n<意见>\n' + ops + '\n</意见>', signal, () => {});
    text = cleanOut(r.text);
    if (!text) throw noEmpty();
  } else {
    const ask = probs => RULES['批注'] + '\n\n' + ctx + '\n\n<标出的句子>\n' + sents.map((m, i) => (i + 1) + '. 「' + m.q + '」 意见：' + opinion(m)).join('\n') + '\n</标出的句子>' + (probs && probs.length ? '\n\n检查没过：' + probs.join('；') + '。这次一并改掉。' : '');
    const fitEnd = (q, r) => { const E = /[。！？；!?;.]$/; if (E.test(q) && !E.test(r)) return r + q.slice(-1); if (!E.test(q) && E.test(r)) return r.replace(/[。！？；!?;.]+$/, ''); return r; };
    const splice = out => { const rep = parseNumbered(out, sents.length); let x = base; sents.forEach((m, i) => { if (rep[i]) x = x.replace(m.q, () => fitEnd(m.q, rep[i])); }); return x; };
    const r = await callStep(sys, ask(null), signal, () => {});
    text = splice(r.text);
    if (text === base) throw noEmpty();
    t.phase = 2;
    const probs = checkText(text, sess.original, s);
    if (probs.length) {
      const r2 = await callStep(sys, ask(probs), signal, () => {});
      const x2 = splice(r2.text);
      if (x2 !== base && checkText(x2, sess.original, s).length < probs.length) text = x2;
    }
  }
  t.checks = {left: checkText(text, sess.original, s), hollow: hollowN(text)};
  return text;
}
// 行话注释：结果出来以后用快档另外生成，不拖慢主结果
async function gloss(sess, t) {
  if (!RULES['行话注释'] || !t.parsed || !t.parsed.prompt) return;
  const ctl = new AbortController();
  t.glossing = true;
  try {
    const out = await Promise.race([callFast(RULES['行话注释'], t.parsed.prompt, ctl.signal), sleep(30000).then(() => { ctl.abort(); return ''; })]);
    const words = parseWords(noThink(out || '')).slice(0, 24);
    // 注释回来时这条记录已经清空了（开着的标了清掉，没开着的已经不在记录里）：不写回去，词也不记
    if (words.length && t.parsed && !sess.dropped && (sess === cur || records.some(r => r && r.id === sess.id))) {
      t.raw = wrapRaw(t.parsed.prompt, words.map(w => w.term + '｜' + (w.en || '-') + '｜' + w.def).join('\n'));
      t.parsed.words = words;
      learn(words, sess.original, t.parsed.prompt);
      persist(sess);
    }
  } catch (_) {} finally { t.glossing = false; if (sess === cur) render(); }
}


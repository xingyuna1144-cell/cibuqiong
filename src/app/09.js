/* ---------- 定位：先认清这是什么活，再写提示词 ---------- */
// 定位五项：交付物、交给（带工具）、领域（主在前，最多 3 个，或词库外）、给谁看、起点；外加每个领域这次相关的组
const POS_TO = ['编程智能体', '对话AI', '写作', '图像视频'];
const POS_START = ['从零', '改已有', '修问题'];
const POS_MS = () => +window.JUYE_POS_MS || 15000;
const REF_CAP = 180;
const POS_META = '你替一个提示词改写器先认清用户这句话是什么活，只输出一行 JSON，不加别的字。\n' +
  '改写器之后会把 <原话> 写成一条交给另一个 AI 的提示词。你判断：\n' +
  '- what：这次要那个 AI 交出来的东西，6 到 16 个字，尽量用用户自己的说法（例：参赛用的项目简介、平台跳跃的跳跃手感、一张城市夜景照片、涨薪谈判的谈法）。用户贴了一段材料（一份简介、一段代码、一篇稿子）时，先分清是要改这份材料，还是拿它当背景去做别的事。\n' +
  '- to：交给哪类 AI，四选一：编程智能体（写代码、改网站或应用、做工程文件）、写作（要一篇成稿：简介、文案、帖子、邮件、致辞、口播稿、文章、小说）、图像视频（出图、出视频）、对话AI（其余：判断、方案、计划、学习、研究）。\n' +
  '- tool：原话或背景里点名的具体工具，没点名就空。\n' +
  '- doms：从 <领域目录> 里挑这句话属于的细分领域 id，主的放第一个，最多 3 个，只挑真相关的；跨领域按主次排。目录里没有贴切的，就只放沾边的或留空，同时在 ext 写一个 2 到 8 字的领域名。\n' +
  '- groups：给 doms 里每个领域挑 0 到 4 个这次最相关的组名，原样照抄目录。\n' +
  '- aud：读的人或用的地方（大赛评委、小红书、团队内部、自己用），看不出来就空。\n' +
  '- start：从零、改已有、修问题，三选一。\n' +
  '拿不准的项宁可留空，不硬猜。设置里用户已定的项照抄。\n' +
  '格式：{"what":"","to":"","tool":"","doms":[],"groups":{},"ext":"","aud":"","start":""}';
const domById = id => LEX.domains.find(d => d.id === id);
function posCatalog(list) {
  return list.map(d => d.id + '｜' + d.name + '｜' + (d.scope || d.cat) + '｜组：' + d.groups.map(g => g.g).join('、')).join('\n');
}
// 发给快档模型的那条消息：领域目录 + 用户已定的项 + 原话
function posAsk(text, s) {
  const pinned = (s.doms || []).filter(domById);
  const list = pinned.length ? pinned.map(domById) : s.cat ? LEX.domains.filter(d => d.cat === s.cat) : LEX.domains;
  const fixed = [];
  if (s.target && s.target !== '自动判断') fixed.push('交给：' + s.target + '（用户指定，照抄）');
  if (pinned.length) fixed.push('doms：' + pinned.join('、') + '（用户点选，照抄，只挑 groups）');
  else if (s.cat) fixed.push('领域只在「' + s.cat + '」这一类里挑');
  const bg = oneLine(s.bg != null ? s.bg : cfg.bg);
  if (bg) fixed.push('背景：' + bg);
  return '<领域目录>\n' + posCatalog(list) + '\n</领域目录>\n\n' + (fixed.length ? '设置：' + fixed.join('｜') + '\n\n' : '') + '<原话>\n' + safeText(text) + '\n</原话>';
}
// 快档模型：claude.ai 内置用 quick 档；Anthropic 用 Haiku（低思考档）；有 fast 的服务商用它；其余用同一个模型。快档的模型名不对时退回原模型再试一次
async function callFast(sys, content, signal) {
  const p = prov();
  if (p.kind === 'sample') {
    const input = [{role: 'user', content: sys + '\n\n' + content}];
    const opts = {onText: () => {}, signal, cache: false, modelTier: 'quick'};
    try { return (await sample(input, opts)).text || ''; }
    catch (e) {
      if (signal.aborted || (e && (e.code === 'not_granted' || e.code === 'refusal'))) throw e;
      delete opts.modelTier;
      return (await sample(input, opts)).text || '';
    }
  }
  const messages = [{role: 'user', content}];
  const go = (model, effort, body) => {
    const q = Object.assign({}, p, {model, effort});
    if (body) q.body = Object.assign({}, p.body, body);
    return p.kind === 'anthropic' ? callAnthropic(q, messages, () => {}, signal, true, sys) : callOpenAI(q, messages, () => {}, signal, sys);
  };
  // 小活用快模型（没有就用主模型），带上这家「快一点」的参数（比如 DeepSeek 关掉先想再写）；
  // 快模型找不到、或者中转不认这个参数（400/404），换回主模型、不带参数再试一次
  const fast = p.fast || p.model;
  const effort = p.kind === 'anthropic' && fast === p.fast ? 'low' : undefined;
  try { return (await go(fast, effort, p.fastBody)).text || ''; }
  catch (e) {
    if (signal.aborted || !(e && (e.status === 400 || e.status === 404)) || (fast === p.model && !p.fastBody)) throw e;
    return (await go(p.model)).text || '';
  }
}
const posStr = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
function posTo(v) {
  const t = posStr(v, 20).replace(/\s/g, '');
  if (POS_TO.includes(t)) return t;
  if (/编程|代码|coding/i.test(t)) return '编程智能体';
  if (/写作|成稿|文案/.test(t)) return '写作';
  if (/图|视频|image|video/i.test(t)) return '图像视频';
  if (/对话|chat/i.test(t)) return '对话AI';
  return '';
}
// 宽容解析：取第一个 { 到最后一个 }；领域只留目录里有的、最多 3 个；组名只留这个领域真有的；用户定了的项以设置为准
function parsePos(text, s) {
  const t = noThink(text || '');
  const i = t.indexOf('{'), j = t.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  let o;
  try { o = JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const pinned = (s.doms || []).filter(domById);
  let doms = pinned.length ? pinned : (Array.isArray(o.doms) ? o.doms : []).map(x => typeof x === 'string' ? x.trim() : '').filter(id => domById(id) && (!s.cat || domById(id).cat === s.cat));
  doms = Array.from(new Set(doms)).slice(0, 3);
  const og = o.groups && typeof o.groups === 'object' ? o.groups : {};
  const groups = {};
  for (const id of doms) {
    const names = new Set(domById(id).groups.map(g => g.g));
    groups[id] = Array.from(new Set((Array.isArray(og[id]) ? og[id] : []).filter(g => typeof g === 'string' && names.has(g.trim())).map(g => g.trim()))).slice(0, 4);
  }
  const what = posStr(o.what, 40), ext = posStr(o.ext, 16), to0 = posTo(o.to);
  if (!what && !to0 && !doms.length && !ext) return null;
  const st = posStr(o.start, 6);
  return {what, to: s.target && s.target !== '自动判断' ? s.target : to0 || '对话AI', tool: posStr(o.tool, 30), doms, groups, ext, aud: posStr(o.aud, 30), start: POS_START.includes(st) ? st : ''};
}
// 从记录或导入的数据里读回来的定位：字段不对的丢掉，词库里已经没有的领域去掉
function cleanPos(p) {
  if (!p || typeof p !== 'object') return null;
  const doms = (Array.isArray(p.doms) ? p.doms : []).filter(id => typeof id === 'string' && domById(id)).slice(0, 3);
  const groups = {};
  for (const id of doms) groups[id] = (p.groups && Array.isArray(p.groups[id]) ? p.groups[id] : []).filter(g => typeof g === 'string').slice(0, 4);
  return {what: posStr(p.what, 40), to: POS_TO.includes(p.to) ? p.to : '', tool: posStr(p.tool, 30), doms, groups, ext: posStr(p.ext, 16), aud: posStr(p.aud, 30), start: POS_START.includes(p.start) ? p.start : ''};
}
function copyPos(a, b) {
  if (a.pos) { b.pos = a.pos; b.posBy = a.posBy || 'ai'; }
  else if (a.posFail) b.posFail = true;
}
const posKey = t => t.pos ? JSON.stringify([t.pos.what, t.pos.to, t.pos.tool, t.pos.doms, t.pos.ext, t.pos.aud, t.pos.start]) : '';
// 按下改写后先跑一次；网络错、超时、解析不出都返回 null（退回关键词挑领域），只有用户按停止才抛出
async function locate(sess, t, signal) {
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  signal.addEventListener('abort', stop);
  let tm = 0;
  const late = new Promise((_, rej) => { tm = setTimeout(() => { ctl.abort(); const e = new Error('timeout'); e.code = 'timeout'; rej(e); }, POS_MS()); });
  const gone = new Promise((_, rej) => signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); }, {once: true}));
  try { return parsePos(await Promise.race([callFast(POS_META, posAsk(sess.original, t.s), ctl.signal), late, gone]), t.s); }
  catch (e) { if (signal.aborted) throw e; return null; }
  finally { clearTimeout(tm); signal.removeEventListener('abort', stop); }
}
function posDomText(pos) {
  const names = (pos.doms || []).map(id => (domById(id) || {}).name).filter(Boolean);
  return names.join('、') + (pos.ext ? (names.length ? '；' : '') + '词库外：' + pos.ext : '');
}
// 写进第一条消息的定位行；用户改过的写「用户确认」；空的项不写
function posLine(pos, by) {
  const parts = [];
  if (pos.what) parts.push('交付物：' + oneLine(pos.what, 40));
  if (pos.to) parts.push('交给：' + pos.to + (pos.tool ? '（' + oneLine(pos.tool, 30) + '）' : ''));
  const dt = posDomText(pos);
  if (dt) parts.push('领域：' + dt);
  if (pos.aud) parts.push('给谁看：' + oneLine(pos.aud, 30));
  if (pos.start) parts.push('起点：' + pos.start);
  return '定位（' + (by === 'user' ? '用户确认' : '网站判断') + '）：' + parts.join('｜');
}

/* 领域卡和按组挑的行话：改写时临时附在第一条消息后面，不存进记录 */
const isBad = (dom, term) => !!lexbad[dom + '|' + term];
const httpUrl = u => typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u) ? u : '';
function cardBlock(doms) {
  const ds = doms.filter(d => d && d.card);
  if (!ds.length) return '';
  let s = '<领域卡>\n这句话所属领域的公认标准和标杆、行家在乎的点、常见坑、交付形式和「做到极致」的方向。只取这次用得上的，不是要塞进提示词的清单。\n';
  for (const d of ds) {
    const c = d.card;
    s += '\n# ' + d.name + '\n';
    if (d.scope) s += '管什么：' + d.scope + '\n';
    if (c.std && c.std.length) s += '标准与标杆：' + c.std.slice(0, 6).map(x => x[0] + (x[1] ? '（' + x[1] + '）' : '')).join('；') + '\n';
    if (c.care && c.care.length) s += '行家在乎：' + c.care.join('；') + '\n';
    if (c.pit && c.pit.length) s += '常见坑：' + c.pit.join('；') + '\n';
    if (c.out && c.out.length) s += '交付形式：' + c.out.join('；') + '\n';
    if (c.wild) s += '做到极致：' + c.wild + '\n';
    if (c.tools && c.tools.length) s += '工具：' + c.tools.map(x => x[0] + (x[1] ? '（' + x[1] + '）' : '')).join('；') + '\n';
  }
  return s + '</领域卡>';
}
const lexLine = it => it[0] + '｜' + (it[1] && it[1] !== it[0] ? it[1] : '-') + '｜' + it[2] + (it[3] ? '（' + it[3] + '）' : '') + '\n';
function lexBlockSel(sel) {
  sel = sel.filter(x => x.groups.length);
  if (!sel.length) return '';
  let s = '<行话参考>\n这句话相关领域里常用的行内叫法，每行是「名字｜中文｜大白话解释」。\n';
  for (const x of sel) {
    s += '\n# ' + x.d.name + '\n';
    for (const g of x.groups) { s += '## ' + g.g + '\n'; for (const it of g.items) s += lexLine(it); }
  }
  return s + '</行话参考>';
}
// 原话里出现了组里的几个叫法（英文或中文名，两个字以上才算）
function groupHits(g, text) {
  const t = (text || '').toLowerCase();
  let n = 0;
  for (const it of g.items) if ((it[0].length > 1 && t.includes(it[0].toLowerCase())) || (it[1] && it[1].length > 1 && t.includes(it[1].toLowerCase()))) n++;
  return n;
}
// 组可带 kw（正则）：原话命中时这组排最前、每轮送 4 条。带 only 的组（各家模型的写法、细分品类和题材）原话没命中 kw 就不送，免得问即梦也送一堆可灵参数
const grpRe = g => { const rc = grpRe.rc || (grpRe.rc = new Map()); return g.kw ? rc.get(g.kw) || rc.set(g.kw, new RegExp(g.kw, 'i')).get(g.kw) : null; };
const grpKw = (g, text) => { const re = grpRe(g); return !!(re && re.test(text || '')); };
// 跨领域去重用的叫法：小写，去掉空格、连字符、括号这些
const lexKey = v => (v || '').toLowerCase().replace(/[\s\-_·・/（）()「」]+/g, '');
// 配额按原话命中各领域关键词的个数分（没命中算 1）：平手就平分，命中多的多拿；次领域最多 50 条，余数归主领域，合计 cap，标了「不好」的不发。
// 上限 60 时：一个领域 60；两个平手 30/30、2 比 1 是 40/20；三个平手 20/20/20、2 比 1 比 1 是 30/15/15。原来三个领域时是 20/40/0。
// 不按名次给主领域大头：关键词常常平手，谁排第一是靠排序规则定的（「页面加载太慢」排第一的是界面与交互，不是工程与代码）。
// 定位选了组就只用选的组；没选组的领域取命中原话最多的那一组，一个没命中就取前两组。all：关键词挑领域时整个领域都可以给，命中多的组排前面
function pickTerms(doms, chosen, text, cap, all) {
  const out = [], seen = new Set();
  let left = cap;
  const w = doms.map(d => Math.max(1, lexScore({domains: [d]}, text)[0].n)), W = w.reduce((a, b) => a + b, 0);
  const quota = w.map((x, k) => k ? Math.min(50, Math.floor(cap * x / W)) : 0);
  quota[0] = cap - quota.reduce((a, b) => a + b, 0);
  doms.forEach((d, k) => {
    if (left <= 0) return;
    let budget = Math.min(left, quota[k]);
    const names = (chosen && chosen[d.id]) || [];
    let gs;
    if (names.length) gs = names.map(n => d.groups.find(g => g.g === n)).filter(Boolean);
    else {
      const sc = d.groups.map((g, i) => ({g, i, n: groupHits(g, text), k: grpKw(g, text)})).filter(x => x.k || !x.g.only).sort((a, b) => b.k - a.k || b.n - a.n || a.i - b.i);
      gs = all ? sc.map(x => x.g) : sc[0] && (sc[0].k || sc[0].n > 0) ? [sc[0].g] : sc.slice(0, 2).map(x => x.g);
    }
    // 各组轮流取：每轮原话命中组 kw 的组拿四条、原话里出现了组内叫法的拿两条、其余一条，直到配额用完。顺着组序整组取，前一两组就占满配额，后面的组永远送不到
    // 前面领域已经送过的叫法跳过（轴线、正反打这类词几个领域都有），名额留给别的词
    const pool = gs.map(g => ({g: g.g, items: g.items.filter(it => !isBad(d.id, it[0]) && !seen.has(lexKey(it[0])) && !seen.has(lexKey(it[1]))), w: grpKw(g, text) ? 4 : groupHits(g, text) ? 2 : 1, n: 0})).filter(p => p.items.length);
    for (let more = true; budget > 0 && more;) {
      more = false;
      for (const p of pool) for (let j = 0; j < p.w && budget > 0 && p.n < p.items.length; j++) { p.n++; budget--; left--; more = true; }
    }
    const got = pool.filter(p => p.n).map(p => ({g: p.g, items: p.items.slice(0, p.n)}));
    for (const g of got) for (const it of g.items) { seen.add(lexKey(it[0])); if (it[1]) seen.add(lexKey(it[1])); }
    out.push({d, groups: got});
  });
  return out;
}
// 改写用的参考：有定位按定位（词库外的不附），没有定位按关键词挑领域（第十版的做法，上限 LEX_CAP 条），都附上领域卡
function refFor(root, sess) {
  const pos = root.pos;
  if (pos) {
    const ds = (pos.doms || []).map(domById).filter(Boolean);
    return [cardBlock(ds), lexBlockSel(pickTerms(ds, pos.groups || {}, sess.original, REF_CAP))].filter(Boolean).join('\n\n');
  }
  const rs = root.s || {};
  const ds = lexPick(LEX, sess.original, rs.target || '自动判断', oneLine(rs.bg != null ? rs.bg : cfg.bg), {doms: rs.doms, cat: rs.cat});
  return [cardBlock(ds), lexBlock(ds, sess.original)].filter(Boolean).join('\n\n');
}

/* 定位行：结果卡片最上面，五个胶囊，点哪个就改哪个 */
const POS_KEYS = [['what', '交付物'], ['to', '交给'], ['doms', '领域'], ['aud', '给谁看'], ['start', '起点']];
function renderPosRow(t) {
  const row = $('#posRow');
  row.textContent = '';
  const root = cur && cur.turns[rootOf(view)];
  if (!root || (!root.pos && !root.posFail && !t.locating)) { row.hidden = true; return; }
  row.hidden = false;
  row.className = 'posrow';
  const b0 = busy();
  if (t.locating) {
    row.classList.add('wait');
    row.append(h('span', {class: 'lk'}, '定位'), h('span', {class: 'pwait'}, '正在认清这是什么活…'));
    for (let i = 0; i < 3; i++) row.append(h('span', {class: 'posc sk', 'aria-hidden': 'true'}));
    return;
  }
  if (!root.pos) {
    row.classList.add('fail');
    row.append(h('span', {class: 'lk'}, '定位'), h('span', {class: 'pwait'}, '没认出是什么活，按关键词挑了领域'), h('span', {class: 'sep', 'aria-hidden': 'true'}, '·'),
      h('button', {type: 'button', class: 'link', id: 'posManual', disabled: b0, onclick: e => openPosEdit('what', e.currentTarget)}, '手动定位'));
    return;
  }
  const pos = root.pos;
  row.append(h('span', {class: 'lk', title: root.posBy === 'user' ? '你确认过的定位' : '词不穷先认的这是什么活，点任一项就能改'}, '定位'));
  for (const [k, lab] of POS_KEYS) {
    const names = k === 'doms' ? (pos.doms || []).map(id => (domById(id) || {}).name).filter(Boolean) : [];
    const v = k === 'doms' ? names.length || pos.ext : k === 'to' ? (pos.to ? (TNAME[pos.to] || pos.to) + (pos.tool ? ' · ' + pos.tool : '') : '') : pos[k] || '';
    const b = h('button', {type: 'button', class: 'posc' + (k === 'what' ? ' main' : '') + (v ? '' : ' pnone'), 'data-k': k, disabled: b0, title: (v ? '改' : '填上') + lab, onclick: e => openPosEdit(k, e.currentTarget)});
    if (!v) b.append('＋' + lab);
    else if (k === 'doms') {
      b.append(h('span', {class: 'pk'}, lab));
      names.forEach((n, i) => b.append(h('span', {class: 'pv' + (i ? ' d2' : ' dm')}, n)));
      if (pos.ext) b.append(h('span', {class: 'pv' + (names.length ? ' d2' : ' dm')}, pos.ext), h('span', {class: 'pext'}, '词库外'));
    } else b.append(h('span', {class: 'pk'}, lab), h('span', {class: 'pv'}, v));
    row.append(b);
  }
  if (root.posBy === 'user') row.append(h('span', {class: 'pby'}, '你改过'));
}

/* 定位编辑：五项一起改，焦点落在点的那项；改完按这个定位重写 */
let posDraft = null, posFrom = null;
function closePosEdit(back) {
  if ($('#posPop').hidden) return;
  $('#posPop').hidden = true; $('#posScrim').hidden = true; posDraft = null;
  if (back && posFrom && posFrom.isConnected) posFrom.focus();
  posFrom = null;
}
function openPosEdit(focusKey, anchor) {
  const t = curT();
  if (!cur || !t || busy() || compareOn) return;
  const root = cur.turns[rootOf(view)];
  const ty = t.parsed && t.parsed.type;
  const p0 = root.pos || {to: POS_TO.includes(ty) ? ty : t.s.target !== '自动判断' ? t.s.target : '', doms: (t.s.doms || []).slice()};
  posDraft = {to: p0.to || '', doms: (p0.doms || []).filter(domById).slice(0, 3), groups: Object.assign({}, p0.groups || {})};
  posFrom = anchor || null;
  closeAnn(true); hidePop(); $('#selBar').hidden = true;
  $('#pWhat').value = p0.what || ''; $('#pTool').value = p0.tool || ''; $('#pAud').value = p0.aud || ''; $('#pExt').value = p0.ext || ''; $('#pDomQ').value = '';
  renderPosSeg('#pTo', POS_TO.map(v => [v, TNAME[v] || v]), 'to');
  renderPosSeg('#pStart', POS_START.map(v => [v, v]), 'start', p0.start || '');
  renderPosDoms();
  $('#pNote').textContent = root.pos ? '改哪项都行，空着的不写进提示词' : '没认出来，填几项就行，空着的不写进提示词';
  $('#posPop').hidden = false;
  $('#posScrim').hidden = !isNarrow();
  const pop = $('#posPop');
  pop.scrollTop = 0;
  placePosPop(anchor, true);
  const f = {what: '#pWhat', to: '#pTo button[aria-checked=true]', doms: '#pDomQ', aud: '#pAud', start: '#pStart button[aria-checked=true]'}[focusKey];
  const el = (f && $(f)) || (focusKey === 'to' ? $('#pTo button') : focusKey === 'start' ? $('#pStart button') : $('#pWhat'));
  /* 点的那项要看得见：浮层里放不下时滚到那一栏 */
  const pf = el && el.closest('.pf');
  if (pf && focusKey !== 'what' && pf.offsetTop + pf.offsetHeight > pop.clientHeight - 64) pop.scrollTop = pf.offsetTop - 12;
  if (el && !coarse()) el.focus({preventScroll: true});
}
function placePosPop(anchor, scroll) {
  const pop = $('#posPop');
  pop.style.bottom = '';
  if (isNarrow()) { pop.style.left = ''; pop.style.top = ''; pop.style.maxHeight = ''; return; }
  const a = anchor && anchor.isConnected && anchor.getClientRects().length ? anchor : $('#posRow');
  let r = a.getBoundingClientRect();
  const vh = window.innerHeight, head = ($('.top') || {offsetHeight: 0}).offsetHeight;
  /* 下面放不下整个浮层时，先把定位行滚到顶栏下面 */
  if (scroll && (r.top < head + 8 || vh - r.bottom - 16 < Math.min(pop.scrollHeight, vh - head - 120))) {
    window.scrollBy(0, r.top - head - 24);
    r = a.getBoundingClientRect();
  }
  const pw = pop.offsetWidth, vw = document.documentElement.clientWidth;
  pop.style.left = (Math.max(8, Math.min(r.left, vw - pw - 8)) + window.scrollX) + 'px';
  pop.style.top = (r.bottom + window.scrollY + 8) + 'px';
  pop.style.maxHeight = Math.max(320, vh - r.bottom - 24) + 'px';
}
function renderPosSeg(sel, opts, key, init) {
  if (init != null) posDraft[key] = init;
  const box = $(sel); box.textContent = '';
  for (const [v, lab] of opts) box.append(h('button', {type: 'button', role: 'radio', 'aria-checked': posDraft[key] === v ? 'true' : 'false', onclick: () => {
    posDraft[key] = posDraft[key] === v ? '' : v;
    renderPosSeg(sel, opts, key);
    const b = Array.from($(sel).children).find(x => x.textContent === lab); if (b) b.focus();
  }}, lab));
}
function renderPosDoms() {
  const selBox = $('#pDomSel'), list = $('#pDomList');
  selBox.textContent = ''; list.textContent = '';
  posDraft.doms.forEach((id, i) => {
    const d = domById(id); if (!d) return;
    selBox.append(h('span', {class: 'pdc' + (i ? '' : ' main')},
      i ? h('button', {type: 'button', class: 'pdn', title: '设为主领域', onclick: () => { posDraft.doms.splice(i, 1); posDraft.doms.unshift(id); renderPosDoms(); }}, d.name, h('small', null, '设为主'))
        : h('span', {class: 'pdn'}, h('small', null, '主'), d.name),
      h('button', {type: 'button', class: 'pdx', 'aria-label': '去掉' + d.name, onclick: () => { posDraft.doms.splice(i, 1); delete posDraft.groups[id]; renderPosDoms(); }}, '×')));
  });
  if (!posDraft.doms.length) selBox.append(h('span', {class: 'small'}, '还没选。最多 3 个，第一个是主领域'));
  const q = $('#pDomQ').value.trim().toLowerCase();
  for (const c of LEX.cats) {
    const ds = c.ids.map(domById).filter(d => d && (!q || (d.name + ' ' + (d.scope || '') + ' ' + c.name).toLowerCase().includes(q)));
    if (!ds.length) continue;
    const row = h('div', {class: 'pdrow'}, h('span', {class: 'pdcat'}, c.name));
    for (const d of ds) {
      const on = posDraft.doms.includes(d.id);
      row.append(h('button', {type: 'button', class: 'chip', 'data-dom': d.id, 'aria-pressed': on ? 'true' : 'false', title: d.scope || '', disabled: !on && posDraft.doms.length >= 3, onclick: () => {
        const i = posDraft.doms.indexOf(d.id);
        if (i >= 0) { posDraft.doms.splice(i, 1); delete posDraft.groups[d.id]; } else if (posDraft.doms.length < 3) posDraft.doms.push(d.id);
        renderPosDoms();
      }}, d.name));
    }
    list.append(row);
  }
  if (!list.children.length) list.append(h('p', {class: 'small'}, '词库里没有对上的细分领域，可以写在下面的「词库外」。'));
}
function submitPos() {
  if (!posDraft || busy()) return;
  const v = (sel, n) => $(sel).value.replace(/\s+/g, ' ').trim().slice(0, n);
  const doms = posDraft.doms.slice(0, 3), groups = {};
  for (const id of doms) groups[id] = (posDraft.groups[id] || []).slice(0, 4);
  const pos = {what: v('#pWhat', 40), to: posDraft.to, tool: v('#pTool', 30), doms, groups, ext: v('#pExt', 16), aud: v('#pAud', 30), start: posDraft.start};
  closePosEdit();
  applyPos(pos);
}
// 用改过的定位重写：新起一版，定位记成用户确认，不再预判。设置里定死了发给谁或领域的，跟着定位改，免得两行打架
function applyPos(pos) {
  if (!cur || busy()) return;
  const base = cur.turns[view];
  const s = Object.assign({}, base.s);
  if (pos.to && s.target !== '自动判断') s.target = pos.to;
  if ((s.doms || []).join() !== pos.doms.join() || (s.cat && (pos.doms.length || pos.ext))) { s.doms = []; s.cat = ''; }
  editing = false; diffOn = false; compareOn = false;
  view = newTurn(-1, firstMsg(cur.original, s, pos, 'user'), '改了定位', s);
  const t = cur.turns[view];
  t.pos = pos; t.posBy = 'user';
  exec(cur, view);
}
$('#posPop').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
  const id = e.target && e.target.id;
  if (e.ctrlKey || e.metaKey || /^(pWhat|pTool|pAud|pExt)$/.test(id)) { e.preventDefault(); e.stopPropagation(); submitPos(); return; }
  if (id === 'pDomQ') { e.preventDefault(); const b = $('#pDomList .chip:not([disabled])'); if (b) b.click(); }
});
$('#pDomQ').addEventListener('input', () => { if (posDraft) renderPosDoms(); });
$('#pGo').onclick = submitPos;
$('#pCancel').onclick = () => closePosEdit(true);
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => {
  const p = $('#posPop');
  if (p.hidden || !isNarrow()) return;
  p.style.bottom = Math.max(0, Math.round(window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop)) + 'px';
});
window.addEventListener('resize', () => { if (!$('#posPop').hidden && !isNarrow()) placePosPop(posFrom); });
$('#sPos').addEventListener('change', () => { cfg.pos = $('#sPos').checked; save('cfg', cfg); });
$('#sWeb').addEventListener('change', () => { cfg.web = $('#sWeb').checked; save('cfg', cfg); });

/* 词库里标「不好」：存本地；在 claude.ai 里也写进页面数据库，写不进就只存本地，不报错 */
function badId(k) { let x = 2166136261; for (let i = 0; i < k.length; i++) { x ^= k.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return 'b' + x.toString(36) + k.length.toString(36); }
function badPush(k) {
  if (!fbDb) return;
  const session = fbSession, ts = lexbad[k], i = k.indexOf('|');
  const ref = fbDb.collection('publicFeedback/' + fbUid + '/lexbad').doc(badId(k));
  Promise.resolve().then(() => session !== fbSession ? null : ts ? ref.set({k, dom: k.slice(0, i), t: k.slice(i + 1), ts, ver: APP_VER}) : ref.delete())
    .then(() => { if (session !== fbSession) return; if (ts) lexbadUp[k] = ts; else delete lexbadUp[k]; save('lexbadup', lexbadUp); }).catch(() => {});
}
function badSync() {
  if (!fbDb) return;
  let n = 0;
  for (const k in lexbad) if (lexbadUp[k] !== lexbad[k] && n++ < 200) badPush(k);
  for (const k in lexbadUp) if (!lexbad[k] && n++ < 200) badPush(k);
}
function toggleBad(x) {
  const k = x.dom + '|' + x.t;
  if (lexbad[k]) delete lexbad[k]; else lexbad[k] = Date.now();
  save('lexbad', lexbad);
  badPush(k);
  return !!lexbad[k];
}
// 导出批注时带上标了「不好」的词：领域、叫法、中文、解释都写全，方便逐条看
function lexbadList() {
  return Object.keys(lexbad).map(k => {
    const i = k.indexOf('|'), dom = k.slice(0, i), t = k.slice(i + 1);
    const x = LEXALL.find(y => y.dom === dom && y.t === t);
    return {dom, domName: x ? x.dn : '', group: x ? x.g : '', t, zh: x ? x.zh : '', def: x ? x.d : '', isNew: !!(x && x.nw), ts: lexbad[k]};
  }).sort((a, b) => b.ts - a.ts);
}

// 推荐词的索引要扫一遍全部词条（几千条）：页面空下来时先建好，免得第一次打字卡一下
if (window.requestIdleCallback) window.requestIdleCallback(() => sugIndex(), {timeout: 5000}); else setTimeout(() => sugIndex(), 1500);


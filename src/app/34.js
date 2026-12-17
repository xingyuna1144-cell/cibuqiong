/* ---------- 数据导出导入 ---------- */
function renderExLib() {
  const ul = $('#exList'); ul.textContent = '';
  const act = new Set(exActive().map(x => x.id));
  for (const x of exlib.slice().sort((a, b) => b.ts - a.ts).concat(BUILTIN_EX)) {
    const off = x.builtin && !!exoff[x.id];
    ul.append(h('li', {class: act.has(x.id) ? '' : 'off', 'data-k': x.id},
      h('div', {class: 'eh'}, h('span', {class: 'src'}, x.builtin ? '内置 · ' + x.tab : '我加的 · ' + when(x.ts)),
        x.builtin ? h('button', {type: 'button', class: 'link', onclick: () => { if (exoff[x.id]) delete exoff[x.id]; else exoff[x.id] = 1; save('exoff', exoff); renderExLib(); }}, off ? '启用' : '停用')
          : h('button', {type: 'button', class: 'link', onclick: () => { exlib = exlib.filter(y => y.id !== x.id); save('exlib', exlib); renderExLib(); if (cur) render(); }}, '删除')),
      h('div', {class: 'eo'}, '原话：' + x.original),
      h('div', {class: 'er'}, x.prompt)));
  }
}
function toggleExLib() {
  const t = curT();
  if (!t || !t.parsed || t.state !== 'done') return;
  const pr = t.parsed.prompt, i = exlib.findIndex(x => x.prompt === pr);
  if (i >= 0) { exlib.splice(i, 1); toast('已从范例库拿掉'); }
  else { exlib.unshift({id: 'u' + rid(), original: cur.original.slice(0, 600), prompt: pr.slice(0, 2000), ts: Date.now()}); if (exlib.length > 30) exlib.length = 30; toast('已进范例库，以后改写照着它的高度来'); }
  save('exlib', exlib); render();
}
$('#openEx').onclick = () => { renderExLib(); openDrawer('dEx'); };
$('#exBtn').onclick = toggleExLib;
function exportData() {
  return JSON.stringify({app: 'cibuqiong', v: 5, ts: Date.now(), records, words: wordbook, fills: fillMem, trials, ui, feedback, presets, lexbad, cards, exlib, exoff, cfg: {tier: cfg.tier, theme: cfg.theme, bg: cfg.bg, pref: cfg.pref, prefs: cfg.prefs, pos: cfg.pos !== false}});
}
function dataMsg(msg, good) { const o = $('#dataOut'); o.textContent = msg; o.className = 'status' + (good === true ? ' good' : good === false ? ' bad' : ''); }
function importData(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { dataMsg('读不懂这份数据，确认是词不穷（或巨野）导出的内容。', false); return; }
  if (!d || (d.app !== 'cibuqiong' && d.app !== 'juye') || !(Array.isArray(d.records) || Array.isArray(d.feedback))) { dataMsg('这不是词不穷导出的数据。', false); return; }
  const byId = {};
  for (const r of records) byId[r.id] = r;
  let added = 0;
  for (const r of d.records || []) {
    if (!r || !r.id || !Array.isArray(r.turns) || typeof r.original !== 'string') continue;
    if (!byId[r.id]) added++;
    if (!byId[r.id] || (r.ts || 0) >= (byId[r.id].ts || 0)) byId[r.id] = r;
  }
  records = Object.values(byId).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 80);
  let wn = 0;
  if (d.words && typeof d.words === 'object') for (const k in d.words) { const w = d.words[k]; if (!w || typeof w !== 'object') continue; if (!wordbook[k]) wn++; if (!wordbook[k] || (w.ts || 0) > (wordbook[k].ts || 0)) wordbook[k] = w; }
  if (d.fills && typeof d.fills === 'object') for (const k in d.fills) if (fillMem[k] == null && typeof d.fills[k] === 'string') fillMem[k] = d.fills[k];
  if (d.trials) for (const k of ['new', 'raw', 'tie']) trials[k] = Math.max(trials[k] || 0, +(k === 'new' && d.trials.new == null ? d.trials.juye : d.trials[k]) || 0);
  if (d.cfg) {
    if (!cfg.bg && typeof d.cfg.bg === 'string') cfg.bg = d.cfg.bg;
    const ps = Array.isArray(d.cfg.prefs) ? d.cfg.prefs : typeof d.cfg.pref === 'string' ? d.cfg.pref.split('\n').map(t => ({t: t.trim(), on: true})) : [];
    for (const p of ps) if (p && typeof p.t === 'string' && p.t.trim() && !cfg.prefs.some(x => x.t === p.t.trim())) cfg.prefs.push({t: p.t.trim().slice(0, 200), on: p.on !== false, src: typeof p.src === 'string' ? p.src : undefined});
    syncPref();
  }
  if (Array.isArray(d.presets)) for (const p of d.presets) if (p && p.name && p.s && !presets.some(x => x.name === p.name) && presets.length < 8) presets.push(p);
  save('presets', presets);
  let cn = 0;
  if (Array.isArray(d.cards)) {
    for (const c of d.cards) {
      if (!c || typeof c.id !== 'string' || typeof c.text !== 'string') continue;
      const v = {id: c.id.slice(0, 40), name: String(c.name || '').slice(0, 16), text: c.text.slice(0, 600), ts: +c.ts || Date.now()}, k = cards.findIndex(x => x.id === v.id);
      if (k >= 0) { if (v.ts > (cards[k].ts || 0)) cards[k] = v; }
      else if (cards.length < CARD_MAX) { cards.push(v); cn++; }
    }
    save('cards', cards);
  }
  // 范例库：只收原话和提示词都在的，按提示词去重，长度和条数照「进范例库」的规矩；停用的内置范例取并集
  let en = 0;
  if (Array.isArray(d.exlib)) {
    const had = new Set(exlib.map(x => x.id)), seen = new Set(exlib.map(x => x.prompt));
    for (const x of d.exlib) {
      if (!x || typeof x.original !== 'string' || typeof x.prompt !== 'string' || !x.original.trim() || !x.prompt.trim()) continue;
      const v = {id: typeof x.id === 'string' && /^u[\w-]{1,40}$/.test(x.id) && !had.has(x.id) ? x.id : 'u' + rid(), original: x.original.slice(0, 600), prompt: x.prompt.slice(0, 2000), ts: +x.ts || Date.now()};
      if (seen.has(v.prompt)) continue;
      seen.add(v.prompt); exlib.push(v);
    }
    exlib.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    if (exlib.length > 30) exlib.length = 30;
    en = exlib.filter(x => !had.has(x.id)).length;
    if (en) save('exlib', exlib);
  }
  if (d.exoff && typeof d.exoff === 'object' && !Array.isArray(d.exoff)) {
    let on = 0;
    for (const k in d.exoff) if (d.exoff[k] && !exoff[k] && BUILTIN_EX.some(b => b.id === k)) { exoff[k] = 1; on++; }
    if (on) save('exoff', exoff);
  }
  let bn = 0;
  const bads = Array.isArray(d.lexbad) ? d.lexbad.map(x => x && typeof x.dom === 'string' && typeof x.t === 'string' ? [x.dom + '|' + x.t, +x.ts || Date.now()] : null) : d.lexbad && typeof d.lexbad === 'object' ? Object.keys(d.lexbad).map(k => [k, +d.lexbad[k] || Date.now()]) : [];
  for (const b of bads) if (b && b[0].indexOf('|') > 0 && b[0].length < 300 && !lexbad[b[0]]) { lexbad[b[0]] = b[1]; bn++; badPush(b[0]); }
  if (bn) save('lexbad', lexbad);
  let fn = 0;
  if (Array.isArray(d.feedback)) {
    const byF = {};
    for (const r of feedback) byF[r.id] = r;
    for (const r of d.feedback) {
      if (!r || !r.id || !Array.isArray(r.marks)) continue;
      if (!byF[r.id]) fn++;
      if (!byF[r.id] || (r.ts || 0) > (byF[r.id].ts || 0)) byF[r.id] = r;
    }
    feedback = Object.values(byF).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, FB_MAX);
  }
  save('records', records); save('words', wordbook); save('fills', fillMem); save('trials', trials); save('cfg', cfg); save('feedback', feedback);
  dataMsg('导入好了：新增 ' + added + ' 条记录、' + wn + ' 个词' + (fn ? '、' + fn + ' 组批注' : '') + (cn ? '、' + cn + ' 张档案' : '') + (en ? '、' + en + ' 条范例' : '') + (bn ? '、' + bn + ' 个标了不好的词' : '') + '。', true);
  renderSettings(); renderOptions(); render();
}
function download(text, stem) {
  try {
    const url = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
    const d = new Date(), name = stem + '-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json';
    const a = h('a', {href: url, download: name}); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch (e) { return false; }
}
$('#expFile').onclick = () => {
  if (download(exportData(), '词不穷数据')) dataMsg('已开始下载。没看到文件的话，用「复制数据」，再存进记事本。');
  else dataMsg('这里不能下载文件，用「复制数据」。', false);
};
$('#expFb').onclick = () => {
  const bad = lexbadList();
  if (!feedback.length && !bad.length) { dataMsg('还没有批注，也没有标「不好」的词。在改写结果上点一句不满意的话写下为什么，或在词库里点「不好」。'); return; }
  const text = JSON.stringify({app: 'cibuqiong', kind: 'feedback', v: 2, ts: Date.now(), feedback, lexbad: bad}, null, 1);
  if (download(text, '词不穷批注')) dataMsg('已开始下载，共 ' + feedback.length + ' 组批注' + (bad.length ? '、' + bad.length + ' 个标了不好的词' : '') + '。');
  else writeClip(text).then(ok => dataMsg(ok ? '这里不能下载文件，已复制，存进记事本。' : '这里不能下载文件，也没能复制。', ok));
};
$('#expCopy').onclick = async () => { const ok = await writeClip(exportData()); dataMsg(ok ? '已复制。存进记事本，换浏览器时用「粘贴导入」。' : '复制失败。', ok); };
$('#impFile').onclick = () => $('#impInput').click();
$('#impInput').onchange = async () => { const f = $('#impInput').files[0]; if (!f) return; try { importData(await f.text()); } catch (e) { dataMsg('读不了这个文件。', false); } $('#impInput').value = ''; };
$('#impPaste').onclick = () => { $('#impBox').hidden = !$('#impBox').hidden; if (!$('#impBox').hidden) $('#impText').focus(); };
$('#impGo').onclick = () => { const v = $('#impText').value.trim(); if (v) { importData(v); $('#impText').value = ''; $('#impBox').hidden = true; } };
// 同时开着几个标签页时：别的页存了什么，这里就换成那一份（格式不对的不收），开着的抽屉、正开着的那条记录也跟着换。
// 不然这一页下次整份写回时，会把别的页刚存的记录、批注、词、档案、Key 冲掉。只有两页几乎同时存同一样东西时，才是后存的算
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
// 跟着重画时焦点别掉到页面最外面（键盘和读屏的人会找不到自己在哪）：记下焦点在哪一项（data-k、data-v 或 id）的第几个控件、光标在哪，
// 重画完放回去，那一项还留在屏幕上原来的高度；那一项没了，就放到原来位置上的那个控件
const CTL = 'button, input, select, textarea, a[href], [tabindex]';
const ctls = el => [...el.querySelectorAll(CTL)];
const shown = e => !e.disabled && e.getClientRects().length > 0;
function keepFocus(box, redraw, full) {
  const a = document.activeElement;
  if (!box || !a || a === box || !box.contains(a)) { redraw(); return; }
  const item = a.closest('[data-k], [data-v]');
  const attr = item && box.contains(item) ? (item.hasAttribute('data-k') ? 'data-k' : 'data-v') : '';
  const val = attr ? item.getAttribute(attr) : '', n = attr ? ctls(item).indexOf(a) : -1;
  const host = attr && item.parentElement ? item.parentElement.closest('[id]') : null, hostId = host ? host.id : '';
  const id = a.id, at = ctls(box).filter(shown).indexOf(a), top = a.getBoundingClientRect().top;
  const sel = typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd] : null;
  redraw();
  if (document.activeElement === a && a.isConnected) return;
  if (full) full();
  let el = id ? document.getElementById(id) : null;
  if (!el && attr) {
    const it = [...((hostId && document.getElementById(hostId)) || box).querySelectorAll('[' + attr + ']')].find(e => e.getAttribute(attr) === val);
    if (it) el = n < 0 ? it : ctls(it)[n] || null;
  }
  if (!el || !box.contains(el) || !shown(el)) { const all = ctls(box).filter(shown); el = all[Math.min(Math.max(at, 0), all.length - 1)] || null; }
  if (!el) { const d = box.closest('[role=dialog]'); el = d ? ctls(d).find(shown) || null : null; }
  if (!el) return;
  el.focus({preventScroll: true});
  if (sel && typeof el.selectionStart === 'number') try { el.setSelectionRange(sel[0], sel[1]); } catch (_) {}
  const dy = el.getBoundingClientRect().top - top;
  if (!dy) return;
  let s = el.parentElement;
  while (s && s !== document.body && !(s.scrollHeight > s.clientHeight && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
  (s && s !== document.body ? s : document.scrollingElement).scrollTop += dy;
}
const optBox = () => $('#pills').parentElement;
const redrawCur = () => { if (cur) keepFocus($('#result'), render); };
// 这一页正开着的那条记录，别的页刚改过（收藏、加了一版、批注、贴的材料、填的空）：这一页手上那份跟着换成存着的。
// 不然这一页下次存它（打字、填空、收藏都会存）时，会拿手上的旧版整份写回去，把别的页的改动冲掉。
// 这一页还没存的东西不动：正在跑的那一版、出错的那一版、正在打的材料和填空（四百毫秒后就存）。
// 批注框开着也照换：框里正在写的那条还没进批注，记下时加在换来的那一份后面
function syncCur(v) {
  const s = cur && v.find(r => r && r.id === cur.id);
  if (!s || !Array.isArray(s.turns) || JSON.stringify(s) === JSON.stringify(lite(cur))) return;
  const vt = cur.turns[view], before = vt ? JSON.stringify([vt.fills, vt.attText]) : '';
  const typing = !!fillT;
  // 先按 tid 对；对不上才按内容找（旧记录两页各自补的 tid 不一样）。按内容找时，跳过已经对上的，也跳过 tid 在存着的那份里的：
  // 两版内容一模一样时（按批注改出来和原来一字不差），新的一版照样加上，不会并进旧的那版
  const tids = new Set(s.turns.map(x => x && x.tid).filter(Boolean)), used = new Set();
  cur.fav = !!s.fav;
  for (const st of s.turns) {
    if (!st || typeof st.raw !== 'string') continue;
    const t = cur.turns.find(x => x.tid === st.tid) || cur.turns.find(x => x.state === 'done' && x.raw === st.raw && !tids.has(x.tid) && !used.has(x));
    if (!t) {
      const n = turnFrom(s, st), pt = st.parent >= 0 ? s.turns[st.parent] : null;
      n.parent = pt ? cur.turns.findIndex(x => x.tid === pt.tid) : -1;
      cur.turns.push(n); used.add(n);
      continue;
    }
    used.add(t);
    if (t.state !== 'done') continue;
    if (st.tid) t.tid = st.tid;
    t.marks = Array.isArray(st.marks) ? st.marks : [];
    if (!typing) { t.fills = isObj(st.fills) ? st.fills : {}; t.attText = st.attText || ''; t.revRes = st.revRes || ''; t.revBack = st.revBack || ''; }
    t.pos = cleanPos(st.pos); t.posBy = st.posBy === 'user' ? 'user' : 'ai'; t.posFail = !!st.posFail;
    if (st.label) t.label = st.label;
    if (st.raw && st.raw !== t.raw) { t.raw = st.raw; t.parsed = parse(st.raw); if (st.warn === 'stopped') t.parsed.warn = 'stopped'; }
  }
  // 看着的那一版材料、填空变了（只有这一页没有待存的时候才会换）：那两处重画，焦点和光标留在原处
  const at = $('#attText'), sel = document.activeElement === at ? [at.selectionStart, at.selectionEnd] : null;
  const moved = !!vt && JSON.stringify([vt.fills, vt.attText]) !== before;
  if (moved) { delete at.dataset.turn; delete $('#out').dataset.sig; }
  redrawCur();
  if (moved && sel) { $('#attBox').open = true; at.focus({preventScroll: true}); try { at.setSelectionRange(sel[0], sel[1]); } catch (_) {} }
}
const SYNC = {
  records: v => {
    if (!Array.isArray(v)) return;
    // 别的页清空了全部记录（只有清空会存一份空的）：这一页开着的那条也算清掉了
    if (!v.length) dropCur();
    records = v;
    syncCur(v);
    if (!$('#dHist').hidden) keepFocus($('#dHist'), renderHist);
    if (!cur) keepFocus($('#recent'), renderIntroRecent);
  },
  words: v => {
    if (!isObj(v)) return;
    wordbook = v;
    if (!$('#dWords').hidden && !$('#mineMain').hidden && !$('#wMain').hidden) keepFocus($('#wMain'), renderWordList);
    if (!cur) keepFocus($('#recent'), renderIntroRecent);
  },
  fills: v => { if (isObj(v)) fillMem = v; },
  feedback: v => { if (Array.isArray(v)) feedback = v; },
  cards: v => {
    if (!Array.isArray(v)) return;
    // 这一页正在改的那张比存着的新（每打一个字就更新时间，存要等一会儿）：留这一页的，别的照存着的
    const mine = {};
    for (const c of cards) mine[c.id] = c;
    let kept = false;
    cards = v.filter(c => c && typeof c.id === 'string' && typeof c.text === 'string')
      .map(c => { const m = mine[c.id]; if (m && (m.ts || 0) > (c.ts || 0)) { kept = true; return m; } return c; }).slice(0, CARD_MAX);
    if (ui.card && ui.card !== CARD_AUTO && !cards.some(c => c.id === ui.card)) ui.card = '';
    if (!$('#dCards').hidden) keepFocus($('#dCards'), renderCards);
    keepFocus(optBox(), renderOptions);
    // 留了这一页更新的那张：再存一次，存着的也是新的（两页都按「新的算」合过一遍以后就不再来回存）
    if (kept) saveCardsSoon();
  },
  presets: v => { if (!Array.isArray(v)) return; presets = v.filter(p => p && p.name && p.s); keepFocus(optBox(), renderOptions); },
  lexbad: v => {
    if (!isObj(v)) return;
    lexbad = v;
    // 只改画着的每一条「不好」的样子，不整张重画：焦点、读到哪都不动；还没画出来的，画的时候按新的来
    for (const el of $$('#lList > .lx')) {
      const on = !!lexbad[el.dataset.k], b = el.querySelector('.badb');
      el.classList.toggle('bad', on);
      if (b) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? '已标不好' : '不好'; }
    }
    syncLexHead();
  },
  trials: v => { if (isObj(v)) trials = Object.assign({new: 0, raw: 0, tie: 0}, v); },
  exlib: v => { if (!Array.isArray(v)) return; exlib = v.filter(x => x && x.original && x.prompt); if (!$('#dEx').hidden) keepFocus($('#dEx'), renderExLib); redrawCur(); },
  exoff: v => { if (!isObj(v)) return; exoff = v; if (!$('#dEx').hidden) keepFocus($('#dEx'), renderExLib); },
  cfg: v => {
    if (!isObj(v)) return;
    const was = JSON.stringify(cfg), prov0 = cfg.provider;
    Object.assign(cfg, v);
    // 别的版本的页面存了这一版不认识的服务商：这一页接着用自己原来那家（不然设置页画不出来，改写也用不了）；
    // 存着的那家记下来，这一页以后存设置时照原样写回去，等他在这一页自己选了一家才换（04.js 的 provKeep）
    if (cfg.provider && cfg.provider !== 'claude' && !PRESETS[cfg.provider]) { provKeep = cfg.provider; cfg.provider = prov0; }
    else provKeep = '';
    if (!isObj(cfg.p)) cfg.p = {};
    if (!Array.isArray(cfg.prefs)) cfg.prefs = [];
    if (typeof cfg.pos !== 'boolean') cfg.pos = true;
    syncPref(); applyTheme(); syncRoute();
    // 设置开着就按新的重画（测试连接那一行留着），免得之后按这里表单里的旧 Key 存回去。
    // 只有他正在打、还没存的那一格（和存着的不一样）留着他打的字；「我的背景」每打一个字就存，没存的只有首尾的空格，
    // 另一页改了它就跟另一页的。服务商换了的话整张表跟着换
    if (!$('#dSet').hidden && JSON.stringify(cfg) !== was) {
      const o = $('#sTestOut'), keep = o.textContent, cls = o.className, a = document.activeElement;
      const old = JSON.parse(was), opk = $('#sProv').value, op = Object.assign({}, PRESETS[opk], (old.p || {})[opk] || {});
      const stored = {sBase: op.base || '', sModel: op.model || '', sKey: op.key || '', sBg: old.bg || ''};
      const typed = a && a.id in stored && a.value !== stored[a.id] && (a.id !== 'sBg' || (cfg.bg || '') === stored.sBg) ? [a.id, a.value, a.selectionStart, a.selectionEnd] : null;
      keepFocus($('#dSet'), renderSettings);
      o.textContent = keep; o.className = cls;
      if (typed && cfg.provider === prov0 && $('#sProv').value === opk) { const f = $('#' + typed[0]); f.value = typed[1]; try { f.setSelectionRange(typed[2], typed[3]); } catch (_) {} }
    }
  },
};
window.addEventListener('storage', e => {
  if (!e.key || !e.key.startsWith(NS) || e.newValue == null) return;
  const f = SYNC[e.key.slice(NS.length)];
  if (!f) return;
  try { f(JSON.parse(e.newValue)); } catch (_) {}
});

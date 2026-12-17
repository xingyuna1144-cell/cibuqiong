/* ---------- 记录、词本 ---------- */
function learn(words, original, prompt) {
  const now = Date.now();
  for (const w of words) {
    const o = wordbook[w.term] || {def: '', en: '', n: 0, ts: now, src: original};
    o.def = w.def || o.def; o.en = w.en || o.en || ''; o.n = (o.n || 0) + 1; o.ts = now; o.src = original; o.ctx = (prompt || '').slice(0, 140);
    wordbook[w.term] = o;
  }
  const keys = Object.keys(wordbook);
  if (keys.length > 500) keys.sort((a, b) => wordbook[a].ts - wordbook[b].ts).slice(0, keys.length - 500).forEach(k => delete wordbook[k]);
  save('words', wordbook);
}
function lite(sess) {
  const keep = [], map = {};
  sess.turns.forEach((t, i) => { if (t.state === 'done' && t.raw) { map[i] = keep.length; keep.push(t); } });
  return {id: sess.id, ts: sess.ts, original: sess.original, fav: !!sess.fav,
    turns: keep.map(t => ({tid: t.tid, marks: t.marks && t.marks.length ? t.marks : undefined, fromMarks: t.fromMarks || undefined, kind: t.kind || undefined, searched: t.searched || undefined, model: t.model || undefined, user: t.user, raw: t.raw, label: t.label, parent: t.parent >= 0 && map[t.parent] != null ? map[t.parent] : -1, s: t.s, fills: t.fills, attText: t.attText || undefined, revRes: t.revRes ? t.revRes.slice(0, 20000) : undefined, revBack: t.revBack ? t.revBack.slice(0, 20000) : undefined, warn: t.parsed && t.parsed.warn === 'stopped' ? 'stopped' : undefined, pos: t.pos || undefined, posBy: t.pos ? t.posBy || 'ai' : undefined, posFail: !t.pos && t.posFail ? true : undefined}))};
}
function persist(sess) {
  sess = sess || cur;
  if (!sess || sess.dropped) return;
  const l = lite(sess);
  if (!l.turns.length) return;
  records = [l].concat(records.filter(r => r.id !== sess.id)).slice(0, 80);
  save('records', records);
}
// 全部记录被清空了（这一页或别的页清的）：开着的那条存过的也算清掉了，以后不再存回去（跑完的、停下的、贴的材料都不存）；
// 没在跑就关掉，回到开头；正在跑（改写、试跑）就等跑完再关
function dropCur() {
  if (!cur || !records.some(r => r && r.id === cur.id)) return;
  cur.dropped = true;
  closeDropped();
}
function closeDropped() {
  if (!cur || !cur.dropped || busy()) return;
  const a = document.activeElement;
  closeAnn(); cur = null; render();
  if (a && a !== document.body && !a.getClientRects().length) $('#input').focus({preventScroll: true});
}
let fillT = 0;
function saveFillsSoon() { clearTimeout(fillT); fillT = setTimeout(() => { fillT = 0; save('fills', fillMem); if (cur) persist(cur); }, 400); }
function legacyS(r, t) {
  const st = r.settings || {};
  return t.s || {target: st.target || '自动判断', level: st.level || '野', len: '精炼', verify: !!t.verify, outLang: st.outLang || '跟随原文'};
}
// 存着的一版还原成页面上用的样子（打开记录、别的页加了一版时都用）
function turnFrom(r, t) {
  const parsed = parse(t.raw);
  if (t.warn === 'stopped') parsed.warn = 'stopped';
  return {tid: t.tid || rid(), kind: t.kind || '', searched: t.searched || 0, model: t.model || '', marks: t.marks || [], fromMarks: t.fromMarks || '', user: t.user, raw: t.raw, label: t.label || '', parent: t.parent, s: legacyS(r, t), state: 'done', parsed, err: null, fills: t.fills || {}, attText: t.attText || '', revRes: t.revRes || '', revBack: t.revBack || '', pos: cleanPos(t.pos), posBy: t.posBy === 'user' ? 'user' : 'ai', posFail: !!t.posFail};
}
function restore(r) {
  stopAll();
  cur = {id: r.id, ts: r.ts, original: r.original, fav: !!r.fav, turns: r.turns.map(t => turnFrom(r, t))};
  closeAnn(); view = cur.turns.length - 1; compareOn = false; editing = false; diffOn = false;
  $('#input').value = r.original; autoGrow(); renderLive();
  $('#keycard').hidden = true;
  closeAll(); render();
  setTimeout(() => $('#work').scrollIntoView({block: 'start'}), 30);
}
function when(ts) {
  const d = new Date(ts), n = new Date();
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return d.toDateString() === n.toDateString() ? '今天 ' + hm : (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
}
let histTab = 'all';
function renderHist() {
  const q = $('#hSearch').value.trim().toLowerCase();
  const ul = $('#hList'); ul.textContent = '';
  const list = records.filter(r => (histTab === 'all' || r.fav) && (!q || r.original.toLowerCase().includes(q) || r.turns.some(t => (t.raw || '').toLowerCase().includes(q))));
  for (const r of list) {
    const last = r.turns[r.turns.length - 1];
    const p = last ? parse(last.raw) : null;
    const s = last ? legacyS(r, last) : {};
    const star = h('button', {type: 'button', class: 'ib star', 'aria-pressed': r.fav ? 'true' : 'false', 'aria-label': r.fav ? '取消收藏' : '收藏'});
    star.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
    star.onclick = () => { r.fav = !r.fav; if (cur && cur.id === r.id) cur.fav = r.fav; save('records', records); renderHist(); if (cur) render(); };
    ul.append(h('li', {'data-k': r.id}, h('button', {type: 'button', class: 'rec', onclick: () => restore(r)},
      h('span', {class: 't'}, r.original),
      p && p.prompt ? h('span', {class: 'p'}, p.prompt.split('\n')[0]) : null,
      h('span', {class: 'm'}, [when(r.ts), p && p.type ? TNAME[p.type] || p.type : '', s.level, r.turns.length > 1 ? r.turns.length + ' 版' : ''].filter(Boolean).join(' · '))), star));
  }
  const e = $('#hEmpty');
  e.hidden = list.length > 0;
  e.textContent = q ? '没有搜到。' : histTab === 'fav' ? '在结果卡上点收藏，常用的就留在这里。' : '还没有记录。改写过的每一句都会留在这里。';
  $('#hAll').setAttribute('aria-selected', histTab === 'all'); $('#hFav').setAttribute('aria-selected', histTab === 'fav');
}
function renderWordList(hl) {
  const q = $('#wSearch').value.trim().toLowerCase();
  const box = $('#wList'); box.textContent = '';
  const keys = Object.keys(wordbook).filter(k => !q || k.toLowerCase().includes(q) || (wordbook[k].def || '').toLowerCase().includes(q) || (wordbook[k].en || '').toLowerCase().includes(q)).sort((a, b) => wordbook[b].ts - wordbook[a].ts);
  for (const k of keys) {
    const o = wordbook[k];
    const d = h('div', {class: 'wd'}, h('b', null, k), o.en ? h('span', {class: 'en'}, o.en) : null, h('p', null, o.def), h('small', null, (o.src ? '出自：' + o.src + ' · ' : '') + (o.n ? '见过 ' + o.n + ' 次' : '从词库收进来') + (o.known ? ' · 已记住' : '')));
    if (k === hl) { d.style.background = 'var(--term-wash)'; setTimeout(() => d.scrollIntoView({block: 'center'}), 30); }
    box.append(d);
  }
  $('#wEmpty').hidden = Object.keys(wordbook).length > 0;
  if (!Object.keys(wordbook).length) $('#wEmpty').textContent = '改写时遇到的行内词会收在这里。';
  else if (!keys.length) { $('#wEmpty').hidden = false; $('#wEmpty').textContent = '没有搜到。'; }
  $('#wReview').disabled = !Object.keys(wordbook).length;
  $('#wCopyAll').disabled = !Object.keys(wordbook).length;
}
function setWTab(tab) {
  $('#wtLex').setAttribute('aria-selected', tab === 'lex' ? 'true' : 'false'); $('#wtMine').setAttribute('aria-selected', tab === 'mine' ? 'true' : 'false');
  $('#lexMain').hidden = tab !== 'lex'; $('#mineMain').hidden = tab !== 'mine';
}
function openWords(hl) { setWTab('mine'); $('#wMain').hidden = false; $('#wRev').hidden = true; $('#wSearch').value = ''; renderWordList(hl); openDrawer('dWords'); }
let lexDom = '';
function openLex() {
  const g = lexPick(LEX, $('#input').value, ui.target, '', {doms: ui.doms, cat: ui.cat})[0];
  if (g && $('#input').value.trim()) lexDom = g.id;
  if (!lexDom) lexDom = LEX.domains[0].id;
  $('#lSearch').value = '';
  $('#lCollectedOnly').checked = false;
  setWTab('lex'); renderLex(); openDrawer('dWords');
  if (!window.matchMedia('(pointer:coarse)').matches) $('#lSearch').focus();
}
function lexItem(x, q) {
  const inBook = !!wordbook[x.t], bad = isBad(x.dom, x.t);
  const mark = (v, cls) => {
    const el = h('span', cls ? {class: cls} : null);
    const i = q ? v.toLowerCase().indexOf(q) : -1;
    if (i < 0) el.textContent = v; else el.append(v.slice(0, i), h('mark', null, v.substr(i, q.length)), v.slice(i + q.length));
    return el;
  };
  const el = h('div', {class: 'lx' + (bad ? ' bad' : ''), 'data-k': x.dom + '|' + x.t});
  const save1 = h('button', {type: 'button', disabled: inBook}, inBook ? '已在词本' : '收进词本');
  save1.onclick = () => { saveToBook(x); save1.textContent = '已在词本'; save1.disabled = true; };
  const badB = h('button', {type: 'button', class: 'badb', 'aria-pressed': bad ? 'true' : 'false', title: '这条不好：划掉，改写时不再发给模型。再点取消'}, bad ? '已标不好' : '不好');
  badB.onclick = () => { const on = toggleBad(x); el.classList.toggle('bad', on); badB.setAttribute('aria-pressed', on ? 'true' : 'false'); badB.textContent = on ? '已标不好' : '不好'; syncLexHead(); };
  el.append(h('div', null, h('b', null, mark(x.t)), x.zh && x.zh !== x.t ? mark(x.zh, 'zh') : null, x.nw ? h('span', {class: 'nw', title: '12 月扩充以来新加的'}, '新') : null),
    h('p', null, mark(x.d)));
  if (x.n) el.append(h('span', {class: 'nt'}, mark(x.n)));
  el.append(h('div', {class: 'acts'}, h('button', {type: 'button', onclick: () => putInInput(x)}, '放进输入框'), save1, badB));
  return el;
}
const badCount = d => Object.keys(lexbad).filter(k => k.startsWith(d.id + '|')).length;
function syncLexHead() {
  const n = Object.keys(lexbad).length;
  $('#lBadN').textContent = n ? '标了不好 ' + n + ' 条，改写时不发' : '';
  const hd = $('#lHead');
  if (hd.hidden) return;
  const d = LEX.domains.find(z => z.id === lexDom) || LEX.domains[0];
  const nw = lexNew(d), nb = badCount(d);
  hd.textContent = '';
  hd.append(h('b', null, d.name), h('span', null, lexSize(d) + ' 条' + (nw ? '，新加 ' + nw + ' 条' : '') + (nb ? '，标了不好 ' + nb + ' 条' : '')));
}
function renderLexCard(d) {
  const box = $('#lCard'), c = d.card;
  box.textContent = '';
  box.hidden = !c;
  if (!c) return;
  box.append(h('summary', null, '领域卡', h('small', null, '标准与标杆、行家在乎、常见坑')));
  const sec = (title, kids) => kids && kids.length ? box.append(h('div', {class: 'cs'}, h('h3', null, title), h('ul', null, kids))) : null;
  if (d.scope) box.append(h('p', {class: 'cscope'}, '管什么：' + d.scope));
  sec('标准与标杆', (c.std || []).map(x => h('li', null, h('b', null, x[0]), x[1] ? '：' + x[1] : '', httpUrl(x[2]) ? h('a', {class: 'src', href: httpUrl(x[2]), target: '_blank', rel: 'noopener noreferrer', title: x[2]}, '来源 ↗') : null)));
  sec('行家在乎', (c.care || []).map(x => h('li', null, x)));
  sec('常见坑', (c.pit || []).map(x => h('li', null, x)));
  sec('交付形式', (c.out || []).map(x => h('li', null, x)));
  if (c.wild) box.append(h('div', {class: 'cs'}, h('h3', null, '做到极致'), h('p', null, c.wild)));
  sec('工具', (c.tools || []).map(x => h('li', null, h('b', null, x[0]), x[1] ? '：' + x[1] : '')));
}
function renderLex() {
  const q = $('#lSearch').value.trim().toLowerCase().replace(/[–‑]/g, '-'), only = $('#lNewOnly').checked;
  const collected = $('#lCollectedOnly').checked, filtered = collected || !!q;
  const doms = $('#lDoms'), cats = $('#lCats'), list = $('#lList');
  doms.textContent = ''; cats.textContent = ''; list.textContent = '';
  $('#lexNote').textContent = q ? '' : '一共 ' + LEXN + ' 个行内叫法' + (LEXNEW ? '，标「新」的 ' + LEXNEW + ' 个是 12 月扩充以来新加的' : '') + '。点「放进输入框」把它加进你的话里，改写时会照着用；哪条不好就点「不好」，改写时不再发给模型。';
  $('#lexNote').hidden = !!q && !collected; doms.hidden = filtered; cats.hidden = filtered;
  const curD = LEX.domains.find(z => z.id === lexDom) || LEX.domains[0];
  for (const c of LEX.cats) cats.append(h('button', {type: 'button', 'aria-pressed': c.name === curD.cat ? 'true' : 'false', onclick: () => { lexDom = c.ids[0]; renderLex(); }}, c.name));
  for (const d of LEX.domains) {
    if (d.cat !== curD.cat) continue;
    const nw = lexNew(d);
    doms.append(h('button', {type: 'button', class: 'chip', 'aria-pressed': d.id === curD.id ? 'true' : 'false', title: lexSize(d) + ' 条' + (nw ? '，新加 ' + nw + ' 条' : ''), onclick: () => { lexDom = d.id; renderLex(); }}, d.name + ' ' + (only ? nw : lexSize(d))));
  }
  let shown = 0; const lq = [], job = ++lexJob;
  $('#lHead').hidden = filtered;
  if (filtered) {
    $('#lCard').hidden = true;
    const ws = q.split(/\s+/).filter(Boolean);
    const seen = new Set();
    const topic = collected && q && LEXCOLLECTED.find(x => x.topic.toLowerCase() === q)?.topic;
    const exact = x => x.t.toLowerCase() === q || x.zh.toLowerCase() === q;
    // 只有写全主题名才展开整组。词名完全相同时先显示该词。
    const selection = !collected ? LEXALL : !q || topic ? LEXCOLLECTED
      : LEXCOLLECTED.slice().sort((a, b) => Number(exact(b)) - Number(exact(a)));
    let last = '';
    for (const x of selection) {
      if (only && !x.nw) continue;
      const hay = x.hay || (x.hay = [x.t, x.zh, x.d, x.g, x.dn, x.n].join(' ').toLowerCase().replace(/[–‑]/g, '-'));
      if (topic ? x.topic !== topic : !ws.every(w => hay.includes(w))) continue;
      const key = x.t.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
      const heading = collected ? x.topic : x.dn;
      if (heading !== last) { last = heading; lq.push(() => h('h3', null, heading)); }
      lq.push(() => lexItem(x, ws.length === 1 ? ws[0] : ''));
      if (++shown >= 150 && !collected) break;
    }
    if (collected) $('#lexNote').textContent = '创作讨论中收集的词，当前显示 ' + shown + ' 条。备选表达只供查阅，改写时不会自动推荐。';
  } else {
    renderLexCard(curD);
    for (const g of curD.groups) {
      const items = only ? g.items.filter(it => it[4]) : g.items;
      if (!items.length) continue;
      lq.push(() => h('h3', null, g.g));
      for (const it of items) { lq.push(() => lexItem({t: it[0], zh: it[1] || '', d: it[2], n: it[3] || '', dom: curD.id, dn: curD.name, g: g.g, nw: !!it[4]}, '')); shown++; }
    }
  }
  lexFlush(list, lq, job);
  syncLexHead();
  $('#lEmpty').textContent = q ? '没有搜到。换个说法试试，比如用大白话描述你想要的效果。' : '这个领域这一版没有新加的词。';
  $('#lEmpty').hidden = shown > 0;
}
function putInInput(x) {
  if (cur) { if (busy()) { toast('请等本次改写结束'); return; } goHome(); }
  const inp = $('#input'), s = termLabel(x);
  const v = inp.value.replace(/\s+$/, '');
  inp.value = v ? v + (/[，。,.!！?？、；;：:]$/.test(v) ? '' : '，') + s : s;
  autoGrow(); saveDraft(); renderLive();
  if (inp.value.trim()) $('#emptyHint').hidden = true;
  toast('已放进输入框：' + s);
}
function saveToBook(x) {
  const now = Date.now();
  const o = wordbook[x.t] || {def: '', en: '', n: 0, ts: now, src: ''};
  o.def = o.def || x.d; o.en = o.en || (x.zh && x.zh !== x.t ? x.zh : ''); o.ts = now;
  wordbook[x.t] = o; save('words', wordbook);
}
let rev = null;
function startReview() {
  const keys = Object.keys(wordbook);
  const pool = keys.filter(k => !wordbook[k].known);
  const src = pool.length ? pool : keys;
  src.sort((a, b) => (wordbook[b].again ? 1 : 0) - (wordbook[a].again ? 1 : 0) || (wordbook[a].seen || 0) - (wordbook[b].seen || 0));
  rev = {q: src.slice(0, 10), i: 0, show: false, ok: 0};
  $('#wMain').hidden = true; $('#wRev').hidden = false;
  renderReview();
}
function renderReview() {
  const box = $('#wRev'); box.textContent = '';
  if (rev.i >= rev.q.length) {
    box.append(h('div', {class: 'review'}, h('div', {class: 'rt'}, '这一轮复习完了'), h('p', {class: 'rd'}, '记住 ' + rev.ok + ' 个，还要再看 ' + (rev.q.length - rev.ok) + ' 个。'),
      h('div', {class: 'ra'}, h('button', {type: 'button', class: 'primary', onclick: startReview}, '再来一轮'), h('button', {type: 'button', class: 'btn2', onclick: () => openWords()}, '回到词本'))));
    return;
  }
  const k = rev.q[rev.i], o = wordbook[k] || {};
  const card = h('div', {class: 'review'}, h('div', {class: 'prog num'}, (rev.i + 1) + ' / ' + rev.q.length), h('div', {class: 'rt'}, k));
  if (!rev.show) card.append(h('div', {class: 'ra'}, h('button', {type: 'button', class: 'primary', onclick: () => { rev.show = true; renderReview(); }}, '看解释')));
  else {
    card.append(o.en ? h('div', {class: 'ren'}, o.en) : null, h('div', {class: 'rd'}, o.def || ''), o.src ? h('div', {class: 'rs'}, '出自：' + o.src) : null,
      h('div', {class: 'ra'}, h('button', {type: 'button', class: 'primary', onclick: () => mark(k, true)}, '记住了'), h('button', {type: 'button', class: 'btn2', onclick: () => mark(k, false)}, '再看看')));
  }
  box.append(card, h('div', {class: 'wtools'}, h('button', {type: 'button', class: 'link', onclick: () => openWords()}, '结束复习')));
}
function mark(k, ok) {
  const o = wordbook[k]; if (o) { o.known = ok; o.again = !ok; o.seen = (o.seen || 0) + 1; save('words', wordbook); }
  if (ok) rev.ok++;
  rev.i++; rev.show = false; renderReview();
}


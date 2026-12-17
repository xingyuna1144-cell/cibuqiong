/* ---------- 批注：结果上点一句或选中一段，就地写哪里不满意、为什么 → 按批注重写；批注留下来当改进数据 ---------- */
const ANN_TAGS = ['多余', '改了我的意思', '说错了', '太空泛', '不够专业', '语气不对'];
const APP_VER = 'v21';
const FB_MAX = 150;
let annDraft = null, annCan = false;
const isNarrow = () => window.matchMedia('(max-width:760px)').matches;
const coarse = () => window.matchMedia('(pointer:coarse)').matches;
const curT = () => cur && cur.turns[view];
const clip = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
// 按句切：中文按 。！？；，英文按句号加空格；换行单独成段；句末的引号括号跟着前一句；【】里不切
function splitSents(text) {
  const out = [], close = '」』”’）)】》"\'';
  let buf = '', br = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') { if (buf) out.push(buf); buf = ''; br = 0; out.push('\n'); continue; }
    buf += ch;
    if (ch === '【') br++; else if (ch === '】') br = Math.max(0, br - 1);
    if (!br && ('。！？；!?;'.includes(ch) || (ch === '.' && (i + 1 >= text.length || /\s/.test(text[i + 1]))))) {
      while (i + 1 < text.length && close.includes(text[i + 1])) buf += text[++i];
      out.push(buf); buf = '';
    }
  }
  if (buf) out.push(buf);
  return out;
}
// 一条批注落在哪几句：句子包含批注的话、批注包含整句，或选中的一段跨了两句（对上开头或结尾八个字）
function sentMatch(sg, q) {
  const s = (sg || '').trim(), x = (q || '').trim();
  if (!s || !x) return false;
  if (s.includes(x) || x.includes(s)) return true;
  const k = Math.min(8, x.length);
  return k >= 4 && (s.includes(x.slice(0, k)) || s.includes(x.slice(-k)));
}
function paintMarks(t) {
  const out = $('#out');
  for (const e of out.querySelectorAll('.mk')) e.remove();
  const sgs = Array.from(out.querySelectorAll('.sg'));
  for (const sg of sgs) sg.classList.remove('on', 'cur');
  if (!annCan || !t) return;
  (t.marks || []).forEach((m, i) => {
    if (!m.q) return;
    const hit = sgs.filter(sg => sentMatch(sg.dataset.s, m.q));
    for (const sg of hit) sg.classList.add('on');
    if (hit.length) hit[hit.length - 1].append(h('span', {class: 'mk', 'aria-hidden': 'true'}, String(i + 1)));
  });
  if (annDraft && annDraft.q) for (const sg of sgs) if (sentMatch(sg.dataset.s, annDraft.q)) sg.classList.add('cur');
}
function openAnn(q, sg, rect) {
  const t = curT();
  if (!t || !t.parsed || t.state !== 'done' || busy() || !annCan) return;
  hidePop(); $('#selBar').hidden = true;
  annDraft = {q: (q || '').replace(/\s+/g, ' ').trim().slice(0, 600), tags: []}; annRet = annDraft.q;
  $('#annDock').hidden = true; document.body.classList.remove('docked');
  const qq = $('#annQuote');
  qq.textContent = annDraft.q ? '「' + annDraft.q + '」' : '整体';
  qq.className = 'apq' + (annDraft.q ? '' : ' whole');
  const ol = $('#annOld'); ol.textContent = '';
  (t.marks || []).forEach((m, i) => {
    if (!annDraft.q || !m.q || !(sentMatch(annDraft.q, m.q) || sentMatch(m.q, annDraft.q))) return;
    ol.append(h('li', null, h('span', {class: 'mk'}, String(i + 1)), h('span', {class: 'tx'}, [m.tags.join('、'), m.why].filter(Boolean).join('：')),
      h('button', {type: 'button', class: 'link', onclick: () => { const d = annDraft; delMark(m.id); if (d) openAnn(d.q, sg, rect); }}, '删除')));
  });
  ol.hidden = !ol.children.length;
  const tg = $('#annTags'); tg.textContent = '';
  for (const x of ANN_TAGS) tg.append(h('button', {type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: e => {
    if (!annDraft) return;
    const i = annDraft.tags.indexOf(x);
    if (i < 0) annDraft.tags.push(x); else annDraft.tags.splice(i, 1);
    e.currentTarget.setAttribute('aria-pressed', i < 0 ? 'true' : 'false');
  }}, x));
  $('#annWhy').value = ''; $('#annAlways').checked = false;
  $('#annNow').textContent = (t.marks || []).length ? '记下，按 ' + ((t.marks || []).length + 1) + ' 条改' : '记下并改';
  $('#annPop').hidden = false;
  $('#annScrim').hidden = !isNarrow(); annModal(isNarrow());
  placeAnn(sg, rect);
  paintMarks(t);
  if (!coarse()) $('#annWhy').focus({preventScroll: true});
}
function placeAnn(sg, rect) {
  const pop = $('#annPop');
  pop.style.bottom = '';
  if (isNarrow()) { pop.style.left = ''; pop.style.top = ''; return; }
  let r = rect, left;
  if (sg) { const rs = sg.getClientRects(); r = rs.length ? rs[rs.length - 1] : sg.getBoundingClientRect(); left = sg.getBoundingClientRect().left; }
  if (!r) r = $('#out').getBoundingClientRect();
  if (left == null) left = r.left;
  const pw = pop.offsetWidth, ph = pop.offsetHeight, vw = document.documentElement.clientWidth;
  let x = Math.max(8, Math.min(left, vw - pw - 8)) + window.scrollX;
  let y = r.bottom + window.scrollY + 10;
  if (r.bottom + ph + 18 > window.innerHeight && r.top > ph + 80) y = r.top + window.scrollY - ph - 10;
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
// 关掉：写了东西的照样记下（点到外面不丢字），Esc 才是放弃
function closeAnn(keep) {
  if ($('#annPop').hidden) { annDraft = null; return; }
  if (keep && annDraft && ($('#annWhy').value.trim() || annDraft.tags.length)) { saveMark(true); return; }
  annDraft = null;
  const back = $('#annPop').contains(document.activeElement);
  $('#annPop').hidden = true; $('#annScrim').hidden = true; annModal(false);
  const t = curT(); if (t && !$('#out').hidden) paintMarks(t);
  syncDock();
  if (back) backToSg(annRet);
}
// 有批注还没改：卡片底部的按钮不在屏幕里时，底部浮一条「按批注改」
function pendingMarks() { const t = curT(); return annCan && t && t.state === 'done' && !busy() ? (t.marks || []).length : 0; }
function rewriteByMarks() { const f = $('#rform'); if (f.requestSubmit) f.requestSubmit(); else annRewrite(); }
function syncDock() {
  const d = $('#annDock'); if (!d) return;
  const n = pendingMarks();
  let show = n > 0 && !isNarrow() && $('#annPop').hidden && !$('#result').hidden;
  if (show) { const r = $('#rgo').getBoundingClientRect(); if (r.height && r.top < window.innerHeight - 4 && r.bottom > 4) show = false; }
  if (d.hidden === show) d.hidden = !show;
  document.body.classList.toggle('docked', show);
  if (show) $('#annDockN').textContent = String(n);
}
let dockRaf = 0;
function schedDock() { if (!dockRaf) dockRaf = requestAnimationFrame(() => { dockRaf = 0; syncDock(); }); }
function saveMark(quiet) {
  const t = curT();
  if (!t || !annDraft) return false;
  const why = $('#annWhy').value.trim().slice(0, 1000);
  if (!why && !annDraft.tags.length) { if (!quiet) { toast('选一个标签，或写一句为什么'); $('#annWhy').focus(); } return false; }
  const m = {id: rid(), q: annDraft.q, tags: annDraft.tags.slice(), why, always: $('#annAlways').checked, ts: Date.now()};
  (t.marks = t.marks || []).push(m);
  annDraft = null;
  const back = $('#annPop').contains(document.activeElement);
  $('#annPop').hidden = true; $('#annScrim').hidden = true; annModal(false);
  if (m.always) addPref(m);
  persist(cur); fbRecord(cur, t); render();
  announce('记下第 ' + t.marks.length + ' 条批注');
  if (back) backToSg(m.q);
  return true;
}
function delMark(id) {
  const t = curT();
  if (!t || !t.marks || busy()) return;
  t.marks = t.marks.filter(m => m.id !== id);
  persist(cur); fbRecord(cur, t); render();
}
function focusMark(m) {
  if (!m.q) { $('#rinput').focus(); return; }
  const sg = Array.from($('#out').querySelectorAll('.sg')).find(x => sentMatch(x.dataset.s, m.q));
  if (!sg) return;
  sg.scrollIntoView({block: 'center', behavior: smooth()});
  sg.classList.remove('flash'); void sg.offsetWidth; sg.classList.add('flash');
}
function renderPend(t) {
  const ol = $('#pend'); ol.textContent = '';
  const marks = (t && t.marks) || [];
  ol.hidden = !marks.length;
  marks.forEach((m, i) => ol.append(h('li', null,
    h('span', {class: 'mk'}, String(i + 1)),
    h('button', {type: 'button', class: 'px', onclick: () => focusMark(m)}, h('span', {class: 'pq'}, m.q ? '「' + clip(m.q, 36) + '」' : '整体'), ' ' + [m.tags.join('、'), m.why].filter(Boolean).join('：') + (m.always ? '（以后都这样）' : '')),
    h('button', {type: 'button', class: 'x', title: '删掉这条批注', 'aria-label': '删掉第 ' + (i + 1) + ' 条批注', disabled: busy(), onclick: () => delMark(m.id)}, '×'))));
  const n = marks.length, go = $('#rgo');
  go.textContent = n ? (n > 1 ? '按 ' + n + ' 条批注改' : '按批注改') : '再改';
  go.className = n ? 'primary redo' : 'btn2';
  go.disabled = busy();
  $('#rinput').placeholder = n ? '和批注一起改的要求' : '还想怎么改？比如，更短一点';
}
// 「以后都这样」：原因本身就是偏好；只选了标签的，带上被点到的话
function prefLine(m) {
  const q = m.q ? '「' + clip(m.q, 30) + '」' : '';
  return (m.why || (m.tags.join('、') + (q ? '：' + q : ''))).replace(/\s*\n+\s*/g, '；').trim();
}
function addPref(m) {
  const line = prefLine(m);
  if (!line || cfg.prefs.some(p => p.t === line)) return;
  cfg.prefs.push({t: line, on: true, src: '来自批注'});
  syncPref(); save('cfg', cfg);
  toast('已记进「我的偏好」，以后每次改写都照这个来，可在设置里停用');
}
function marksMsg(marks) {
  return '按批注改：\n' + marks.map((m, i) => (i + 1) + '. ' + (m.q ? '「' + m.q + '」' : '整体') + ' → ' + (m.tags.length ? '不满意（' + m.tags.join('、') + '）' : '不满意') + (m.why ? '：' + m.why : '')).join('\n');
}
function annRewrite() {
  if (!cur || busy()) return;
  if (annDraft) saveMark(true);
  const bi = view, base = cur.turns[bi];
  if (!base || base.state !== 'done') return;
  if (!(base.marks || []).length) { toast('先点一句不满意的话，写下为什么'); return; }
  closeAnn();
  editing = false; diffOn = false;
  view = newTurn(bi, marksMsg(base.marks), '按批注改', {...base.s});
  const nt = cur.turns[view];
  nt.kind = 'ann'; nt.base = base.parsed.prompt; nt.marksUsed = base.marks.map(m => ({...m})); nt.fromMarks = base.tid;
  exec(cur, view);
}
// 选中一段：浮出「批注这段」，点了才开批注框，不抢你复制
let selQ = '', selTimer = 0;
function syncSelBar() {
  const bar = $('#selBar'), out = $('#out'), sel = getSelection();
  if (!annCan || !$('#annPop').hidden || !sel || sel.isCollapsed || !sel.rangeCount || !out.contains(sel.anchorNode) || !out.contains(sel.focusNode)) { bar.hidden = true; return; }
  const q = sel.toString().replace(/\s+/g, ' ').trim();
  if (q.length < 2) { bar.hidden = true; return; }
  selQ = q.slice(0, 600);
  const r = sel.getRangeAt(0).getBoundingClientRect();
  bar.hidden = false;
  const bw = bar.offsetWidth, bh = bar.offsetHeight, vw = document.documentElement.clientWidth;
  const x = Math.max(8, Math.min(r.left + r.width / 2 - bw / 2, vw - bw - 8)) + window.scrollX;
  let y = coarse() || r.top - bh - 10 < 64 ? r.bottom + 10 : r.top - bh - 8;
  bar.style.left = x + 'px'; bar.style.top = (y + window.scrollY) + 'px';
}
// 改进数据：每个被批注的版本一行，记原话、设置、改前、批注、改后，以及改后那版有没有被复制走
function fbRecord(sess, t) {
  if (sess && sess.dropped) return;
  if (!t.tid) t.tid = rid();
  const i = feedback.findIndex(r => r.id === t.tid);
  const marks = (t.marks || []).map(m => ({q: m.q, tags: m.tags, why: m.why, always: !!m.always, ts: m.ts}));
  if (!marks.length) {
    if (i >= 0) { feedback.splice(i, 1); save('feedback', feedback); fbPush({id: t.tid, gone: true, ts: Date.now()}); }
    return;
  }
  const p = t.parsed || {}, s = t.s || {}, old = i >= 0 ? feedback[i] : null;
  const row = {id: t.tid, ts: Date.now(), ver: APP_VER, rec: sess.id, original: (sess.original || '').slice(0, 4000),
    s: {target: s.target || '', level: s.level || '', verify: !!s.verify, outLang: s.outLang || '', doms: s.doms || [], cat: s.cat || '', card: s.card ? {id: s.card.id || '', name: s.card.name || '', text: s.card.text || '', auto: !!s.card.auto} : null, concise: !!s.concise},
    type: p.type || '', model: t.model || '', before: (p.prompt || '').slice(0, 6000), marks,
    after: old ? old.after || '' : '', n: old ? old.n || 0 : 0, copied: old ? !!old.copied : false};
  if (i >= 0) feedback.splice(i, 1);
  feedback.unshift(row);
  if (feedback.length > FB_MAX) feedback.length = FB_MAX;
  save('feedback', feedback);
  fbPush(row);
}
function fbDone(t) {
  const row = feedback.find(r => r.id === t.fromMarks);
  if (!row || !t.parsed) return;
  row.after = (t.parsed.prompt || '').slice(0, 6000); row.n = (row.n || 0) + 1; row.copied = false; row.ts = Date.now();
  save('feedback', feedback); fbPush(row);
}
function fbCopied(t) {
  const row = t && t.fromMarks ? feedback.find(r => r.id === t.fromMarks) : null;
  if (!row || row.copied) return;
  row.copied = true; row.ts = Date.now();
  save('feedback', feedback); fbPush(row);
}
// 仅在当前页面主动勾选后同步。不开启时不申请数据库或用户身份，不从备份或设置恢复授权。
let fbDb = null, fbUid = '', fbSession = 0;
// 页脚那句隐私说明：在 claude.ai 里打开时换成那边的实情（用内置 Claude；连上数据库的话，批注和标了「不好」的词也存进去）
// 批注存进数据库、导出批注时，每一条都连着这一版的原话、用到的档案、改写时的设置和模型、前后两版、复制了没有（fbRecord），说明里要说全。
// 结果下面写的整篇意见也记成一条批注（33.js），也要说
function fbWhat() { return '你批注过的版本（结果下面写的整篇意见也算批注）和标了「不好」的词'; }
function fbEach() { return '每个版本连着原话、用到的项目档案、改写时的设置和模型、改前改后的两版、批注，以及改后那版复制了没有。'; }
function setPrivacy() {
  if (!sample && !fbDb) { $('#privacy').textContent = '记录保存在本机。改写时，原话会发给你选择的服务商。'; return; }
  $('#privacy').textContent = (sample ? '在 claude.ai 里用的是内置的 Claude，不用 Key。' : '') + (fbDb ? '记录存在这台浏览器；' + fbWhat() + '还会存进这个页面自己的数据库，页面主人和编辑者能看到。' + fbEach() : '记录只存在这台浏览器。');
}
const fbQ = {};
function fbPush(row) {
  if (!fbDb || !row || !row.id) return;
  const session = fbSession, id = session + ':' + row.id;
  const q = fbQ[id] || (fbQ[id] = {busy: false, next: null});
  q.next = row;
  if (q.busy) return;
  q.busy = true;
  (async () => {
    while (q.next && session === fbSession && fbDb) {
      const r = q.next; q.next = null;
      try {
        const ref = fbDb.collection('publicFeedback/' + fbUid + '/items').doc(r.id);
        if (r.gone) await ref.delete(); else await ref.set(JSON.parse(JSON.stringify(r)));
        if (session !== fbSession) break;
        fbUp[r.id] = r.ts; save('fbup', fbUp);
      } catch (e) { break; }
    }
    delete fbQ[id];
  })();
}
const shareFeedback = $('#shareFeedback');
$('#shareRow').hidden = !inArtifact;
shareFeedback.checked = false;
shareFeedback.onchange = async () => {
  const session = ++fbSession;
  fbDb = null; fbUid = '';
  setPrivacy();
  if (!inArtifact || !shareFeedback.checked) { updateDataNote(); return; }
  try {
    const db = await window.claude.use('db');
    const user = db ? await window.claude.use('user') : null;
    const uid = user ? String((await user.id()) || '') : '';
    if (session !== fbSession || !shareFeedback.checked) return;
    if (!db || !/^[A-Za-z0-9_.~:@+-]+$/.test(uid)) throw new Error('database unavailable');
    fbDb = db; fbUid = uid;
    setPrivacy();
    for (const r of feedback.slice(0, 50)) if (fbUp[r.id] !== r.ts) fbPush(r);
    badSync();
    if (cur) render();
  } catch (e) {
    if (session !== fbSession) return;
    fbDb = null; fbUid = ''; shareFeedback.checked = false;
    setPrivacy(); toast('没有连上页面数据库，未开启同步。');
  }
  updateDataNote();
};


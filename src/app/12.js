/* ---------- 渲染：整体 ---------- */
function render() {
  annCan = false;
  const hasCur = !!cur && visibleTurns().length > 0;
  if (cur && !hasCur) cur = null;
  $('#intro').hidden = hasCur || !$('#keycard').hidden;
  $('#result').hidden = !hasCur;
  syncDesk(hasCur);
  if (!hasCur) { closePosEdit(); renderIntroRecent(); syncMbar(); return; }
  $('#origText').textContent = cur.original;
  renderVers();
  $('#single').hidden = compareOn;
  $('#cmpBox').hidden = !compareOn;
  if (compareOn) renderCompare(); else renderSingle();
  if (!annCan) { $('#selBar').hidden = true; if (!$('#annPop').hidden) closeAnn(); }
  if (compareOn || busy()) closePosEdit();
  syncMbar();
}
function verLabel(t, n) { return '第 ' + n + ' 版' + (t.label ? ' · ' + t.label : ''); }
function renderVers() {
  const box = $('#vers'); box.textContent = '';
  const v = visibleTurns();
  if (v.length < 2 && !compareOn) return;
  v.forEach(([t, i], n) => {
    const b = h('button', {type: 'button', 'aria-current': !compareOn && i === view ? 'true' : 'false', title: t.state === 'run' ? '改写中' : ''}, verLabel(t, n + 1) + (t.state === 'run' ? ' …' : t.state === 'error' ? ' · 出错' : ''));
    b.onclick = () => { if (busy() && !compareOn) return; closeAnn(true); view = i; compareOn = false; editing = false; diffOn = false; render(); };
    box.append(b);
  });
}
// 材料框收着时看得见的那一行：写东西的活点名只有用户有的东西（AI 编不出来，词不穷也不替他编），别的活用页面里原来的字。
// 只换这一行：占位字所有活都是同一句（代码、写东西两半都有，判错了点开也看得到）；不展开、不拦复制，提示词和复制格式不动，材料照旧不发给改写模型
const ATT_SUM = [$('#attBox > summary').textContent, '只有你有的贴在这里：写给谁看、你自己的经历和数字、你的看法，复制时原样接在后面'];
const WRITE_CAT = (LEX.domains.find(d => d.id === LEX_DEF['写作']) || {}).cat;
const CODE_DOMS = new Set(['eng', 'arch', 'aiapp', 'mobile', 'sec']);
// 算不算写东西：「发给」选了写作（旧记录的「成品」也算）就算，选了编程、出图就不算；点了领域就看点的那个。
// 其余看原话本身：备料挑中的主领域（和 matBlock 同一套挑法）在写作那一类，而且赢得有理由——原话自己没认出领域、是拿档案和「关于我」兜底的不算（那是人，不是这件事）；
// 写代码那几个领域的词一样多也不算（「把这个接口改写成异步的」里「改写」「接口」各中一个，只是词库顺序把写作排在前面）。
// 宁可漏认：漏掉的照旧是原来那一行，点开的占位字里也有写东西那半句。「帮我写个小红书爬虫」这类是词库没收「爬虫」，这里不另列词去补
function isWriting(s, original) {
  if (!s) return false;
  if (s.target === '写作' || s.target === '成品') return true;
  if (s.target === '编程智能体' || s.target === '图像视频') return false;
  const ds = lexPick(LEX, original || '', s.target || '自动判断', bgOf(s), {doms: s.doms, cat: s.cat});
  if (!ds.length || ds[0].cat !== WRITE_CAT) return false;
  if ((s.doms || []).some(id => LEX.domains.some(d => d.id === id)) || LEX.domains.some(d => d.cat === s.cat)) return true;
  const sc = lexScore(LEX, original || ''), top = sc.find(x => x.d === ds[0]);
  return !!top && top.n > 0 && !sc.some(x => CODE_DOMS.has(x.d.id) && x.n >= top.n);
}
function renderSingle() {
  const t = cur.turns[view];
  if (!t) return;
  $('#posRow').hidden = true;
  const p = t.parsed;
  const run = t.state === 'run', err = t.state === 'error';
  const lp = run ? liveParse(t.raw) : null;
  // 判断行
  const j = $('#judge'); j.textContent = '';
  if (run) j.append(h('span', {class: 'run'}, h('span', {class: 'busy-dot', 'aria-hidden': 'true'}), t.kind === 'ann' ? '正在重写你标的句子…' : (!t.phase ? (t.searched ? '联网查了 ' + t.searched + ' 次，正在放大' : '正在放大') : t.phase === 1 ? '正在再推一层' : '检查没过，再推一次') + (t.thinking && !t.live ? '（模型先想一想）' : '') + '…'));
  else if (p) {
    const ty = t.s.target && t.s.target !== '自动判断' ? t.s.target : '';
    const bits = [ty ? '交给' + (TNAME[ty] || ty) : '', domLine(t.s), t.s.card ? '档案「' + (t.s.card.name || '未命名档案') + '」' + (t.s.card.auto ? '（自动挑的）' : '') : '', t.s.concise ? '精炼' : '', t.s.outLang === 'English' ? 'English' : '', t.searched ? '联网查了 ' + t.searched + ' 次' : ''].filter(Boolean);
    bits.forEach((b, k) => { if (k) j.append(h('span', {class: 'vh'}, '，')); j.append(h('span', {class: 'f'}, b)); });
  }
  // 诊断
  const diag = [];
  $('#diagSec').hidden = !diag.length || (p && p.warn === 'refuse');
  diagNodes($('#diag'), diag);
  // 稿
  const out = $('#out'), ph = $('#phase'), sk = $('#skel'), nt = $('#notice');
  const hasRev = false; // 第十二版去掉复核
  const step = hasRev ? (t.step || 1) : 1;
  annCan = !run && !err && !!p && p.warn !== 'refuse' && !editing && !diffOn && step !== 2;
  const sig = [view, t.state, t.raw.length, diffOn, editing, p ? p.prompt.length : 0, annCan ? 'a' : ''].join('|');
  const same = out.dataset.sig === sig;
  out.dataset.sig = sig;
  $('#tools').hidden = run || err || !p;
  $('#runline').hidden = !run;
  $('#wordCount').textContent = p && !run && !err && p.warn !== 'refuse' && !editing ? countOf(p.prompt) : '';
  if (run && LASTST.get(t) !== 'run') T0.set(t, performance.now());
  LASTST.set(t, t.state);
  srState(t, run, err, p);
  nt.hidden = true; nt.textContent = ''; nt.className = 'notice'; nt.removeAttribute('role');
  if (run) {
    const names = t.kind === 'ann' ? ['重写标出的句子', '拼回', '检查'] : ['放大', '再推一层', '检查'];
    const at = Math.min(t.phase || 0, 2);
    ph.hidden = false;
    if (ph.dataset.sig !== t.kind + at) {
      ph.dataset.sig = t.kind + at; ph.textContent = '';
      names.forEach((nm, k) => { if (k) ph.append(h('span', {class: 'bar', 'aria-hidden': 'true'})); ph.append(h('span', {class: 'st' + (k === at ? ' on' : k < at ? ' done' : ''), 'aria-current': k === at ? 'step' : null}, h('i', {'aria-hidden': 'true'}), nm)); });
      ph.append(h('span', {class: 'el', 'aria-hidden': 'true'}));
    }
    tick(t);
    const live = t.kind === 'ann' ? (t.base || '') : (t.live || '');
    if (live) { sk.hidden = true; out.hidden = false; out.className = 'ptext' + (t.kind === 'ann' ? ' dim' : ' caret'); out.textContent = live; }
    else { sk.hidden = false; out.hidden = true; out.textContent = ''; }
    $('#editBox').hidden = true;
  } else if (err) {
    ph.hidden = true; sk.hidden = true; out.hidden = true; out.textContent = '';
    nt.hidden = false; nt.classList.add('err'); nt.setAttribute('role', 'alert');
    const nb = h('div', {class: 'nbody'}, h('span', null, h('b', {class: 'ntitle'}, errTitle(t.err)), t.err.msg));
    nt.append(ico('i-alert', 'nico'), nb);
    if (t.err.act === 'settings') nb.append(h('button', {type: 'button', class: 'btn2', onclick: () => { renderSettings(); openDrawer('dSet'); }}, '去设置'));
    nb.append(h('button', {type: 'button', class: 'btn2', onclick: () => exec(cur, view)}, '重试'));
  } else {
    ph.hidden = true; sk.hidden = true;
    if (editing) { out.hidden = true; $('#editBox').hidden = false; }
    else {
      out.hidden = false; $('#editBox').hidden = true;
      if (!same) {
        out.className = 'ptext fadein' + (annCan ? ' ann' : '');
        out.textContent = '';
        if (diffOn && t.parent >= 0 && cur.turns[t.parent].parsed) out.append(diffNodes(cur.turns[t.parent].parsed.prompt, p.prompt));
        else out.append(promptNodes(p.prompt, withLex(p), effectiveFills(t), {fill: p.warn !== 'refuse', sents: true, onFill: (label, v) => { t.fills[label] = v; fillMem[label] = v; saveFillsSoon(); updateFillHint(); }}));
      }
      rovSents();
      paintMarks(t);
    }
    const warnMsg = {cut: '回答在中途断了。', raw: '模型没按格式回答，已原样显示，换个更强的模型效果更好。', stopped: '已停止，内容不完整。'}[p.warn];
    if (warnMsg) { nt.hidden = false; nt.append(ico('i-info', 'nico'), h('div', {class: 'nbody'}, h('span', null, warnMsg), h('button', {type: 'button', class: 'btn2', onclick: () => regen(view)}, '重新生成'))); }
    if (p.warn === 'refuse') { nt.hidden = false; nt.append(ico('i-info', 'nico'), h('div', {class: 'nbody'}, h('span', null, (p.notes[0] || '这句话没法改写，换个说法再试。')))); }
    else if (!warnMsg && t.checks && t.checks.left && t.checks.left.length) { nt.hidden = false; nt.append(ico('i-info', 'nico'), h('div', {class: 'nbody'}, h('span', null, '检查提示：' + t.checks.left.join('；') + '。不满意就批注那句。'))); }
  }
  $('#stepTabs').hidden = !hasRev;
  $('#stWish').setAttribute('aria-selected', step === 1 ? 'true' : 'false');
  $('#stRev').setAttribute('aria-selected', step === 2 ? 'true' : 'false');
  $('#card').hidden = step === 2;
  $('#revCard').hidden = step !== 2;
  $('#nextHint').hidden = !(hasRev && step === 1 && !editing);
  if (step === 2) renderRev(t);
  $('#annHint').hidden = !annCan || !!(t.marks || []).length;
  $('#cact').hidden = run || err || !p || p.warn === 'refuse';
  for (const id of ['#copy', '.openx[data-app=claude]', '.openx[data-app=chatgpt]']) { const e = $('#cact').querySelector(id); if (e) e.hidden = editing; }
  const ty2 = p ? (p.type || t.s.target) : '';
  $('#cardTtl').textContent = '提示词';
  if (ty2 === '图像视频') for (const e of $('#cact').querySelectorAll('.openx')) e.hidden = true;
  if (ty2 === '编程智能体') { const g = $('#cact').querySelector('.openx[data-app=chatgpt]'); if (g) g.hidden = true; }
  $('#useHint').textContent = editing || !p ? '' : ty2 === '编程智能体' ? '贴进 Cursor、Claude Code 或 Codex 效果最好' : ty2 === '图像视频' ? '贴进 Midjourney、即梦、可灵或 Gemini' : ty2 === '写作' ? '贴进 Claude、ChatGPT 或 DeepSeek' : '';
  $('#trialBtn').hidden = run || err || !p || p.warn === 'refuse' || ty2 === '图像视频' || editing;
  $('#editSave').hidden = !editing; $('#editCancel').hidden = !editing;
  $('#diffBtn').hidden = !(t.parent >= 0 && cur.turns[t.parent].parsed) || editing;
  $('#diffBtn').setAttribute('aria-pressed', diffOn ? 'true' : 'false');
  $('#diffBtn').querySelector('span').textContent = diffOn ? '收起对比' : '对比上一版';
  $('#favBtn').setAttribute('aria-pressed', cur.fav ? 'true' : 'false');
  $('#favBtn').querySelector('span').textContent = cur.fav ? '已收藏' : '收藏';
  $('#editBtn').hidden = editing;
  const inLib = !!(p && !run && exlib.some(x => x.prompt === p.prompt));
  $('#exBtn').hidden = run || err || !p || editing || p.warn === 'refuse';
  $('#exBtn').setAttribute('aria-pressed', inLib ? 'true' : 'false');
  $('#exBtn').querySelector('span').textContent = inLib ? '已在范例库' : '进范例库';
  updateFillHint();
  // 发的时候一并附上
  const att = p && !run && p.warn !== 'refuse' ? p.attach : [];
  $('#attachSec').hidden = !p || run || err || editing || p.warn === 'refuse';
  const al = $('#attach'); al.textContent = ''; for (const a of att) al.append(h('li', null, a));
  const at = $('#attText');
  if (at.dataset.turn !== String(view) + ':' + cur.id) {
    fold($('#toggleActions'), !!(t.attText || '').trim());
    at.dataset.turn = String(view) + ':' + cur.id; at.value = t.attText || ''; $('#attBox').open = !!at.value;
    // 换版本、换记录时算一次。框收着时只看得到这一行，就在「复制」正上方
    $('#attBox > summary').textContent = ATT_SUM[isWriting(t.s, cur.original) ? 1 : 0];
  }
  $('#toggleActions').hidden = editing;
  if (editing) fold($('#toggleActions'), false);
  syncAttachment();
  // 改稿托盘
  $('#refineSec').hidden = !p || run || err || p.warn === 'refuse' || editing;
  renderChips(t);
  renderPend(t);
  // 还可以要、行话、附注
  renderInsights(t, run, step);
  // 试跑
  renderTrial(t);
  if (step === 2) $('#trialSec').hidden = true;
}
let insTab = '';
function renderInsights(t, run, step) {
  const p = t.parsed;
  const ok = !!p && !run && p.warn !== 'refuse' && !editing && step !== 2;
  const more = ok ? (p.more || []) : [], words = ok ? p.words : [], notes = ok ? p.notes : [];
  moreNodes($('#more'), more); wordNodes($('#words'), words);
  $('#notes').textContent = ''; for (const n of notes) $('#notes').append(h('p', null, n));
  const has = {more: more.length, words: words.length, notes: notes.length};
  $('#insights').hidden = !(has.more || has.words || has.notes);
  $('#insightsTitle').textContent = [has.more && ('补充建议 ' + has.more), has.words && ('行话解释 ' + has.words), has.notes && ('附注 ' + has.notes)].filter(Boolean).join(' · ');
  const key = cur.id + ':' + view;
  if ($('#insights').dataset.turn !== key) { $('#insights').open = false; $('#insights').dataset.turn = key; }
  if (!has[insTab]) insTab = has.more ? 'more' : has.words ? 'words' : has.notes ? 'notes' : '';
  for (const [k, id, sec, nid] of [['more', '#itMore', '#moreSec', '#nMore'], ['words', '#itWords', '#wordsSec', '#nWords'], ['notes', '#itNotes', '#notesSec', '#nNotes']]) {
    $(id).hidden = !has[k];
    $(id).setAttribute('aria-selected', insTab === k ? 'true' : 'false');
    $(sec).hidden = insTab !== k;
    $(nid).textContent = has[k] ? String(has[k]) : '';
  }
}
function renderChips(t) { $('#chips').textContent = ''; $('#qchips').textContent = ''; }
function updateFillHint() {
  const t = cur && cur.turns[view];
  const hint = $('#fillHint');
  if (!t || !t.parsed || editing) { hint.textContent = ''; return; }
  const n = unfilled(t.parsed.prompt, effectiveFills(t));
  hint.textContent = n ? '还有 ' + n + ' 处【】没填，复制前可以直接点开填' : '';
  copyArmed = false; setCopyLabel('复制');
}
function renderCompare() {
  const box = $('#cmp'); box.textContent = '';
  const cv = cur.turns[view];
  for (const [L, i] of compareRows()) {
    const meta = LEVELS.find(x => x.v === L);
    const row = h('div', {class: 'crow' + (i === view ? ' cur' : ''), 'data-l': L}, h('div', {class: 'lvn'}, h('b', null, L), h('small', null, meta.small)));
    const body = h('div', {class: 'ptext'});
    const foot = h('div', {class: 'foot'});
    if (i < 0) body.append(h('span', {class: 'phase'}, '没有这一档'));
    else {
      const t = cur.turns[i];
      if (t.state === 'run') { const lp = liveParse(t.raw); if (lp.prompt) { body.className = 'ptext caret'; body.textContent = lp.prompt; } else body.append(h('span', {class: 'phase'}, h('span', {class: 'on'}, lp.phase ? '找弱点…' : '读你的话…'))); }
      else if (t.state === 'error') { body.append(h('span', {class: 'phase'}, t.err.msg)); foot.append(h('button', {type: 'button', class: 'btn2', onclick: () => exec(cur, i)}, '重试')); }
      else if (t.parsed) {
        body.append(promptNodes(t.parsed.prompt, withLex(t.parsed), null, {fill: false}));
        foot.append(h('button', {type: 'button', class: 'btn2 usebtn', disabled: busy(), onclick: () => { view = i; compareOn = false; render(); }}, '用这一版'));
      }
    }
    row.append(body, foot);
    box.append(row);
  }
  void cv;
}
function syncMbar() {
  const t = cur && cur.turns[view];
  const done = !!(t && t.state === 'done' && t.parsed && t.parsed.warn !== 'refuse' && !compareOn && !editing);
  const n = done && curStep() !== 2 ? (t.marks || []).length : 0;
  $('#mGo').hidden = done && !busy();
  $('#mAnn').hidden = !n || busy();
  $('#mAnn').textContent = n > 1 ? '按 ' + n + ' 条批注改' : '按批注改';
  $('#mCopy').hidden = !done || busy();
  $('#mOpen').hidden = !done || busy() || !!n || (t.parsed.type || t.s.target) === '图像视频' || curStep() === 2;
  syncDock();
}


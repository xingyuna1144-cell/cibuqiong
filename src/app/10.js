/* ---------- 运行 ---------- */
let rafPending = false;
function schedule() { if (rafPending) return; rafPending = true; requestAnimationFrame(() => { rafPending = false; render(); }); }

function newTurn(parent, user, label, s) {
  closeAnn(); insTab = '';
  cur.turns.push({tid: rid(), marks: [], user, raw: '', label, parent, s, state: 'run', parsed: null, err: null, fills: {}, attText: parent >= 0 && cur.turns[parent] ? (cur.turns[parent].attText || '') : ''});
  return cur.turns.length - 1;
}
async function exec(sess, idx) {
  const t = sess.turns[idx];
  t.state = 'run'; t.raw = ''; t.err = null; t.parsed = null; t.model = modelId();
  const ctl = new AbortController();
  t.ctl = ctl; inflight.add(ctl); syncBusy(); render();
  try {
    const text = t.kind === 'ann' ? await runAnn(sess, t, ctl.signal) : await runGen(sess, t, ctl.signal);
    t.raw = wrapRaw(text);
    t.parsed = parse(t.raw);
    t.live = '';
    if (t.truncated) t.parsed.warn = 'cut';
    if (!t.parsed.prompt) throw noEmpty();
    t.state = 'done';
    // 跑的时候这条记录被清空了：改完也不再存、不记进词本、不另外配行话注释
    if (!sess.dropped) {
      if (t.fromMarks) fbDone(t);
      learn(lexMatches(t.parsed.prompt, []), sess.original, t.parsed.prompt);
      persist(sess);
      gloss(sess, t);
    }
  } catch (e) {
    if (ctl.signal.aborted || (e && e.name === 'AbortError')) {
      const keep = t.kind === 'ann' ? '' : (t.live || '').trim();
      if (keep) { t.raw = wrapRaw(keep); t.parsed = parse(t.raw); t.parsed.warn = 'stopped'; t.state = 'done'; persist(sess); }
      else t.state = 'gone';
    } else { t.state = 'error'; t.err = explain(e || {}); }
  } finally {
    inflight.delete(ctl); delete t.ctl;
    if (sess === cur) {
      if (t.state === 'gone' && view === idx) pickView();
      syncBusy(); render(); closeDropped();
    }
  }
}
function visibleTurns() { return cur ? cur.turns.map((t, i) => [t, i]).filter(([t]) => t.state !== 'gone') : []; }
function pickView() {
  const v = visibleTurns();
  if (!v.length) { cur = null; compareOn = false; return; }
  if (!cur.turns[view] || cur.turns[view].state === 'gone') view = v[v.length - 1][1];
}
function stopAll() { for (const c of Array.from(inflight)) c.abort(); }
function syncBusy() {
  const b = busy();
  $('#goLabel').textContent = b ? '停止' : '优化提示词'; $('#go').classList.toggle('is-busy', b); $('#goKbd').textContent = b ? 'Esc' : goKbd(); $('#go').setAttribute('aria-keyshortcuts', b ? 'Escape' : 'Control+Enter Meta+Enter');
  if (b) $('#go').classList.remove('soft'); else { stopTick(); syncGo(); }
  $('#mGo').textContent = b ? '停止' : '改写';
  for (const el of $$('#chips button, #qchips button, #rform button, #rform input, #vers button, .swapbtn, #cmpBtn, .usebtn, #trialBtn, .trialgo, #more .add, #pend .x')) el.disabled = b;
  syncRunButton();
  syncMbar();
}
// 这一版用的是哪个模型：批注记录带上它，换代以后分得清是规则还是模型的问题
const modelId = () => { const p = prov(); return !p ? '' : p.kind === 'sample' ? 'claude.ai/' + (cfg.tier || 'default') : (p.model || ''); };
function curSettings(text) {
  return {target: ui.target, level: ui.level, len: ui.len, verify: !!ui.verify, outLang: ui.outLang, doms: ui.doms.slice(), cat: ui.cat || '', bg: cfg.bg || '', pref: cfg.pref || '', card: cardSnap(text), concise: !!ui.concise};
}
async function startNew(text, s) {
  if (busy()) { stopAll(); return; }
  text = (text != null ? text : $('#input').value).trim();
  if (!text) { $('#emptyHint').hidden = false; $('#input').focus(); return; }
  $('#emptyHint').hidden = true;
  if (optOpen) { optOpen = ''; renderOptions(); }
  await detect;
  if (!ready()) { showKeycard(); return; }
  s = s || curSettings(text);
  cur = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), original: text, fav: false, turns: []};
  compareOn = false; editing = false; diffOn = false;
  view = newTurn(-1, text, '', s);
  cur.turns[view].kind = 'gen';
  exec(cur, view);
  if (window.matchMedia('(max-width:1079px)').matches) setTimeout(() => $('#work').scrollIntoView({behavior: smooth(), block: 'start'}), 60);
}
function refine(instr) {
  if (!cur || busy()) return;
  const base = cur.turns[view];
  if (!base || base.state !== 'done') return;
  const f = FOLLOW[instr];
  const s = f ? f(base.s) : {...base.s};
  editing = false; diffOn = false;
  const marks = base.marks || [], bt = base.tid;
  if (marks.length) { view = newTurn(view, marksMsg(marks) + '\n另外：' + instr, '按批注改 · ' + instr, s); cur.turns[view].fromMarks = bt; }
  else view = newTurn(view, instr, instr, s);
  exec(cur, view);
}
function addMore(w) {
  if (!cur || busy()) return;
  const base = cur.turns[view];
  if (!base || base.state !== 'done') return;
  editing = false; diffOn = false;
  const nm = w.term.length > 10 ? w.term.slice(0, 10) + '…' : w.term;
  view = newTurn(view, '加上：' + w.term + (w.en ? '（' + w.en + '）' : ''), '加上' + nm, {...base.s});
  exec(cur, view);
}
function swapTarget(tv) {
  if (!cur || busy()) return;
  const base = cur.turns[view];
  const s = {...base.s, target: tv};
  editing = false; diffOn = false;
  const R = cur.turns[rootOf(view)];
  const pos = R.pos ? {...R.pos, doms: R.pos.doms.slice(), groups: {...R.pos.groups}, to: tv} : null;
  view = newTurn(-1, firstMsg(cur.original, s, pos, 'user'), '改按' + (SWAPS.find(x => x[0] === tv) || [, tv])[1], s);
  if (pos) { cur.turns[view].pos = pos; cur.turns[view].posBy = 'user'; }
  exec(cur, view);
}
function regen(idx) {
  const t = cur.turns[idx];
  if (t.state === 'error') { exec(cur, idx); return; }
  const ann = t.kind === 'ann' && t.base;
  view = newTurn(ann ? t.parent : -1, t.user, '重新生成', t.s);
  const n = cur.turns[view];
  n.kind = ann ? 'ann' : 'gen';
  if (ann) { n.base = t.base; n.marksUsed = t.marksUsed; n.fromMarks = t.fromMarks; }
  exec(cur, view);
}
function rootOf(i) { let k = i; while (cur.turns[k].parent >= 0) k = cur.turns[k].parent; return k; }
function startCompare() {
  if (!cur || busy()) return;
  const R0 = cur.turns[rootOf(view)], base = R0.s;
  const same = s => s.target === base.target && s.len === base.len && !!s.verify === !!base.verify && s.outLang === base.outLang && (s.doms || []).join() === (base.doms || []).join() && (s.cat || '') === (base.cat || '');
  compareOn = true; editing = false;
  for (const L of LV) {
    const has = cur.turns.some(t => t.parent === -1 && t.s.level === L && same(t.s) && posKey(t) === posKey(R0) && (t.state === 'done' || t.state === 'run'));
    if (!has) { const s = {...base, level: L}; const i = newTurn(-1, firstMsg(cur.original, s, R0.pos, R0.posBy), L + '档', s); copyPos(R0, cur.turns[i]); exec(cur, i); }
  }
  render();
}
function compareRows() {
  const R0 = cur.turns[rootOf(view)], base = R0.s;
  const same = s => s.target === base.target && s.len === base.len && !!s.verify === !!base.verify && s.outLang === base.outLang && (s.doms || []).join() === (base.doms || []).join() && (s.cat || '') === (base.cat || '');
  return LV.map(L => {
    let pick = -1;
    cur.turns.forEach((t, i) => { if (t.parent === -1 && t.s.level === L && same(t.s) && posKey(t) === posKey(R0) && t.state !== 'gone') pick = i; });
    return [L, pick];
  });
}


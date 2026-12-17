/* ---------- 试跑对比 ---------- */
function mdLite(text) {
  const frag = document.createDocumentFragment();
  const inline = (line, el) => {
    const re = /\*\*([^*\n]+)\*\*|`([^`\n]+)`/g; let last = 0, m;
    while ((m = re.exec(line))) { if (m.index > last) el.append(line.slice(last, m.index)); el.append(m[1] != null ? h('b', null, m[1]) : h('code', null, m[2])); last = re.lastIndex; }
    if (last < line.length) el.append(line.slice(last));
  };
  let inCode = false, code = [];
  for (const raw of (text || '').split('\n')) {
    if (/^```/.test(raw)) { if (inCode) { frag.append(h('pre', {text: code.join('\n')})); code = []; } inCode = !inCode; continue; }
    if (inCode) { code.push(raw); continue; }
    const hm = raw.match(/^#{1,6}\s+(.*)$/);
    if (hm) { const el = h('p', {class: 'mh'}); inline(hm[1], el); frag.append(el); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(raw)) { frag.append(h('hr')); continue; }
    if (!raw.trim()) { frag.append(h('p', {class: 'gap'})); continue; }
    const el = h('p'); inline(raw, el); frag.append(el);
  }
  if (code.length) frag.append(h('pre', {text: code.join('\n')}));
  return frag;
}
function trialMessage(t, which) {
  const ty = (t.parsed && t.parsed.type) || t.s.target;
  const suf = ty === '编程智能体' ? TRIAL_SUFFIX['编程智能体'] : TRIAL_SUFFIX.other;
  // 两侧和重试使用同一份已确认的材料，输入框后续变动不会被悄悄带上。
  const body = (which === 'raw' ? cur.original : promptWithFills(t)) + t.trial.attachment;
  return body + '\n\n' + suf;
}
async function runTrialSide(sess, t, which) {
  const side = t.trial.runs[which];
  side.state = 'run'; side.text = ''; side.err = null;
  const ctl = new AbortController(); side.ctl = ctl; inflight.add(ctl); syncBusy();
  try {
    const r = await callLLM([{role: 'user', content: trialMessage(t, which)}], txt => { side.text = noThink(txt); if (sess === cur) scheduleTrial(); }, ctl.signal, true);
    side.text = noThink(r.text).trim();
    if (!side.text) { const er = new Error('empty'); er.code = 'empty'; throw er; }
    side.state = 'done';
  } catch (e) {
    if (ctl.signal.aborted || (e && e.name === 'AbortError')) side.state = side.text ? 'stopped' : 'idle';
    else { side.state = 'error'; side.err = explain(e || {}); }
  } finally {
    inflight.delete(ctl); delete side.ctl;
    if (sess === cur) { syncBusy(); render(); closeDropped(); }
  }
}
let trialRaf = false;
function scheduleTrial() { if (trialRaf) return; trialRaf = true; requestAnimationFrame(() => { trialRaf = false; const t = cur && cur.turns[view]; if (t && t.trial) renderTrial(t); }); }
function openTrial() {
  const t = cur && cur.turns[view];
  if (!t || !t.parsed || t.state !== 'done') return;
  if (!t.trial) t.trial = {order: Math.random() < 0.5 ? ['raw', 'new'] : ['new', 'raw'], runs: {raw: {state: 'idle', text: ''}, new: {state: 'idle', text: ''}}, pick: null, started: false};
  render();
  setTimeout(() => $('#trialSec').scrollIntoView({behavior: smooth(), block: 'start'}), 40);
}
async function startTrial(t) {
  if (busy()) return;
  await detect;
  if (!ready()) { showKeycard(); return; }
  const extra = (t.attText || '').trim();
  if (extra && !confirm('两次试跑都会将附上的材料发送给当前模型服务商。确认发送？\n如需仅比较提示词，请取消后清空材料。')) return;
  t.trial.attachment = extra ? '\n\n附上的材料：\n' + extra : '';
  t.trial.started = true; t.trial.pick = null;
  t.trial.order = Math.random() < 0.5 ? ['raw', 'new'] : ['new', 'raw'];
  const sess = cur;
  runTrialSide(sess, t, 'raw'); runTrialSide(sess, t, 'new');
  render();
}
function pickTrial(t, choice) {
  if (t.trial.pick) return;
  const [a, b] = t.trial.order;
  const winner = choice === 'tie' ? 'tie' : (choice === 'A' ? a : b);
  t.trial.pick = choice;
  if (winner === 'tie') trials.tie++; else if (winner === 'new') trials.new++; else trials.raw++;
  save('trials', trials);
  render();
}
function renderTrial(t) {
  const sec = $('#trialSec'), box = $('#trial');
  const show = !!(t && t.trial && t.state === 'done' && !editing);
  sec.hidden = !show;
  if (!show) { box.textContent = ''; return; }
  const tr = t.trial;
  box.textContent = '';
  const ty = (t.parsed && t.parsed.type) || t.s.target;
  if (!tr.started) {
    box.append(h('p', {class: 'small'}, '将向同一模型发送两次独立请求，分别使用原话和这版提示词，可能计费。若附有材料，发送前会另行确认。两份成品顺序随机，先不告诉你哪份是哪份，你挑完再揭晓。' + (ty === '编程智能体' ? '编程类看不到你的代码，这次只让它交执行方案。' : '缺你才知道的信息，让它按常见情况假设并标明。')),
      h('div', {class: 'cact'}, h('button', {type: 'button', class: 'primary trialgo', disabled: busy(), onclick: () => startTrial(t)}, '开始试跑'), h('button', {type: 'button', class: 'link', onclick: () => { delete t.trial; render(); }}, '收起')));
    return;
  }
  const names = {raw: '直接发原话', new: '词不穷改写后'};
  const cols = h('div', {class: 'tcols'});
  tr.order.forEach((which, k) => {
    const side = tr.runs[which], L = k === 0 ? 'A' : 'B';
    const head = h('div', {class: 'thead'}, h('b', null, '方案 ' + L), tr.pick ? h('span', {class: 'reveal ' + which}, names[which]) : null,
      side.state === 'run' ? h('span', {class: 'phase'}, h('span', {class: 'on'}, '生成中…')) : null);
    const body = h('div', {class: 'tbody'});
    if (side.text) body.append(mdLite(side.text));
    else if (side.state === 'error') body.append(h('p', {class: 'phase'}, side.err.msg));
    else if (side.state === 'run') body.append(h('div', {class: 'skel'}, h('i'), h('i'), h('i')));
    const foot = h('div', {class: 'tfoot'});
    if (side.state === 'error') foot.append(h('button', {type: 'button', class: 'btn2 trialgo', disabled: busy(), onclick: () => runTrialSide(cur, t, which)}, '重试'));
    if (side.state === 'done' || side.state === 'stopped') foot.append(h('button', {type: 'button', class: 'link', onclick: async e => { const ok = await writeClip(side.text); e.currentTarget.textContent = ok ? '已复制' : '复制失败'; }}, '复制这份'));
    cols.append(h('div', {class: 'tcol'}, head, body, foot));
  });
  box.append(cols);
  const bothDone = tr.order.every(w => tr.runs[w].state === 'done' || tr.runs[w].state === 'stopped');
  const act = h('div', {class: 'tpick'});
  if (!tr.pick) {
    act.append(h('span', null, bothDone ? '哪份更接近你要的？' : '两份都出来后再挑。'));
    for (const [c, lab] of [['A', 'A 更好'], ['B', 'B 更好'], ['tie', '差不多']]) act.append(h('button', {type: 'button', class: 'btn2', disabled: !bothDone, onclick: () => pickTrial(t, c)}, lab));
  } else {
    const [a, b] = tr.order;
    const win = tr.pick === 'tie' ? 'tie' : (tr.pick === 'A' ? a : b);
    act.append(h('span', null, win === 'tie' ? '你觉得差不多。' : win === 'new' ? '你挑的是词不穷改写后的那份。' : '你挑的是直接发原话的那份。点不满意的句子批注，或试试「读着不对劲」的几个改法。'));
    act.append(h('button', {type: 'button', class: 'btn2 trialgo', disabled: busy(), onclick: () => startTrial(t)}, '再跑一次'));
  }
  box.append(act);
  const n = trials.new + trials.raw + trials.tie;
  if (n) box.append(h('p', {class: 'small tally'}, '你的试跑记录：词不穷胜 ' + trials.new + ' · 原话胜 ' + trials.raw + ' · 差不多 ' + trials.tie));
}


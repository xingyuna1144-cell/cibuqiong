/* ---------- 介绍、示例、最近 ---------- */
let exIdx = 0;
const exFills = {};
function renderExamples() {
  const tabs = $('#exTabs'); tabs.textContent = '';
  if (!EXAMPLES.length) return;
  if (exIdx >= EXAMPLES.length) exIdx = 0;
  EXAMPLES.forEach((ex, i) => tabs.append(h('button', {type: 'button', role: 'tab', id: 'ext' + i, 'aria-controls': 'exCard', tabindex: i === exIdx ? '0' : '-1', 'aria-selected': i === exIdx ? 'true' : 'false', onclick: () => { exIdx = i; renderExamples(); }}, ex.tab)));
  const ex = EXAMPLES[exIdx];
  const card = $('#exCard'); card.textContent = '';
  card.setAttribute('aria-labelledby', 'ext' + exIdx);
  const body = h('div', {class: 'ptext'});
  body.append(promptNodes(ex.prompt, withLex({prompt: ex.prompt, words: []}), exFills, {fill: false}));
  const to = ex.target && ex.target !== '自动判断' ? '交给' + (TNAME[ex.target] || ex.target) : '';
  card.append(h('article', {class: 'proof', 'aria-label': '范例：' + ex.tab},
    h('span', {class: 'stamp', 'aria-hidden': 'true'}, '范例'),
    h('div', {class: 'proof-o'}, h('span', {class: 'tag'}, '原话'), h('p', null, ex.original)),
    to ? h('p', {class: 'proof-meta'}, to) : null,
    body,
    h('div', {class: 'cact'}, h('button', {type: 'button', class: 'primary', onclick: () => tryExample(ex)}, '带入原话'), h('span', {class: 'fillhint'}, '填入后可以继续修改，点击优化才会调用模型。'))));
}
function tryExample(ex) {
  if ($('#input').value.trim() && $('#input').value !== ex.original && !confirm('用这句范例替换正在写的原话？')) return;
  $('#gallery').open = false;
  replaceDraft(ex.original);
  Object.assign(ui, {target: ex.target || '自动判断', doms: [], cat: ''}); save('ui', ui);
  renderOptions(); renderLive();
}
function renderIntroRecent() {
  const has = records.length > 0;
  $('#recentsBox').hidden = $('#recent').hidden = !has;
  if (!has) return;
  const ul = $('#recentList'); ul.textContent = '';
  for (const r of records.slice(0, 3)) {
    const last = lastPrompt(r);
    ul.append(h('li', {'data-k': r.id}, h('button', {type: 'button', onclick: () => restore(r)}, h('span', {class: 't'}, r.original), h('span', {class: 'm'}, last || ''))));
  }
  const keys = Object.keys(wordbook).sort((a, b) => wordbook[b].ts - wordbook[a].ts).slice(0, 6);
  $('#recentWordsBox').hidden = !keys.length;
  const wc = $('#recentWords'); wc.textContent = '';
  for (const k of keys) { const b = h('button', {type: 'button', class: 'chip'}, k); b.onclick = () => { openWords(k); }; wc.append(b); }
}
function lastPrompt(r) {
  const t = r.turns[r.turns.length - 1];
  if (!t) return '';
  const p = parse(t.raw);
  return (p.prompt || '').split('\n')[0];
}


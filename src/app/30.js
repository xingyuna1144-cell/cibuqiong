/* ---------- 我的偏好：一条条管 ---------- */
function renderPrefs() {
  const ul = $('#prefList'); ul.textContent = '';
  cfg.prefs.forEach((p, i) => {
    const cb = h('input', {type: 'checkbox', 'aria-label': (p.on === false ? '启用：' : '停用：') + p.t});
    cb.checked = p.on !== false;
    cb.onchange = () => { p.on = cb.checked; syncPref(); save('cfg', cfg); renderPrefs(); };
    ul.append(h('li', {class: p.on === false ? 'off' : ''}, h('label', null, cb, h('span', null, p.t, p.src ? h('small', {class: 'src'}, p.src) : null)),
      h('button', {type: 'button', class: 'x', title: '删掉', 'aria-label': '删掉这条偏好', onclick: () => { cfg.prefs.splice(i, 1); syncPref(); save('cfg', cfg); renderPrefs(); }}, '×')));
  });
  const cnt = {}; let n = 0;
  for (const r of feedback) for (const m of r.marks || []) { n++; for (const tg of m.tags || []) cnt[tg] = (cnt[tg] || 0) + 1; }
  const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 3);
  $('#prefStats').textContent = n ? '你一共批注过 ' + n + ' 处' + (top.length ? '，最常见的不满意是' + top.map(k => '「' + k + '」' + cnt[k] + ' 次').join('、') : '') + '。常犯的毛病，可以写成一条偏好。' : '';
}
function addPrefText(v) {
  v = (v || '').replace(/\s*\n+\s*/g, '；').trim().slice(0, 200);
  if (!v) return false;
  if (!cfg.prefs.some(p => p.t === v)) cfg.prefs.push({t: v, on: true});
  syncPref(); save('cfg', cfg); renderPrefs();
  return true;
}
function autoGrow() { const i = $('#input'); i.style.height = 'auto'; i.style.height = Math.min(320, Math.max(92, i.scrollHeight + 2)) + 'px'; syncGo(); }
function syncGo() { $('#clearDraft').hidden = !$('#input').value; const v = $('#input').value.trim(); $('#go').classList.toggle('soft', !busy() && !v); $('#count').textContent = v ? countOf(v) : ''; }


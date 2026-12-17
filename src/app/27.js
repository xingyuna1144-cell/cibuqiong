/* ---------- 常用组合 ---------- */
const snapUI = () => ({target: ui.target, level: ui.level, len: ui.len, verify: !!ui.verify, outLang: ui.outLang, doms: ui.doms.slice(), cat: ui.cat || ''});
const sameSnap = (a, b) => a.target === b.target && a.level === b.level && a.len === b.len && !!a.verify === !!b.verify && a.outLang === b.outLang && (a.doms || []).join() === (b.doms || []).join() && (a.cat || '') === (b.cat || '');
function activePreset() { const s = snapUI(); return presets.find(p => sameSnap(p.s, s)) || null; }
function presetDesc(s) {
  const t = TARGETS.find(x => x.v === s.target);
  return [t ? '发给' + t.label : '', s.level, s.len, domLine(s), s.verify ? '附验收' : '', s.outLang !== '跟随原文' ? s.outLang : ''].filter(Boolean).join(' · ');
}
function autoName() {
  const t = TARGETS.find(x => x.v === ui.target);
  const d = ui.doms.length ? LEX.domains.find(x => x.id === ui.doms[0]).name : ui.cat;
  return [t && t.v !== '自动判断' ? t.label : '', ui.level, d].filter(Boolean).join('·').slice(0, 16);
}
function applyPreset(p) {
  const s = JSON.parse(JSON.stringify(p.s));
  Object.assign(ui, {target: s.target === '成品' ? '写作' : TARGETS.some(x => x.v === s.target) ? s.target : '自动判断', level: s.level, len: s.len, verify: !!s.verify, outLang: s.outLang, doms: (s.doms || []).filter(id => LEX.domains.some(d => d.id === id)), cat: s.cat || ''});
  save('ui', ui); optOpen = ''; renderOptions(); renderLive();
  toast('换上了常用组合「' + p.name + '」');
}
function renderPresetPanel() {
  const box = $('#presetList'); box.textContent = '';
  const ap = activePreset();
  for (const p of presets) box.append(h('span', {class: 'pchip' + (ap === p ? ' cur' : '')},
    h('button', {type: 'button', title: presetDesc(p.s), onclick: () => applyPreset(p)}, p.name),
    h('button', {type: 'button', class: 'x', 'aria-label': '删掉常用组合「' + p.name + '」', onclick: () => { presets = presets.filter(x => x !== p); save('presets', presets); renderOptions(); }}, '×')));
  box.hidden = !presets.length;
  $('#dPreset').textContent = '现在是：' + presetDesc(snapUI()) + '。' + (presets.length ? '' : '常用的设置存起来，以后点一下就换上，最多 8 个。');
  $('#presetName').placeholder = ap ? '已经存为「' + ap.name + '」' : '起个名字，比如：' + (autoName() || '日常');
}
function savePreset(name) {
  name = (name || '').trim() || autoName() || '常用';
  const i = presets.findIndex(p => p.name === name), p = {name, s: snapUI()};
  if (i >= 0) presets[i] = p;
  else { if (presets.length >= 8) { toast('常用组合最多 8 个，先删掉一个'); return false; } presets.push(p); }
  save('presets', presets); renderOptions();
  toast('存好了：常用组合「' + name + '」');
  return true;
}

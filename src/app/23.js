/* ---------- 设置胶囊：点开就地展开，点外面收起 ---------- */
const LANGS = [
  {v: '跟随原文', label: '跟随原话', desc: '你用什么语言说，提示词就用什么语言写。'},
  {v: '中文', label: '中文', desc: '提示词一律写成中文。'},
  {v: 'English', label: 'English', desc: '提示词写成英文，给英文更强的模型或工具用。说明、行话解释仍是中文。'}
];
let optOpen = '', domBrowse = '';
const pillOf = k => $('#pills .pill[data-p="' + k + '"]');
function seg(box, items, val, onPick, lv, cls) {
  box.textContent = '';
  for (const it of items) {
    const b = h('button', {type: 'button', role: 'radio', class: cls || null, 'aria-checked': it.v === val ? 'true' : 'false', 'data-v': it.v, tabindex: it.v === val ? '0' : '-1'},
      lv ? [h('b', null, it.v), h('small', null, it.small)] : (it.label || it.v));
    b.onclick = () => onPick(it.v);
    b.onkeydown = e => {
      const i = items.findIndex(x => x.v === val);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); onPick(items[(i + 1) % items.length].v); box.querySelector('[aria-checked=true]').focus(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); onPick(items[(i - 1 + items.length) % items.length].v); box.querySelector('[aria-checked=true]').focus(); }
    };
    box.append(b);
  }
}
function descWith(el, desc, ex) { el.textContent = ''; el.append(desc); if (ex) el.append(h('br'), '例：', h('i', null, ex)); }
function setUi(k, v) { ui[k] = v; save('ui', ui); renderOptions(); renderLive(); }
function domLabel() {
  if (ui.doms.length) { const d = LEX.domains.find(x => x.id === ui.doms[0]); return d.name + (ui.doms.length > 1 ? ' +' + (ui.doms.length - 1) : ''); }
  return ui.cat || '自动';
}
function renderOptions() {
  seg($('#segTarget'), TARGETS, ui.target, v => setUi('target', v));
  seg($('#segLevel'), LEVELS, ui.level, v => setUi('level', v), true);
  seg($('#segLen'), LENS, ui.len, v => setUi('len', v));
  seg($('#segLang'), LANGS, ui.outLang, v => setUi('outLang', v));
  const t = TARGETS.find(x => x.v === ui.target) || TARGETS[0];
  const l = LEVELS.find(x => x.v === ui.level) || LEVELS[1];
  const n = LENS.find(x => x.v === ui.len) || LENS[1];
  const g = LANGS.find(x => x.v === ui.outLang) || LANGS[0];
  descWith($('#dTarget'), t.desc, t.ex);
  descWith($('#dLevel'), l.desc, l.ex);
  descWith($('#dLen'), n.desc);
  descWith($('#dLang'), g.desc);
  $('#pvTarget').textContent = t.label;
  $('#pvLevel').textContent = l.v;
  $('#pvLen').textContent = n.v;
  $('#pvLang').textContent = g.label;
  $('#pvDom').textContent = domLabel();
  pillOf('Level').classList.toggle('mad', ui.level === '疯');
  pillOf('Dom').classList.toggle('on', !!(ui.doms.length || ui.cat));
  $('#verify').checked = !!ui.verify;
  $('#pvVerify').textContent = ui.verify ? '开' : '关';
  $('#verifyPill').classList.toggle('on', !!ui.verify);
  $('#verifyPill').title = ui.verify ? VERIFY_DESC.on : VERIFY_DESC.off;
  $('#jl').checked = !!ui.concise;
  $('#pvJl').textContent = ui.concise ? '开' : '关';
  $('#jlPill').classList.toggle('on', !!ui.concise);
  $('#jlPill').title = $('#jlTip').textContent = ui.concise ? JL_DESC.on : JL_DESC.off;
  renderCardPick(); syncChoice();
  const ap = activePreset();
  $('#pvPreset').textContent = ap ? ap.name : (presets.length ? presets.length + ' 个' : '');
  for (const b of $$('#pills .pill[data-p]')) {
    const on = optOpen === b.dataset.p;
    b.setAttribute('aria-expanded', on ? 'true' : 'false');
    $('#p' + b.dataset.p).hidden = !on;
  }
  if (optOpen === 'Dom') renderDomPanel();
  if (optOpen === 'Preset') renderPresetPanel();
  // 下次打开时，页面在程序接手前就按这个把这一排写好（index.html 里「改写」后面那段），接手时不跳
  save('pv', {t: $$('#pills .pv').map(e => e.textContent), c: $$('#pills .pill').map(e => e.className)});
}
function openPanel(k, focus) {
  if (cur && !busy()) goHome();
  setOptions(true);
  optOpen = k;
  if (k === 'Dom') domBrowse = '';
  renderOptions();
  const panel = $('#p' + k);
  if (focus) { const f = panel.querySelector('[aria-checked=true], [aria-selected=true], input'); if (f) f.focus({preventScroll: true}); }
  const r = panel.getBoundingClientRect();
  if (r.bottom > window.innerHeight - 8) panel.scrollIntoView({block: 'nearest', behavior: smooth()});
}

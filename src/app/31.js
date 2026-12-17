/* ---------- 快捷键 ---------- */
let keys1 = load('keys1', true) !== false;
const MOD = isMac ? '⌘' : 'Ctrl';
const KEYS = [[MOD + ' + K', '命令面板：搜命令、设置、记录和行话'], [MOD + ' + Enter', '改写；有还没改的批注时，按批注改'], ['Esc', '停止，或关掉面板'], ['C', '复制当前这张提示词'], ['E', '编辑提示词'], ['S', '收藏'], ['[ / ]', '上一版 / 下一版'], ['/', '回到输入框'], ['?', '打开这张表'], ['Enter', '批注框里：记下这条（Shift + Enter 换行）'], [MOD + ' + Enter', '批注框里：记下并按批注改']];
function renderKeys() { const b = $('#keysList'); b.textContent = ''; for (const [k, d] of KEYS) b.append(h('div', null, ...k.split(' ').map(x => /^[+/]$/.test(x) ? ' ' + x + ' ' : h('kbd', null, x))), h('div', null, d)); }
document.addEventListener('keydown', e => {
  const tg = e.target, typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if (!cmdOpen()) openCmd(); else closeCmd(true); return; }
  if (cmdOpen()) {
    if (e.key === 'Escape') { e.preventDefault(); closeCmd(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = cmdk.items.length; if (n) { cmdk.act = (cmdk.act + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; markCmd(); } }
    else if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); runCmd(cmdk.act); }
    return;
  }
  if (!$('#posPop').hidden && e.key === 'Enter' && mod) { e.preventDefault(); submitPos(); return; }
  if (e.key === 'Enter' && mod) {
    if (tg && tg.id === 'editBox') { e.preventDefault(); saveEdit(); return; }
    if (tg && (/^(rinput|annWhy|presetName|sPrefAdd|hSearch|lSearch|wSearch)$/.test(tg.id) || /^c[nt]_/.test(tg.id))) return;
    if (pendingMarks() && !(tg && tg.id === 'input')) { e.preventDefault(); rewriteByMarks(); return; }
    e.preventDefault(); startNew(); return;
  }
  if (e.key === 'Escape') {
    if (!$('#posPop').hidden) { closePosEdit(true); return; }
    if (!$('#annPop').hidden) { closeAnn(); return; }
    if (!$('#selBar').hidden) { $('#selBar').hidden = true; const s = getSelection(); if (s) s.removeAllRanges(); return; }
    if (!pop.hidden) { hidePop(); return; }
    if (anyDrawer()) { closeAll(); return; }
    if ($('#toolbox').open) { closeTools(true); return; }
    if (optOpen) { const k = optOpen; optOpen = ''; renderOptions(); const b = pillOf(k); if (b) b.focus(); return; }
    if (editing) { editing = false; render(); return; }
    if (busy()) { stopAll(); return; }
    if (!$('#keycard').hidden) { $('#kcCancel').click(); return; }
    if (!$('#opts').hidden) { setOptions(false); $('#tuneMore').focus(); return; }
    if (!$('#resultMore').hidden) { fold($('#toggleActions'), false); $('#toggleActions').focus(); return; }
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || anyDrawer() || !$('#annPop').hidden || !$('#posPop').hidden || !keys1) return;
  const k = e.key;
  if (k === 'c' || k === 'C') { if (cur && !busy() && !compareOn) { e.preventDefault(); if (curStep() === 2) doRevCopy(setRevLabel); else doCopy(setCopyLabel); } }
  else if (k === 'e' || k === 'E') { if (cur && !compareOn) { e.preventDefault(); startEdit(); } }
  else if (k === 's' || k === 'S') { if (cur) { e.preventDefault(); toggleFav(); } }
  else if (k === '[' || k === ']') {
    if (!cur || busy()) return;
    const v = visibleTurns().map(x => x[1]); const i = v.indexOf(view);
    const ni = v[Math.max(0, Math.min(v.length - 1, i + (k === ']' ? 1 : -1)))];
    if (ni != null && ni !== view) { view = ni; compareOn = false; editing = false; diffOn = false; closeAnn(); render(); }
  }
  else if (k === '/') { e.preventDefault(); goHome(); }
  else if (k === '?') { renderKeys(); openDrawer('dKeys'); }
});


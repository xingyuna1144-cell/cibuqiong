/* ---------- 第八版：胶囊、批注、托盘、命令面板 ---------- */
for (const b of $$('#pills .pill[data-p]')) b.onclick = e => { if (optOpen === b.dataset.p) { optOpen = ''; renderOptions(); } else openPanel(b.dataset.p, e.detail === 0); };
$('#verify').onchange = () => setUi('verify', $('#verify').checked);
$('#jl').onchange = () => setConcise($('#jl').checked);
$('#cardNew').onclick = () => openCards(true);
$('#cardMgr').onclick = () => openCards(false);
$('#cardAdd').onclick = () => addCard(false);
$('#domAuto').onclick = clearDoms;
$('#presetForm').addEventListener('submit', e => { e.preventDefault(); if (savePreset($('#presetName').value)) $('#presetName').value = ''; });
// 点到外面就收起：按事件发生时的路径判断，点中的按钮被重画掉了也不会误判
document.addEventListener('click', e => {
  const path = e.composedPath ? e.composedPath() : [];
  const inside = sel => path.some(n => n.nodeType === 1 && n.matches(sel));
  if (optOpen && !inside('#pills, .opanel')) { optOpen = ''; renderOptions(); }
  if (!$('#annPop').hidden && !inside('#annPop, #selBar, .sg, .term')) closeAnn(true);
  if (!$('#posPop').hidden && !inside('#posPop, .posc, #posManual, #cmdk')) closePosEdit();
});
$('#out').addEventListener('click', e => {
  if (!annCan || e.target.closest('.term, .ph, input, button, a, pre')) return;
  const sel = getSelection();
  if (sel && !sel.isCollapsed && $('#out').contains(sel.anchorNode) && sel.toString().trim().length > 1) return;
  const sg = e.target.closest('.sg');
  if (!sg) return;
  if (!$('#annPop').hidden) {
    const empty = !$('#annWhy').value.trim() && !(annDraft && annDraft.tags.length);
    const same = annDraft && annDraft.q === sg.dataset.s;
    closeAnn(true);
    if (same && empty) return;
  }
  openAnn(sg.dataset.s, sg);
});
$('#out').addEventListener('keydown', e => {
  if (!annCan || (e.key !== 'Enter' && e.key !== ' ')) return;
  const sg = e.target.classList && e.target.classList.contains('sg') ? e.target : null;
  if (sg) { e.preventDefault(); openAnn(sg.dataset.s, sg); }
});
document.addEventListener('selectionchange', () => { clearTimeout(selTimer); selTimer = setTimeout(syncSelBar, 140); });
$('#selAnn').addEventListener('mousedown', e => e.preventDefault());
$('#selAnn').onclick = () => {
  const sel = getSelection(), r = sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null, q = selQ;
  $('#selBar').hidden = true;
  if (sel) sel.removeAllRanges();
  if (q) openAnn(q, null, r);
};
function annNow() { const t = curT(); if (!t) return; const had = (t.marks || []).length; if (saveMark(had > 0) || had) annRewrite(); }
$('#annWhy').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
  if (e.metaKey || e.ctrlKey) { e.preventDefault(); annNow(); return; }
  if (!e.shiftKey) { e.preventDefault(); saveMark(); }
});
$('#annSave').onclick = () => saveMark();
$('#annNow').onclick = annNow;
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => {
  const p = $('#annPop');
  if (p.hidden || !isNarrow()) return;
  p.style.bottom = Math.max(0, Math.round(window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop)) + 'px';
});
$('#rform').addEventListener('submit', e => {
  e.preventDefault();
  const t = curT();
  if (busy() || !t || t.state !== 'done') return;
  const v = $('#rinput').value.trim();
  if ((t.marks || []).length) {
    if (v) { t.marks.push({id: rid(), q: '', tags: [], why: v.slice(0, 1000), always: false, ts: Date.now()}); persist(cur); fbRecord(cur, t); }
    $('#rinput').value = '';
    annRewrite();
  } else if (v) { $('#rinput').value = ''; t.marks = t.marks || []; t.marks.push({id: rid(), q: '', tags: [], why: v.slice(0, 1000), always: false, ts: Date.now()}); persist(cur); fbRecord(cur, t); annRewrite(); }
  else $('#rinput').focus();
});
for (const [id, k] of [['#itMore', 'more'], ['#itWords', 'words'], ['#itNotes', 'notes']]) $(id).onclick = () => { insTab = k; render(); };
$('#mAnn').onclick = rewriteByMarks;
$('#annDockGo').onclick = rewriteByMarks;
window.addEventListener('scroll', schedDock, {passive: true});
window.addEventListener('resize', schedDock);
$('#openCmd').onclick = openCmd;
$('#cmdkInput').addEventListener('input', () => { cmdk.act = 0; renderCmd(); });
$('#cmdk').addEventListener('mousedown', e => { if (e.target === $('#cmdk')) { e.preventDefault(); closeCmd(true); } });
$('#prefForm').addEventListener('submit', e => { e.preventDefault(); if (addPrefText($('#sPrefAdd').value)) $('#sPrefAdd').value = ''; });
$('#sBg').addEventListener('input', () => { cfg.bg = $('#sBg').value.trim(); save('cfg', cfg); });
$('#recentAll').onclick = () => $('#openHist').click();


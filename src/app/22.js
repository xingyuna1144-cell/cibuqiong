/* ---------- 抽屉 ---------- */
let lastFocus = null;
function openDrawer(id) { closeAll(true); lastFocus = document.activeElement; enter($('#' + id), 'closing'); enter($('#scrim'), 'out'); bgInert(true); const f = $('#' + id).querySelector('input,select,button:not([data-close])'); if (f) f.focus(); }
function closeAll(keepFocus) {
  if (!$('#dCards').hidden && !$('#dCards').classList.contains('closing')) pruneCards();
  closePosEdit();
  const s = $('#scrim');
  if (keepFocus) { for (const d of $$('.drawer').concat(s)) { clearTimeout(d._lv); d.classList.remove('closing', 'out'); d.hidden = true; } }
  else { for (const d of $$('.drawer')) leave(d, 'closing', 200); leave(s, 'out', 200); }
  bgInert(false); syncRoute();
  if (!keepFocus && lastFocus && lastFocus.focus) { lastFocus.focus(); lastFocus = null; }
}
const anyDrawer = () => $$('.drawer').some(d => !d.hidden && !d.classList.contains('closing'));


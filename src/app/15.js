/* ---------- 浮层：行内词 ---------- */
const pop = $('#pop');
let popFor = null, popTimer = 0, popAt = 0, popPinned = false;
function showPop(btn) {
  const w = btn._word; if (!w) return;
  clearTimeout(popTimer);
  if (popFor !== btn || pop.hidden) popAt = Date.now();
  popFor = btn;
  pop.textContent = '';
  pop.append(h('b', null, w.term), w.en ? h('span', {class: 'en'}, w.en) : null, w.def ? h('p', null, w.def) : null, h('small', null, wordbook[w.term] ? '已收进词本' : '改写完成后会收进词本'));
  pop.hidden = false;
  if (window.matchMedia('(max-width:760px)').matches) return;
  const r = btn.getBoundingClientRect();
  const pw = Math.min(320, pop.offsetWidth);
  let left = r.left + window.scrollX;
  left = Math.max(8 + window.scrollX, Math.min(left, window.scrollX + document.documentElement.clientWidth - pw - 8));
  let top = r.bottom + window.scrollY + 6;
  if (r.bottom + pop.offsetHeight + 12 > window.innerHeight && r.top > pop.offsetHeight + 12) top = r.top + window.scrollY - pop.offsetHeight - 6;
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
}
function hidePop(delay) { clearTimeout(popTimer); popTimer = setTimeout(() => { pop.hidden = true; popFor = null; popPinned = false; }, delay || 0); }
document.addEventListener('mouseover', e => { const b = e.target.closest && e.target.closest('.term'); if (b) { if (pop.hidden) popPinned = false; showPop(b); } else if (popFor && !popPinned && !e.target.closest('.pop')) hidePop(120); });
document.addEventListener('focusin', e => { const b = e.target.closest && e.target.closest('.term'); if (b) showPop(b); });
document.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('.term')) hidePop(100); });
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.term');
  if (b) { e.preventDefault(); if (popFor === b && !pop.hidden && Date.now() - popAt > 500) hidePop(); else { showPop(b); popPinned = true; } return; }
  if (!e.target.closest('.pop')) hidePop();
});
window.addEventListener('scroll', () => { if (!pop.hidden && !window.matchMedia('(max-width:760px)').matches) hidePop(); }, {passive: true});


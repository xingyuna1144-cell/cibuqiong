/* ---------- 复制、打开 ---------- */
let copyArmed = false;
function setCopyLabel(s) { const b = $('#copy'); b.querySelector('span').textContent = s; const ok = s === '已复制'; b.classList.toggle('done', ok); b.querySelector('use').setAttribute('href', ok ? '#i-check' : '#i-copy'); if (ok) announce('已复制'); }
function promptWithFills(t) { return t && t.parsed ? fillText(t.parsed.prompt, effectiveFills(t)) : ''; }
function currentCopyText() {
  const t = cur && cur.turns[view];
  if (!t || !t.parsed) return '';
  const base = promptWithFills(t);
  const extra = (t.attText || '').trim();
  return extra ? base + '\n\n附上的材料：\n' + extra : base;
}
async function writeClip(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const ta = h('textarea', {style: 'position:fixed;opacity:0;top:0;left:0'}); ta.value = text; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
    ta.remove();
    return ok;
  }
}
function selectOut() { const r = document.createRange(); r.selectNodeContents($('#out')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
async function doCopy(btnLabelSetter, force) {
  const t = cur && cur.turns[view];
  if (!t || !t.parsed) return false;
  const n = unfilled(t.parsed.prompt, effectiveFills(t));
  if (n && !force && !copyArmed) {
    copyArmed = true;
    btnLabelSetter('还有 ' + n + ' 处没填，再点一次照原样复制');
    const first = $$('#out .ph').find(x => !x.value.trim()); if (first) first.focus();
    setTimeout(() => { if (copyArmed) { copyArmed = false; btnLabelSetter('复制'); } }, 5000);
    return false;
  }
  copyArmed = false;
  const ok = await writeClip(currentCopyText());
  if (ok) fbCopied(t);
  if (ok) { btnLabelSetter('已复制'); setTimeout(() => btnLabelSetter('复制'), 1600); }
  else { selectOut(); btnLabelSetter('已选中，按 ' + (isMac ? '⌘' : 'Ctrl') + '+C 复制'); setTimeout(() => btnLabelSetter('复制'), 3000); }
  return ok;
}
function toast(msg) { const el = $('#toast'); el.textContent = msg; enter(el, 'out'); clearTimeout(toast.t); toast.t = setTimeout(() => leave(el, 'out', 200), Math.max(2600, String(msg).length * 120)); }
for (const a of $$('.openx')) a.addEventListener('click', () => {
  writeClip(currentCopyText()).then(ok => { if (ok) fbCopied(cur && cur.turns[view]); return ok; }).then(ok => toast(ok ? '提示词已复制，在新打开的对话里粘贴就行' : '没能自动复制，请先点「复制」'));
});
for (const a of $$('.openr')) a.addEventListener('click', e => {
  const t = cur && cur.turns[view];
  if (!t || !t.parsed || !(t.revRes || '').trim()) { e.preventDefault(); $('#revHint').textContent = '先把 ① 交回的结果贴进上面的框。'; $('#revRes').focus(); return; }
  writeClip(reviewText(t, true)).then(ok => toast(ok ? '复核提示词已复制，在新打开的对话里粘贴就行' : '没能自动复制，请先点「复制复核提示词」'));
});


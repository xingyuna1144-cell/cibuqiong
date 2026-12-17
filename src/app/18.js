/* ---------- 编辑、收藏、对比 ---------- */
function startEdit() {
  const t = cur && cur.turns[view];
  if (!t || !t.parsed || busy()) return;
  closeAnn(true); editing = true; diffOn = false;
  const box = $('#editBox'); box.value = promptWithFills(t);
  render(); box.hidden = false; box.focus();
}
function saveEdit() {
  const t = cur.turns[view];
  const text = $('#editBox').value.trim();
  editing = false;
  if (!text || text === promptWithFills(t)) { render(); return; }
  const p = t.parsed;
  const raw = '<target>' + (p.type || t.s.target) + (p.why ? '｜' + p.why : '') + '</target>\n<diagnosis>\n' + p.diag.map(d => d.from ? d.from + ' → ' + d.to : d.to).join('\n') + '\n</diagnosis>\n<prompt>\n' + text + '\n</prompt>\n<verify>\n' + (p.rev || '') + '\n</verify>\n<attach>\n' + p.attach.join('\n') + '\n</attach>\n<notes>\n</notes>\n<words>\n' + p.words.map(w => w.term + '｜' + (w.en || '-') + '｜' + w.def).join('\n') + '\n</words>\n<more>\n' + (p.more || []).map(w => w.term + '｜' + (w.en || '-') + '｜' + w.def).join('\n') + '\n</more>';
  cur.turns.push({tid: rid(), marks: [], user: '我手动把提示词改成了下面这一版，之后在这一版上接着改。', raw, label: '手改', parent: view, s: {...t.s}, state: 'done', parsed: parse(raw), err: null, fills: {}, attText: t.attText || ''});
  view = cur.turns.length - 1;
  persist(cur); render();
}
function toggleFav() {
  if (!cur) return;
  // 跑着的时候被清空了的记录：存不回去，别说收藏好了
  if (cur.dropped) { toast('这条记录已经清空了，收藏不了'); return; }
  cur.fav = !cur.fav;
  persist(cur); render();
  toast(cur.fav ? '已收藏，在「记录 → 收藏」里能找到' : '已取消收藏');
}


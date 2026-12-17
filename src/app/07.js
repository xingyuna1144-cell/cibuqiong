/* ---------- 消息 ---------- */
const oneLine = (v, n) => (v || '').replace(/[｜|]/g, '／').replace(/\s*\n+\s*/g, '；').trim().slice(0, n || 300);
// 领域写成「类别／细分领域、细分领域」；只选了类别就只写类别
function domLine(s) {
  const ds = (s.doms || []).map(id => LEX.domains.find(d => d.id === id)).filter(Boolean);
  if (ds.length) {
    const by = {};
    for (const d of ds) (by[d.cat] = by[d.cat] || []).push(d.name);
    return Object.keys(by).map(c => c + '／' + by[c].join('、')).join('；');
  }
  return s.cat || '';
}
function settingsLine(s) {
  let line = '设置：目标AI：' + (s.target === '成品' ? '写作' : s.target) + '｜野心：' + s.level + '｜篇幅：' + s.len + '｜验收：' + (s.verify ? '开' : '关') + '｜输出语言：' + s.outLang + '｜说明语言：中文';
  const dl = domLine(s), bg = oneLine(s.bg != null ? s.bg : cfg.bg), pref = oneLine(s.pref != null ? s.pref : cfg.pref, 800);
  if (dl) line += '｜领域：' + dl;
  if (bg) line += '｜背景：' + bg;
  if (pref) line += '｜偏好：' + pref;
  return line;
}
const safeText = t => t.replace(/<\/?原话>/g, m => m.replace('<', '＜').replace('>', '＞'));
const firstMsg = (orig, s, pos, by) => settingsLine(s) + (pos ? '\n' + posLine(pos, by) : '') + '\n\n<原话>\n' + safeText(orig) + '\n</原话>';
function chainOf(i, sess) {
  const out = [];
  for (let k = i; k >= 0; k = sess.turns[k].parent) out.unshift(sess.turns[k]);
  return out;
}
function buildMessages(sess, parentIdx, userText) {
  const msgs = [];
  if (parentIdx >= 0) for (const t of chainOf(parentIdx, sess)) { msgs.push({role: 'user', content: t.user}); msgs.push({role: 'assistant', content: t.raw}); }
  msgs.push({role: 'user', content: userText});
  return msgs;
}


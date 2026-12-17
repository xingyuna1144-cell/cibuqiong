/* ---------- 渲染：提示词正文 ---------- */
const PH = /【([^】\n]{1,40})】/g;
function promptNodes(text, words, fills, opts) {
  opts = opts || {};
  const frag = document.createDocumentFragment();
  const codeRe = /```[\w-]*\n?([\s\S]*?)(```|$)/g;
  let last = 0, m;
  const parts = [];
  while ((m = codeRe.exec(text))) { if (m.index > last) parts.push(['t', text.slice(last, m.index)]); parts.push(['c', m[1]]); last = codeRe.lastIndex; if (!m[0]) break; }
  if (last < text.length) parts.push(['t', text.slice(last)]);
  const used = new Set();
  const terms = (words || []).map((w, i) => ({w, i})).filter(x => x.w.term && x.w.term.length > 1).sort((a, b) => b.w.term.length - a.w.term.length);
  const addText = (s, parent) => {
    let pos = 0;
    while (pos < s.length) {
      let best = null;
      for (const x of terms) {
        if (used.has(x.i)) continue;
        const isAscii = /^[\x20-\x7e]+$/.test(x.w.term);
        const k = isAscii ? s.toLowerCase().indexOf(x.w.term.toLowerCase(), pos) : s.indexOf(x.w.term, pos);
        if (k >= 0 && (!best || k < best.k || (k === best.k && x.w.term.length > best.x.w.term.length))) best = {k, x};
      }
      if (!best) { parent.append(s.slice(pos)); break; }
      if (best.k > pos) parent.append(s.slice(pos, best.k));
      const word = best.x.w;
      const b = h('span', {class: 'term', 'data-term': word.term}, s.substr(best.k, word.term.length));
      b._word = word;
      parent.append(b);
      used.add(best.x.i);
      pos = best.k + word.term.length;
    }
  };
  const inline = (s, parent) => {
    let p = 0, mm;
    PH.lastIndex = 0;
    while ((mm = PH.exec(s))) {
      if (mm.index > p) addText(s.slice(p, mm.index), parent);
      const label = mm[1];
      if (/^已隐去/.test(label) || !opts.fill) parent.append(h('span', {class: 'lock'}, '【' + label + '】'));
      else {
        const v = fills && fills[label] != null ? fills[label] : (fillMem[label] || '');
        const inp = h('input', {class: 'ph', 'data-label': label, placeholder: label, value: v, 'aria-label': '填写：' + label, autocomplete: 'off'});
        sizePh(inp);
        inp.addEventListener('input', () => { sizePh(inp); if (opts.onFill) opts.onFill(label, inp.value); });
        parent.append(inp);
      }
      p = mm.index + mm[0].length;
    }
    if (p < s.length) addText(s.slice(p), parent);
  };
  for (const [kind, s] of parts) {
    if (kind === 'c') { frag.append(h('pre', {text: s.replace(/\n$/, '')})); continue; }
    if (!opts.sents) { inline(s, frag); continue; }
    // 一句一个 span：点哪句就批哪句
    for (const sg of splitSents(s)) {
      if (sg === '\n' || !/[\p{L}\p{N}]/u.test(sg)) { frag.append(sg); continue; }
      const span = h('span', {class: 'sg', 'data-s': sg.trim(), tabindex: '-1'});
      inline(sg, span);
      frag.append(span);
    }
  }
  return frag;
}
function sizePh(inp) {
  const s = inp.value || inp.placeholder || '';
  let w = 0; for (const ch of s) w += /[\x00-\xff]/.test(ch) ? 0.56 : 1;
  inp.style.width = Math.max(3.5, w + 1.4) + 'em';
}
function fillText(text, fills) {
  return text.replace(PH, (m0, label) => { const v = fills && fills[label]; return v && v.trim() ? v.trim() : m0; });
}
function unfilled(text, fills) {
  let n = 0; text.replace(PH, (m0, label) => { if (!/^已隐去/.test(label) && !(fills && fills[label] && fills[label].trim())) n++; return m0; });
  return n;
}
function effectiveFills(t) {
  const f = {};
  if (!t.parsed) return f;
  t.parsed.prompt.replace(PH, (m0, label) => { f[label] = t.fills[label] != null ? t.fills[label] : (fillMem[label] || ''); return m0; });
  return f;
}
function countOf(s) {
  const c = (s || '').replace(/```[\s\S]*?(```|$)/g, '');
  if (/[㐀-鿿]/.test(c)) return (c.replace(/\s/g, '').length) + ' 字';
  return (c.trim().split(/\s+/).filter(Boolean).length) + ' 词';
}
function diagNodes(ul, diag) {
  ul.textContent = '';
  for (const d of diag) ul.append(h('li', null, d.from ? h('span', {class: 'from'}, d.from) : null, d.from ? h('span', {class: 'arr', 'aria-hidden': 'true'}, '→') : null, h('span', {class: 'to'}, d.to)));
}
function moreNodes(ul, items) {
  ul.textContent = '';
  for (const w of items) ul.append(h('li', null, h('b', {class: 'mt'}, w.term, w.en ? h('span', {class: 'en'}, w.en) : null), h('span', {class: 'md'}, w.def), h('button', {type: 'button', class: 'add', disabled: busy(), onclick: () => addMore(w), 'aria-label': '加上' + w.term}, '加上')));
}
function wordNodes(ul, words) {
  ul.textContent = '';
  for (const w of words) ul.append(h('li', null, h('b', null, w.term, w.en ? h('span', {class: 'en'}, w.en) : null), h('span', null, w.def)));
}
function tokens(s) { return s.match(/[A-Za-z0-9_]+|\s+|[\s\S]/gu) || []; }
function diffNodes(a, b) {
  const A = tokens(a), B = tokens(b), n = A.length, m = B.length;
  const frag = document.createDocumentFragment();
  if (n * m > 600000) { frag.append(b); return frag; }
  const dp = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = [];
  const push = (op, s) => { const l = ops[ops.length - 1]; if (l && l[0] === op) l[1] += s; else ops.push([op, s]); };
  let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { push('=', A[i]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) push('-', A[i++]); else push('+', B[j++]); }
  while (i < n) push('-', A[i++]);
  while (j < m) push('+', B[j++]);
  for (const [op, s] of ops) frag.append(op === '=' ? s : h(op === '+' ? 'ins' : 'del', null, s));
  return frag;
}


/* ---------- 解析 ---------- */
const noThink = t => (t || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '');
const tagOf = (t, n) => { const m = t.match(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>')); return m ? m[1].trim() : null; };
const lines = s => (s || '').split('\n').map(x => x.replace(/^\s*[-*•·]\s*/, '').trim()).filter(Boolean);
function parseWords(w) {
  return lines(w).map(l => {
    if (/^（.*）$/.test(l)) return null;
    let term = '', en = '', def = '';
    if (/[｜|]/.test(l)) {
      const parts = l.split(/\s*[｜|]\s*/);
      term = parts[0]; en = parts.length > 2 ? parts[1] : ''; def = parts.length > 2 ? parts.slice(2).join('，') : (parts[1] || '');
    } else {
      const m = l.match(/^(.+?)\s*[—–]{1,2}\s*(.+)$/) || l.match(/^(.+?)\s+-\s+(.+)$/) || l.match(/^(.+?)[：:]\s*(.+)$/);
      if (m) { term = m[1]; def = m[2]; } else term = l;
      const k = term.match(/^(.+?)\s*[（(]([^）)]+)[）)]\s*$/);
      if (k) { term = k[1]; en = k[2]; }
    }
    term = term.replace(/^[「“"]|[」”"]$/g, '').trim();
    if (en === '-' || en === '—' || en === term) en = '';
    return term && term.length < 60 ? {term, en: en.trim(), def: def.trim()} : null;
  }).filter(Boolean);
}
function parseDiag(d) {
  return lines(d).map(l => {
    const m = l.split(/\s*(?:→|->|=>)\s*/);
    return m.length > 1 ? {from: m[0], to: m.slice(1).join(' → ')} : {from: '', to: l};
  }).slice(0, 4);
}
function parse(raw) {
  const t = noThink(raw);
  const r = {type: '', why: '', diag: [], prompt: tagOf(t, 'prompt'), rev: '', attach: [], notes: [], words: [], more: [], warn: ''};
  const rv = (tagOf(t, 'verify') || '').replace(/^（[^）]*）$/, '').trim();
  r.rev = /^(无|没有|不需要|留空|-|—|none|n\/a)$/i.test(rv) ? '' : rv;
  const tg = tagOf(t, 'target');
  if (tg) { const [a, ...b] = tg.split(/\s*[｜|]\s*/); r.type = a.replace(/\s/g, '').replace('对话ai', '对话AI'); r.why = b.join('，').replace(/^用户(已)?指定[，,、\s]*/, ''); }
  r.diag = parseDiag(tagOf(t, 'diagnosis'));
  r.notes = lines(tagOf(t, 'notes'));
  r.attach = lines(tagOf(t, 'attach')).filter(x => !/^（.*）$/.test(x) && !/^(无|没有|留空|-)$/.test(x)).slice(0, 3);
  r.words = parseWords(tagOf(t, 'words') || '');
  r.more = parseWords(tagOf(t, 'more') || '').slice(0, 4);
  if (r.prompt == null) {
    const i = t.indexOf('<prompt>');
    if (i >= 0) { r.prompt = t.slice(i + 8).replace(/<\/?(verify|attach|notes|words|more|target|diagnosis)>[\s\S]*$/, '').trim(); r.warn = 'cut'; }
    else { r.prompt = t.replace(/^```\w*\n?|```\s*$/gm, '').replace(/<(target|diagnosis|verify|attach|notes|words|more)>[\s\S]*?<\/\1>/g, '').replace(/<\/?(target|diagnosis|verify|attach|notes|words|more|prompt)>/g, '').trim(); r.warn = 'raw'; }
  }
  if (r.prompt === '无法改写') r.warn = 'refuse';
  return r;
}
function liveParse(raw) {
  const t = noThink(raw);
  const r = {phase: 0, diag: [], prompt: null};
  if (/<target>|<diagnosis>/.test(t)) r.phase = 1;
  const di = t.indexOf('<diagnosis>');
  if (di >= 0) {
    let s = t.slice(di + 11); const j = s.indexOf('</diagnosis>');
    if (j >= 0) s = s.slice(0, j); else s = s.split('\n').slice(0, -1).join('\n');
    r.diag = parseDiag(s);
  }
  const i = t.indexOf('<prompt>');
  if (i >= 0) {
    r.phase = 2;
    let s = t.slice(i + 8); const j = s.indexOf('</prompt>');
    if (j >= 0) { s = s.slice(0, j); r.phase = 3; }
    r.prompt = s.replace(/<\/?[a-z]*$/, '').replace(/^\n/, '');
  }
  return r;
}


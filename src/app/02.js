/* ---------- 词库 ---------- */
const LEX = JSON.parse($('#lex').textContent);
// 按原话挑最多 3 个领域：先看各领域命中几个不同的词，同分时看同一类别里一共命中多少（「运镜、布光、电影感」都指向影视），再按词库顺序
// 第一名之后的领域至少要有第一名三分之一的命中。原话一个都没命中时，按目标 AI 给一个默认领域；对话 AI 什么都接，不给默认领域，认不出就不附材料，免得减肥也附上凯利公式
// 词条合计不超过 LEX_CAP，免得参考比原话还喧宾夺主：拼参考时主领域多给、其余各最多 50 条，命中原话多的组排前面
const LEX_DEF = {'编程智能体': 'eng', '图像视频': 'image', '写作': 'writing'};
const LEX_CAP = 220;
const lexSize = d => d.groups.reduce((a, g) => a + g.items.length, 0);
function lexScore(lex, text) {
  const t = (text || '').toLowerCase();
  const rc = lexScore.rc || (lexScore.rc = new Map());
  return lex.domains.map((d, i) => {
    const m = t.match(rc.get(d.kw) || rc.set(d.kw, new RegExp(d.kw, 'gi')).get(d.kw)) || [];
    return {d, i, n: new Set(m.map(x => x.toLowerCase())).size};
  });
}
// 「关于我」的背景只在原话看不出领域时才拿来判断：原话讲的是这次的事，背景讲的是人
// 用户点选了细分领域就只用那几个；只点了领域（类别）就在这个类别里按原话挑，挑不出时用这一类的第一个细分领域
function lexPick(lex, text, target, bg, pin) {
  pin = pin || {};
  const doms = (pin.doms || []).map(id => lex.domains.find(d => d.id === id)).filter(Boolean);
  if (doms.length) return doms.slice(0, 3);
  let scored = lexScore(lex, text);
  if (bg && !scored.some(x => x.n > 0)) scored = lexScore(lex, bg);
  if (pin.cat) {
    const inCat = scored.filter(x => x.d.cat === pin.cat);
    if (inCat.length) {
      const c = lex.cats.find(z => z.name === pin.cat);
      const def = inCat.some(x => x.d.id === LEX_DEF[target]) ? LEX_DEF[target] : (c ? c.ids[0] : inCat[0].d.id);
      return lexPickTop(inCat, def).map(x => x.d);
    }
  }
  return lexPickTop(scored, LEX_DEF[target]).map(x => x.d);
}
function lexPickTop(scored, def) {
  const cs = {};
  for (const x of scored) cs[x.d.cat] = (cs[x.d.cat] || 0) + x.n;
  scored.sort((a, b) => b.n - a.n || (cs[b.d.cat] || 0) - (cs[a.d.cat] || 0) || a.i - b.i);
  const picks = [];
  if (scored.length && scored[0].n > 0) picks.push(scored[0]);
  else if (def) { const d = scored.find(x => x.d.id === def); if (d) picks.push(d); }
  if (!picks.length) return picks;
  const top = picks[0].n;
  for (const x of scored) {
    if (picks.length >= 3 || x.n < Math.max(1, Math.ceil(top / 3))) break;
    if (!picks.includes(x)) picks.push(x);
  }
  return picks;
}
function lexBlock(domains, text) { return lexBlockSel(pickTerms(domains, null, text, LEX_CAP, true)); }
const LEXALL = [];
for (const d of LEX.domains) for (const g of d.groups) for (const it of g.items) LEXALL.push({t: it[0], zh: it[1] || '', d: it[2], n: it[3] || '', dom: d.id, dn: d.name, g: g.g, nw: !!it[4], topic: it[5] || ''});
// 选词沿用原词条，保留词本和「不好」标记。主题只在本机用来筛选。
const topicRank = t => t === '作者性与共同进化' ? -1 : t === '备选表达' ? 1 : 0;
const LEXCOLLECTED = LEXALL.filter(x => x.topic).sort((a, b) => topicRank(a.topic) - topicRank(b.topic) || a.topic.localeCompare(b.topic, 'zh-CN'));
const LEXN = new Set(LEXALL.map(x => x.t.toLowerCase())).size;
const LEXNEW = LEXALL.filter(x => x.nw).length;
const lexNew = d => d.groups.reduce((a, g) => a + g.items.filter(it => it[4]).length, 0);
const isAsc = v => /^[\x20-\x7e]+$/.test(v);
// 提示词里出现的词库叫法：英文 3 个字符以上、中文 3 个字以上才认，避免把「节奏」「取舍」这类常用词也标出来
const LEXHL = (() => {
  const out = [], seen = new Set();
  const add = (surface, en, def) => { const k = surface.toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push({s: surface, en, def, ascii: isAsc(surface)}); };
  for (const x of LEXALL) {
    if (x.t.length >= 3) add(x.t, x.zh && x.zh !== x.t ? x.zh : '', x.d);
    if (x.zh && x.zh !== x.t && !isAsc(x.zh) && x.zh.length >= 3) add(x.zh, isAsc(x.t) ? x.t : '', x.d);
  }
  return out.sort((a, b) => b.s.length - a.s.length);
})();
function findAll(hay, needle, ascii, ci) {
  const H = ci ? hay.toLowerCase() : hay, N = ci ? needle.toLowerCase() : needle, res = [];
  let from = 0, k;
  while ((k = H.indexOf(N, from)) >= 0) {
    const okB = !ascii || !/[A-Za-z0-9]/.test(H[k - 1] || ' '), okA = !ascii || !/[A-Za-z0-9]/.test(H[k + N.length] || ' ');
    if (okB && okA) res.push(k);
    from = k + 1;
  }
  return res;
}
function lexMatches(text, words) {
  if (!text) return [];
  const spans = [], res = [];
  const free = (k, n) => spans.every(([a, b]) => k + n <= a || k >= b);
  const have = new Set();
  for (const w of words || []) {
    if (!w.term) continue;
    have.add(w.term.toLowerCase());
    const k = findAll(text, w.term, isAsc(w.term), isAsc(w.term))[0];
    if (k != null) spans.push([k, k + w.term.length]);
  }
  for (const e of LEXHL) {
    if (res.length >= 8) break;
    if (have.has(e.s.toLowerCase())) continue;
    const ci = e.ascii && (e.s.length >= 6 || /[\s-]/.test(e.s));
    const k = findAll(text, e.s, e.ascii, ci).find(i => free(i, e.s.length));
    if (k == null) continue;
    spans.push([k, k + e.s.length]); have.add(e.s.toLowerCase());
    res.push({term: text.substr(k, e.s.length), en: e.en, def: e.def, lex: true});
  }
  return res;
}
const withLex = p => (p.words || []).concat(lexMatches(p.prompt, p.words));
function lexFind(term) {
  const k = (term || '').toLowerCase();
  return LEXALL.find(x => x.t.toLowerCase() === k || (x.zh && x.zh.toLowerCase() === k)) || null;
}
// 边打字边提示行话：原话里的词（中文两个字一组，英文按词）去对词条的名字和大白话解释，只在当前领域里找。
// 只在词条的名字里含有你说的词时才提示（比如「跳跃」→ 跳跃缓冲），解释里也对上的排前面；常见字、泛泛的词（规划、效果、模式）不算。宁缺毋滥，只给前三个
const CJK1 = /[㐀-鿿]/;
const SUG_STOP = new Set('的了是我你他她它们个这那就都还也和与把被让给很太有在要会能么吗呢吧啊着过得地没对帮请想一'.split(''));
const SUG_ASTOP = new Set(['app', 'logo', 'ppt', 'api', 'web', 'ios', 'css', 'html']);
const SUG_GEN = new Set('规划 优化 设计 制作 效果 方案 内容 用户 产品 系统 功能 管理 分析 提升 视频 图片 文案 一下 帮我 感觉 有点 这个 那个 什么 怎么 可以 需要 想要 时候 东西 问题 开始 结果 质量 风格 品牌 作品 首页 页面 网站 小红 红书 一张 一个 做个 写个 模式 照片 背景'.split(' '));
function grams(s, stop) {
  const out = new Set(), t = (s || '').toLowerCase();
  for (let i = 0; i + 1 < t.length; i++) {
    const a = t[i], b = t[i + 1];
    if (CJK1.test(a) && CJK1.test(b) && !(stop && (SUG_STOP.has(a) || SUG_STOP.has(b)))) out.add(a + b);
  }
  for (const w of t.match(/[a-z][a-z0-9-]{2,}/g) || []) out.add(w);
  return out;
}
let SUGIDX = null;
function sugIndex() {
  if (SUGIDX) return SUGIDX;
  const name = LEXALL.map(x => grams(x.zh + ' ' + x.t)), desc = LEXALL.map(x => grams(x.d));
  const df = new Map();
  LEXALL.forEach((x, i) => { for (const k of new Set([...name[i], ...desc[i]])) df.set(k, (df.get(k) || 0) + 1); });
  const N = LEXALL.length;
  SUGIDX = {name, desc, idf: k => Math.log(N / (1 + (df.get(k) || 0)))};
  return SUGIDX;
}
function suggest(text, domIds, k) {
  const v = (text || '').trim();
  if (v.length < 4 || !domIds.length) return [];
  const X = sugIndex(), q = grams(v, true), low = v.toLowerCase(), res = [];
  LEXALL.forEach((x, i) => {
    if (!domIds.includes(x.dom) || x.topic === '备选表达') return;
    if (low.includes(x.t.toLowerCase()) || (x.zh && low.includes(x.zh.toLowerCase()))) return;
    let sc = 0, nh = 0, dh = 0;
    for (const g of q) {
      if (SUG_GEN.has(g)) continue;
      if (CJK1.test(g[0]) && X.name[i].has(g)) { sc += 2 * X.idf(g); nh++; }
      else if (X.desc[i].has(g) && !SUG_ASTOP.has(g)) { sc += X.idf(g); dh++; }
    }
    if (nh >= 1 && sc >= 9) res.push({x, sc: sc + (dh ? 3 : 0)});
  });
  res.sort((a, b) => b.sc - a.sc);
  const seen = new Set(), out = [];
  for (const r of res) { const key = r.x.t.toLowerCase(); if (seen.has(key)) continue; seen.add(key); out.push(r.x); if (out.length >= k) break; }
  return out;
}
// 放进输入框时，英文叫法带上中文名，读着不费劲
const termLabel = x => x.zh && x.zh !== x.t && !isAsc(x.zh) && isAsc(x.t) ? x.zh + '（' + x.t + '）' : x.t;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
const sleep = ms => new Promise(r => setTimeout(r, ms));


/* ---------- 存储 ---------- */
const mem = {};
// 公开版只访问自己的浏览器数据。旧备份由用户在设置里主动导入。
const NS = document.documentElement.dataset.storePrefix;
const LS = (() => {
  try {
    const k = NS + 'probe';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch (e) { return null; }
})();
const load = (k, d) => { try { const v = LS ? LS.getItem(NS + k) : mem[k]; return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
// 存着的服务商这一版不认识（别的版本的页面存的）：这一页当没选，但存设置时照原样写回去，
// 等他在这一页自己选了一家再换（不然这一页随手存一下设置，就把另一页刚选的那家冲掉了）
let provKeep = '';
const save = (k, v) => { if (k === 'cfg' && provKeep) v = Object.assign({}, v, {provider: provKeep}); const s = JSON.stringify(v); try { if (LS) LS.setItem(NS + k, s); else mem[k] = s; } catch (e) { mem[k] = s; } };

const cfg = Object.assign({provider: '', p: {}, tier: 'complex', theme: '', bg: '', pref: ''}, load('cfg', {}));
if (!cfg.p || typeof cfg.p !== 'object') cfg.p = {};
{
  let moved = false;
  for (const id in RETIRED) { const e = cfg.p[id]; if (e && RETIRED[id][e.model]) { e.model = RETIRED[id][e.model]; moved = true; } }
  if (moved) save('cfg', cfg);
}
// 第十八版不再单列 OpenRouter、智谱、硅基流动：选过它们的挪到「自定义」接着用，地址、Key、模型照旧
{
  const GONE = {openrouter: {base: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-opus-5.5'}, zhipu: {base: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-5.4'}, siliconflow: {base: 'https://api.siliconflow.cn/v1', model: ''}};
  const g = GONE[cfg.provider];
  if (g) {
    const o = cfg.p[cfg.provider] || {}, c = cfg.p.custom || {};
    // 「自定义」里已经填了别的地址：不盖掉它，也不悄悄换到那一家，当没选，让人重新挑
    if (!c.key && !c.base) { cfg.p.custom = Object.assign({}, o, {base: o.base || g.base, model: o.model || g.model}); cfg.provider = 'custom'; }
    else cfg.provider = '';
    save('cfg', cfg);
  } else if (cfg.provider && cfg.provider !== 'claude' && !PRESETS[cfg.provider]) {
    // 认不出的服务商（别的版本的页面存的）：这一页当没选，设置页照常打开；存着的不动，等他在这一页选了一家再换
    provKeep = cfg.provider;
    cfg.provider = '';
  }
}
// 偏好是一条条的，可以单独停用；发给模型的是开着的那几条
if (!Array.isArray(cfg.prefs)) cfg.prefs = (cfg.pref || '').split('\n').map(x => x.trim()).filter(Boolean).map(t => ({t, on: true}));
const syncPref = () => { cfg.pref = cfg.prefs.filter(p => p.on !== false).map(p => p.t).join('\n'); };
syncPref();
// cfg.pos：以前「先定位再写」的开关。那一步已经拿掉了，只为旧数据和导入导出留着
if (typeof cfg.pos !== 'boolean') cfg.pos = true;
let trials = Object.assign({new: 0, raw: 0, tie: 0}, load('trials', {}));
// 改名前「词不穷改写后胜」记在 juye 这一格
if (trials.juye != null) { trials.new = Math.max(+trials.new || 0, +trials.juye || 0); delete trials.juye; }
const ui = Object.assign({target: '自动判断', level: '野', len: '精炼', outLang: '跟随原文', verify: false, doms: [], cat: '', card: '', concise: false}, load('ui', {}));
if (cfg.outLang && !load('ui', {}).outLang) ui.outLang = cfg.outLang;
if (ui.target === '成品') ui.target = '写作';
if (!TARGETS.some(x => x.v === ui.target)) ui.target = '自动判断';
if (!Array.isArray(ui.doms)) ui.doms = [];
ui.doms = ui.doms.filter(id => LEX.domains.some(d => d.id === id)).slice(0, 3);
if (ui.cat && !LEX.cats.some(c => c.name === ui.cat)) ui.cat = '';
let presets = load('presets', []).filter(p => p && p.name && p.s);
// 项目档案：每个项目一张短卡 {id, name, text, ts}。ui.card 是 ''（不带）、'*auto'（按原话挑一张）或某张卡的 id；ui.concise 是精炼开关
const CARD_AUTO = '*auto', CARD_MAX = 20, CARD_SOFT = 200;
let cards = (Array.isArray(load('cards', [])) ? load('cards', []) : []).filter(c => c && typeof c.id === 'string' && typeof c.text === 'string').slice(0, CARD_MAX);
if (typeof ui.card !== 'string' || (ui.card && ui.card !== CARD_AUTO && !cards.some(c => c.id === ui.card))) ui.card = '';
ui.concise = ui.concise === true;
// 词库里标了「不好」的词：{'领域id|叫法': 时间}，改写时不发给模型；lexbadup 记哪些已经写进页面数据库
let lexbad = load('lexbad', {});
if (!lexbad || typeof lexbad !== 'object' || Array.isArray(lexbad)) lexbad = {};
let lexbadUp = load('lexbadup', {});
let records = load('records', []);
let wordbook = load('words', {});
let fillMem = load('fills', {});
let cur = null, view = 0, compareOn = false, editing = false, diffOn = false, sample = null;
let feedback = load('feedback', []);
let fbUp = load('fbup', {});
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const inflight = new Set();
const inArtifact = !!(window.claude && typeof window.claude.use === 'function');
const busy = () => inflight.size > 0;

const detect = (async () => {
  try { if (inArtifact) sample = await window.claude.use('sample'); } catch (e) { sample = null; }
  if (sample) {
    if (!cfg.provider) cfg.provider = 'claude';
    setPrivacy();
  }
})();


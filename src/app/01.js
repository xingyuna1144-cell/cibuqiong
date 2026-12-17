/* ---------- 第十三版界面层：图标、离场动画、读屏播报、焦点 ---------- */
const SVGNS = 'http://www.w3.org/2000/svg';
function ico(id, cls) { const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('class', 'ico' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#' + id); s.append(u); return s; }
const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
const smooth = () => RM.matches ? 'auto' : 'smooth';
// 离场：先放离场动画，到点再藏；少动模式直接藏
function leave(el, cls, ms) {
  if (!el || el.hidden) return;
  clearTimeout(el._lv);
  if (RM.matches) { el.hidden = true; el.classList.remove(cls); return; }
  el.classList.add(cls);
  el._lv = setTimeout(() => { el.hidden = true; el.classList.remove(cls); }, ms);
}
function enter(el, cls) { if (!el) return; clearTimeout(el._lv); el.classList.remove(cls); el.hidden = false; }
let srLast = '';
function announce(msg) { const el = $('#sr'); if (!el || !msg) return; srLast = msg === srLast ? msg + ' ' : msg; el.textContent = srLast; }
const BG_SEL = '.skip, #netbar, #top, #main, .foot, #annDock, #mbar';
// 背后上锁放到第一帧画完以后：inert 会让整页重算样式，先让抽屉出来（遮罩已经挡住鼠标，焦点已经进去）
// 刚打开就关（手机上一帧要画很久）时，排着队的上锁不能再落下来，不然背后整页点不动
let bgT = 0, bgGen = 0;
function bgInert(on) {
  clearTimeout(bgT); bgT = 0;
  const g = ++bgGen;
  const set = v => { for (const el of $$(BG_SEL)) el.inert = v; };
  if (!on) { set(false); return; }
  requestAnimationFrame(() => { if (g === bgGen) bgT = setTimeout(() => { bgT = 0; if (g === bgGen) set(true); }); });
}
// 窄屏的批注是底部弹层：背后整页 inert，读屏只读这一张纸
let annInert = false;
function annModal(on) { if (on === annInert) return; annInert = on; bgInert(on); $('#annPop').setAttribute('aria-modal', on ? 'true' : 'false'); }
// 词库一个领域两三百条：先同步画 8 条（领域卡展开时一屏里本来就看不到几条），剩下的空闲时每批 80 条补上，打开抽屉不等整本排版
let lexJob = 0;
const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, {timeout: 150}) : setTimeout(fn, 16));
function lexFlush(list, q, job) {
  const put = n => { const f = document.createDocumentFragment(); for (const mk of q.splice(0, n)) f.append(mk()); list.append(f); };
  put(8);
  const more = () => { if (job !== lexJob || !q.length) return; put(80); if (q.length) idle(more); };
  if (q.length) idle(more);
}
const goKbd = () => isMac ? '⌘ ↵' : 'Ctrl ↵';
// 生成计时：每 100ms 只改一个文本节点
const T0 = new WeakMap(), LASTST = new WeakMap(), SRSEEN = new WeakMap();
let tickT = 0;
function tick(t) {
  const el = $('#phase .el');
  if (el && T0.has(t)) el.textContent = ((performance.now() - T0.get(t)) / 1000).toFixed(1) + ' 秒';
  if (!tickT) tickT = setInterval(() => { const c = curT(); if (!c || c.state !== 'run') { stopTick(); return; } tick(c); }, 100);
}
function stopTick() { clearInterval(tickT); tickT = 0; }
function srState(t, run, err, p) {
  const k = run ? 'run' + (t.kind === 'ann' ? 'a' : t.phase || 0) : err ? 'err' : p ? 'done' : '';
  const prev = SRSEEN.get(t);
  if (prev === k) return;
  SRSEEN.set(t, k);
  if (prev === undefined && !run) return; // 恢复记录、切版本：不播报
  if (run) announce(t.kind === 'ann' ? '正在按批注重写' : t.phase === 1 ? '正在再推一层' : t.phase === 2 ? '检查没过，再推一次' : '开始改写');
  else if (p && !err) announce('改写好了，' + countOf(p.prompt) + '。Tab 到稿子上，方向键逐句读，回车批注。');
}
function errTitle(e) { if (navigator.onLine === false) return '网断了，原话还在'; if (e && e.act === 'settings') return '连接要调一下，原话还在'; return '没改成，原话还在'; }
// 稿子：整篇只占一个 Tab 停靠点，方向键逐句走，回车或空格批注
function rovSents() {
  const all = $$('#out > .sg'), can = annCan && $('#out').classList.contains('ann');
  let cur0 = all.find(s => s.tabIndex === 0);
  for (const s of all) {
    if (!can) { s.tabIndex = -1; s.removeAttribute('role'); s.removeAttribute('aria-describedby'); continue; }
    if (!s.hasAttribute('role') && !s.querySelector('input')) { s.setAttribute('role', 'button'); s.setAttribute('aria-haspopup', 'dialog'); s.setAttribute('aria-describedby', 'sgTip'); }
  }
  if (can) { if (!cur0) cur0 = all[0]; for (const s of all) s.tabIndex = s === cur0 ? 0 : -1; }
}
let annRet = '';
function backToSg(q) {
  const all = $$('#out > .sg'), s = q && annCan ? all.find(x => sentMatch(x.dataset.s, q)) : null;
  if (!s) return;
  for (const x of all) x.tabIndex = x === s ? 0 : -1;
  s.focus({preventScroll: true});
}
function rovTabs(tl) {
  const tabs = Array.from(tl.querySelectorAll('[role=tab]')).filter(t => !t.hidden);
  const sel = tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0];
  for (const t of tabs) t.tabIndex = t === sel ? 0 : -1;
}
function initUI() {
  // 空闲时把每个抽屉和命令面板在看不见的状态下排一次版：同一个任务里开了就关，屏幕和读屏都看不到；
  // 第一次打开就不是冷启动（字形、表单控件第一次排版最慢，能差三四倍）
  const warm = [['dSet', () => renderSettings()], ['dWords', () => { setWTab('lex'); renderLex(); }], ['dEx', () => renderExLib()], ['dCards', () => renderCards()], ['cmdk', null], ['dHist', null], ['dKeys', () => renderKeys()], ['dRules', () => { $('#rulesText').textContent = META; }]];
  const warmStep = () => {
    const w = warm.shift(); if (!w) return;
    const el = $('#' + w[0]);
    if (el && el.hidden && !anyDrawer() && !cmdOpen()) {
      if (w[1]) w[1]();
      el.style.visibility = 'hidden'; el.style.animation = 'none'; el.hidden = false;
      void el.getBoundingClientRect().height;
      el.hidden = true; el.style.visibility = ''; el.style.animation = '';
    }
    idle(warmStep);
  };
  idle(warmStep);
  // 跳过链接：在 iframe 里锚点跳转不一定挪焦点，直接把焦点送到输入框
  $('.skip').addEventListener('click', e => { e.preventDefault(); goHome(); });
  // 离线：顶上一条，原话照样留着
  const net = () => { $('#netbar').hidden = navigator.onLine !== false; };
  window.addEventListener('online', () => { net(); toast('又连上网了'); });
  window.addEventListener('offline', () => { net(); announce('已离线'); });
  net();
  // 顶栏：滚动后才出现阴影
  const top = $('#top'); let sc = null;
  const onScroll = () => { const s = window.scrollY > 4; if (s !== sc) { sc = s; top.classList.toggle('scrolled', s); } };
  window.addEventListener('scroll', onScroll, {passive: true}); onScroll();
  // 单键快捷键可以关（WCAG 2.1.4）
  const k1 = $('#sKeys1');
  if (k1) { k1.checked = keys1; k1.onchange = () => { keys1 = k1.checked; save('keys1', keys1); }; }
  // tab：一个 Tab 停靠点，左右方向键切换并激活
  for (const tl of $$('[role=tablist]')) { const sync = () => rovTabs(tl); new MutationObserver(sync).observe(tl, {subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected', 'hidden']}); sync(); }
  document.addEventListener('keydown', e => {
    const tab = e.target.closest && e.target.closest('[role=tab]'); if (!tab) return;
    const tl = tab.closest('[role=tablist]'); if (!tl) return;
    const tabs = Array.from(tl.querySelectorAll('[role=tab]')).filter(t => !t.hidden && !t.disabled);
    const i = tabs.indexOf(tab); let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
    if (j < 0 || j === i) return;
    e.preventDefault();
    const nx = tabs[j], id = nx.id; nx.click();
    const again = (id && document.getElementById(id)) || Array.from(tl.querySelectorAll('[role=tab]')).filter(t => !t.hidden)[j];
    if (again) again.focus();
  });
  $('#out').addEventListener('keydown', e => {
    if (!annCan || !e.target.matches || !e.target.matches('#out > .sg')) return;
    const all = $$('#out > .sg'), i = all.indexOf(e.target); let j = -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = Math.min(all.length - 1, i + 1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = Math.max(0, i - 1);
    else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = all.length - 1;
    if (j < 0) return;
    e.preventDefault();
    for (const s of all) s.tabIndex = s === all[j] ? 0 : -1;
    all[j].focus({preventScroll: true}); all[j].scrollIntoView({block: 'nearest', behavior: smooth()});
  });
  $('#out').addEventListener('focusin', e => { const s = e.target; if (s.matches && s.matches('#out > .sg') && s.tabIndex !== 0) for (const x of $$('#out > .sg')) x.tabIndex = x === s ? 0 : -1; });
}

const META = JSON.parse($('#meta').textContent);
// v18 规则文件按「# 标题」分段：宪法、再推一层、批注、整篇意见、行话注释、范例
const RULES = (() => { const r = {}; let k = ''; for (const ln of META.split('\n')) { const m = ln.match(/^# (.+)$/); if (m) { k = m[1].trim(); r[k] = []; } else if (k) r[k].push(ln); } for (const x in r) r[x] = r[x].join('\n').trim(); return r; })();
const BUILTIN_EX = (RULES['范例'] || '').split(/^## /m).slice(1).map((b, i) => {
  const lines0 = b.split('\n'), head = lines0.shift(), body = lines0.join('\n');
  const hp = head.split('｜').map(x => x.trim());
  const o = (body.match(/^原话：(.*)$/m) || [])[1] || '', p = (body.match(/^改写：([\s\S]*)$/m) || [])[1] || '';
  // 沿用剩余范例的编号，手动导入旧备份时，停用的条目仍对应同一组。
  return {id: 'b' + (i + 1), tab: hp[0], target: hp[1] || '自动判断', original: o.trim(), prompt: p.trim(), builtin: true};
}).filter(x => x.original && x.prompt);


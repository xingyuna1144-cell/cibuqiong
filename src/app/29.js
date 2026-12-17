/* ---------- 命令面板：Ctrl/⌘ K，搜命令、设置、记录和行话 ---------- */
const cmdk = {items: [], act: 0};
const isDark = () => cfg.theme ? cfg.theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
function toggleTheme() { cfg.theme = isDark() ? 'light' : 'dark'; save('cfg', cfg); applyTheme(); toast(cfg.theme === 'dark' ? '换成深色了' : '换成浅色了'); }
function openIn(app) { const a = $('#cact .openx[data-app=' + app + ']'); if (a) a.click(); }
function goHome() { if (busy()) return; closeAnn(); cur = null; compareOn = false; editing = false; $('#keycard').hidden = true; render(); window.scrollTo(0, 0); $('#input').focus(); }
function cmdAll(q) {
  const t = curT(), done = !!(t && t.state === 'done' && t.parsed && t.parsed.warn !== 'refuse' && !compareOn);
  const nm = done ? (t.marks || []).length : 0;
  const A = [];
  const add = (g, label, run, o) => A.push(Object.assign({g, label, run, sub: '', hint: '', kw: ''}, o || {}));
  if ($('#input').value.trim() && !busy()) add('操作', '改写这句', () => startNew(), {hint: (isMac ? '⌘' : 'Ctrl') + ' ↵', kw: 'gaixie rewrite go'});
  if (busy()) add('操作', '停止', stopAll, {hint: 'Esc', kw: 'stop tingzhi'});
  if (done && nm && !busy()) add('操作', '按 ' + nm + ' 条批注改', annRewrite, {mad: true, kw: 'pizhu annotate'});
  if (done) {
    const ty = t.parsed.type || t.s.target;
    add('操作', '复制提示词', () => doCopy(setCopyLabel, true), {hint: 'C', kw: 'copy fuzhi'});
    if (ty !== '图像视频') add('操作', '复制并在 Claude 打开', () => openIn('claude'), {kw: 'claude open'});
    if (ty !== '图像视频' && ty !== '编程智能体') add('操作', '复制并在 ChatGPT 打开', () => openIn('chatgpt'), {kw: 'chatgpt open'});
    add('操作', '对整体提意见', () => { $('#rinput').focus(); $('#refineSec').scrollIntoView({block: 'center', behavior: smooth()}); }, {kw: 'yijian pizhu zhengti'});
    add('操作', '编辑提示词', startEdit, {hint: 'E', kw: 'edit bianji'});
    add('操作', cur.fav ? '取消收藏' : '收藏这条', toggleFav, {hint: 'S', kw: 'fav star shoucang'});
    if (t.parent >= 0) add('操作', diffOn ? '收起对比' : '对比上一版', () => { diffOn = !diffOn; closeAnn(); render(); }, {kw: 'diff duibi'});
    if (ty !== '图像视频') add('操作', '试跑对比', openTrial, {kw: 'trial shipao'});
    add('操作', exlib.some(x => x.prompt === t.parsed.prompt) ? '从范例库拿掉这版' : '这版进范例库', toggleExLib, {kw: 'fanli example'});
  }
  add('操作', '新的一句', goHome, {kw: 'new home xinde'});
  add('打开', '记录', () => $('#openHist').click(), {kw: 'history jilu'});
  add('打开', '词库', () => openLex(), {kw: 'lexicon ciku hanghua'});
  add('打开', '我的词本', () => openWords(), {kw: 'wordbook ciben'});
  add('打开', '设置', () => $('#openSet').click(), {kw: 'settings shezhi key'});
  add('打开', '范例库', () => $('#openEx').click(), {kw: 'fanli examples'});
  add('打开', '项目档案', () => openCards(false), {kw: 'dangan xiangmu project card beijing'});
  add('打开', '快捷键', () => $('#openKeys').click(), {kw: 'keys kuaijiejian'});
  add('打开', '看词不穷怎么改', () => $('#openRules').click(), {kw: 'rules guize'});
  add('打开', isDark() ? '换成浅色' : '换成深色', toggleTheme, {kw: 'theme dark light yanse'});
  for (const x of TARGETS) add('设置', '发给：' + x.label, () => setUi('target', x.v), {on: ui.target === x.v, kw: 'target fagei ' + x.v, more: true});
  for (const x of LANGS) add('设置', '语言：' + x.label, () => setUi('outLang', x.v), {on: ui.outLang === x.v, kw: 'language yuyan', more: true});
  add('设置', ui.concise ? '精炼：关掉' : '精炼：打开', () => setConcise(!ui.concise), {kw: 'jinglian concise short duan', more: true});
  if (cards.some(cardHas)) for (const x of [{v: '', label: '不带'}, {v: CARD_AUTO, label: '自动挑'}].concat(cards.filter(cardHas).map(c => ({v: c.id, label: cardName(c)})))) add('设置', '档案：' + x.label, () => setUi('card', x.v), {on: ui.card === x.v, kw: 'dangan xiangmu project card', more: true});
  add('领域', '领域：自动识别', clearDoms, {on: !ui.doms.length && !ui.cat, kw: 'domain lingyu auto zidong', more: true});
  for (const c of LEX.cats) add('领域', '领域：整个「' + c.name + '」', () => { ui.cat = c.name; ui.doms = []; save('ui', ui); renderOptions(); renderLive(); }, {on: ui.cat === c.name && !ui.doms.length, kw: 'domain lingyu', more: true});
  for (const d of LEX.domains) add('领域', '细分领域：' + d.name, () => toggleDom(d.id), {sub: d.cat, on: ui.doms.includes(d.id), kw: 'domain lingyu xifen', more: true});
  return A;
}
function cmdItems(q) {
  q = q.trim().toLowerCase();
  const ws = q.split(/\s+/).filter(Boolean);
  const hit = s => ws.every(w => s.includes(w));
  let A = cmdAll(q).filter(x => q ? hit((x.label + ' ' + x.sub + ' ' + x.kw + ' ' + x.g).toLowerCase()) : !x.more);
  const recs = records.filter(r => !q || hit((r.original || '').toLowerCase())).slice(0, q ? 6 : 4);
  for (const r of recs) A.push({g: q ? '记录' : '最近改写', label: r.original, sub: when(r.ts), run: () => restore(r)});
  if (q) {
    const seen = new Set();
    for (const x of LEXALL) {
      if (!hit((x.t + ' ' + x.zh + ' ' + x.d).toLowerCase())) continue;
      const k = x.t.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
      A.push({g: '行话（回车放进输入框）', label: termLabel(x), sub: x.dn, run: () => putInInput(x)});
      if (seen.size >= 8) break;
    }
  }
  return A;
}
function renderCmd() {
  const list = $('#cmdkList'); list.textContent = '';
  cmdk.items = cmdItems($('#cmdkInput').value);
  if (cmdk.act >= cmdk.items.length) cmdk.act = Math.max(0, cmdk.items.length - 1);
  let g = '';
  cmdk.items.forEach((x, i) => {
    if (x.g !== g) { g = x.g; list.append(h('div', {class: 'cg', 'aria-hidden': 'true'}, g)); }
    const el = h('div', {class: 'ci' + (x.mad ? ' mad' : ''), role: 'option', id: 'ci' + i, 'aria-selected': i === cmdk.act ? 'true' : 'false'},
      h('span', {class: 'cl'}, x.label, x.sub ? h('small', null, x.sub) : null), x.on ? h('span', {class: 'ch'}, '当前') : x.hint ? h('span', {class: 'ch'}, x.hint) : null);
    el.onmousemove = () => { if (cmdk.act !== i) { cmdk.act = i; markCmd(); } };
    el.onclick = () => runCmd(i);
    list.append(el);
  });
  if (!cmdk.items.length) list.append(h('div', {class: 'cmdk-empty'}, '没有对上的。可以搜命令、设置、记录里的原话，或词库里的行话。'));
  $('#cmdkInput').setAttribute('aria-activedescendant', cmdk.items.length ? 'ci' + cmdk.act : '');
}
function markCmd() {
  for (const el of $$('#cmdkList .ci')) el.setAttribute('aria-selected', el.id === 'ci' + cmdk.act ? 'true' : 'false');
  const el = $('#ci' + cmdk.act); if (el) el.scrollIntoView({block: 'nearest'});
  $('#cmdkInput').setAttribute('aria-activedescendant', el ? el.id : '');
}
function openCmd() {
  closeAll(true); hidePop(); closeAnn(true); optOpen = ''; renderOptions();
  lastFocus = document.activeElement;
  enter($('#cmdk'), 'closing'); bgInert(true); $('#cmdkInput').value = ''; cmdk.act = 0;
  renderCmd(); $('#cmdkInput').focus();
}
const cmdOpen = () => !$('#cmdk').hidden && !$('#cmdk').classList.contains('closing');
function closeCmd(restoreFocus) { leave($('#cmdk'), 'closing', 140); bgInert(false); if (restoreFocus && lastFocus && lastFocus.focus) lastFocus.focus(); }
function runCmd(i) { const x = cmdk.items[i]; if (!x) return; closeCmd(false); x.run(); }

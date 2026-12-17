/* ---------- 设置 ---------- */
function provOptions(sel, withClaude) {
  sel.textContent = '';
  if (withClaude && sample) sel.append(new Option('claude.ai 内置 Claude（免 Key）', 'claude'));
  for (const k in PRESETS) sel.append(new Option(PRESETS[k].name, k));
}
// 模型下拉：先放这一家常用的几个，再放「测试连接」时问到的这个 Key 能用的
const fetchedModels = {};
function fillModelList(pk, base) {
  const dl = $('#sModels'); dl.textContent = '';
  const seen = new Set();
  for (const m of (base || []).concat(fetchedModels[pk] || [])) if (!seen.has(m)) { seen.add(m); dl.append(new Option(m)); }
}
// 问这个 Key 能用哪些模型（不花钱），放进模型下拉；模型名不对时顺便列几个给他挑
async function loadModels(p, pk, out) {
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 15000);
  const ids = await listModels(p, ac.signal);
  clearTimeout(timer);
  if (!ids.length) return ids;
  fetchedModels[pk] = ids;
  if ($('#sProv').value === pk) fillModelList(pk, PRESETS[pk] ? PRESETS[pk].models : []);
  if (out) out.textContent += ' ' + modelsLine(ids);
  return ids;
}
const modelsLine = ids => '这个 Key 能用的模型有：' + ids.slice(0, 8).join('、') + (ids.length > 8 ? ' 等 ' + ids.length + ' 个' : '') + '，在「模型」里点开就能选。';
function renderSettings() {
  provOptions($('#sProv'), true);
  // 认不出的服务商（比如别的版本的页面存的）当没选，设置页照常画得出来
  const pk = PRESETS[cfg.provider] ? cfg.provider : sample ? 'claude' : 'deepseek';
  $('#sProv').value = pk;
  const isClaude = pk === 'claude';
  $('#sApi').hidden = isClaude;
  $('#sTierBox').hidden = !isClaude;
  $('#sTier').value = cfg.tier || 'complex';
  if (!isClaude) {
    const p = Object.assign({}, PRESETS[pk], cfg.p[pk] || {});
    $('#sBase').value = p.base || ''; $('#sModel').value = p.model || ''; $('#sKey').value = p.key || '';
    $('#sKey').placeholder = p.nokey ? '本地模型一般不用填' : '粘贴 API Key';
    fillModelList(pk, PRESETS[pk].models);
    const note = $('#sNote'); note.textContent = PRESETS[pk].note ? PRESETS[pk].note + ' ' : '';
    if (PRESETS[pk].keyUrl) note.append(h('a', {href: PRESETS[pk].keyUrl, target: '_blank', rel: 'noopener noreferrer'}, '去哪拿 Key'));
  }
  $('#sTheme').value = cfg.theme || '';
  $('#sPos').checked = cfg.pos !== false;
  $('#sWeb').checked = cfg.web !== false;
  $('#sBg').value = cfg.bg || ''; renderPrefs();
  updateDataNote();
  const p = prov();
  const st = $('#setStatus');
  st.textContent = ready() ? '正在用：' + p.name + (p.model ? ' · ' + p.model : '') : '还没接上模型。选一个服务商，填上 Key。';
  st.className = 'status ' + (ready() ? 'good' : 'bad');
}
function readSettingsForm() {
  const pk = $('#sProv').value;
  provKeep = ''; cfg.provider = pk;
  if (pk !== 'claude') cfg.p[pk] = {base: fullBase($('#sBase').value), model: $('#sModel').value.trim(), key: cleanKey($('#sKey').value)};
  cfg.tier = $('#sTier').value;
  save('cfg', cfg); syncRoute();
}
function applyTheme() { if (cfg.theme) document.documentElement.setAttribute('data-theme', cfg.theme); else document.documentElement.removeAttribute('data-theme'); }
function showKeycard() {
  const kc = $('#keycard');
  $('#kcCancel').textContent = cur ? '返回结果' : '返回原话';
  kc.hidden = false; $('#intro').hidden = true;
  kc.classList.toggle('denied', inArtifact); $('#kcIco').setAttribute('href', inArtifact ? '#i-lock' : '#i-key');
  if (inArtifact) {
    $('#kcTitle').textContent = '这里调不到 Claude';
    $('#kcText').textContent = '在 claude.ai 里打开时，词不穷用内置的 Claude，不用 Key。如果弹出了是否允许调用 Claude 的提示，请点允许，再点一次改写。想用自己的 Key，请用下载到电脑上的单文件版。';
    $('#kcRow').hidden = true; $('#kcAct').hidden = true; $('#kcNote').textContent = '';
    $('#kcTitle').focus();
    return;
  }
  const sel = $('#kcProv'); provOptions(sel, false);
  sel.value = PRESETS[cfg.provider] ? cfg.provider : 'deepseek';
  const upd = () => {
    const k = sel.value;
    $('#kcKey').value = (cfg.p[k] && cfg.p[k].key) || '';
    $('#kcKey').placeholder = PRESETS[k].nokey ? '本地模型不用填，直接保存' : '粘贴 API Key';
    $('#kcGet').hidden = !PRESETS[k].keyUrl; $('#kcGet').href = PRESETS[k].keyUrl || '#';
    $('#kcNote').textContent = '默认模型：' + (PRESETS[k].model || '需要在「更多设置」里填') + '。' + (PRESETS[k].note || '');
  };
  sel.onchange = upd; upd();
  $('#kcKey').focus();
}


function updateDataNote() {
  // 浏览器不让存（禁了网站数据、有的内嵌页面）：东西只在这一页开着时留着，别说存在浏览器里
  const stay = LS ? '存在这台浏览器里，换浏览器或清缓存就没了。' : '只留在这个页面里，关掉页面就没了。';
  $('#dataNote').textContent = (fbDb
    ? '记录、收藏、词本、批注、项目档案、常用组合、Key ' + stay + '例外：在 claude.ai 里打开时，' + fbWhat() + '也存进这个页面自己的数据库，页面主人和编辑者能看到。'
    : '记录、收藏、词本、批注、项目档案、常用组合、Key 都' + (LS ? '只' : '') + stay)
    + '导出的数据不含 Key。「导出批注」单独导出你批注过的版本和词库里标了「不好」的词，拿去改进词不穷用。' + fbEach();
}

/* ---------- 绑定 ---------- */
$('#go').onclick = () => startNew();
$('#mGo').onclick = () => startNew();
$('#copy').onclick = () => doCopy(setCopyLabel);
$('#mCopy').onclick = () => curStep() === 2 ? doRevCopy(s => { $('#mCopy').textContent = s === '复制复核提示词' ? '复制' : s; }) : doCopy(s => { $('#mCopy').textContent = s.length > 8 ? '还有空没填，再点照原样复制' : s; });
$('#revCopy').onclick = () => doRevCopy(setRevLabel);
$('#backCopy').onclick = doBackCopy;
$('#stWish').onclick = () => setStep(1);
$('#stRev').onclick = () => setStep(2);
$('#revRes').addEventListener('input', () => { const t = cur && cur.turns[view]; if (t) { t.revRes = $('#revRes').value; $('#revHint').textContent = ''; $('#revText').textContent = reviewText(t, false); saveFillsSoon(); } });
$('#revBack').addEventListener('input', () => { const t = cur && cur.turns[view]; if (t) { t.revBack = $('#revBack').value; saveFillsSoon(); } });
$('#revFull').addEventListener('toggle', () => { const t = cur && cur.turns[view]; if (t && t.parsed && $('#revFull').open) $('#revText').textContent = reviewText(t, false); });
$('#input').addEventListener('input', () => { autoGrow(); saveDraft(); if ($('#input').value.trim()) $('#emptyHint').hidden = true; clearTimeout(liveTimer); liveTimer = setTimeout(renderLive, 160); });
$('#editBtn').onclick = startEdit;
$('#editSave').onclick = saveEdit;
$('#editCancel').onclick = () => { editing = false; render(); };
$('#favBtn').onclick = toggleFav;
$('#diffBtn').onclick = () => { diffOn = !diffOn; closeAnn(); render(); };
$('#trialBtn').onclick = openTrial;
$('#attText').addEventListener('input', () => { const t = cur && cur.turns[view]; if (t) { t.attText = $('#attText').value; saveFillsSoon(); } });
$('#cmpBack').onclick = () => { compareOn = false; render(); };
$('#home').onclick = goHome;
$('#openHist').onclick = () => { histTab = 'all'; $('#hSearch').value = ''; renderHist(); openDrawer('dHist'); };
$('#hSearch').oninput = renderHist;
$('#hAll').onclick = () => { histTab = 'all'; renderHist(); };
$('#hFav').onclick = () => { histTab = 'fav'; renderHist(); };
$('#openWords').onclick = () => openLex();
$('#wtLex').onclick = () => { setWTab('lex'); renderLex(); };
$('#wtMine').onclick = () => { setWTab('mine'); $('#wMain').hidden = false; $('#wRev').hidden = true; renderWordList(); };
$('#lSearch').oninput = () => renderLex();
$('#lNewOnly').onchange = () => renderLex();
$('#lCollectedOnly').onchange = () => renderLex();
$('#wSearch').oninput = () => renderWordList();
$('#wReview').onclick = startReview;
$('#wCopyAll').onclick = async e => {
  const b = e.currentTarget;
  const text = Object.keys(wordbook).sort((a, c) => wordbook[c].ts - wordbook[a].ts).map(k => k + (wordbook[k].en ? '（' + wordbook[k].en + '）' : '') + '：' + (wordbook[k].def || '')).join('\n');
  const ok = await writeClip(text); b.textContent = ok ? '已复制' : '复制失败'; setTimeout(() => { b.textContent = '复制全部'; }, 1600);
};
$('#openSet').onclick = () => { renderSettings(); openDrawer('dSet'); };
$('#openKeys').onclick = () => { renderKeys(); openDrawer('dKeys'); };
$('#openRules').onclick = () => { $('#rulesText').textContent = META; openDrawer('dRules'); };
$('#copyRules').onclick = async e => { const b = e.currentTarget; const ok = await writeClip(META); b.textContent = ok ? '已复制' : '复制失败'; setTimeout(() => { b.textContent = '复制规则'; }, 1600); };
$('#scrim').onclick = () => closeAll();
for (const b of $$('[data-close]')) b.onclick = () => closeAll();
$('#sProv').onchange = () => { provKeep = ''; cfg.provider = $('#sProv').value; save('cfg', cfg); renderSettings(); };
for (const id of ['#sBase', '#sModel', '#sKey', '#sTier']) $(id).addEventListener('change', () => { readSettingsForm(); const keep = $('#sTestOut').textContent; renderSettings(); $('#sTestOut').textContent = keep; });
$('#sTheme').onchange = () => { cfg.theme = $('#sTheme').value; save('cfg', cfg); applyTheme(); };
$('#sForget').onclick = () => { const pk = $('#sProv').value; if (cfg.p[pk]) { cfg.p[pk].key = ''; save('cfg', cfg); } renderSettings(); };
$('#sTest').onclick = async () => {
  readSettingsForm();
  const out = $('#sTestOut');
  const p = prov(), pk = cfg.provider;
  const api = p && p.kind !== 'sample';
  if (api && p.base && !allowedBase(apiBase(p))) { out.className = 'status bad'; out.textContent = explain({code: 'blocked'}).msg; return; }
  // 还没填模型（本机模型、自定义默认是空的）：先问这个 Key 能用哪些模型（不花钱），列出来让他挑
  if (api && p.base && !p.model && (p.key || p.nokey)) {
    out.className = 'status'; out.textContent = '还没填模型，正在问这个 Key 能用哪些…';
    const ids = await loadModels(p, pk, null);
    out.className = 'status ' + (ids.length ? 'good' : 'bad');
    out.textContent = ids.length ? '还没填模型。' + modelsLine(ids) + '选好再点一次测试。' : '还没填模型，也没问到这个 Key 能用哪些。照服务商的说明填一个模型名，再点测试。';
    return;
  }
  if (!ready()) { out.className = 'status bad'; out.textContent = '先把接口地址、模型和 Key 填全。'; return; }
  out.className = 'status'; out.textContent = '正在测试…';
  // 本地模型第一次要先载入，等得和正式改写一样久
  const local = isLocal(p), cap = local ? NET.headLocal : 60000;
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), cap);
  const t0 = performance.now();
  // 只发一句「只回复 OK」，不带改写规则：花很少的钱，只看 Key、模型、接口地址通不通。
  // 它开始想或者开始写，就说明通了，不用等它写完（会先想很久的模型也不会被当成没回应）
  let alive = false;
  const live = t => { if (t !== '' && !alive) { alive = true; ac.abort(); } };
  try {
    try {
      if (p.kind === 'anthropic') await callAnthropic(p, [{role: 'user', content: '只回复 OK'}], live, ac.signal, true, null, {onThink: live});
      else if (p.kind === 'openai') await callOpenAI(p, [{role: 'user', content: '只回复 OK'}], live, ac.signal, null, {onThink: live});
    } catch (e) { if (!alive) throw e; }
    out.className = 'status good'; out.textContent = '连上了，可以用。这次用了 ' + ((performance.now() - t0) / 1000).toFixed(1) + ' 秒。';
    loadModels(p, pk, null);
  } catch (e) {
    out.className = 'status bad';
    out.textContent = ac.signal.aborted ? (local ? '本地模型 ' + Math.round(cap / 1000) + ' 秒还没开始回答：可能还在载入，等它载入完再点一次测试。' : Math.round(cap / 1000) + ' 秒没有回应：网络慢，或者它这会儿太忙。过一会儿再测一次，还不行就换个服务商。') : explain(e).msg;
    if (!ac.signal.aborted && (isNoModel(e) || e.status === 404)) loadModels(p, pk, out);
  }
  clearTimeout(timer);
};
$('#clearAll').onclick = e => {
  const b = e.currentTarget;
  if (b.dataset.armed) { dropCur(); for (const r of feedback) fbPush({id: r.id, gone: true, ts: Date.now()}); records = []; wordbook = {}; fillMem = {}; feedback = []; trials = {new: 0, raw: 0, tie: 0}; for (const k of Object.keys(lexbad)) { delete lexbad[k]; badPush(k); } save('lexbad', lexbad); save('records', records); save('words', wordbook); save('fills', fillMem); save('trials', trials); save('feedback', feedback); b.textContent = '已清空'; delete b.dataset.armed; render(); setTimeout(() => { b.textContent = '清空全部记录、词本和批注'; }, 1600); }
  else { b.dataset.armed = '1'; b.textContent = '再点一次，确认清空（不能恢复）'; setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; b.textContent = '清空全部记录、词本和批注'; } }, 4000); }
};
$('#kcSave').onclick = () => {
  const k = $('#kcProv').value, key = cleanKey($('#kcKey').value);
  if (!key && !PRESETS[k].nokey) { $('#kcKey').focus(); return; }
  provKeep = ''; cfg.provider = k; cfg.p[k] = Object.assign({base: PRESETS[k].base, model: PRESETS[k].model}, cfg.p[k] || {}, {key});
  save('cfg', cfg);
  if (!ready()) { renderSettings(); openDrawer('dSet'); return; }
  $('#keycard').hidden = true; startNew();
};
$('#kcKey').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#kcSave').click(); } });
$('#kcMore').onclick = () => { const k = $('#kcProv').value; provKeep = ''; cfg.provider = k; save('cfg', cfg); renderSettings(); openDrawer('dSet'); };


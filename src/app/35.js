/* ---------- 启动 ---------- */
applyTheme();
$('#goKbd').textContent = goKbd();
initUI();
$('#cmdKbd').textContent = isMac ? '⌘ K' : 'Ctrl K';
$('#annDockKbd').textContent = isMac ? '⌘ ↵' : 'Ctrl ↵';
$('#storeNote').hidden = !!LS;
if (!$('#input').value) $('#input').value = load('draft', '');
renderOptions();
renderExamples();
autoGrow();
renderLive();
render();
detect.then(() => { syncRoute(); if (!$('#dSet').hidden) renderSettings(); });
if (window.self === window.top && window.matchMedia('(min-width:1080px)').matches) $('#input').focus();
// 给测试看的只读入口
window.__cbq = window.__juye = {RULES, META, BUILTIN_EX, KEYS, PRESETS, checkText, isWriting, restore, guessCard, bgOf, sysFor, tooLong, FMT, matBlock, ui, api: {callAnthropic, callOpenAI, explain, listModels, cleanKey, apiBase, keyOwner}, get cards() { return cards; }, get feedback() { return feedback; }, get cur() { return cur; }, get view() { return view; }, get records() { return records; }};
}

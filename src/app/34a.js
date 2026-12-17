/* 首页和成稿页共用封存版的同一个编辑器。所有改写仍走 startNew。 */
function fold(control, visible) {
  $('#' + control.getAttribute('aria-controls')).hidden = !visible;
  control.setAttribute('aria-expanded', String(visible));
}
function setOptions(open) {
  fold($('#tuneMore'), open);
  if (!open && optOpen) { optOpen = ''; renderOptions(); }
}
function syncChoice() {
  const labels = [];
  if (ui.target !== '自动判断') labels.push($('#pvTarget').textContent);
  if (ui.cat || ui.doms.length) labels.push($('#pvDom').textContent);
  if (ui.card) labels.push($('#pvCard').textContent);
  if (ui.outLang !== '跟随原文') labels.push($('#pvLang').textContent);
  if (ui.concise) labels.push('精炼');
  const el = $('#chosen');
  el.textContent = el.title = labels.filter(Boolean).join(' · ');
  el.hidden = !el.textContent;
}
function syncRoute() {
  const p = ready() && prov();
  $('#routeName').textContent = p ? (p.name || '模型设置') : '连接模型';
  $('#connect').title = p ? [p.name, p.model].filter(Boolean).join(' · ') : '选择模型与服务商';
}
function syncAttachment() {
  const included = !editing && !!$('#attText').value.trim() && !$('#attachSec').hidden;
  $('#attachedState').hidden = !included;
}
function syncRunButton() {
  const inResult = !$('#result').hidden && busy();
  const host = inResult ? $('#runActions') : $('.gorow');
  if ($('#go').parentNode !== host) host.append($('#go'));
  $('#newLine').hidden = inResult;
  $('#backToText').disabled = inResult;
}
function syncDesk(hasCur) {
  document.body.classList.toggle('hasResult', hasCur);
  $('#composer').hidden = hasCur;
  if (hasCur) setOptions(false);
  else { $('#recentsBox').hidden = !records.length; autoGrow(); }
  syncRunButton();
  syncRoute();
}
function replaceDraft(text) {
  const input = $('#input');
  input.value = text;
  input.dispatchEvent(new Event('input', {bubbles: true}));
  clearTimeout(liveTimer);
  renderLive();
  $('#emptyHint').hidden = true;
  input.focus();
}
$('#clearDraft').onclick = () => replaceDraft('');
$('#tryOne').onclick = () => replaceDraft($('#tryOne span').textContent);
$('#connect').onclick = () => $('#openSet').click();
$('#tuneMore').onclick = () => setOptions($('#opts').hidden);
$('#toggleActions').onclick = () => fold($('#toggleActions'), $('#resultMore').hidden);
$('#attText').addEventListener('input', syncAttachment);
$('#kcCancel').onclick = () => {
  $('#keycard').hidden = true;
  render();
  (cur ? $('#backToText') : $('#input')).focus();
};
$('#backToText').onclick = goHome;
$('#newLine').onclick = () => { if (!busy()) { goHome(); replaceDraft(''); } };
function closeTools(focus) {
  $('#toolbox').open = false;
  if (focus) $('#toolbox > summary').focus();
}
document.addEventListener('click', e => {
  if (!$('#toolbox').open) return;
  if (e.target.closest('.toolMenu button')) closeTools(true);
  else if (!e.target.closest('#toolbox')) closeTools(false);
}, true);
document.addEventListener('focusin', e => {
  if ($('#toolbox').open && !e.target.closest('#toolbox')) closeTools(false);
});
$('#openLicense').onclick = () => {
  $('#dRules').classList.add('showLicense');
  $('#dRulesT').textContent = '使用许可';
  $('#license').open = true;
  openDrawer('dRules');
  $('#dRules .db').scrollTop = 0;
};
$('#openRules').addEventListener('click', () => {
  $('#dRules').classList.remove('showLicense');
  $('#dRulesT').textContent = '改写规则';
  $('#license').open = false;
  $('#dRules .db').scrollTop = 0;
}, true);

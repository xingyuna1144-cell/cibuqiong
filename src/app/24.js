/* ---------- 领域和细分领域：可选，不选就自动 ---------- */
function renderDomPanel() {
  const pinned = !!(ui.doms.length || ui.cat);
  if (!domBrowse) {
    const auto = pinned ? null : livePicks($('#input').value).doms[0];
    domBrowse = ui.cat || (ui.doms.length ? LEX.domains.find(d => d.id === ui.doms[0]).cat : auto ? auto.cat : LEX.cats[0].name);
  }
  $('#domAuto').setAttribute('aria-pressed', pinned ? 'false' : 'true');
  $('#dDom').textContent = ui.doms.length ? '按你选的细分领域写，附上它们的行话参考。最多选 3 个。' : ui.cat ? '只在「' + ui.cat + '」里按你的话挑细分领域。' : '不选也行：按你的话自动挑最多 3 个细分领域，附上它们的行话参考。';
  const cats = $('#domCats'); cats.textContent = '';
  for (const c of LEX.cats) {
    const has = ui.cat === c.name || ui.doms.some(id => c.ids.includes(id));
    cats.append(h('button', {type: 'button', role: 'tab', 'aria-selected': c.name === domBrowse ? 'true' : 'false', onclick: () => { domBrowse = c.name; renderDomPanel(); }}, c.name, has ? h('span', {class: 'dot', 'aria-label': '已选'}) : null));
  }
  const list = $('#domList'); list.textContent = '';
  const cat = LEX.cats.find(c => c.name === domBrowse) || LEX.cats[0];
  const whole = ui.cat === cat.name && !ui.doms.length;
  list.append(h('button', {type: 'button', class: 'chip allc', 'aria-pressed': whole ? 'true' : 'false', title: '不指定细分，在这一类里按你的话挑', onclick: () => { ui.cat = whole ? '' : cat.name; ui.doms = []; save('ui', ui); renderOptions(); renderLive(); }}, '整个「' + cat.name + '」'));
  for (const id of cat.ids) {
    const d = LEX.domains.find(x => x.id === id);
    list.append(h('button', {type: 'button', class: 'chip', 'data-dom': id, 'aria-pressed': ui.doms.includes(id) ? 'true' : 'false', title: lexSize(d) + ' 个行话', onclick: () => toggleDom(id)}, d.name));
  }
}
function toggleDom(id) {
  const i = ui.doms.indexOf(id);
  if (i >= 0) ui.doms.splice(i, 1);
  else { if (ui.doms.length >= 3) { toast('细分领域最多选 3 个，先取消一个'); return; } ui.doms.push(id); }
  ui.cat = '';
  save('ui', ui); renderOptions(); renderLive();
}
function clearDoms() { ui.doms = []; ui.cat = ''; save('ui', ui); renderOptions(); renderLive(); }

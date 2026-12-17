/* ---------- 边打字边识别：领域、相关行话 ---------- */
function livePicks(v) {
  if (ui.doms.length) return {pinned: true, doms: lexPick(LEX, v, ui.target, '', {doms: ui.doms})};
  if (ui.cat) return {pinned: true, cat: ui.cat, doms: (v || '').trim() ? lexPick(LEX, v, ui.target, oneLine(cfg.bg), {cat: ui.cat}) : []};
  const sc = lexScore(LEX, v);
  return {pinned: false, doms: sc.some(x => x.n > 0) ? lexPickTop(sc, null).map(x => x.d) : []};
}
let liveTimer = 0;
function renderLive() {
  const v = $('#input').value, box = $('#live');
  if (!v.trim()) { box.hidden = true; return; }
  const P = livePicks(v);
  const dr = $('#liveDom'); dr.textContent = '';
  dr.append(h('span', P.pinned ? {class: 'lk'} : {class: 'lk', title: '按关键词猜的；不对就在「领域」里自己选'}, P.pinned ? '你选的领域' : '可能相关'));
  if (P.doms.length) P.doms.forEach((d, i) => {
    if (i) dr.append(h('span', {class: 'lsep', 'aria-hidden': 'true'}, '·'));
    dr.append(h('button', {type: 'button', class: 'ld' + (P.pinned ? ' pin' : ''), title: P.pinned ? '点开可以改' : '按关键词猜的，点开可以固定或换掉', onclick: () => { domBrowse = ''; openPanel('Dom'); domBrowse = d.cat; renderDomPanel(); }}, d.name));
  });
  else dr.append(h('button', {type: 'button', class: 'ld', onclick: () => openPanel('Dom')}, P.cat || '还看不出领域，点这里选'));
  dr.append(h('span', {class: 'lsep', 'aria-hidden': 'true'}, '·'), h('button', {type: 'button', class: 'link', id: 'openLex', onclick: () => openLex()}, '翻词库'));
  const sr = $('#liveSug'); sr.textContent = '';
  const sug = P.doms.length ? suggest(v, P.doms.map(d => d.id), 3) : [];
  if (sug.length) {
    sr.append(h('span', {class: 'lk'}, '可能用得上'));
    for (const x of sug) {
      const zhFirst = x.zh && !isAsc(x.zh);
      sr.append(h('button', {type: 'button', class: 'sg2', title: x.d, onclick: () => putInInput(x)},
        h('b', null, zhFirst ? x.zh : x.t), zhFirst && isAsc(x.t) ? h('small', null, x.t) : null, h('span', {class: 'vh'}, '，放进输入框'), h('i', {'aria-hidden': 'true'}, '＋')));
    }
  }
  sr.hidden = !sug.length;
  const lc = $('#liveCard'); lc.textContent = '';
  if (ui.card === CARD_AUTO && cards.some(cardHas)) {
    const g = guessCard(v);
    lc.append(h('span', {class: 'lk'}, '档案'), h('button', {type: 'button', class: 'ld', title: '按你的话挑的，点开可以换', onclick: () => openPanel('Card', true)}, g ? cardName(g) + '（自动挑的）' : '对不上哪张，这次不带'));
  }
  lc.hidden = !lc.childNodes.length;
  box.hidden = false;
  // 同上：下次带着这句话打开时先照这个画好，词库到了再换成真的，高度一样
  save('live', {v, h: box.innerHTML});
}
let draftTimer = 0;
const saveDraft = () => { clearTimeout(draftTimer); draftTimer = setTimeout(() => save('draft', $('#input').value), 300); };

/* ---------- 项目档案：改写前选一张，只当背景；不选就不带 ---------- */
const cardById = id => cards.find(c => c.id === id) || null;
const cardName = c => (c.name || '').trim() || '未命名档案';
const cardHas = c => !!((c.name || '').trim() || (c.text || '').trim());
const CARD_PH = '在做什么、给谁看、做到什么水准、对标谁、几个自己人才用的词。比如：给独立游戏玩家做的 2D 平台跳跃游戏，Godot 4；要到 Steam 好评率 95% 以上；对标《空洞骑士》《蔚蓝》；自己人说「土狼时间」「跳跃缓冲」。';
// 「自动」时按原话挑一张：原话里出现档案的名字最算数，其次是两边共有的词（中文两个字一组、英文按词，泛泛的词不算），再次是两边落在同一个细分领域。挑不出或打平就不带
const cardMemo = new Map();
function cardFeat(c) {
  const k = c.id + '|' + c.ts;
  let f = cardMemo.get(k);
  if (!f) {
    const txt = (c.name || '') + ' ' + (c.text || '');
    f = {g: grams(txt, true), doms: new Set(lexScore(LEX, txt).filter(x => x.n > 0).map(x => x.d.id))};
    cardMemo.set(k, f);
  }
  return f;
}
function guessCard(text) {
  const v = (text || '').trim();
  if (!v || !cards.length) return null;
  const low = v.toLowerCase(), q = grams(v, true);
  const doms = new Set(lexScore(LEX, v).filter(x => x.n > 0).map(x => x.d.id));
  const rank = cards.filter(cardHas).map(c => {
    const f = cardFeat(c), nm = (c.name || '').trim().toLowerCase();
    let sc = nm.length >= 2 && low.includes(nm) ? 6 : 0;
    for (const x of q) if (f.g.has(x) && !SUG_GEN.has(x)) sc += 1;
    for (const d of doms) if (f.doms.has(d)) sc += 2;
    return {c, sc};
  }).sort((a, b) => b.sc - a.sc);
  if (!rank.length || rank[0].sc < 2 || (rank[1] && rank[1].sc === rank[0].sc)) return null;
  return rank[0].c;
}
// 改写那一刻的快照：之后改了卡，这一版和它的批注仍按当时那张
function cardSnap(text) {
  const auto = ui.card === CARD_AUTO;
  const c = auto ? guessCard(text != null ? text : $('#input').value) : cardById(ui.card);
  if (!c || !cardHas(c)) return null;
  return {id: c.id, name: (c.name || '').trim(), text: (c.text || '').trim().slice(0, 600), auto};
}
function renderCardPick() {
  const box = $('#segCard'), sel = cardById(ui.card);
  const list = cards.filter(c => cardHas(c) || c === sel);
  const items = list.length ? [{v: '', label: '不带'}, {v: CARD_AUTO, label: '自动挑'}].concat(list.map(c => ({v: c.id, label: cardName(c)}))) : [];
  seg(box, items, ui.card, v => setUi('card', v), false, 'chip');
  box.hidden = !items.length;
  $('#dCard').textContent = !list.length ? '每个项目一张短卡：在做什么、给谁看、做到什么水准、对标谁、几个自己人才用的词。选上的那张只当背景，帮模型对准行话、标准和对手，不往提示词里加你没提的事。'
    : ui.card === CARD_AUTO ? '按你这句话从档案里挑一张最对得上的，挑不出就不带。挑错了就换成手选。'
    : sel ? '这张只当背景：帮模型对准行话、标准和对手，不往提示词里加你没提的事。' : '不带档案，只按你这句话改写。';
  const pv = $('#cardPrev'); pv.hidden = !sel; pv.textContent = sel ? (sel.text || '').trim() || '这张还没写内容。' : '';
  $('#cardMgr').hidden = !cards.length;
  $('#pvCard').textContent = ui.card === CARD_AUTO ? '自动' : sel ? cardName(sel) : '不带';
  pillOf('Card').classList.toggle('on', !!ui.card);
}
let cardSaveT = 0, cardGone = null;
function saveCardsSoon() { clearTimeout(cardSaveT); cardSaveT = setTimeout(() => { save('cards', cards); renderOptions(); }, 300); }
function cardItem(c) {
  const nid = 'cn_' + c.id, tid = 'ct_' + c.id, cid = 'cc_' + c.id;
  const name = h('input', {id: nid, maxlength: '16', autocomplete: 'off', placeholder: '项目名，比如：词不穷、AI 漫剧《长夜》'});
  const text = h('textarea', {id: tid, class: 'ctext', rows: '5', maxlength: '600', placeholder: CARD_PH, 'aria-describedby': cid});
  name.value = c.name || ''; text.value = c.text || '';
  const cnt = h('span', {class: 'cnt', id: cid});
  const del = h('button', {type: 'button', class: 'link', onclick: () => delCard(c.id)}, '删掉这张');
  const lab = () => del.setAttribute('aria-label', '删掉这张档案「' + cardName(c) + '」');
  const sync = () => { const n = Array.from(text.value.trim()).length; cnt.textContent = n + ' 字' + (n > CARD_SOFT ? ' · 偏长，模型容易把它当成任务' : ''); cnt.classList.toggle('long', n > CARD_SOFT); };
  const put = () => { c.name = name.value.trim(); c.text = text.value; c.ts = Date.now(); lab(); saveCardsSoon(); };
  name.addEventListener('input', put);
  text.addEventListener('input', () => { sync(); put(); });
  sync(); lab();
  return h('li', {'data-card': c.id},
    h('div', {class: 'field'}, h('label', {for: nid}, '名字'), name),
    h('div', {class: 'field'}, h('label', {for: tid}, '写什么'), text),
    h('div', {class: 'cmeta'}, cnt, del));
}
function renderCards() {
  const ul = $('#cardList'); ul.textContent = '';
  for (const c of cards) ul.append(cardItem(c));
  $('#cardEmpty').hidden = !!cards.length;
  $('#cardAdd').disabled = cards.length >= CARD_MAX;
}
function openCards(fresh) {
  const a = document.activeElement;
  if (optOpen) { optOpen = ''; renderOptions(); }
  if (a && a.closest && a.closest('#pCard')) pillOf('Card').focus({preventScroll: true});
  cardGone = null; $('#cardUndo').textContent = '';
  renderCards();
  openDrawer('dCards');
  if (fresh) addCard(true);
}
function addCard(select) {
  if (cards.length >= CARD_MAX) { toast('档案最多 ' + CARD_MAX + ' 张，先删掉一张'); return; }
  const c = {id: 'c' + rid(), name: '', text: '', ts: Date.now()};
  cards.unshift(c); save('cards', cards);
  if (select) { ui.card = c.id; save('ui', ui); }
  renderCards(); renderOptions();
  const el = document.getElementById('cn_' + c.id); if (el) el.focus();
}
function delCard(id) {
  const i = cards.findIndex(c => c.id === id); if (i < 0) return;
  const c = cards[i], wasSel = ui.card === id;
  clearTimeout(cardSaveT);
  cards.splice(i, 1); save('cards', cards);
  if (wasSel) { ui.card = ''; save('ui', ui); }
  cardGone = {c, i, wasSel};
  renderCards(); renderOptions();
  const st = $('#cardUndo'); st.textContent = '';
  st.append('删掉了「' + cardName(c) + '」。', h('button', {type: 'button', class: 'link', onclick: undoCard}, '撤销'));
  const next = $('#cardList input') || $('#cardAdd'); next.focus();
}
function undoCard() {
  if (!cardGone) return;
  const {c, i, wasSel} = cardGone; cardGone = null;
  cards.splice(Math.min(i, cards.length), 0, c); save('cards', cards);
  if (wasSel) { ui.card = c.id; save('ui', ui); }
  $('#cardUndo').textContent = '';
  renderCards(); renderOptions();
  const el = document.getElementById('cn_' + c.id); if (el) el.focus();
  announce('恢复了档案「' + cardName(c) + '」');
}
// 关抽屉时把一个字没写的空卡收掉
function pruneCards() {
  clearTimeout(cardSaveT);
  const n = cards.length;
  cards = cards.filter(cardHas);
  if (ui.card && ui.card !== CARD_AUTO && !cardById(ui.card)) { ui.card = ''; save('ui', ui); }
  save('cards', cards);
  if (cards.length !== n) cardGone = null;
  renderOptions(); renderLive();
}

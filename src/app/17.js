/* ---------- ② 复核 ---------- */
// 复核提示词的固定框架；第六轮评测用的是同一份文字（_工作区_v5/评测_r6/2_接力/frame.py）
const REV = {
 zh: {
  codeOpen: "另一个 AI 按后面的任务改了这个项目，交回的说明附在最后。请你在同一个项目里独立复核。\n\n先看它的改动和代码本身，说明里的说法和数字一律当待查。先审它的测法：以改动前的版本为基线，按用户真正经历的那一段自己量；能复测的，换它没见过的输入再测一遍。",
  codeClose: "交回时结论先行：哪些改动留、哪些撤、下一步先做什么。再逐条判它的说法成立、偏了还是不成立，各附依据，标明哪些是你实测的、哪些是估算。不动它的改动，测量脚本另放；做不到的检查列出来交给我。",
  textOpen: "另一个 AI 按后面的任务交回了结果，请你独立复核。\n\n先自己看一手材料：我给的事实、数据和原文。它的说法和数字一律当待查，能算的自己重算，能查的查到出处。",
  textClose: "交回时结论先行：能不能直接用，哪些地方必须改。再逐条判它的说法成立、偏了还是不成立，各附依据，标明哪些是你重算或查证过的、哪些只是判断。哪里要改、往哪个方向改说清楚，改写留给原来那个 AI。要我补材料才能查的，列出来交给我。",
  focus: "这次重点：", task: ["<任务>", "</任务>"], att: ["<附上的材料>", "</附上的材料>"], res: ["<交回的结果>", "</交回的结果>"],
  resPh: "（这里接上你贴进来的结果）",
  back: "另一个 AI 独立复核了你交回的结果，下面是它的结论。它也可能错：逐条自己核实，成立的改掉，不成立的说明依据。改完照原来的要求交回。"
 },
 en: {
  codeOpen: "Another AI changed this project to carry out the task below; its report is at the end. Review its work independently, in the same project.\n\nStart from its changes and the code itself, and treat every claim and number in its report as unverified. Check how it measured first: take the version before its changes as the baseline and measure the part the user actually experiences yourself; where a test can be rerun, rerun it on inputs it has not seen.",
  codeClose: "Lead with the verdict: which changes to keep, which to revert, and what to do next. Then judge each of its claims as holding, skewed or not holding, with the evidence for each, marking what you measured and what you estimated. Leave its changes untouched and keep your measurement scripts separate; list any check you could not run for me to do.",
  textOpen: "Another AI returned a result for the task below. Review it independently.\n\nStart from the first-hand material yourself: the facts, data and source text I gave. Treat every claim and number in its result as unverified; recompute what can be computed and trace what can be checked to its source.",
  textClose: "Lead with the verdict: can it be used as is, and what must change. Then judge each of its claims as holding, skewed or not holding, with the evidence for each, marking what you recomputed or checked and what is only judgment. Say what needs to change and in which direction, and leave the rewriting to the AI that produced it. List anything you need more material from me to check.",
  focus: "Focus this time: ", task: ["<task>", "</task>"], att: ["<attached_material>", "</attached_material>"], res: ["<returned_result>", "</returned_result>"],
  resPh: "(the result you paste goes here)",
  back: "Another AI reviewed your result independently; its findings are below. It can be wrong too: check each point yourself, fix what holds, and explain with evidence what doesn't. Then hand back the result as originally asked."
 },
};
const isCode = t => ((t.parsed && t.parsed.type) || t.s.target) === '编程智能体';
const curStep = () => { const t = cur && cur.turns[view]; return t && t.parsed && t.parsed.rev && t.step === 2 && !compareOn ? 2 : 1; };
function revLang(t) { const o = t.s.outLang; if (o === 'English') return 'en'; if (o === '中文') return 'zh'; return /[㐀-鿿]/.test(t.parsed.prompt || '') ? 'zh' : 'en'; }
function reviewText(t, real) {
  const L = REV[revLang(t)], code = isCode(t);
  const parts = [code ? L.codeOpen : L.textOpen];
  if (t.parsed.rev) parts.push(L.focus + t.parsed.rev);
  parts.push(code ? L.codeClose : L.textClose);
  parts.push(L.task[0] + '\n' + promptWithFills(t) + '\n' + L.task[1]);
  const att = (t.attText || '').trim();
  if (att) parts.push(L.att[0] + '\n' + att + '\n' + L.att[1]);
  const res = (t.revRes || '').trim();
  parts.push(L.res[0] + '\n' + (res || (real ? '' : L.resPh)) + '\n' + L.res[1]);
  return parts.join('\n\n');
}
function renderRev(t) {
  const code = isCode(t);
  $('#revLead').textContent = code ? '① 的 AI 改完、交回说明后，把说明贴进下面，复制这张，在同一个项目里新开一个会话贴进去，最好换一家的 AI。' : '① 的 AI 交回结果后，把结果贴进下面，复制这张，交给另一家的 AI，至少新开一个对话。';
  $('#revFocus').textContent = t.parsed.rev;
  const rr = $('#revRes'), rb = $('#revBack'), key = String(view) + ':' + cur.id;
  if (rr.dataset.turn !== key) { rr.dataset.turn = key; rr.value = t.revRes || ''; rb.value = t.revBack || ''; $('#revBackBox').open = !!rb.value; $('#revHint').textContent = ''; }
  $('#revText').textContent = reviewText(t, false);
  for (const a of $$('.openr')) a.hidden = code && a.dataset.app === 'chatgpt';
}
function setStep(n) {
  const t = cur && cur.turns[view];
  if (!t || !t.parsed) return;
  t.step = n; editing = false; diffOn = false; render();
  if (n === 2 && !(t.revRes || '').trim()) setTimeout(() => $('#revRes').focus(), 30);
}
function setRevLabel(s) { $('#revCopy').querySelector('span').textContent = s; }
async function doRevCopy(setLabel) {
  const t = cur && cur.turns[view];
  if (!t || !t.parsed || !t.parsed.rev) return false;
  if (!(t.revRes || '').trim()) { $('#revHint').textContent = '先把 ① 交回的结果贴进上面的框。'; $('#revRes').focus(); return false; }
  const ok = await writeClip(reviewText(t, true));
  if (ok) { setLabel('已复制'); setTimeout(() => setLabel('复制复核提示词'), 1600); $('#revHint').textContent = ''; }
  else {
    $('#revFull').open = true; $('#revText').textContent = reviewText(t, true);
    const r = document.createRange(); r.selectNodeContents($('#revText')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    setLabel('已选中，按 ' + (isMac ? '⌘' : 'Ctrl') + '+C 复制'); setTimeout(() => setLabel('复制复核提示词'), 3000);
  }
  return ok;
}
async function doBackCopy() {
  const t = cur && cur.turns[view];
  if (!t || !t.parsed) return;
  const v = $('#revBack').value.trim();
  if (!v) { $('#revBack').focus(); toast('先把复核结论贴进框里'); return; }
  const ok = await writeClip(REV[revLang(t)].back + '\n\n' + v);
  toast(ok ? '已复制，贴回 ① 的那个对话就行' : '没能自动复制，请手动复制');
}


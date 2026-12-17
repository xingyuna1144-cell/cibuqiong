import { test, expect, openApp, mockModels, rewrite, GOOD, withProvider, trackErrors } from './helpers.mjs';

const sampleCfg = withProvider('deepseek', { key: 'sk-test' });
const noOverflow = async page => {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(0);
};

for (const [width,height] of [[320,640], [390,844], [1366,768]]) {
  test('公开版的空白首页、工具和改写选项 · ' + width, async ({ page }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({width,height});
    await openApp(page);
    for (const id of ['#openHist', '#openSet', '#toolbox summary', '#connect', '#home', '#input', '#go', '#tuneMore', '#tryOne', '#gallery > summary']) {
      await expect(page.locator(id)).toBeVisible();
    }
    await expect(page.locator('#openSet .tl')).toHaveCSS('position', 'static');
    await expect(page.locator('#openHist .tl')).toHaveCSS('position', 'static');
    for (const id of ['#result', '#keycard', '#opts', '#openWords', '#exCard', '#recentsBox', '#shareFeedback']) {
      await expect(page.locator(id)).toBeHidden();
    }
    await noOverflow(page);
    await page.locator('#toolbox > summary').click();
    for (const id of ['#openWords','#openEx','#openCmd','#openKeys']) await expect(page.locator(id)).toBeVisible();
    await noOverflow(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#toolbox > summary')).toBeFocused();
    await page.locator('#tuneMore').click();
    await expect(page.locator('#pills .pill:visible')).toHaveCount(5);
    await page.locator('.pill[data-p=Lang]').click();
    await expect(page.locator('#pLang')).toBeVisible();
    await noOverflow(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('#opts')).toBeHidden();
    await page.locator('#connect').click();
    await expect(page.locator('#dSet')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('#tryOne').click();
    await expect(page.locator('#input')).toHaveValue('画一只在雨里的猫');
    await expect(page.locator('#keycard')).toBeHidden();
    await page.locator('#go').click();
    await expect(page.locator('#keycard')).toBeVisible();
    await page.locator('#kcCancel').click();
    await expect(page.locator('#input')).toBeFocused();
    await page.locator('#clearDraft').click();
    await expect(page.locator('#input')).toHaveValue('');
    expect(errors).toEqual([]);
  });
}

test('查看、切换和带入全部八组范例，已有草稿可以取消替换，均不发请求', async ({page}) => {
  const calls = await mockModels(page, () => GOOD);
  await openApp(page,{storage:sampleCfg});
  const builtin = await page.evaluate(() => window.__cbq.BUILTIN_EX);
  expect(builtin).toHaveLength(8);
  await page.setViewportSize({width:320,height:720});
  for (const [i,ex] of builtin.entries()) {
    await page.locator('#gallery > summary').click();
    const tab = page.locator('#exTabs button').nth(i);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected','true');
    await expect(page.locator('#exCard')).toContainText(ex.original);
    await noOverflow(page);
    await page.locator('#exCard .primary').click();
    await expect(page.locator('#input')).toHaveValue(ex.original);
    await expect(page.locator('#input')).toBeFocused();
    await page.locator('#clearDraft').click();
  }
  await page.locator('#input').fill('保留这句');
  await page.locator('#gallery > summary').click();
  page.once('dialog', d=>d.dismiss());
  await page.locator('#exCard .primary').click();
  await expect(page.locator('#input')).toHaveValue('保留这句');
  expect(calls).toHaveLength(0);
  expect(await page.evaluate(()=>window.__cbq.records.length)).toBe(0);
});

test('改写后仍可收藏、编辑、切换版本、返回原话和另起一笔', async ({page}) => {
  const errors = trackErrors(page);
  await mockModels(page, () => GOOD);
  await openApp(page, {storage: sampleCfg});
  expect((await rewrite(page,'我想开一家咖啡店')).state).toBe('done');
  await expect(page.locator('#composer')).toBeHidden();
  await expect(page.locator('#copy')).toBeVisible();
  await expect(page.locator('#editBtn')).toBeHidden();
  await page.locator('#toggleActions').click();
  await page.locator('#favBtn').click();
  await expect(page.locator('#favBtn')).toHaveAttribute('aria-pressed','true');
  await page.locator('#editBtn').click();
  await page.locator('#editBox').fill('把店名写在杯子上。');
  await page.locator('#editSave').click();
  await expect(page.locator('#out')).toContainText('把店名写在杯子上');
  await page.locator('#vers button').first().click();
  await expect(page.locator('#out')).toContainText('咖啡馆');
  await page.locator('#backToText').click();
  await expect(page.locator('#input')).toHaveValue('我想开一家咖啡店');
  await page.locator('#recentsBox > summary').click();
  await page.locator('#recentList button').first().click();
  await page.locator('#newLine').click();
  await expect(page.locator('#input')).toHaveValue('');
  expect(await page.evaluate(()=>window.__cbq.records.length)).toBe(1);
  expect(errors).toEqual([]);
});

test('模拟 Artifact 请求，默认不访问数据库，同步权限不跨刷新，写入仅限公开版', async ({page}) => {
  await page.addInitScript(() => {
    window.log = {used:[], writes:[]};
    const db = {collection: name => ({doc: id => ({set: async row => window.log.writes.push([name,id,row])})})};
    window.claude = { use: async what => {
      window.log.used.push(what);
      return what==='sample' ? async()=>({text:''}) : what==='db' ? db : {id:async()=>'test_1'};
    }};
  });
  await openApp(page, {storage: {
    'cbq.feedback':[{id:'never-transfer',ts:1}],
    'cbq-public.feedback':[{id:'new-test',ts:2,marks:[]}],
    'cbq-public.lexbad':{'test|demo':3}, 'cbq-public.cfg':{shareFeedback:true}
  }});
  await page.locator('#openSet').click();
  await expect(page.locator('#shareFeedback')).not.toBeChecked();
  expect(await page.evaluate(()=>window.log)).toEqual({used:['sample'],writes:[]});
  await page.locator('#shareFeedback').check();
  await expect.poll(()=>page.evaluate(()=>window.log.writes.length)).toBe(2);
  const log=await page.evaluate(()=>window.log);
  expect(log.writes.every(row=>row[0].startsWith('publicFeedback/test_1/'))).toBe(true);
  expect(JSON.stringify(log)).not.toContain('never-transfer');
  await page.locator('#shareFeedback').uncheck();
  await expect(page.locator('#privacy')).toContainText('只存在这台浏览器');
  await page.locator('#shareFeedback').check();
  await page.reload();
  await page.locator('#openSet').click();
  await expect(page.locator('#shareFeedback')).not.toBeChecked();
  expect(await page.evaluate(()=>window.log)).toEqual({used:['sample'],writes:[]});
});

test('试跑前确认附加材料，取消不发送，确认后两侧使用同一份', async ({page}) => {
  const calls = await mockModels(page, () => GOOD);
  await openApp(page,{storage:sampleCfg});
  await rewrite(page,'我想开一家咖啡店');
  const start = calls.length;
  await page.locator('#toggleActions').click();
  await page.locator('#attBox > summary').click();
  await page.locator('#attText').fill('示例材料 ABC-987');
  await expect(page.locator('#attachedState')).toBeVisible();
  await page.locator('#trialBtn').click();
  const go = page.getByRole('button',{name:'开始试跑'});
  page.once('dialog', d=>d.dismiss());
  await go.click();
  expect(calls).toHaveLength(start);
  page.once('dialog', d=>d.accept());
  await go.click();
  await expect.poll(()=>calls.length).toBe(start+2);
  for(const c of calls.slice(start)) expect(c.body.messages.at(-1).content).toContain('示例材料 ABC-987');
});

test('页脚的使用许可可独立打开，回到规则抽屉时恢复原内容', async ({page})=>{
  await openApp(page);
  await page.locator('#openLicense').click();
  await expect(page.locator('#license .terms')).toBeVisible();
  await expect(page.locator('#rulesText')).toBeHidden();
  await expect(page.locator('#license')).toContainText('接单');
  await page.keyboard.press('Escape');
  await page.locator('#openRules').click();
  await expect(page.locator('#rulesText')).toBeVisible();
  await expect(page.locator('#license .terms')).toBeHidden();
});

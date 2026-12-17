import { test, expect } from './helpers.mjs';
import { openApp, trackErrors, NAME } from './helpers.mjs';

test('打开没有报错，名字对（原版是词不穷，fork 是 site.config.mjs 里的名字）', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  expect(await page.title()).toContain(NAME);
  await expect(page.locator('.bname')).toContainText(NAME);
  expect(await page.locator('body').innerText()).not.toContain('巨野');
  expect(errors).toEqual([]);
});

test('已有公开版数据时，只载入本版的配置', async ({ page }) => {
  await openApp(page, { storage: {
    'cbq-public.cfg': { provider: 'anthropic', p: { anthropic: { key: 'sk-ant-new' } } },
    'cbq.cfg': { provider: 'deepseek', p: { deepseek: { key: 'sk-old' } } },
    'juye.cfg': { provider: 'deepseek', p: { deepseek: { key: 'sk-old' } } },
  } });
  const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('cbq-public.cfg')));
  expect(cfg.provider).toBe('anthropic');
  expect(cfg.p.deepseek).toBeUndefined();
});

test('320 像素宽的手机上没有横向滚动条', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openApp(page);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});

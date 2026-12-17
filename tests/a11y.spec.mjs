import { test, expect } from './helpers.mjs';
import AxeBuilder from '@axe-core/playwright';
import { openApp, withProvider } from './helpers.mjs';

// WCAG 2.2 AA 自动能查的部分：首屏、手机首屏、深色、设置抽屉、填 Key 的卡片
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
// 等进场动画走完再查，不然半透明的那几帧会被当成对比度不够
const settle = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
const scan = async (page) => (await settle(page), await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`);

test('首屏（电脑）', async ({ page }) => {
  await openApp(page);
  expect(await scan(page)).toEqual([]);
});

test('首屏（手机 375 宽）', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openApp(page);
  expect(await scan(page)).toEqual([]);
});

test('深色（跟随系统）', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openApp(page);
  expect(await scan(page)).toEqual([]);
});

test('深色（在设置里选的，系统是浅色）', async ({ page }) => {
  await openApp(page, { storage: { 'cbq-public.cfg': { theme: 'dark' } } });
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark');
  expect(await scan(page)).toEqual([]);
});

test('设置抽屉', async ({ page }) => {
  await openApp(page, { storage: withProvider('deepseek', { key: 'sk-x' }) });
  await page.locator('#openSet').click();
  await page.waitForTimeout(400);
  expect(await scan(page)).toEqual([]);
});

test('填 Key 的卡片', async ({ page }) => {
  await openApp(page);
  await page.locator('#input').fill('我想开一家咖啡店');
  await page.locator('#go').click();
  await expect(page.locator('#keycard')).toBeVisible();
  await page.waitForTimeout(400);
  expect(await scan(page)).toEqual([]);
});

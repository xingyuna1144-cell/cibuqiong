import { defineConfig } from '@playwright/test';

// 测的是打包好的页面，先 `pnpm build`。TARGET 换别的文件来测：
//   (默认) dist/<名字>.html，原版是 dist/词不穷.html（名字在 site.config.mjs）
//   TARGET=/绝对路径/某个.html   比如拿旧版对比
// 本机用装好的 Chrome；CI 上用 Playwright 自带的 Chromium（需事先安装 Chromium）。
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 4,
  reporter: [['list']],
  use: {
    ...(CI ? {} : { channel: 'chrome' }),
    headless: true,
    viewport: { width: 1440, height: 900 },
    // 测试用的浏览器不连外网：模型服务商全在测试里模拟；万一有没模拟到的请求，在这里就断（不查域名、不走代理），不会真发出去。
    // 只管这个测试浏览器，不动电脑的网络设置
    launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1', '--no-proxy-server'] },
  },
});

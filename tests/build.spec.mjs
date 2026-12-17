import AxeBuilder from '@axe-core/playwright';
import { writeFile, readFile, readdir, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { test, expect, NAME } from './helpers.mjs';
import { readParts, readConfig, assemble, leftoverBrand, writeDist, ORIGINAL_BRAND } from '../scripts/build.mjs';

// 测的是打包规则本身：用一份固定的原版设置，图也用测试自己做的，不跟着 site.config.mjs 和 brand/ 变。
// 这样作者填了网址、平台链接，或者别人 fork 以后改了名字、作者、换了或删了图，这些测试仍可验证打包逻辑。
// 只有「阿星头像的指纹」那一条看原版自己的 brand/（fork 改了名字就跳过）
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = await readConfig({
  name: '词不穷',
  tagline: '把一句大白话，推成它的极限版本',
  description: '随口说你想要什么，词不穷沿你的方向推到顶、再越过一层，用内行的话写出来，复制就能发给 AI。',
  url: '',
  author: { name: 'AI阿星' },
  links: [{ label: '抖音', url: '' }, { label: '公众号', url: '', text: '' }, { label: 'GitHub', url: '' }],
});
const parts = await readParts();
// 测试自己的图：一张 1×1 的小图标、一张 32×16 的「头像」（打包只读尺寸、算指纹，不解码）；还有一个空的图文件夹
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x10, 0x00, 0x20, 0x03]), Buffer.alloc(16)]);
let dirs = null;
async function brands() {
  if (dirs) return dirs;
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'cbq-brand-'));
  const full = path.join(tmp, 'full'), none = path.join(tmp, 'none');
  await mkdir(full);
  await mkdir(none);
  await writeFile(path.join(full, 'favicon.png'), PNG);
  await writeFile(path.join(full, 'avatar.jpg'), JPG);
  return (dirs = { tmp, full, none });
}
test.afterAll(async () => {
  if (!dirs) return;
  const { tmp } = dirs;
  // 同一个进程可能接着跑这个文件的下一段测试：下回 brands() 重新建
  dirs = null;
  await rm(tmp, { recursive: true, force: true });
});
const assembled = async (over, which = 'full') => assemble(parts, { ...base, ...over }, (await brands())[which]);
const build = async (over) => (await assembled(over)).html;
// 改自那一行：原仓库地址填了以后「词不穷」带链接
const CREDIT = /<span>改自 (?:<a class="link" href="[^"]+" target="_blank" rel="noopener">)?词不穷(?:<\/a>)?（AI阿星）<\/span>/;
// brand/ 里还是阿星原来的那两张图吗（原版仓库里必须是；换了图要更新 scripts/build.mjs 里的 ORIGINAL_BRAND）
const BRAND = path.join(ROOT, 'brand');
const sha = async (f) => { try { return createHash('sha256').update(await readFile(path.join(BRAND, f))).digest('hex'); } catch { return ''; } };
const includedBrand = [];
for (const [file, fp] of Object.entries(ORIGINAL_BRAND)) {
  const hash = await sha(file);
  if (hash && hash.startsWith(fp)) includedBrand.push(file);
}
const head = (html) => html.slice(0, html.indexOf('<style>'));
const footer = (html) => html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));

test('默认设置：有标题、介绍、作者、头像小图标；没填网址就不带分享图', async () => {
  const html = await build({});
  const h = head(html);
  expect(h).toContain('<title>词不穷：把一句大白话，推成它的极限版本</title>');
  expect(h).toContain('<meta property="og:title"');
  expect(h).toContain('<meta name="author" content="AI阿星">');
  expect(h).toContain('rel="icon" type="image/png" href="data:image/png;base64,');
  expect(h).not.toContain('og:image');
  expect(h).toContain('<meta name="twitter:card" content="summary">');
});

test('平台链接都空着：页面最底下一个也不多', async () => {
  const html = await build({});
  expect(footer(html)).not.toContain('<a ');
});

test('填了网址和链接：分享图是完整地址、带版本号；链接出现在页面最底下；搜索引擎资料里写明是谁', async () => {
  const { html, img } = await assembled({
    url: 'https://example.github.io/cibuqiong/',
    links: [{ label: '抖音', url: 'https://www.douyin.com/user/xxx' }, { label: '公众号', text: 'AI阿星' }, { label: 'X', url: '' }],
  });
  const h = head(html);
  expect(img).toMatchObject({ file: 'avatar.jpg', width: 32, height: 16 });
  expect(h).toContain(`<meta property="og:image" content="https://example.github.io/cibuqiong/${img.file}?v=${img.v}">`);
  expect(img.v).toMatch(/^[0-9a-f]{8}$/);
  expect(h).toContain('<meta property="og:image:width" content="32">');
  expect(h).toContain('<link rel="canonical" href="https://example.github.io/cibuqiong/">');
  const f = footer(html);
  expect(f).toContain('<a class="link" href="https://www.douyin.com/user/xxx" target="_blank" rel="noopener me">抖音</a>');
  expect(f).toContain('<span>公众号：AI阿星</span>');
  expect(f).not.toContain('>X<');
  const ld = JSON.parse(h.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  expect(ld.author.name).toBe('AI阿星');
  expect(ld.author.sameAs).toEqual(['https://www.douyin.com/user/xxx']);
});

test('fork 改了名字：页面上的名字都换掉，印章取第一个字；最底下留一行改自词不穷', async () => {
  const html = await build({ name: '灵感机', tagline: '一句话变好提示词', author: { name: '某某' } });
  const credit = footer(html).match(CREDIT);
  expect(credit).toBeTruthy();
  // 许可文本必须原样保留原作的名称。派生版本的界面和元数据应使用派生版本名。
  const terms = await readFile(path.join(ROOT, 'LICENSE'), 'utf8');
  expect(html).toContain('<div class="terms">' + terms + '</div>');
  expect(html.replace(credit[0], '').replace(terms, '')).not.toContain('词不穷');
  expect(html).toContain('<title>灵感机：一句话变好提示词</title>');
  expect(html).toContain('<span class="seal seal1" aria-hidden="true"><i>灵</i></span>');
});

test('原版自己不显示改自那一行', async () => {
  expect(footer(await build({}))).not.toContain('改自');
});

test('brand/ 里没有图（fork 删了阿星的图、还没换上自己的）：照样打包，只是不带小图标和分享图', async () => {
  const { html, img } = await assembled({ url: 'https://example.github.io/cibuqiong/' }, 'none');
  const h = head(html);
  expect(img).toBeNull();
  expect(h).not.toContain('rel="icon"');
  expect(h).not.toContain('og:image');
  expect(h).not.toContain('twitter:image');
  expect(h).toContain('<meta name="twitter:card" content="summary">');
  const ld = JSON.parse(h.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  expect(ld.image).toBeUndefined();
});

test('换名或换作者时跳过保留的品牌图，缺少字标时用文字', async () => {
  for (const cfg of [{ ...base, name: '灵感机' }, { ...base, author: {name: '示例作者'} }]) {
    expect(await leftoverBrand(cfg)).toEqual(includedBrand);
    const { html, img } = await assemble(await readParts(), cfg);
    if (includedBrand.includes('avatar.jpg')) expect(img?.file).not.toBe('avatar.jpg');
    if (includedBrand.includes('favicon.png')) expect(head(html)).not.toContain('rel="icon"');
    if (includedBrand.includes('cibuqiong.webp') || !(await sha('cibuqiong.webp'))) {
      expect(html).toContain('id="hTitle" class="relabel"');
      expect(html).not.toContain('data:image/webp;base64,');
    }
  }
  const {html} = await assembled({}, 'none');
  expect(html).toContain('id="hTitle" class="relabel"');
  expect(await leftoverBrand({...base, name:'词不穷', author:{name:'AI阿星'}})).toEqual([]);
});

test('GitHub Pages 给的地址：末尾自动补 /；site.config.mjs 里写了别的网址，也用这一次真正放上去的地址', async () => {
  const pages = { SITE_URL: 'https://someone.github.io/cibuqiong' };
  expect((await readConfig({ name: '词不穷', url: '' }, pages)).url).toBe('https://someone.github.io/cibuqiong/');
  // fork 照搬了原作者的网址：分享卡片也指向 fork 自己的站
  expect((await readConfig({ name: '灵感机', url: 'https://original-author.example/cibuqiong/' }, pages)).url).toBe('https://someone.github.io/cibuqiong/');
  // 不在 GitHub Pages 上（没有 SITE_URL）就用自己填的
  expect((await readConfig({ name: '词不穷', url: 'https://mine.example' }, {})).url).toBe('https://mine.example/');
  // 只给设置、不给环境时不读 SITE_URL、CBQ_SITE_URL：这里真的设上，再看它们没被用上
  const had = { SITE_URL: process.env.SITE_URL, CBQ_SITE_URL: process.env.CBQ_SITE_URL };
  process.env.SITE_URL = pages.SITE_URL;
  process.env.CBQ_SITE_URL = 'https://prompts.example.com/';
  try {
    expect((await readConfig({ name: '词不穷', url: '' })).url).toBe('');
  } finally {
    for (const [k, v] of Object.entries(had)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});

test('GitHub Pages 给的地址还不是 https（刚绑了自己的域名）：这次不带分享图，但照样打包上线，不报错', async () => {
  const http = { SITE_URL: 'http://example.com/' };
  expect((await readConfig({ name: '词不穷', url: '' }, http)).url).toBe('');
  // 也不退回去用 site.config.mjs 里的（可能是照搬来的原作者网址）
  expect((await readConfig({ name: '灵感机', url: 'https://original-author.example/cibuqiong/' }, http)).url).toBe('');
});

test('仓库 Actions 变量 CBQ_SITE_URL 填了自己的网址：分享卡片用它；不是 https 开头的，打包直接报错，说清楚是这个变量', async () => {
  const env = (own) => ({ SITE_URL: 'https://someone.github.io/cibuqiong/', CBQ_SITE_URL: own });
  expect((await readConfig({ name: '词不穷', url: '' }, env('https://prompts.example.com'))).url).toBe('https://prompts.example.com/');
  // 只写了域名、或者是 http 的：不悄悄丢掉分享卡片
  for (const own of ['prompts.example.com', 'http://prompts.example.com/']) {
    await expect(readConfig({ name: '词不穷', url: '' }, env(own))).rejects.toThrow('CBQ_SITE_URL 要以 https:// 开头');
  }
  // 没设就用 Pages 给的
  expect((await readConfig({ name: '词不穷', url: '' }, env(''))).url).toBe('https://someone.github.io/cibuqiong/');
});

test('打包只清它自己上一次写下、这次不再写的文件：dist/ 里别的东西不碰；名字只改了大小写，也不会把刚写好的删掉', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cbq-dist-'));
  try {
    const img = { file: 'avatar.jpg', path: path.join((await brands()).full, 'avatar.jpg') };
    await mkdir(path.join(dir, '.git'));
    await writeFile(path.join(dir, 'CNAME'), 'prompts.example.com');
    await writeFile(path.join(dir, '旧版.html'), 'old');
    await writeDist(dir, 'Prompt lab', '<p>1</p>', img);
    // 第二次：名字只改了大小写，也不带分享图了
    await writeDist(dir, 'Prompt Lab', '<p>2</p>', null);
    expect((await readdir(dir)).sort()).toEqual(['.git', '.last-build.json', 'CNAME', 'Prompt Lab.html', 'index.html', '旧版.html'].sort());
    expect(await readFile(path.join(dir, 'Prompt Lab.html'), 'utf8')).toBe('<p>2</p>');
    expect(await readFile(path.join(dir, '旧版.html'), 'utf8')).toBe('old');
    // 旧的先删、新的后写（反过来的话，名字只改大小写时会把刚写好的删掉；那只在不分大小写的盘上看得出来）：
    // 新的写不进去（那个名字被一个文件夹占着）时，旧的也已经删了
    await writeDist(dir, 'Alpha', '<p>3</p>', null);
    await mkdir(path.join(dir, 'Beta.html'));
    await expect(writeDist(dir, 'Beta', '<p>4</p>', null)).rejects.toThrow();
    expect(await readdir(dir)).not.toContain('Alpha.html');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('深色的两段颜色（跟随系统、在设置里选深色）一模一样：改了一段忘了另一段，测试会说', async () => {
  const css = await readFile(path.join(ROOT, 'src', 'styles', 'app.css'), 'utf8');
  const sys = css.match(/@media \(prefers-color-scheme:dark\)\{:root:not\(\[data-theme=light\]\)\{([^}]*)\}\}/);
  const pick = css.match(/:root\[data-theme=dark\]\{([^}]*)\}/);
  expect(sys, '找不到跟随系统的那段深色').toBeTruthy();
  expect(pick, '找不到设置里选深色的那段').toBeTruthy();
  const decls = (s) => s.split(';').map((x) => x.trim()).filter(Boolean).sort();
  expect(decls(pick[1])).toEqual(decls(sys[1]));
});

test('自己在 site.config.mjs 里填的网址不是 https：打包时报错，说清楚要改哪里', async () => {
  await expect(readConfig({ name: '词不穷', url: 'http://example.com/' })).rejects.toThrow('url 要以 https:// 开头');
});

test('名字里有撇号、引号、斜杠这类会弄坏页面的符号，以点开头，或者空着：打包时就拦下，说清楚', async () => {
  for (const name of ["Ann's Prompt Lab", 'Say "Hi"', 'C:\\users', 'a/b', '<b>x</b>', '   ', '.NET 提示词', ' .hidden']) {
    await expect(readConfig({ name })).rejects.toThrow('name 不能空着');
  }
  expect((await readConfig({ name: 'Prompt Lab 2' })).name).toBe('Prompt Lab 2');
  // 没写名字就用原版的
  expect((await readConfig({})).name).toBe('词不穷');
});

test('填了平台链接以后，页面最底下那一行照样过无障碍检查', async ({ page }, info) => {
  const html = await build({ links: [{ label: '抖音', url: 'https://www.douyin.com/user/xxx' }, { label: 'B站', url: 'https://space.bilibili.com/1' }, { label: '公众号', text: 'AI阿星' }, { label: 'X', url: 'https://x.com/xxx' }] });
  const file = info.outputPath('links.html');
  await writeFile(file, html);
  for (const size of [{ width: 1440, height: 900 }, { width: 360, height: 780 }]) {
    await page.setViewportSize(size);
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => !!window.__cbq);
    await expect(page.locator('footer a.link')).toHaveCount(3);
    const r = await new AxeBuilder({ page }).include('footer').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  }
});

test('设置里的文字有引号、尖括号也不会弄坏页面', async () => {
  const html = await build({ description: '有"引号"和<b>尖括号</b>' });
  expect(head(html)).toContain('content="有&quot;引号&quot;和&lt;b&gt;尖括号&lt;/b&gt;"');
  expect(head(html)).not.toContain('<b>尖括号');
});

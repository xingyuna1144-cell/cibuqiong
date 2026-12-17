/**
 * 词不穷 build: assemble the page from src/ and site.config.mjs into dist/.
 *
 *   dist/<名字>.html          one self-contained file (double-click to use, works offline); the original is dist/词不穷.html
 *   dist/index.html           the same page, for static hosting (GitHub Pages, Cloudflare Pages, Netlify…)
 *   dist/og.jpg | avatar.jpg  the share-card image, when brand/ has one
 *   dist/.last-build.json     what this build wrote: the next build removes only those of them it no longer makes
 */
import { readFile, writeFile, readdir, mkdir, copyFile, access, rm } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const BRAND = path.join(ROOT, 'brand');
const DIST = path.join(ROOT, 'dist');
const ORIGINAL_NAME = '词不穷';
// 原版：fork 改了名字以后，页面最底下留一行「改自 词不穷（AI阿星）」。repo 填了原仓库地址就带链接；
// url 填原版网站的地址：fork 改了名字、网址却还是它时，打包会提醒
const UPSTREAM = { name: ORIGINAL_NAME, author: 'AI阿星', repo: '', url: '' };
// 阿星的头像、字标和小图标（sha256 前 16 位）：fork 改了名字却还用着它们时，打包时提醒换掉
export const ORIGINAL_BRAND = { 'avatar.jpg': '1144039e4a61513c', 'favicon.png': 'fc7c83fdb57de2c5', 'cibuqiong.webp': 'cfe15e708e2fbd84' };

export async function readParts() {
  const appDir = path.join(SRC, 'app');
  const files = (await readdir(appDir)).filter((f) => f.endsWith('.js')).sort();
  const app = (await Promise.all(files.map((f) => readFile(path.join(appDir, f), 'utf8')))).join('');
  const [template, styles, rules, lexicon] = await Promise.all([
    readFile(path.join(SRC, 'index.html'), 'utf8'),
    readFile(path.join(SRC, 'styles', 'app.css'), 'utf8'),
    readFile(path.join(SRC, 'data', 'rules.json'), 'utf8'),
    readFile(path.join(SRC, 'data', 'lexicon.json'), 'utf8'),
  ]);
  return { template, styles, rules, lexicon, app };
}

// 名字会原样写进页面的脚本、样式和文件名：这些符号会把整页弄坏（比如英文名里的撇号让程序整段跑不起来），打包时就拦下
const BAD_NAME = /['"\\\/:*?|<>&\r\n\u2028\u2029]/;

const slash = (u) => (u && !u.endsWith('/') ? u + '/' : u);
const HTTPS = /^https:\/\/[^\s"<>]+$/;

/**
 * site.config.mjs, checked and tidied. Pass a config object to check that instead of the file (the tests do).
 * Pass SITE_URL at build time to supply a deployment URL. CBQ_SITE_URL overrides it.
 * With an explicit config, pass env separately if needed.
 */
export async function readConfig(given, env = given ? {} : process.env) {
  const c = given || (await import(pathToFileURL(path.join(ROOT, 'site.config.mjs')).href)).default || {};
  const site = slash(String((env && env.SITE_URL) || '').trim());
  // 构建变量 CBQ_SITE_URL 指定自己的网址，优先于 SITE_URL
  const own = slash(String((env && env.CBQ_SITE_URL) || '').trim());
  const cfg = {
    name: String(c.name == null ? ORIGINAL_NAME : c.name).trim(),
    tagline: String(c.tagline || '').trim(),
    description: String(c.description || '').trim(),
    url: slash(String(c.url || '').trim()),
    author: { name: String((c.author && c.author.name) || '').trim() },
    links: Array.isArray(c.links) ? c.links : [],
  };
  // 以点开头的文件在 macOS、Linux 上看不见，打包清旧文件时也不碰它：不许这样起名
  if (!cfg.name || cfg.name.startsWith('.') || BAD_NAME.test(cfg.name)) throw new Error(`site.config.mjs: name 不能空着、不能以点开头，也不能带这些符号：' " \\ / : * ? | < > & 和换行（现在是「${cfg.name}」）`);
  if (cfg.url && !HTTPS.test(cfg.url)) throw new Error(`site.config.mjs: url 要以 https:// 开头（现在是 ${cfg.url}）`);
  // 自己填的变量填错了（只写了域名、是 http 的）：和 site.config.mjs 里的 url 一样直接报错，不悄悄丢掉分享卡片
  if (own && !HTTPS.test(own)) throw new Error(`仓库 Actions 变量 CBQ_SITE_URL 要以 https:// 开头（现在是 ${own}）`);
  // 部署时可传入 SITE_URL。如果指定了 CBQ_SITE_URL，优先用后者。
  // fork 照搬了原作者填的 url，分享卡片也不会指回原作者的网站
  if (own) {
    if (cfg.url && cfg.url !== own) console.warn(`提醒：site.config.mjs 里的 url（${cfg.url}）和仓库 Actions 变量 CBQ_SITE_URL（${own}）不一样，分享卡片用的是后者。`);
    cfg.url = own;
  } else if (site) {
    if (!HTTPS.test(site)) {
      // 还不是 https（比如刚绑了自己的域名、证书还没好）：这次先不带分享图，不让整个上线失败
      console.warn(`提醒：这次放上去的地址 SITE_URL=${site} 不是 https 开头的，这次分享卡片先不带图。放在 GitHub Pages 上的，等仓库 Settings → Pages 能勾上 Enforce HTTPS 以后就好了。`);
      cfg.url = '';
    } else {
      if (cfg.url && cfg.url !== site) console.warn(`提醒：site.config.mjs 里的 url（${cfg.url}）和这次放上去的地址（${site}）不一样，分享卡片用的是后者。放在 GitHub Pages 上时 url 可以空着；Pages 前面套了 CDN、用的域名没在 Pages 设置里绑定的，到仓库 Settings → Secrets and variables → Actions → Variables 加一个 CBQ_SITE_URL，填你的网址（https 开头）。`);
      cfg.url = site;
    }
  }
  for (const l of cfg.links) {
    if (l.url && !/^https?:\/\/[^\s]+$/i.test(l.url)) throw new Error(`site.config.mjs: 「${l.label}」的链接要以 https:// 开头（现在是 ${l.url}）`);
  }
  return cfg;
}

/** Replace a placeholder exactly once (sliced, so `$` in the code is never special). */
function fill(html, marker, value) {
  const i = html.indexOf(marker);
  if (i < 0 || html.indexOf(marker, i + 1) >= 0) throw new Error(`placeholder ${marker} must occur exactly once`);
  return html.slice(0, i) + value + html.slice(i + marker.length);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// JSON inside <script>: a "<" could close the tag, so write it as the JSON escape for "<"
const LT = String.fromCharCode(92) + 'u003c';
const jsonInScript = (o) => JSON.stringify(o).replace(/</g, LT);

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

/** Width and height of a PNG or JPEG. */
function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), type: 'image/png' };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5), type: 'image/jpeg' };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

/** The share image: brand/og.jpg (a wide card) if present, else the avatar (a small square card). */
async function shareImage(brand = BRAND, excluded = []) {
  for (const [file, large] of [['og.jpg', true], ['og.png', true], ['avatar.jpg', false], ['avatar.png', false]]) {
    if (excluded.includes(file)) continue;
    const p = path.join(brand, file);
    if (!(await exists(p))) continue;
    const buf = await readFile(p);
    const size = imageSize(buf);
    if (!size) throw new Error(`brand/${file} 不是 PNG 或 JPEG`);
    return { file, path: p, large, ...size, v: createHash('sha256').update(buf).digest('hex').slice(0, 8) };
  }
  return null;
}

function headTags(cfg, img, favicon) {
  const title = cfg.tagline ? `${cfg.name}：${cfg.tagline}` : cfg.name;
  const desc = cfg.description || cfg.tagline;
  const t = [];
  t.push(`<title>${esc(title)}</title>`);
  if (desc) t.push(`<meta name="description" content="${esc(desc)}">`);
  if (cfg.author.name) t.push(`<meta name="author" content="${esc(cfg.author.name)}">`);
  if (favicon) t.push(`<link rel="icon" type="image/png" href="data:image/png;base64,${favicon.toString('base64')}">`);
  // 分享卡片：Open Graph（微信、QQ、飞书、Telegram…）、X 的卡片、QQ 还读 itemprop
  t.push('<meta property="og:type" content="website">');
  t.push(`<meta property="og:site_name" content="${esc(cfg.name)}">`);
  t.push(`<meta property="og:title" content="${esc(title)}">`);
  if (desc) t.push(`<meta property="og:description" content="${esc(desc)}">`);
  t.push('<meta property="og:locale" content="zh_CN">');
  if (cfg.url) {
    t.push(`<meta property="og:url" content="${esc(cfg.url)}">`);
    t.push(`<link rel="canonical" href="${esc(cfg.url)}">`);
  }
  const imgUrl = cfg.url && img ? `${cfg.url}${img.file}?v=${img.v}` : '';
  if (imgUrl) {
    t.push(`<meta property="og:image" content="${esc(imgUrl)}">`);
    t.push(`<meta property="og:image:type" content="${img.type}">`);
    t.push(`<meta property="og:image:width" content="${img.width}">`);
    t.push(`<meta property="og:image:height" content="${img.height}">`);
    t.push(`<meta property="og:image:alt" content="${esc(cfg.name)}${cfg.author.name ? ' · ' + esc(cfg.author.name) : ''}">`);
  }
  t.push(`<meta name="twitter:card" content="${imgUrl && img.large ? 'summary_large_image' : 'summary'}">`);
  t.push(`<meta name="twitter:title" content="${esc(title)}">`);
  if (desc) t.push(`<meta name="twitter:description" content="${esc(desc)}">`);
  if (imgUrl) t.push(`<meta name="twitter:image" content="${esc(imgUrl)}">`);
  t.push(`<meta itemprop="name" content="${esc(title)}">`);
  if (desc) t.push(`<meta itemprop="description" content="${esc(desc)}">`);
  if (imgUrl) t.push(`<meta itemprop="image" content="${esc(imgUrl)}">`);
  // 给搜索引擎读的：这是谁做的什么
  const sameAs = cfg.links.map((l) => l.url).filter(Boolean);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: cfg.name,
    description: desc || undefined,
    url: cfg.url || undefined,
    image: imgUrl || undefined,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    inLanguage: 'zh-CN',
    isAccessibleForFree: true,
    author: cfg.author.name ? { '@type': 'Person', name: cfg.author.name, sameAs: sameAs.length ? sameAs : undefined } : undefined,
  };
  t.push(`<script type="application/ld+json">${jsonInScript(ld)}</script>`);
  return t.join('\n');
}

function linkTags(cfg) {
  const credit = cfg.name === ORIGINAL_NAME ? [] : [UPSTREAM.repo
    ? `<span>改自 <a class="link" href="${esc(UPSTREAM.repo)}" target="_blank" rel="noopener">${esc(UPSTREAM.name)}</a>（${esc(UPSTREAM.author)}）</span>`
    : `<span>改自 ${esc(UPSTREAM.name)}（${esc(UPSTREAM.author)}）</span>`];
  return credit.concat(cfg.links
    .filter((l) => l && l.label && (l.url || l.text))
    .map((l) => (l.url
      ? `<a class="link" href="${esc(l.url)}" target="_blank" rel="noopener me">${esc(l.label)}</a>`
      : `<span>${esc(l.label)}：${esc(l.text)}</span>`)))
    .join('\n    ');
}

/** Names of brand/ files that are still the original author's, in a fork that changed the name. */
export async function leftoverBrand(cfg, brand = BRAND) {
  if (cfg.name === ORIGINAL_NAME && cfg.author.name === UPSTREAM.author) return [];
  const left = [];
  for (const [file, fp] of Object.entries(ORIGINAL_BRAND)) {
    const p = path.join(brand, file);
    if ((await exists(p)) && createHash('sha256').update(await readFile(p)).digest('hex').startsWith(fp)) left.push(file);
  }
  return left;
}

/** The page. `brand` is the folder with favicon.png and the share image (brand/; the tests pass their own). */
export async function assemble(parts, cfg, brand = BRAND) {
  const excluded = await leftoverBrand(cfg, brand);
  const file = async name => !excluded.includes(name) && await exists(path.join(brand, name)) ? readFile(path.join(brand, name)) : null;
  const favicon = await file('favicon.png');
  const brush = await file('cibuqiong.webp');
  const img = await shareImage(brand, excluded);
  let { template, app, styles } = parts;
  // 换了名字的 fork：页面上的「词不穷」都换成新名字，印章取第一个字
  if (cfg.name !== ORIGINAL_NAME) {
    template = template.split(ORIGINAL_NAME).join(cfg.name).replace(/(<span class="seal seal1" aria-hidden="true"><i>)[^<]*(<\/i>)/, (m, a, b) => a + esc([...cfg.name][0]) + b);
    app = app.split(ORIGINAL_NAME).join(cfg.name);
    styles = styles.split(ORIGINAL_NAME).join(cfg.name);
    const swap = (s) => s.split(ORIGINAL_NAME).join(cfg.name);
    cfg = { ...cfg, tagline: swap(cfg.tagline), description: swap(cfg.description) };
  }
  if (!brush) template = template.replace('id="hTitle"', 'id="hTitle" class="relabel"');
  else if (!createHash('sha256').update(brush).digest('hex').startsWith(ORIGINAL_BRAND['cibuqiong.webp'])) {
    template = template.replace('id="hTitle"', 'id="hTitle" class="customMark"');
  }
  styles = fill(styles, '/*@cibuqiong*/none', brush ? 'url("data:image/webp;base64,' + brush.toString('base64') + '")' : 'none');
  let html = template;
  html = fill(html, '<!--@edition-->', cfg.name === ORIGINAL_NAME && cfg.author.name === UPSTREAM.author ? 'AI阿星 · 规则 v21' : '衍生版 · 规则 v21');
  html = fill(html, '<!--@license-->', esc(await readFile(path.join(ROOT, 'LICENSE'), 'utf8')));
  html = fill(html, '<!--@head-->', headTags(cfg, img, favicon));
  html = fill(html, '<!--@links-->', linkTags(cfg));
  html = fill(html, '/*@styles*/', styles);
  html = fill(html, '/*@rules*/', parts.rules);
  html = fill(html, '/*@lexicon*/', parts.lexicon);
  html = fill(html, '/*@app*/', app);
  return { html, img };
}

/**
 * Write the page (and the share image) into dir. Of what the previous build wrote there (listed in .last-build.json),
 * remove what this build no longer makes: the single file under an old name, a replaced image. Nothing else in dir
 * is touched (.git, CNAME, an old version kept for comparison). Old files go before the new ones are written: on
 * Windows and macOS, writing a name that differs only in case keeps the old spelling on disk. A file that another
 * program holds open (a sync client, a local server) stays listed, so the next build tries again.
 */
export async function writeDist(dir, name, html, img) {
  const out = [`${name}.html`, 'index.html', ...(img ? [img.file] : [])];
  await mkdir(dir, { recursive: true });
  const LAST = path.join(dir, '.last-build.json');
  let last = [];
  try { last = JSON.parse(await readFile(LAST, 'utf8')); } catch {}
  const stuck = [];
  for (const f of Array.isArray(last) ? last : []) {
    if (typeof f !== 'string' || !f || f !== path.basename(f) || f.startsWith('.') || out.includes(f)) continue;
    // 不带 recursive：文件夹删不掉，那本来也不是打包写的
    await rm(path.join(dir, f), { force: true }).catch((e) => {
      console.warn(`提醒：没删掉 ${path.basename(dir)}/${f}（${e.code || e.message}）`);
      // 被别的程序占着（同步盘、本机服务器、杀毒软件）：还记在单子上，下次打包再删
      if (['EBUSY', 'EPERM', 'EACCES'].includes(e.code) && !stuck.includes(f)) stuck.push(f);
    });
  }
  // 单文件版按名字起名（原版是 词不穷.html）
  await writeFile(path.join(dir, `${name}.html`), html);
  await writeFile(path.join(dir, 'index.html'), html);
  if (img) await copyFile(img.path, path.join(dir, img.file));
  await writeFile(LAST, JSON.stringify([...out, ...stuck]));
  return out;
}

async function main() {
  const [parts, cfg] = await Promise.all([readParts(), readConfig()]);
  const { html, img } = await assemble(parts, cfg);
  await writeDist(DIST, cfg.name, html, img);
  const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
  const left = await leftoverBrand(cfg);
  if (left.length) console.warn(`提醒：brand/ 里的 ${left.join('、')} 还是${UPSTREAM.author}的标识，已自动跳过。名字和形象不随源码许可给出（见 BRAND.md），请换成你自己的。`);
  if (cfg.name !== ORIGINAL_NAME && cfg.author.name === UPSTREAM.author) console.warn(`提醒：site.config.mjs 里的作者还是${UPSTREAM.author}。改过的版本请写你自己的名字，别让人以为是${UPSTREAM.author}做的（见 BRAND.md）。`);
  if (cfg.name !== ORIGINAL_NAME && UPSTREAM.url && cfg.url === slash(UPSTREAM.url)) console.warn(`提醒：site.config.mjs 里的 url 还是${UPSTREAM.author}的网站。改成你自己的网址，或者空着并在部署时传入 SITE_URL。`);
  console.log(`dist/${cfg.name}.html, dist/index.html  ${kb} KB${img ? `  ·  share image ${img.file} ${img.width}×${img.height}` : ''}${cfg.url ? `  ·  ${cfg.url}` : '  ·  (未设网址，分享卡片不带图。可在 site.config.mjs 中填 url 或传入 SITE_URL)'}`);
}

// 直接运行时才打包（被测试引用时不打包）。比的是真实路径：项目放在快捷方式（junction、软链接）后面时也认得出
const isMain = () => { try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (isMain()) {
  main().catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
}

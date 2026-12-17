# 词不穷 · Cibuqiong

**Turn a rough idea into a prompt you can use.**　[中文](README.md)

[**Download cibuqiong.html**](https://github.com/xingyuna1144-cell/cibuqiong/releases/download/v18.0.0/cibuqiong.html) · [Release notes](https://github.com/xingyuna1144-cell/cibuqiong/releases/tag/v18.0.0) · [License](LICENSE)

Open the file in a desktop browser. The interface is in Chinese. You can explore eight examples offline. To rewrite your own prompts, connect a model using your API key or a compatible local endpoint.

## What changes?

Suppose you start with “Draw a cat in the rain.” Is it sheltering under the eaves or shaking the water off its coat? Which moment should the image capture?

> A cat shakes rain from its fur under a streetlight at night. A burst of flash freezes hundreds of droplets in midair, each a tiny lens catching the warm light. The cat squints, wet fur fanning out against the dark.

This is a translated excerpt from the built-in example **雨里的猫**. You can select a sentence and ask for something different, like “Keep the cat still, watching the rain from under the eaves.” Copy the finished prompt into the image, video, writing or coding tool of your choice.

## First steps

1. Open **查看范例** (Examples). Choose a pair, then click **带入原话** to put the original into the editor. This step makes no model request.
2. Click **连接模型** (Connect model). Choose DeepSeek, OpenAI, Anthropic, a local model or a compatible custom endpoint. Use an API key for remote services that require one.
3. Enter your idea. Use **改写选项** to choose the target tool or output language. Click **优化提示词** or press `Ctrl + Enter`.
4. Annotate any sentence or request a revision to the whole prompt, then copy the result. Open **记录** for previous versions and **工具** for the glossary and example library.

<p>
  <img src="docs/screenshot.png" width="74%" alt="Desktop prompt editor with an empty input field">
  <img src="docs/screenshot-mobile-dark.png" width="23%" alt="Mobile editor in dark mode">
</p>

These screenshots show the text-only branding of a source build. The official HTML download includes the original illustrated wordmark. Both builds have the same features.

## Costs, privacy and licensing

- The tool is free to download. It includes no model credits. A rewrite can make multiple requests. **试跑对比** sends the original and rewritten prompts in two separate requests. Your provider may charge for each call.
- The app stores your key in plain text in browser storage. Rewrites send your text and the relevant context to the endpoint you select. Backups exclude keys but may contain private drafts. See [security and privacy](SECURITY.md).
- You may use the tool for paid client work and sell the work you create. Selling the software, charging for a rebranded copy, or offering its functionality as a paid service requires separate written permission. The [Chinese license](LICENSE) contains the full terms. [Artwork and branding](BRAND.md) are reserved.

## Build from source

Use Node.js 22.12 or newer, pnpm 10.28.1 and Chrome.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

The build generates identical `dist/词不穷.html` and `dist/index.html` files. Tests mock model responses. For modified distributions, change [site.config.mjs](site.config.mjs), use [your own artwork](brand/README.md), describe your changes and include the license.

[Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Report a bug](https://github.com/xingyuna1144-cell/cibuqiong/issues) · AI阿星

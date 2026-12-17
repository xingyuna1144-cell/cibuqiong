# 词不穷 · Cibuqiong

**Turn a rough idea into a prompt you can use.**　AI阿星 · [中文](README.md)

[**Download cibuqiong.html**](https://github.com/xingyuna1144-cell/cibuqiong/releases/download/v18.0.0/cibuqiong.html) · [Release notes](https://github.com/xingyuna1144-cell/cibuqiong/releases/tag/v18.0.0) · [Four examples from the video](docs/examples.md) · [License](LICENSE)

Open the file in a desktop browser. The interface is in Chinese. You can explore eight examples offline. To rewrite your own prompts, connect a model. Provider fees may apply.

### “Design a mascot for a hot pot restaurant.”

I gave that one sentence to ChatGPT and got the mascot on the left. Then I used Cibuqiong to rewrite it and sent the new prompt to ChatGPT. The result is on the right.

<p align="center"><img src="docs/examples/hotpot.jpg" width="660" alt="The first mascot wears a pot of food. The second has flame-shaped hair and pot handles for ears."></p>

What stood out in the rewrite was the **silhouette test**. Here is a translation of that line.

> Reduce it to a single-color silhouette the size of a fingernail. People should recognize the mascot at a glance and immediately think of the restaurant’s hot pot.

The prompt never specified flames or handles. It gave me a way to choose a design. Cover the faces and shrink the two mascots down to the size of a logo on a takeaway bag. Which one still looks like a pot?

These images come from the first video. Cibuqiong wrote the prompt and ChatGPT produced the images. The [original Chinese prompts](docs/examples.md) also cover a 3D particle Christmas tree, a two-yuan sausage commercial and a cat sleeping on a lock-screen clock. Results vary by model and run.

## Try it

1. **Download one file.** If the link above fails, open [Releases](https://github.com/xingyuna1144-cell/cibuqiong/releases/tag/v18.0.0) and choose `cibuqiong.html` under **Assets**. The two “Source code” archives are for developers.
2. **Try an example offline.** Click **查看范例** (Examples) → **雨里的猫** (Cat in the rain) → **带入原话** (Use original). The original sentence appears in the editor. No request is sent.
3. **Connect a model.** Click **连接模型** (Connect model). Select DeepSeek, OpenAI, Anthropic, a local model such as Ollama, or a compatible custom endpoint. Check the endpoint, enter your model name and supply your own API key if required.
4. **Rewrite.** Enter your idea and click **优化提示词** or press `Ctrl + Enter`. The **全开** control in the video is absent from this edition. Use **改写选项** (Options) to select a target or output language.
5. **Refine.** Click a sentence to request a change. Copy the finished prompt into your preferred writing, coding, image or video tool.

<details>
<summary>View the official single-file build</summary>

![Desktop editor with the example input, the model selector on the top left and the rewrite button below the text field](docs/first-run.png)

The [source build](CONTRIBUTING.md) uses a text heading. The official download includes the illustrated wordmark. Both have the same features.

</details>

## Costs, data and licensing

- The tool is free. A rewrite can make multiple requests. **试跑对比** runs two additional requests where available. There is no image generation in this app.
- Your browser sends prompts and relevant context to your chosen endpoint. API keys are stored in **plain text** in the browser. Use a trusted device. Backups exclude provider keys but may include private prompts, annotations and project details. See [Security](SECURITY.md).
- You can charge for creative work, including prompts, code, designs and videos. Selling this software, repackaging it for a fee or charging for access requires separate written permission. The project is **source-available**. The [Chinese license](LICENSE) governs use, modification and redistribution. [Brand assets](BRAND.md) are reserved.

## Build from source

Use Node.js 22.12 or later and pnpm 10.28.1. Tests run against the built file in a locally installed Chrome browser. Model calls are mocked.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

The build produces `dist/词不穷.html` and an identical `dist/index.html`. Before publishing a modified version, change the name, author and artwork and identify your modifications.

[Report a bug](https://github.com/xingyuna1144-cell/cibuqiong/issues/new?template=bug_report.yml) · [Suggest a better rewrite](https://github.com/xingyuna1144-cell/cibuqiong/issues/new?template=prompt_feedback.yml) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

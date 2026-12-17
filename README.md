# 词不穷

**说句大白话，磨出好提示词。**　AI阿星 · [English](README.en.md)

[**下载词不穷 · 单文件版**](https://github.com/xingyuna1144-cell/cibuqiong/releases/download/v18.0.0/cibuqiong.html)　｜　[第一次用](docs/start.md)　｜　[首期视频的 4 组提示词](docs/examples.md)　｜　[版本说明](https://github.com/xingyuna1144-cell/cibuqiong/releases/tag/v18.0.0)

下载 `cibuqiong.html`，用电脑浏览器打开。**免安装，8 组范例可离线看。** 优化自己的提示词需要接入模型，可能产生费用。

## 一个 HTML 文件，怎样把原话改成提示词？

浏览器读入你写的原话，结合改写规则、启用的范例和相关词条，直接请求你选的模型接口。你可以在生成结果上批注、修改，再把提示词交给其他 AI。

| 想检查什么 | 对应文件 |
| --- | --- |
| 提示词怎样组织 | [规则与 8 组范例](src/data/rules.json) · [词库](src/data/lexicon.json) |
| 请求发给谁 | [服务商和预设](src/app/03.js) · [请求与响应处理](src/app/05.js) |
| Key 和记录存在哪里 | [浏览器存储](src/app/04.js) · [数据隔离测试](tests/public-data.spec.mjs) |
| 怎样组合成单文件 | [构建脚本](scripts/build.mjs) · [测试](tests/build.spec.mjs) |

用 Node.js 22.12 或更高版本、pnpm 10.28.1 和 Chrome，在仓库根目录执行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

测试使用模拟回复，无需真实 Key。默认生成的 `dist/词不穷.html` 采用文字标题。[了解如何修改和验证](CONTRIBUTING.md)

### 帮我给火锅店设计一个吉祥物

这 13 个字，我直接发给 ChatGPT，画出了左边那只。再把同一句话交给词不穷，改好后发给 ChatGPT，就有了右边这只。

<p align="center"><img src="docs/examples/hotpot.jpg" width="660" alt="左边的吉祥物戴着满满一锅菜，右边的吉祥物把火苗变成头发、锅把变成耳朵"></p>

改写里最打动我的，是「**剪影测试**」这四个字。

> 剪影测试必须过关：只剩一个单色轮廓、缩到指甲盖大小，人一眼就认出是它，并立刻想到这家店的锅。

提示词里没写「火苗」，也没写「锅把」。可现在我知道怎么选了。**要印在外卖袋上，把脸遮住，缩小看，哪只还像一口火锅？** [看剪影和外卖袋](docs/examples.md#hotpot)

这是首期视频里的创作过程。词不穷负责写提示词，图片由 ChatGPT 生成。换个模型，或者再试一次，结果都可能不同。

[3D 粒子圣诞树](docs/examples.md#tree)　·　[两块钱的烤肠广告](docs/examples.md#sausage)　·　[睡在时间上的猫](docs/examples.md#cat)

## 使用前常问的三件事

**用什么模型，花多少钱？** 软件免费，自己接 DeepSeek、OpenAI、Anthropic、本地模型或兼容接口。一次改写可能发出多次请求，费用由你选择的服务商决定。[连接说明和常见报错](docs/start.md#model)

**我的原话会发给谁？** 改写时，浏览器把原话和相关上下文发给你选的模型接口。Key 以明文保存在当前浏览器。请在自己的设备上使用，别把客户材料或密钥贴进反馈。[隐私与安全](SECURITY.md)

**可以接单吗？** 可以。文案、设计、视频、提示词和代码等作品可以收费。未经另行书面授权，不能卖软件、套壳收费，或把工具做成会员权益、付费服务。源码按[《词不穷》源码公开许可 1.0](LICENSE)提供。[人物和标识](BRAND.md)另有使用要求。

## 参与改进

- [报告故障](https://github.com/xingyuna1144-cell/cibuqiong/issues/new?template=bug_report.yml) · [反馈一句改得不好的话](https://github.com/xingyuna1144-cell/cibuqiong/issues/new?template=prompt_feedback.yml) · [安全问题](SECURITY.md)
- [本地构建与测试](CONTRIBUTING.md) · [改写规则](src/data/rules.json) · [词库](src/data/lexicon.json) · [更新记录](CHANGELOG.md)

源码默认生成文字标题。上方下载的是带 AI阿星人物字标的官方单文件版，两者功能一致。

# 参与改进

遇到问题可以直接[报告故障](https://github.com/xingyuna1144-cell/cibuqiong/issues/new?template=bug_report.yml)或[反馈改写效果](https://github.com/xingyuna1144-cell/cibuqiong/issues/new?template=prompt_feedback.yml)。不需要先写代码。涉及安全问题请走[安全报告途径](SECURITY.md)。

## 在本机跑起来

准备 Node.js 22.12 或更高版本、pnpm 10.28.1 和 Chrome。在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

打开 `dist/词不穷.html` 即可使用。`dist/index.html` 与它内容相同。修改源码后先重新构建，测试读取的是打包后的文件。源码版默认显示文字标题，官方单文件中的人物字标受[品牌说明](BRAND.md)保护。

<details>
<summary>查看源码默认构建的桌面与手机界面</summary>

<p>
  <img src="docs/screenshot.png" width="74%" alt="文字标题版的电脑首页">
  <img src="docs/screenshot-mobile-dark.png" width="23%" alt="文字标题版的手机窄屏深色布局">
</p>

</details>

## 从一次改写看代码

打包时，[构建脚本](scripts/build.mjs)将 [HTML](src/index.html)、[样式](src/styles/app.css)、[数据](src/data/)和 [JavaScript](src/app/) 拼成一个文件。`src/app/` 下的脚本按文件名排序，共用顶层作用域。改名或把定义移到其他文件前，检查初始化顺序。

| 想改哪里 | 从哪里看 | 优先验证 |
| --- | --- | --- |
| 输入、按键和页面启动 | [32.js](src/app/32.js)、[34a.js](src/app/34a.js)、[35.js](src/app/35.js) | [首页交互](tests/public-ui.spec.mjs)、[无障碍](tests/a11y.spec.mjs) |
| 服务商、接口和异常 | [03.js](src/app/03.js)、[05.js](src/app/05.js)、[21.js](src/app/21.js) | [接口](tests/providers.spec.mjs)、[错误处理](tests/errors.spec.mjs) |
| 组织消息和改写 | [07.js](src/app/07.js) 到 [10.js](src/app/10.js)、[规则和范例](src/data/rules.json) | [改写规则](tests/rules.spec.mjs)、[公开数据](tests/public-data.spec.mjs) |
| 结果、试跑与批注 | [11.js](src/app/11.js) 到 [13.js](src/app/13.js)、[19.js](src/app/19.js) | [材料处理](tests/material.spec.mjs) |
| 记录、隔离和备份 | [04.js](src/app/04.js)、[20.js](src/app/20.js)、[34.js](src/app/34.js) | [隔离](tests/public-data.spec.mjs)、[设置](tests/settings.spec.mjs) |
| 词库与选词 | [词库](src/data/lexicon.json)、[02.js](src/app/02.js)、[28.js](src/app/28.js) | [数据](tests/data.spec.mjs) |
| 名称或站点信息 | [站点设置](site.config.mjs)、[图片规格](brand/README.md) | [单文件构建](tests/build.spec.mjs) |

## 怎样验证修改

- 运行单个测试文件可以用 `pnpm exec playwright test tests/public-ui.spec.mjs`。提交程序或数据改动前，运行 `pnpm build` 和 `pnpm test`。
- 测试在本机 Chrome 中运行，模型接口使用模拟回复，不需要真实 Key。请从 [helpers.mjs](tests/helpers.mjs) 引入 `test`，未模拟的外部请求会使测试失败。自己使用 `browser.newContext()` 时，给该环境加上 `guard()`，关闭前检查 `expect(leaks, LEAKED).toEqual([])`。
- 如修改服务商支持，补充正常请求和失败场景。如修改规则或词库，用虚构输入对照修改前后的结果，说明是否使用模拟回复。改范例时一起检查范例页、范例库和改写请求。
- 只改文档时，检查相对链接、图片、折叠内容和操作名称。每个例子要注明来自内置范例、具体演示还是模拟测试。

<details>
<summary>怎样给词库增加创作选词？</summary>

添加词条时优先写清适用场景和局限。请使用通用表述，避免保留真实对话或未公开的资料。

1. 按中英文名、别名和词义查重。同义词复用现有条目，保留原来的领域、主名和新词标记，避免影响词本和用户标记。不同含义要写明使用场景。
2. 词条结构为 `[叫法, 中文名, 通俗解释, 使用提醒, 新词标记, 选词主题]`。无提醒用空串，新词标记为 1，原有非新词补 0。第六项填主题就能在“创作选词”筛出。用已有主题，必要时再新增。
3. 按需调用的专业词放入对应领域，细分词组设 `only: "1"` 和精确的 `kw`。未采纳、容易引起歧义的表达也保留，注明局限，主题填“备选表达”，放入仅供查阅的组（`only: "1"`，不设 `kw`）。收词不改写作规则。
4. 保持原有紧凑 JSON 与尖括号转义。运行 `pnpm build` 和 `pnpm test`。打开成品，在“词库 → 创作选词”查词并放进输入框。确认相关输入能取到释义、无关输入不夹带新词、备选表达不自动送给模型。

</details>

## 提交前检查

1. 保持单文件能直接打开，不添加外部脚本、字体、图片依赖或统计代码。
2. 仅向用户选择的模型接口发送必要内容。不要在代码、错误信息、截图或导出文件里留下真实 Key、原稿或客户资料。
3. 界面上的字尽量用大白话。遇到错误，给出下一步能做什么。
4. 使用 UTF-8 和 LF。不要提交 `dist/`、个人备份、测试日志或无权再分发的图片。
5. 请确认你有权按本项目的 [LICENSE](LICENSE) 提供提交内容，并保留适用的第三方声明。修改后对外分发须按许可更换品牌，注明修改。

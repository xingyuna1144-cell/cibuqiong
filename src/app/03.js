/* ---------- 选项 ---------- */
const TARGETS = [
  {v: '自动判断', label: '自动', desc: '不指定，模型从你的话里看出交给谁。', ex: '修一下这个报错 → 按编程智能体的口径写'},
  {v: '编程智能体', label: '编程', desc: '交给 Cursor、Claude Code、Codex 这类能读代码、跑命令的 AI。', ex: '页面慢 → 快到感觉不到加载，LCP 压进 1 秒'},
  {v: '对话AI', label: '对话', desc: '交给 Claude、ChatGPT、DeepSeek。', ex: '想开咖啡店 → 第一家就让人坐飞机来喝'},
  {v: '写作', label: '写作', desc: '交给 AI 去写的成稿：简介、文案、邮件、致辞。词不穷写的是交给它的那段话。', ex: '项目简介 → 冲全国总决赛金奖'},
  {v: '图像视频', label: '出图', desc: '交给 Midjourney、即梦、可灵、Gemini，写成一段画面。', ex: '雨里的猫 → 高速闪光冻住甩水的一瞬'}
];
const LEVELS = [
  {v: '稳', small: '行业标准', desc: '做对做好，达到这一行公认的标准。', ex: '页面慢 → 打开速度到这一行正常的水平，改完报前后数据'},
  {v: '野', small: '顶尖水准', desc: '以这一类里最好的作品为水准线，交出完整讲究的一版，不砍成第一期。', ex: '页面慢 → 打开就能用，以 Core Web Vitals 的良好线为水准'},
  {v: '疯', small: '做到极致', desc: '以这件事做到极致的样子为线，可以拿一个大得多的量级定方向。目标和内容不变，做法由它定。', ex: '记账 app → 不用一笔笔手记，也能看清钱去了哪'}
];
const LENS = [
  {v: '一句', desc: '一两句话，适合补进正在聊的对话。'},
  {v: '精炼', desc: '三四句：结果、水准线、行内的叫法和你说过的限制。大多数时候用它。'},
  {v: '完整', desc: '再补背景、交付形式和行家判断，给要独立干很久的 AI。'}
];
const VERIFY_DESC = {
  off: '关着：只写结果和标准。打开后加一两句做到的标志，你拿到结果能自己核对。要另一个 AI 独立检查，结果出来后点「加复核」。',
  on: '开着：加一两句做到的标志，比如哪条测试能过、哪个数到了哪，你拿到结果能自己核对。要另一个 AI 独立检查，结果出来后点「加复核」。'
};
const TNAME = {'编程智能体': '编程智能体', '对话AI': '对话 AI', '图像视频': '出图', '写作': '写作'};
const SWAPS = [['编程智能体', '编程'], ['对话AI', '对话'], ['写作', '写作'], ['图像视频', '出图']];
const judgeHead = ty => h('span', null, '按', h('b', null, TNAME[ty] || ty), '写');
const GENERAL = ['再疯一点', '稳一点', '换个方向', '更短', '展开一点', '英文版'];
const QUALITY = [['更实际', '删掉做不到、测不到的要求'], ['少替我定', '主观的选择还给你'], ['更专业', '补上这一行的基线做法'], ['贴近原意', '回到你原话的范围']];
const SCENE = {
  '编程智能体': [],
  '对话AI': ['要表格对比'],
  '图像视频': ['换个光线', '换个镜头', '竖版构图'],
  '写作': ['换个语气', '更口语']
};
const LV = ['稳', '野', '疯'], LN = ['一句', '精炼', '完整'];
const shift = (arr, v, d) => arr[Math.max(0, Math.min(arr.length - 1, arr.indexOf(v) + d))];
const FOLLOW = {
  '再疯一点': s => ({...s, level: shift(LV, s.level, 1)}),
  '稳一点': s => ({...s, level: shift(LV, s.level, -1)}),
  '收一点': s => ({...s, level: shift(LV, s.level, -1)}),
  '更短': s => ({...s, len: shift(LN, s.len, -1)}),
  '展开一点': s => ({...s, len: shift(LN, s.len, 1)}),
  '加验收': s => ({...s, verify: true}),
  '去掉验收': s => ({...s, verify: false}),
  '英文版': s => ({...s, outLang: 'English'})
};
const TRIAL_SUFFIX = {
  '编程智能体': '（这是一次试跑：你看不到项目代码和运行环境。请交出你的执行方案：打算把它做成什么样、先查什么或先做什么、关键决定和取舍。600 字以内。）',
  other: '（这是一次试跑：缺的信息按最常见的情况自己假设并标明，直接交出成果。1200 字以内。）'
};

const EXAMPLES = BUILTIN_EX;

const PRESETS = {
  deepseek: {name: 'DeepSeek', kind: 'openai', base: 'https://api.deepseek.com', model: 'deepseek-v4-pro', models: ['deepseek-v4-pro', 'deepseek-flash'], fast: 'deepseek-flash', fastBody: {thinking: {type: 'disabled'}}, keyUrl: 'https://platform.deepseek.com/api_keys', note: 'DeepSeek 默认先想再写，改写会慢一点。官方没写明网页能不能直接调用，连不上时可以在「自定义」里填中转地址。'},
  // GPT：官方建议先用 gpt-6.2-astra（和 Claude 默认用 Opus 一个思路）；给行话加注释用最便宜的 gpt-6-luna、不先想（astra、sol 不认 none）
  openai: {name: 'OpenAI', kind: 'openai', base: 'https://api.openai.com/v1', model: 'gpt-6.2-astra', fast: 'gpt-6-luna', fastBody: {reasoning_effort: 'none'}, models: ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna'], keyUrl: 'https://platform.openai.com/api-keys'},
  anthropic: {name: 'Anthropic（Claude）', kind: 'anthropic', base: 'https://api.anthropic.com', model: 'claude-opus-5-5', models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], keyUrl: 'https://console.anthropic.com/settings/keys', fast: 'claude-haiku-5-5'},
  local: {name: '本地模型（Ollama 等）', kind: 'openai', base: 'http://localhost:11434/v1', model: '', models: [], nokey: true, note: '填你本地已经下载的模型名。Ollama 要设置 OLLAMA_ORIGINS 允许网页调用；从网上打开的网页连本机时，Chrome 会问能不能访问本地网络，点允许。'},
  custom: {name: '自定义（OpenAI 兼容接口）', kind: 'openai', base: '', model: '', models: [], note: '填中转地址时，你写的话和 Key 都会经过这个中转方。'}
};
// 服务商停用了的模型名 → 现在该用的名字。存着旧名的人打开时自动换掉，免得一直报「找不到模型」
const RETIRED = {deepseek: {'deepseek-chat': 'deepseek-flash', 'deepseek-reasoner': 'deepseek-v4-pro', 'deepseek-v4-flash': 'deepseek-flash'}};


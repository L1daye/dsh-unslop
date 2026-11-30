<img src="docs/banner-dark-ember.png" alt="dsh-unslop" width="100%">

# dsh-unslop

把 [heydamir/unslop](https://github.com/heydamir/unslop) 接进 DeepSeek Harness，并额外并入 Google 的 **Material 3 Expressive**。unslop 是一个把「vibecoded、一眼 AI 味」的界面改造成有设计感的界面的技能：先审计 slop（紫色渐变、发光、emoji 标签、"New ✨" 徽章、乱间距），再从产品本身定方向，按九个 pass 逐层重排。本项目把它做成一个**独立、与宿主无关的 MCP server**，再用一层很薄的 dsh 插件把它桥进来。

> 内核是 prompt 方法（SKILL.md + 14 篇 references），执行器是确定性脚本与检测器。做成 MCP 的正确切法是「**resources 按需喂（支持按章读取）+ 脚本包成 tool**」，而不是把几千 token 一次性灌进上下文。

## 它解决什么问题

AI 生成的界面有固定的一批毛病：紫→蓝渐变、彩色发光、emoji 当图标、渐变文字、满屏 `New ✨` 徽章、`animate-pulse` 呼吸、间距随手写。靠一句"帮我弄好看点"修不掉，因为 agent 不知道"好看"的标准是什么。

这个插件给 agent 两样东西：

1. **一套有标准的设计方法**，两种可选语言：
   - **原版 unslop** —— 从产品本身定方向，按 间距→颜色→图标→文案→字体→布局→细节→视觉→动效 九个 pass 逐层重排；
   - **Material 3 Expressive** —— Google 的 token 体系：13 音阶调色板与 color role、15 个 type role、4/8/12/16/28/full 圆角尺度、spatial/effects 弹簧动效、0–5 高度层级、完整组件规格。
2. **一个能打分的检测器**（`unslop_detect`）：改前存基线、改后出 Δ 分，可量化到"25 → 96"；有 Playwright 时还能实测横向溢出、对比度、最小字号。

## 能做什么

| 能力 | 说明 |
|---|---|
| 审计 + 改造 | 找出每一处 slop 并标位置，按 pass 重做，保留产品功能与内容顺序 |
| 量化前后对比 | `unslop_detect` baseline / compare，输出分数与 Δ |
| 抓取线上页面 | `unslop_snapshot` 用 Playwright 存自包含 HTML + 截图（只有链接也能改） |
| 渲染级验收 | `render:true` 实测溢出/对比度/字号/触控目标 |
| 故事视频 | `unslop_story` 用 ffmpeg 生成"界面自己变好看"的 10 秒视频 |
| 三种档位 | 关闭 / 原版 unslop / MD3E，输入框 chip 一键切，立即生效 |

## 结构

```
dsh-unslop/
├─ dsh.plugin.json        插件清单（contributes.tools / mcp / skills）
├─ package.json           exports host/client/mcp；bundle→cordis.patch.yml
├─ cordis.patch.yml        插入一行 host 半（id: unslop-host）
├─ client.js              输入框设计档位 chip（关闭 / 原版 / MD3E）
├─ host/
│  ├─ index.js            apply(ctx,config)：MCP client、工具面、设计档位、/unslop/api 路由
│  ├─ mcp-client.js       零依赖 stdio MCP 客户端
│  └─ http-util.js        Bearer + loopback 围栏
├─ mcp/
│  ├─ server.mjs          ★ 独立 MCP server（任何 MCP 宿主都能直连）
│  ├─ detect.mjs          离线确定性 slop 检测（~25 条规则 + 饱和评分）
│  ├─ theme.mjs           种子色 → M3/M3E 色板（纯模块，可独立搬走）
│  └─ render-check.mjs    Playwright 渲染级 QA
├─ vendor/                vendored 的 Google 官方色彩算法（Apache-2.0）
├─ skills/unslop/
│  ├─ SKILL.md            vendored 上游技能（CC BY 4.0）
│  ├─ references/*.md      signs / tokens / visuals / refs / effects / rtl
│  ├─ references/md3e/    Material 3 Expressive 8 篇（支持按章读取）
│  └─ scripts/*.mjs        snapshot / story / story-path
└─ tests/                 smoke / hosttest / routetest / adversarial / detecttest
```

## MCP 暴露面

`mcp/server.mjs` 是一个真正的 MCP 端点（newline-delimited JSON-RPC 2.0 / stdio）：

- **tools**
  - `unslop_references` — 列出全部 references 的一句话摘要（只读）
  - `unslop_read {name, outline?, section?}` — 读一篇；`outline:true` 列章节与 token 成本，`section` 只读某一章
  - `unslop_snapshot {url,out,...}` — 用 Playwright 抓 live 页面存自包含 HTML + 截图
  - `unslop_story {storyHtml,out?}` — 用 ffmpeg 渲染方形故事视频
- **resources**：`unslop://reference/<name>`（懒加载，共 14 篇：6 篇 unslop + 8 篇 md3e）
- **prompts**：`unslop {target,language,mode}` — 按语言分支的 audit → direction → nine passes 编排 prompt

在 dsh 里，四个 tool 注册为 `mcp__unslop__*`；resources 通过 `unslop_read` 也能读（dsh 的工具注册表只吃 tools）。另有六个 host 直连工具：`unslop_status`（探测）、`unslop_deps`（检查/安装 Playwright、ffmpeg）、`unslop_surface`（工具面）、`unslop_mode`（设计档位）、`unslop_theme`（主题生成）、`unslop_detect`（量化检测）。

## 输入框 chip

输入框左侧有一个 chip：`● unslop MD3E 4/4 ▾`。点开切换**设计语言**（详见下一节）：`关闭 / 原版 / MD3E`。

选择写入 `<DSH_HOME>/plugins-data/unslop/design.json` + skill 的 `MODE.md`，**立即生效、无需重启**。chip 通过 Host 半的 `/unslop/api/{token,mode}` 路由读写（每进程随机 Bearer + loopback 围栏）。也可以直接调 `unslop_mode {mode:"md3e"}`。

## 设计档位：关闭 / 原版 unslop / MD3E

输入框左侧的 chip（或 `unslop_mode` 工具）切换三种**设计语言**：

| 档位 | 行为 |
|---|---|
| **关闭**（off） | 不套用任何设计语言，同时下线 `mcp__unslop__*` 工具 |
| **原版 unslop**（unslop，默认） | 原始 unslop 方法：`signs.md` 审计 → `tokens.md` 取值 → 九个 pass |
| **MD3E**（md3e） | **Material 3 Expressive**：完整的 8 篇 md3e 参考（色板角色、15 个字体角色、形状尺度、弹簧动效、组件、布局、审计清单） |

切换会写 `design.json` + skill 目录下的 `MODE.md`，并**立即重注册工具面**（无需重启）。skill 的 SKILL.md 前言要求模型先读 `MODE.md`，因此换档只重写一个小文件。

MD3E 参考（`unslop_read` 的名字）：
`md3e-overview`（总览与"表达 vs slop"边界）、`md3e-color`（动态色/13 音阶/角色/明暗映射）、
`md3e-typography`（15 个 type role + emphasized）、`md3e-shape`（4/8/12/16/28/full + 形变）、
`md3e-motion`（spatial/effects 弹簧、Expressive/Standard、CSS 回退）、`md3e-components`（按钮/FAB/card/chip/导航/列表/对话框等）、
`md3e-layout`（窗口尺寸类/网格/高度层级/密度/深色）、`md3e-audit`（逐 pass 检查表 + 表达-vs-slop 三问）、`md3e-new`（从零新建的七步工序 + 四种常见失败 + 何时该用组件库）。

MD3E 模式下 `unslop_detect` 用 `profile:"md3e"`——它**不是宽容模式，而是换一套规则**：不再用"中性设计标准"扣分，改为校验 **M3E token 合规**。

| 检查 | 抓什么 |
|---|---|
| `m3e-no-color-roles` / `m3e-no-type-roles` / `m3e-no-shape-tokens` / `m3e-no-motion-tokens` | 没有 token 层——只是穿了 M3E 外衣的装饰 |
| `m3e-gradient-hues` | 跨色相渐变（M3E 只允许 tonal 色块） |
| `m3e-radius-offscale` | 圆角不在 0/4/8/12/16/28/full 内 |
| `m3e-weight-offscale` / `m3e-size-offscale` | 字重不在 400–700、字号不在 15 个 role 内 |
| `m3e-color-literal` / `m3e-glow` / `m3e-hardcoded-shadow` | 硬编码颜色、彩色发光、随手写的阴影 |
| `m3e-uppercase` / `m3e-emoji` / `m3e-infinite-anim` / `m3e-transition-all` | 全大写、emoji 图标、无限动画、`transition:all` |
| `m3e-pill-card` | 卡片误用 full 圆角 |

实测鉴别力：**真 M3E 页 100/100，假 M3E（渐变+发光+900 字重+满屏胶囊但无 token）4/100**。

### 按章读取（省上下文）

M3E 8 篇合计约 **7.5k tokens**，全量读太贵，所以 `unslop_read` 支持**章节级**读取：

```
unslop_read {"name":"md3e-typography","outline":true}          # 列出章节 + 每章 token 估算
unslop_read {"name":"md3e-typography","section":"15 roles"}    # 只读这一章（约 250 tok）
```

`md3e-overview` 里有一张**路由表**（要做什么 → 读哪一章），一次完整 M3E 改造大约只需 **3k tokens**，而不是 7.5k。

> 说明：`4/4` 是**工具**数（references / read / snapshot / story），M3E 的细则不占工具位，而是磁盘上的 markdown 由 `unslop_read` 按需加载——所以工具只有 4 个，内容可以无限扩。

## 主题生成 `unslop_theme`

从**一个种子色**确定性地生成整套 M3 / M3E 色板——用 Google 官方的色彩算法，不靠估计。

```
unslop_theme {"seed":"#0B57D0","scheme":"fidelity"}            # 摘要：seed HCT + 关键 role
unslop_theme {"seed":"#0B57D0","action":"palette"}             # 6 组 × 13 音阶全表
unslop_theme {"seed":"#0B57D0","action":"write","out":"src/theme.css"}   # 落盘（含明暗两套）
```

输出：**6 组调色板 × 13 音阶（0–100）= 78 个色值**，**49 个 color role**，以及可直接用的 CSS（`:root` + `[data-theme="dark"]` + `prefers-color-scheme`）。

**为什么要工具而不是让模型算**：HCT（CAM16 + L\*）不是能手算的东西。更关键的是——检测器只验证「有没有 token 层」，**不验证色值算得对不对**。一个命名规范但算错的色板能拿 100 分。

九种 scheme：`expressive`（M3E 默认，色相会脱离种子）、`fidelity`（最贴近品牌色）、`content`、`tonal-spot`、`vibrant`、`neutral`、`monochrome`、`rainbow`、`fruit-salad`。

> ⚠️ **scheme 的选择很关键**：`expressive` 会故意把色相从种子上移开（seed `#0B57D0` 的 primary 会落到绿色 `#2e6a3a`）。要保住品牌色必须用 `fidelity`。工具在摘要里会提醒这一点。

底层 vendor 了 [material-color-utilities](https://github.com/material-foundation/material-color-utilities) **0.3.0**（Apache-2.0，Google 官方），放在 `vendor/`，零 npm 运行时依赖。工具的每次输出（摘要 / CSS 头）都会标注这个版本号。

**为什么必须标版本**：role 的具体色值依赖库的版本，同一 seed + scheme 在不同版本会给出不同结果。已知差异：

| role | 0.2.7 | 0.3.0 |
|---|---|---|
| Fidelity `primary-container` | `performAlbers()` 按明暗各调 ±5 tone（light `#2b67e0` / dark `#004ec0`） | 直接用种子的 tone，明暗恒定为 `#0b57d0` |
| Fidelity `on-primary-container` | `#ffffff` | `#ced9ff` |
| Fidelity `primary` 的对比度曲线 | `(1,1,3,7)` | `(1,1,3,4.5)` |

所以拿这套工具校验一个**旧项目**的色板时，先确认那个项目用的是哪个版本，否则会把版本差异误判成错误。

## 量化检测 `unslop_detect`（可选 impeccable）

一个**离线、确定性**的 slop 检测器，给界面打 **0–100 分**（越高越干净）并列出问题（`file:line` + 规则 + 说明），让"改前改后到底好多少"变成可量化：

```
unslop_detect {path:".", action:"baseline"}   # 改之前存基线
…  用 unslop 九个 pass 修  …
unslop_detect {path:".", action:"compare"}    # 出 Δ 分（例如 +44）
```

引擎**优先用 [impeccable](https://github.com/pbakaus/impeccable) 的 CLI**（若已安装，直接走它的 62 条规则），否则回退到**内置 ~22 条规则**——零依赖、不联网、不调模型。扫描路径限定在项目根内。内置规则覆盖：紫/蓝渐变、渐变文字、彩色发光、色晕 blob、霓虹边框、emoji 图标、大写宽字距、超重字重、玻璃拟态、`transition-all`、`hover:scale`、徽章噪音、任意像素间距、营销大词、感叹号、假数据、问候标题、胶囊泛滥、过小字号、默认石墨灰等。

> **v0.1.4**：① 评分改为**饱和曲线**（不再触底成 0，中段有分辨力，另给原始 `penalty`）；② 同规则**相邻行合并**、同处**同族只计一次**（清单更真实，不再一处刷成 5 条）；③ 规则认**手写 CSS**（`backdrop-filter`、`:hover{transform:scale}`、`.logo{linear-gradient}`、`text-shadow`、`filter:blur`、负字距、数字格式混用、近似文字色过多）；④ 新增 **`render:true`**——有 Playwright 时用无头浏览器在 1440/390 两档实测**横向溢出 / 对比度<4.5 / 渲染最小字号 / 触控目标**（这些文本正则永远抓不到）。

## 安装

手工等价（和你现有 profile 一致）：

1. 把本目录复制到 `<DSH_HOME>/profiles/<profile>/node_modules/dsh-unslop`；
2. 在 profile 的 `package.json` 里把 `dsh-unslop` 加进 `dsh.profile.bundles`；
3. 重启 Harness。

或：

```powershell
pwsh -File .\install.ps1 -DryRun     # 先看会改哪些文件
pwsh -File .\install.ps1             # 复制进 profile、登记 bundle
```

## 可选依赖

- `unslop_snapshot` 需要 Playwright + Chromium；`unslop_story` 需要 ffmpeg。
- 两者**不装也能用**核心审计流程；缺时 `unslop_status` 会标出来，`unslop_deps {install:true}` 会跑 `npm install -D playwright` + `npx playwright install chromium`。

## 兼容性

目标 DSH 客户端为 **0.2.2 系列**（`engines.dsh: >=0.2.2-rc.1`）：

| DSH 客户端 | 平台 | 状态 |
|---|---|---|
| `0.2.2-rc.1` | Windows | ✅ 本机实测：Host 半 / 6 个 `unslop_*` 工具 / `/unslop/api/*` 路由 / 输入框 chip 均与该版本已跑的 rust-anything 同一套内部接口 |
| `0.2.2-rc.3` | Windows | ✅ 端到端验证（Host + MCP + skill + chip） |

插件依赖若干净内部接口：`ctx.tools.register`、`ctx.inject(['webServer'])` / `webServer.register({kind:'exact'})`、`ctx.workingDirectory`、`ctx.slots.inject('conversation.input.left', …)`、`window.__ModuleLoader__.load`。DSH 升级可能改变它们——升级后先跑 `npm test` 再看 `unslop_status`。

## 测试

```powershell
cd dsh-unslop
npm test        # smoke / hosttest / routetest / adversarial / detecttest，不装 Harness，用桩 ctx（134 断言）
```

## 上游脚本的内部约定

`skills/unslop/` 是 vendored 的上游内容（CC BY 4.0），**不要为了适配而改它**。它的行为靠下面这些约定成立——改外层代码前先读这一节，否则很容易踩坑。

### `scripts/snapshot.mjs` — 抓页面存自包含 HTML

- **Playwright 从 `cwd` 解析**：先试裸 `import("playwright")`，失败再 `createRequire(join(process.cwd(), "package.json"))(name)`。所以 **cwd 决定了能加载哪个 Playwright**——Host 层因此必须把子进程 cwd 固定为受信目录，否则项目里被投毒的 `node_modules/playwright` 会被加载。
- **3MB 内联上限**：样式表与图片以 data URL 内联，单个资源超过 3MB 就**保留原 URL**，避免产出巨型 HTML。
- **file 路径要先转 URL**：裸文件路径不是合法 URL，Playwright 会报协议错，所以脚本先 `statSync` 判断是不是文件，是则 `pathToFileURL`。
- **dark/light 是改写 media query 强制出来的**：把 `prefers-color-scheme: dark` 替换成 `min-width: 0px`（恒真）、另一套替换成 `max-width: 0px`（恒假）。不是改 CSS 变量。
- 截图前会滚动到底触发懒加载、等 `document.fonts.ready`、等未完成图片（最多 5s）。

### `scripts/story-path.mjs` — 路径收敛（唯一安全入口）

27 行，但**不能简化**：

- `normalize(join(root, path))` 之后，必须对 **root 和 target 都 `realpathSync`** 再 `relative` 校验。
- 裸 `startsWith(root)` 有两个洞：`/a/site-private` 会被 `/a/site` 前缀骗过；root 内的**符号链接**可以指向外部。
- `rel === ""`（target 就是 root 本身）也要拒绝——那是目录，不是可提供的文件。

### `scripts/story.mjs` — 渲染故事视频

- 起一个**只监听 `127.0.0.1` 随机端口**的本地 HTTP 服务，iframe 加载页面，父窗口叠加标注层（audit 红框 / spacing 间距尺 / details 圆角标）。**所有请求都经 `resolveStoryFile`**——这是唯一入口，别在旁边另开文件读取。
- 渲染参数：页面按 **1440 宽**渲染，帧 1080×1080（`--wide` 则 1920×1080），**60fps / 10 秒 / deviceScaleFactor 2**，ffmpeg 用 `libx264 crf18 preset slow`。
- 动画不靠真实时间：用 `tick(ms)` **手动驱动 Web Animations 时钟**并逐帧截图，所以输出可复现。
- `warn` 六条阈值只告警不阻断：`swap` 超过 8 个、`9999px` 圆角（应写半高如 `23px`）、用了 `100vh`、`data-slop` 超过 5 个、`data-radius` 不在 2–4 个、`data-gap` 的块数不在 5–7。
- 需要 `ffmpeg` 与 Playwright，缺任一即非零退出。

### `references/*.md` — 几处容易读漏的地方

- **`signs.md` 末节 "Template look" 不是 slop**：那是清理完之后、无人做决策时的退化形态（纯灰 `#161616` + Inter + 一个按钮）。必须在九个 pass **之后**再复查。
- **`tokens.md` 是起点不是房规**：项目已有设计体系时保留原值，只修用法。全站只用**一条**缓动曲线 `cubic-bezier(0.22,1,0.36,1)`；嵌套圆角 `inner = outer − padding`，不低于 4；16px 以下字距必须为 0。
- **`rtl.md` 与本文件冲突时以 `rtl.md` 为准**：阿拉伯语**字距恒为 0**（tracking 会把连写拆开）、**没有大写也没有斜体**（浏览器假斜体是坏的）、正文行高必须 **1.6–1.8**（否则点上标被裁）、绝不用 `transform:scaleX(-1)` 翻整块容器（文字会一起镜像）。
- **`effects.md` 的性能铁律**：`getImageData` **只在图片加载时读一次**，绝不能放进动画循环；动画 8–12 步每秒而非 60；离屏暂停；dpr 上限 2。
- **`visuals.md`**：仪表盘和设置页**不需要**视觉，只有落地页与空状态要；提示词里不要写 film grain / paper grain（模型会烤进棋盘格纹理）；没有图像工具时**留空槽并把提示词写进报告**，不要放页面上。

## 安全

- **管理路由**（`/unslop/api/*`）：每进程随机 Bearer + loopback 双重围栏——Host/Origin 校验之外还要求 `socket.remoteAddress` 为回环地址（防伪造 Host 头骗 token）；token 用 `timingSafeEqual` 比较、0600 落盘、不写日志。
- **路径收敛**：`unslop_snapshot` 的 `out` 与本地输入、`unslop_story` 的 `storyHtml`/`out` 必须落在项目根内（`..`/绝对路径越界一律拒绝）；`url` 允许 http(s)（抓 live 站点），本地 file 路径同样受限。
- **Playwright 解析**只从插件目录与 `UNSLOP_PLAYWRIGHT_HOME` 持久目录解析，子进程 cwd 固定为受信目录——项目里被投毒的 `node_modules/playwright` 不会被加载（防 require 劫持）。
- **MCP 协议**：畸形/`null` 行不再崩溃（回 `-32600`）、通知不回复、取消真正 kill 子进程、缓冲有上限。

## 许可

- 插件代码：MIT（`LICENSE`）。
- `skills/unslop/` 下 vendored 的 unslop 内容：**CC BY 4.0**，作者 Damir Sokolovsky（@heydamir），见 `LICENSE-unslop-CC-BY-4.0.txt` 与 `THIRD-PARTY-NOTICES.md`。任何再分发/改编须保留署名并链接回仓库。

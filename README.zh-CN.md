<img src="docs/banner-dark-ember.png" alt="dsh-unslop" width="100%">

# dsh-unslop

[English](README.md) · **简体中文**

[![npm](https://img.shields.io/npm/v/dsh-unslop?label=npm&color=orange)](https://www.npmjs.com/package/dsh-unslop) [![license](https://img.shields.io/npm/l/dsh-unslop?color=blue)](./LICENSE)

把 [heydamir/unslop](https://github.com/heydamir/unslop) 接进 DeepSeek Harness，并额外并入 Google 的 **Material 3 Expressive**。unslop 是一个把「vibecoded、一眼 AI 味」的界面改造成有设计感的界面的技能：先审计 slop（紫色渐变、发光、emoji 标签、"New ✨" 徽章、乱间距），再从产品本身定方向，按九个 pass 逐层重排。本项目把它做成一个**独立、与宿主无关的 MCP server**，再用一层很薄的 dsh 插件把它桥进来。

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
| 职责边界 | unslop 改的是既有界面的设计，不从零新建界面。M3E 档保留一套七步构建顺序，只作别处重建时的对标参考 |
| 量化前后对比 | `unslop_detect` baseline / compare，输出分数与 Δ |
| 配色生成 | `unslop_theme` 从一个种子色生成整套色板 + 明暗 CSS |
| 抓取线上页面 | `unslop_snapshot` 用 Playwright 存自包含 HTML + 截图（只有链接也能改） |
| 渲染级验收 | `render:true` 实测溢出/对比度/字号/触控目标 |
| 故事视频 | `unslop_story` 用 ffmpeg 生成"界面自己变好看"的 10 秒视频 |
| 三种档位 | 关闭 / 原版 unslop / MD3E，按会话生效：chip 一键切，只影响当前会话 |

## 安装

bundle 行是从 **profile 的** `node_modules` 解析的，所以要装进 profile（或直接用插件管理器）——装到别的项目目录里永远不会被加载：

```powershell
cd $env:USERPROFILE\.dsh\profiles\<profile>
npm install dsh-unslop
```

再把 `dsh-unslop` 加进该 profile 的 `dsh.profile.bundles`，重启 Harness。

从仓库检出安装：

```powershell
pwsh -File .\install.ps1 -DryRun     # 先看会改哪些文件
pwsh -File .\install.ps1             # 复制进 profile、登记 bundle
```

手工等价：

1. 把本目录复制到 `<DSH_HOME>/profiles/<profile>/node_modules/dsh-unslop`；
2. 在 profile 的 `package.json` 里把 `dsh-unslop` 加进 `dsh.profile.bundles`；
3. 重启 Harness。

不需要单独装运行时：它跑在 Harness 自带的 Node 上（本机 Node 24 实测）。

然后**先开档位**——点输入框左侧的 chip，选「原版」或「MD3E」。新会话默认所有 unslop 工具都被门禁挡着，不在那个会话里切一次就什么都看不到。然后再对 agent 说：

```
帮我把这个页面 unslop 一下
```

## 可选依赖

- `unslop_snapshot` 需要 Playwright + Chromium；`unslop_story` 需要 ffmpeg。
- 两者**不装也能用**核心审计流程；缺时 `unslop_status` 会标出来，`unslop_deps {install:true}` 会跑 `npm install -D playwright` + `npx playwright install chromium`。

## 设计档位：关闭 / 原版 unslop / MD3E（按会话）

输入框左侧有一个 chip（`● unslop MD3E 4/4 ▾`），点开切换**当前这个会话**的设计语言。会话内也可以直接调 `unslop_mode {mode:"md3e"}`。

| 档位 | 行为 |
|---|---|
| **关闭**（默认） | 不套用任何设计语言，且本会话根本看不到 unslop 工具 |
| **原版 unslop** | 原始 unslop 方法：审计 → 定方向 → 九个 pass |
| **MD3E** | **Material 3 Expressive**：完整的 9 篇 md3e 参考 |

**档位属于单个会话。** 十个工具都放进一个按 Agent 过滤的工具注册表，宿主每步都会用当前观看的 Agent 查询它（DSH 0.3.x 用 `AgentToolRegistry` + `ctx.tools.include()`；宿主包无法 import 时用契约等价的本地实现兜底）。没开启过的会话解析出来是空工具集：`mcp__unslop__*` 与六个 host 工具都不进它的 schema，调用会按未知工具失败，也不会污染别的会话的工具列表和上下文。因为每个工具都按 Agent 准入，关闭态的会话里没有任何 unslop 工具可调——入口只有 chip。切换**立即生效、无需重启**：档位写进 `<DSH_HOME>/plugins-data/unslop/sessions.json`，skill 的 `MODE.md` 只记录最近一次激活，下一步就会刷新该 Agent 的工具集。

> chip 上的 `4/4` 是**工具**数量（查参考 / 读文档 / 截图 / 视频）。MD3E 的细则不占工具位——它们是磁盘上的 markdown，由 `unslop_read` 按需加载，所以工具只有 4 个，内容可以无限扩。

**MD3E 参考（`unslop_read` 的名字）**

`md3e-overview`（总览与"表达 vs slop"边界）、`md3e-color`（13 音阶 / 语义色 / 明暗映射）、`md3e-typography`（15 个字号档位 + 强调变体）、`md3e-shape`（圆角尺度 + 形变）、`md3e-motion`（弹性动效 + CSS 回退）、`md3e-components`（按钮/FAB/卡片/chip/导航/列表/对话框等）、`md3e-layout`（窗口尺寸类 / 网格 / 层级 / 深色）、`md3e-audit`（逐 pass 检查表 + 表达-vs-slop 三问）、`md3e-new`（从零新建的七步工序，仅作参考）。

**按章读取**：9 篇合计约 12.6k tokens，全读太贵。先看目录再只读需要的那一章（多数章节 70–370 tok；最大的两处是 `08-new-work` 的约 950 与审计 G 组的约 750）：

```
unslop_read {"name":"md3e-typography","outline":true}          # 列出章节 + 每章 token 估算
unslop_read {"name":"md3e-typography","section":"15 roles"}    # 只读这一章
```

**MD3E 模式下检测器会换一套判据**（`profile:"md3e"`）——不问"够不够素"，而问**每个值是否来自体系**：

| 检查什么 | 判据 |
|---|---|
| 配色是否来自体系 | 有没有语义色变量，而不是硬编码色值 |
| 字号是否在档位内 | 11 / 12 / 14 / 16 / 22 / 24 / 28 / 32 / 36 / 45 / 57 之一 |
| 圆角是否在尺度内 | 4 / 8 / 12 / 16 / 28 / 全圆 |
| 字重是否合规 | 400–700（900 判违规） |
| 动效是否用标准曲线 | 有没有标准的时长与曲线变量；禁无限循环、禁 `transition:all` |
| 禁用项 | 跨色相渐变、彩色发光、全大写标签、emoji 当图标、卡片误用全圆 |
| 表达力（G 组） | 一个强调色承担点得出的职责、动效发生在状态变化、每个非矩形轮廓都答得出它替掉了什么、强调色面积要小——**合规的 M3 不等于 M3E**；但 G 组是上限不是清单：只用一族强调、不做错峰，都是完整答案 |

实测鉴别力（用的是测试套件里那对 fixture）：**真按 M3E 做的页面 100 分；只是"看起来大胆"（渐变+发光+900 字重+满屏胶囊，但没有体系）24 分。**

## 主题生成 `unslop_theme`

从**一个种子色**确定性地生成整套 M3 / M3E 色板——用 Google 官方的色彩算法，不靠估计。

```
unslop_theme {"seed":"#0B57D0","scheme":"fidelity"}            # 摘要：seed HCT + 关键 role
unslop_theme {"seed":"#0B57D0","action":"palette"}             # 6 组 × 13 音阶全表
unslop_theme {"seed":"#0B57D0","action":"write","out":"src/theme.css"}   # 落盘（含明暗两套）
```

输出：**6 组调色板 × 13 音阶 = 78 个色值**，**49 个语义色**，以及可直接用的 CSS（`:root` + `[data-theme="dark"]` + `prefers-color-scheme`）。

**为什么要工具而不是让模型算**：HCT（CAM16 + L\*）不是能手算的东西。更关键的是——检测器只验证「有没有体系」，**不验证色值算得对不对**。一个命名规范但算错的色板能拿 100 分。

九种 scheme：`expressive`（M3E 默认）、`fidelity`（最贴近品牌色）、`content`、`tonal-spot`、`vibrant`、`neutral`、`monochrome`、`rainbow`、`fruit-salad`。

> ⚠️ **种子会染色每一个表面。** `fidelity` 下 neutral 调色板取种子的色相、chroma 取 1/8，所以高饱和种子会染色背景和所有容器，不只是强调色。种子 chroma 超过 65 时，深色界面会发闷、满强度强调色会刺眼——工具会报出 neutral 的 chroma 并警告（详见 `md3e-color` 第 3 节）。

> ⚠️ **scheme 的选择很关键**：`expressive` 会故意把色相从种子上移开（seed `#0B57D0` 的 primary 会落到绿色 `#2e6a3a`）。要保住品牌色必须用 `fidelity`。工具在摘要里会提醒。

底层 vendor 了 Google 官方的色彩算法（Apache-2.0），放在 `vendor/`，零 npm 运行时依赖。每次输出都会标注所用版本——**因为不同版本对同一 seed 会给出不同色值**，校验旧项目时要先对齐版本（细节见文末「实现细节」）。

## 量化检测 `unslop_detect`（可选 impeccable）

一个**离线、确定性**的 slop 检测器，给界面打 **0–100 分**（越高越干净）并列出问题（`file:line` + 规则 + 说明），让"改前改后到底好多少"变成可量化：

```
unslop_detect {path:".", action:"baseline"}   # 改之前存基线
…  用 unslop 九个 pass 修  …
unslop_detect {path:".", action:"compare"}    # 出 Δ 分（例如 +44）
```

引擎**优先用 [impeccable](https://github.com/pbakaus/impeccable) 的 CLI**（若已安装，直接走它的 62 条规则），否则回退到**内置 26 条规则**——零依赖、不联网、不调模型。扫描路径限定在项目根内。

内置规则覆盖：紫/蓝渐变、渐变文字、彩色发光、色晕 blob、霓虹边框、emoji 图标、大写宽字距、超重字重、玻璃拟态、`transition-all`、`hover:scale`、徽章噪音、任意像素间距、营销大词、感叹号、假数据、问候标题、胶囊泛滥、过小字号、默认石墨灰等。

加 `render:true` 还能开浏览器实测**横向溢出 / 对比度 / 最小字号 / 触控目标**——这些光看源码看不出来。

## 兼容性

目标 DSH 客户端覆盖 **0.2.2 到 0.3.0**（`engines.dsh: >=0.2.2-rc.1`）：

| DSH 客户端 | 平台 | 状态 |
|---|---|---|
| `0.2.2-rc.1` | Windows | ✅ 本机实测（Host + MCP + skill + chip） |
| `0.2.2-rc.3` | Windows | ✅ 端到端验证（Host + MCP + skill + chip） |
| `0.2.2-rc.5` | Windows | ✅ Host + MCP + skill + chip，按会话档位 |
| `0.3.0-rc.2` | Windows | ✅ 当前版本：按 Agent 注册表，经 `ctx.tools.include()` 接入 |

DSH 升级后先跑 `npm test`，再看 `unslop_status`。

## 测试

```powershell
npm test        # 不装 Harness，用桩 ctx 跑全套（236 断言）
```

## 安全

- **管理路由**（`/unslop/api/*`）：每进程随机 Bearer + loopback 双重围栏——除 Host/Origin 校验外还要求连接来自本机（防伪造请求头骗 token）；token 用 `timingSafeEqual` 比较、0600 落盘、不写日志。
- **路径收敛**：截图与视频的输入输出必须落在项目根内（`..`/绝对路径越界一律拒绝）。
- **Playwright 解析**只从插件目录与持久目录解析，子进程 cwd 固定为受信目录——项目里被投毒的 `node_modules/playwright` 不会被加载。
- **MCP 协议**：畸形/`null` 行不崩溃（回 `-32600`）、通知不回复、取消真正 kill 子进程、缓冲有上限。

## 许可

- 插件代码：MIT（`LICENSE`）。
- `skills/unslop/` 下 vendored 的 unslop 内容：**CC BY 4.0**，作者 Damir Sokolovsky（@heydamir），见 `LICENSE-unslop-CC-BY-4.0.txt` 与 `THIRD-PARTY-NOTICES.md`。任何再分发/改编须保留署名并链接回仓库。

---

## 实现细节（维护者）

<details>
<summary><b>目录结构</b></summary>

```
dsh-unslop/
├─ dsh.plugin.json        插件清单（contributes.tools / mcp / skills）
├─ package.json           exports host/client/mcp；bundle→cordis.patch.yml
├─ cordis.patch.yml        插入一行 host 半（id: unslop-host）
├─ client.js              输入框设计档位 chip（关闭 / 原版 / MD3E，按会话）
├─ host/
│  ├─ index.js            apply(ctx,config)：MCP client、工具面、设计档位、/unslop/api 路由
│  ├─ mcp-client.js       零依赖 stdio MCP 客户端
│  ├─ http-util.js        Bearer + loopback 围栏
│  └─ session-state.js    按会话的档位存储（sessions.json，缺省 off）
├─ mcp/
│  ├─ server.mjs          ★ 独立 MCP server（任何 MCP 宿主都能直连）
│  ├─ detect.mjs          离线确定性 slop 检测（26 条规则 + 饱和评分）
│  ├─ theme.mjs           种子色 → M3/M3E 色板（纯模块，可独立搬走）
│  └─ render-check.mjs    Playwright 渲染级 QA
├─ vendor/                vendored 的 Google 官方色彩算法（Apache-2.0）
├─ skills/unslop/
│  ├─ SKILL.md            vendored 上游技能（CC BY 4.0）
│  ├─ references/*.md      signs / tokens / visuals / refs / effects / rtl
│  ├─ references/md3e/    Material 3 Expressive 9 篇（支持按章读取）
│  └─ scripts/*.mjs        snapshot / story / story-path
└─ tests/                 smoke / hosttest / routetest / adversarial / detecttest / themetest
```

</details>

<details>
<summary><b>MCP 暴露面</b></summary>

`mcp/server.mjs` 是一个真正的 MCP 端点（newline-delimited JSON-RPC 2.0 / stdio）：

- **tools**
  - `unslop_references` — 列出全部 references 的一句话摘要（只读）
  - `unslop_read {name, outline?, section?}` — 读一篇；`outline:true` 列章节与 token 成本，`section` 只读某一章
  - `unslop_snapshot {url,out,...}` — 用 Playwright 抓 live 页面存自包含 HTML + 截图
  - `unslop_story {storyHtml,out?}` — 用 ffmpeg 渲染方形故事视频
- **resources**：`unslop://reference/<name>`（懒加载，共 15 篇：6 篇 unslop + 9 篇 md3e）
- **prompts**：`unslop {target,language,mode}` — 按语言分支的编排 prompt

在 dsh 里，四个 tool 注册为 `mcp__unslop__*`；resources 通过 `unslop_read` 也能读（dsh 的工具注册表只吃 tools）。另有六个 host 直连工具：`unslop_status`、`unslop_deps`、`unslop_surface`、`unslop_mode`、`unslop_theme`、`unslop_detect`。

插件依赖 DSH 的内部接口：`ctx.tools.register`、`ctx.inject(['webServer'])` / `webServer.register({kind:'exact'})`、`ctx.workingDirectory`、`ctx.slots.inject('conversation.input.left', …)`、`window.__ModuleLoader__.load`。

</details>

<details>
<summary><b>上游脚本的内部约定</b>（改外层代码前必读）</summary>

`skills/unslop/` 是 vendored 的上游内容（CC BY 4.0），**不要为了适配而改它**。它的行为靠下面这些约定成立。

**`scripts/snapshot.mjs` — 抓页面存自包含 HTML**

- **Playwright 从 `cwd` 解析**：先试裸 `import("playwright")`，失败再 `createRequire(join(process.cwd(), "package.json"))(name)`。所以 **cwd 决定了能加载哪个 Playwright**——Host 层因此必须把子进程 cwd 固定为受信目录，否则项目里被投毒的 `node_modules/playwright` 会被加载。
- **3MB 内联上限**：样式表与图片以 data URL 内联，单个资源超过 3MB 就保留原 URL，避免产出巨型 HTML。
- **file 路径要先转 URL**：裸文件路径不是合法 URL，Playwright 会报协议错。
- **dark/light 是改写 media query 强制出来的**：把 `prefers-color-scheme: dark` 替换成 `min-width: 0px`（恒真）、另一套替换成 `max-width: 0px`（恒假）。不是改 CSS 变量。

**`scripts/story-path.mjs` — 路径收敛（唯一安全入口）**

26 行，但**不能简化**：

- `normalize(join(root, path))` 之后，必须对 **root 和 target 都 `realpathSync`** 再 `relative` 校验。
- 裸 `startsWith(root)` 有两个洞：`/a/site-private` 会被 `/a/site` 前缀骗过；root 内的符号链接可以指向外部。
- `rel === ""`（target 就是 root 本身）也要拒绝——那是目录，不是可提供的文件。

**`scripts/story.mjs` — 渲染故事视频**

- 起一个**只监听 `127.0.0.1` 随机端口**的本地服务，iframe 加载页面，父窗口叠加标注层。**所有请求都经 `resolveStoryFile`**——唯一入口，别在旁边另开文件读取。
- 页面按 1440 宽渲染，帧 1080×1080（`--wide` 则 1920×1080），60fps / 10 秒 / dpr 2。
- 动画不靠真实时间：用 `tick(ms)` 手动驱动 Web Animations 时钟并逐帧截图，所以输出可复现。
- 六条 `warn` 阈值只告警不阻断（swap > 8、`9999px` 圆角、`100vh`、`data-slop` > 5、`data-radius` 不在 2–4、`data-gap` 块数不在 5–7）。

**`references/*.md` — 几处容易读漏的地方**

- **`signs.md` 末节 "Template look" 不是 slop**：那是清理完之后、无人做决策时的退化形态。必须在九个 pass **之后**再复查。
- **`tokens.md` 是起点不是房规**：项目已有设计体系时保留原值，只修用法。全站只用**一条**缓动曲线；嵌套圆角 `inner = outer − padding`，不低于 4；16px 以下字距必须为 0。
- **`rtl.md` 冲突时优先**：阿拉伯语字距恒为 0、没有大写也没有斜体、正文行高必须 1.6–1.8、绝不用 `transform:scaleX(-1)` 翻整块容器。
- **`effects.md` 的性能铁律**：`getImageData` 只在图片加载时读一次，绝不能放进动画循环；动画 8–12 步每秒而非 60；离屏暂停；dpr 上限 2。
- **`visuals.md`**：仪表盘和设置页不需要视觉，只有落地页与空状态要；提示词里不要写 film grain / paper grain；没有图像工具时留空槽并把提示词写进报告。

</details>

<details>
<summary><b>色彩库版本差异</b>（同一 seed 在不同版本会给出不同色值）</summary>

工具固定 vendor `material-color-utilities` **0.3.0**（Apache-2.0，Google 官方）。不用最新的 0.4.0：它的发布产物有 10 处缺扩展名的 ESM import，在 Node 下直接 `ERR_MODULE_NOT_FOUND`。

已知与 **0.2.7** 的差异：

| role | 0.2.7 | 0.3.0 |
|---|---|---|
| Fidelity `primary-container` | `performAlbers()` 按明暗各调 ±5 tone（light `#2b67e0` / dark `#004ec0`） | 直接用种子的 tone，明暗恒定为 `#0b57d0` |
| Fidelity `on-primary-container` | `#ffffff` | `#ced9ff` |
| Fidelity `primary` 的对比度曲线 | `(1,1,3,7)` | `(1,1,3,4.5)` |

所以拿这套工具校验一个旧项目时，先确认那个项目用的是哪个版本，否则会把版本差异误判成错误。工具每次输出都带版本号就是为了这个。

</details>

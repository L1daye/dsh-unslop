# dsh-unslop 适配 0.3.0-rc.2

## 结论

**需要适配，但只坏一处**：`ctx.tools.register(def, { when })` 的第二步参数（按会话的准入闸门）在 0.3.0 已被删除，插件的「设计档位 / 工具面」开关**全部失效**——档位为 off 的会话照样看到并调用全部 10 个 unslop 工具。严重度：**功能坏**（能加载、能注册、能调用，但插件自己设计的准入语义没了，并且 `unslop_status` 报的数字与真实工具表互相矛盾）。

其余表面（MCP 桥接、skill 安装、HTTP 路由、client 半注入与 composer chip、`ctx.workingDirectory`、`engines.dsh`）逐条核对**均不受影响**，不动。

## 现状

- **安装方式与版本**：profile `C:\Users\ldy16\.dsh\profiles\desktop`，包行 `"dsh-unslop": "file:E:/test/_unslop_src/dsh-unslop-0.6.6.tgz"`（`profile\package.json:16`），`dsh.profile.bundles` 里有 `dsh-unslop`（同文件 :26）。
  - **实际运行的是 0.6.6**：`host\index.js` 与 tarball 逐字节相同，`unslop_status` 报 `mcp server 0.6.6`。
  - **本机源码目录 `E:\test\dsh-unslop` 是 0.6.7**（`package.json:3`），profile **不读它**。两版的宿主接口调用**完全相同**，差异只有版本号、README/CHANGELOG、测试，以及一段 `bridge.json` 迁移：
    - 新增 `LEGACY_DESIGN_FILE` / `migrateLegacySurface()`（`host/index.js:50,282-297,744-748`），`writeSurface()` 多写一个 `updatedBy` 字段（`host/index.js:272`）。
    - 结论：**下面所有结论对 0.6.6 与 0.6.7 都成立**；修完必须重新打包并改 profile 依赖，改源码目录不生效。
- **engines.dsh / peer**：`"engines": { "dsh": ">=0.2.2-rc.1" }`（`package.json:9-11`、`dsh.plugin.json:5-7`），**没有 `peerDependencies`**。0.3.0-rc.2 在范围内 → **不被拒收**（与本轮 `dsh-union-search@0.40.0`、`dsh-plugin-bridge@0.5.2` 的 refusing 不同）。
- **0.2.2-rc.5 → 0.3.0-rc.2 下的加载结果**（本会话实测，0.3.0-rc.2、Node v24.22.3）：
  - 插件加载成功，**MCP 子进程起来了**：`unslop_status` → `MCP running — 0/4 tools on surface "all" (server 0.6.6)`、`references: 15`。
  - 10 个工具**全部注册**（6 个宿主工具 + 4 个 `mcp__unslop__*`），且**对本会话可见可调**：宿主自己的 `cordis_inspect {platform:"host", provider:"Tool", method:"listTools"}` 里同时列出 `unslop_status/deps/surface/mode/theme/detect` 与 `mcp__unslop__unslop_{references,read,snapshot,story}`。
  - **但本会话的档位是 off**：`unslop_status` 报 `design: off (关闭) for session 2768a1dc…`；`plugins-data/unslop/sessions.json` 是空的 `{"version":1,"sessions":{}}`。
  - client 半注入正常：`cordis_inspect {platform:"client", provider:"Slots", method:"listSubTree", input:{root:"conversation.input.left"}}` 的 occupants 里有 `dsh-unslop/mode`（order 88、active），该 slot 的 standardProps 里确实有 `sessionId: SessionId`（chip 就用它）。
  - HTTP 路由注册正常：`GET /unslop/api/mode`、`/unslop/api/status` 返回 401（宿主连接准入拒绝未认证的 curl），而 `/definitely-not-a-resource` 返回 404 —— 路径匹配成立，路由存在。
  - skill 可被发现：本会话 skill 目录里有 `unslop`（`C:\Users\ldy16\.dsh\skills\unslop`，`SKILL.md` 由 `installSkill()` 写入，`host/index.js:229-246`）。

## 命中的破坏点（逐条带证据）

### 1. `ctx.tools.register(tool, { when })` 的按 Agent 条件闸门被删除

- **指南**：`v0.2.3-alpha.2/tool-registry-roots/guide.md` — 「Tool executor packages become root tool registries that `ctx.tools` routes to, and **step-time tool conditions are replaced by tools that providers add for each Agent**」。原文明确：`register(tool, { when })`、`resolve()`、`executable()`、`definitions()`、`schemas()`、`ResolvedToolSet`、`ToolActivationContext`、`ToolActivationError` 均被移除；迁移第 3 条要改用 `AgentToolRegistry` + 对每个 Agent 调 `set(agent, names)`（`agent/created`、`agent-preset/selected`、以及加载时对 `ctx.agents.list()`）。
- **宿主实证**：`@deepseek-ai/dsh-tools` 的 `ToolsService.register` 只剩一个参数 —— `register(tool: ToolDefinition): () => void { assertToolDefinition(tool); … }`（`…\@deepseek-ai\dsh-tools\src\index.ts:168`，`entries.ts:190`、`registry.ts:23`、`native-registry.ts:20` 同签名）。JS 不会因多余的第二个实参报错，所以**旧写法静默降级成「无条件注册」**，这正是本会话观察到的现象。
- **本插件用法**：
  - `host/index.js:816-822` — 桥接的 4 个 MCP 工具：`ctx.tools.register(mcpDefinition(tool), { when: ({ agent }) => { … designGate(agent.id) … allowedNames(readSurface())(tool.name) } })`
  - `host/index.js:903-914` — 6 个宿主工具：`ctx.tools.register(definition, { when: hostGate })`
  - `host/session-state.js:5-6` — 注释直接写明依赖「`ctx.tools.register(def, { when })`」这一机制。
  - 这一段代码被 try/catch 包着（`host/index.js:815-827`），所以**不会报错、不会崩、日志里也没有一行 warning**。
- **后果**：**功能坏**，且是两个开关一起死：
  1. **按会话的设计档位失效**（0.6.6 的核心特性：默认 off、一个会话开启不影响别的会话）。现在任何会话都能看到并调用 unslop 工具；`unslop_mode` 的说明文字「a session that is off cannot call this or any other unslop tool」变成假话；SKILL.md 的 STEP 0 守卫（「工具不在列表里说明本会话是 off」）永远不会触发，因为工具永远在。
  2. **全局工具面（`bridge.json` 的 `enabled`/`allow`，即 `unslop_surface` 的 off/core/all）失效**：`allowedNames(readSurface())` 原来也在 `when` 里，现在不再被查询。
  3. 顺带：`unslop_status` 报 `0/4`（`registryCounts()` 仍按旧闸门算，`host/index.js:798-807`），与模型真实可见的 10 个工具矛盾。

### 2. （非破坏点，已核实、不成立，记录以免重复排查）

- **`working_directory` 不是宿主被移除的字段**：插件里只有 `ctx.inject(['workingDirectory'], …)` 与 `workingDirectoryService.get(session)`（`host/index.js:896-898,316-328`），这是 Cordis **服务**，0.3.0 仍在（`capability-seams.md:837` 列 `ctx.workingDirectory`；`…\dsh-working-directory\src\index.ts:163` 仍是 `get(session: Session): string`）。`v0.2.3-alpha.4/working-directory-context-plugin/guide.md` 只是把「请求里那行 Current working directory」搬到了新插件，不改服务，且本 profile 用的是 `@deepseek-ai/dsh-base`（不受影响）。插件里另有 `cwd` 字样（`mcp__unslop__unslop_snapshot` 的 `cwd` 参数、`host/index.js:789-790`）——那是**它自己 MCP server 的入参**，与宿主无关。
- **`exec-host-rename`（v0.2.3-alpha.4）**：改的是 `ToolDefinition.environment → host`、`exec.environment → exec.host`、`ctx.tools.setEnvironments → setHosts`、`workingDirectoryEnvironment → workingDirectoryHost`。插件一个都没用（用到的 `exec.agent` / `exec.signal` / `exec.agent.session` 仍在：`@deepseek-ai/dsh-agent/src/runtime-types.ts:195` `readonly session: Session`，`Agent.id: SessionId`）。
- **MCP 桥接不受 0.3.0 的 MCP 管理面影响**：本插件**自带** stdio MCP client（`host/mcp-client.js`，零 `@deepseek-ai/*` 依赖，协议版本 `2025-06-18`，`mcp-client.js:14`），不走宿主 `dsh-mcp-client`/`dsh-mcp-manager`/`dsh-mcp-account`。本轮 8 个版本的 upgrade-guide **没有任何一条**提到 `mcp-manager`/`mcp-account`/`mcp-resources` 会改动插件桥（全树 grep 无命中），且实测子进程已起、4 工具 + 15 references 正常。**唯一代价**是宿主 MCP 用的是同一套 `mcp__<server>__<tool>` 命名空间（`…\dsh-mcp-client\src\index.ts:4,67`），若用户再配一个名叫 `unslop` 的 MCP server 会撞名 —— 与本轮升级无关。
- **client 半**：`react-19-client-runtime` 无命中（`client.js` 只用 `React.createElement` + `useState/useCallback/useEffect`，没有 `ReactDOM.render`/`findDOMNode`/`defaultProps`/string ref 等 19 已移除的东西）；`theme-standard-prop`、`responsive-standard-props` 无命中（Chip 只接 `sessionId`，不自建 props、不自带 theme source）；`list-item-roots`/`factory-content-roots`/`hoc-slot-children-outlet` 无命中（CSS 全是 `.dsh-us-*` 类选择器，没有 `[data-slot=…] > x` 直子选择器，也没有 Factory/hoc 注册；弹层靠自己的 `position: relative` 包裹层定位）；`client-packages-dynamic-plugins` 无命中（`dsh.client.inject: ["@deepseek-ai/dsh-client-ui-conversation"]` 按 `@deepseek-ai/dsh-package-manifest/src/types.ts:90-93` 只是「informational package-name dependencies」）。
- **skill 体系**：插件是把 `skills/unslop/**` 拷到 `<DSH_HOME>/skills/unslop/`（`host/index.js:229-246`），而不是走插件 skill 注册 API；`@deepseek-ai/dsh-skill-filesystem/src/discover.ts:184-190,230-241` 的 user 根扫描仍然按目录里的 `SKILL.md` 发现 —— 实测 skill 目录里有 `unslop`。0.3.0 的 `upstream-skills` 改动（v0.2.2-rc.3 起）针对的是随包分发的上游 skill 行，不涉及 `<DSH_HOME>/skills`。
- **`bundle-row-package-selection`（v0.2.3-alpha.2）**：插件行由它自己的 bundle patch 插入（`cordis.patch.yml:17-25`，`id: unslop-host`），包名不在其自身 `dependencies` 里 → 仍按「profile 里的副本」加载，也就是 0.6.6。与本轮升级无关。

## 要做的事

0. **前提认知**：修的是 `E:\test\dsh-unslop`（源码 0.6.7 → 发布 0.6.8，已完成），然后**重新打包并更新 profile 的 `file:` 依赖**，否则运行中的 0.6.6 不会变。**行号基于 0.6.7 分析时的版本，0.6.8 后已移动。**

1. **把 10 个工具从「注册 + when 闸门」改为「一个按 Agent 过滤的 registry + `ctx.tools.include()`」**。
   - 关于 `AgentToolRegistry`（**此处原稿有误，已更正**）：它**不是**只按类型导出——安装的 0.3.0-rc.2 里 `@deepseek-ai/dsh-tools` 的包入口 `index.ts` 确实只有 `export type { AgentToolRegistry }`，但 `package.json` 的 `./pipeline` 子路径指向 `lib/pipeline.js`，那里把 `AgentToolRegistry` 作为**运行时类**导出（实测 `import('file:///D:/DeepSeek%20Harness/resources/app/dsh/node_modules/@deepseek-ai/dsh-tools/lib/pipeline.js')` 可拿到 `typeof === 'function'`）。但 **profile 插件解析不到裸模块名** `@deepseek-ai/dsh-tools/pipeline`（在 profile 目录、插件目录实测均 `ERR_MODULE_NOT_FOUND`）。所以采用与同仓 `dsh-m3e-mcp` 相同的写法：`try { await import('@deepseek-ai/dsh-tools/pipeline') }` 拿宿主类，失败则用**契约等价的本地 `AgentToolRegistry`**（`register/get/getAll/set`，`WeakMap<scopeAgent, Set<name>>`）。
   - 可行写法（用公开接口，语义与 `AgentToolRegistry` 一致）：
     ```js
     const byName = new Map()                    // 6 个宿主工具 + 4 个桥接工具，名字 → definition
     // 注意：桥接工具的注册名是 mcp__unslop__<tool>，但 surface 白名单用的是 MCP 工具短名（unslop_read）；
     // 且 surface 的 off/all 不管六个 host 工具（旧 hostGate 只查 designGate）。按注册名直接匹配白名单会全杀桥接工具。
     const admits = (agentId, name) =>
       Boolean(agentId) && designGate(agentId) && (!name.startsWith('mcp__unslop__') || allowedNames(readSurface())(name.slice('mcp__unslop__'.length)))
     const perAgent = {
       // 无 scope = 未限定视图（catalog / 冲突检查）：必须给出全部
       get: (name, scope) => {
         const def = byName.get(name); if (!def) return undefined
         if (scope === undefined) return def
         const id = typeof scope?.id === 'string' ? scope.id : ''
         return admits(id, name) ? def : undefined
       },
       getAll: (scope) => {
         const all = [...byName.values()]
         if (scope === undefined) return all
         const id = typeof scope?.id === 'string' ? scope.id : ''
         return all.filter((d) => admits(id, d.name))
       },
     }
     ctx.effect(() => ctx.tools.include(perAgent), 'dsh-unslop: per-agent tool registry')
     ```
   - 依据：`include()` 收 `Pick<ToolRegistry,'get'|'getAll'>`（`…\dsh-tools\src\index.ts:224`），并且**每次查询都带着观看方 scope 调用被包含的 registry**（`entries.ts:80` `source.getAll(scope)`、`:101` `source.get(name, scope)`；`index.ts:81-82,309`）。AgentLoop 每步 `ctx.tools.getAll(agent)` 取列表（`subsystems/tools.md:307`），所以档位切换仍然「下一步生效、不用重注册」——插件原本的设计目标保留。
   - 注意：`get`/`getAll` 里**绝不能读 `ctx.tools`**（会 `INVALID_TOOL_COMPOSITION` / inclusion cycle，`registry.ts:30`、`index.ts:404`）。
2. **删掉 `registerMcpTools()` / `disposeMcpTools()` / `runtime.disposers` 这套重注册机器**（`host/index.js:756-830,863-871`）：接入 `include` 后只需要在 `list_changed` 与首启时更新 `byName`（`host/index.js:873-894`），不再注册/注销。`registryCounts()`/`statusReport()` 保留（它们读的是 `runtime.tools` 与 `admit` 计算，不再依赖宿主闸门）。
3. **同步文档**：`README.md` 的 Compatibility 表补 0.3.0-rc.2 一行并写清「档位靠 `ctx.tools.include` 的 scope 过滤」；`CHANGELOG.md` 记一条 behavioral change；`host/session-state.js:5-6` 与 `host/index.js:899-902` 的注释要改（现在写着 `when` 闸门，会误导下一个 agent）。
4. **验收**（按顺序，全部通过才算修好）：
   - (a) 未动过 chip 的会话：`unslop_status` 报 `0/4`，且 `cordis_inspect {platform:"host",provider:"Tool",method:"listTools"}` **列表里没有** `unslop_*` 与 `mcp__unslop__*`。**修复前的实测是它们都在** —— 这是本次唯一必须翻盘的断言。
   - (b) chip 选「原版 unslop」（或 `unslop_mode {mode:"unslop"}`）后下一步：`listTools` 里出现 6 + 4 个工具，`unslop_status` 报 `4/4`；skill 能被 `skill {name:"unslop"}` 加载，`SKILL.md` 带 STEP 0 前言。
   - (c) `unslop_surface {surface:"core"}` → 只剩 `unslop_references`/`unslop_read`（对应 `mcp__unslop__*` 两个）；`{surface:"all"}` 恢复 4 个；`{surface:"off"}` 4 个全消失。这是 `allow` 过滤器恢复工作的证明。
   - (d) 两个会话并行：A 开档位、B 不动 → B 的 `listTools` 不变；A `{mode:"off"}` 后 A 下一步工具消失、B 不受影响。
   - (e) 回归：`npm test`（`tests/hosttest.mjs` 里 mock 了 `register(def, options)` 并断言「every registration carries a when gate」，属旧机制的自测，改完要一起改，否则它会假绿/假红）；chip 仍在 `conversation.input.left` 有 occupant 且显示当前档位。

## 不要做的事

- 不要把 `ctx.tools.register(def, { when })` 原样留下再「加个 try/catch 兜底」——第二个参数是被静默忽略的，不是异常来源。
- 不要为了「先让工具消失」去 `spawn`/停掉 MCP 子进程：闸门失效与 MCP 无关，MCP 一直是好的。
- 不要 `import { AgentToolRegistry } from '@deepseek-ai/dsh-tools'`：它在宿主是 `export type`（`…\dsh-tools\src\index.ts:616`），且 profile 解析不到该包。
- 不要用版号豁免（exemption）当修复手段：`engines.dsh` 本来就满足（`>=0.2.2-rc.1`），插件没被拒收，问题是功能不是准入。
- 不要改 `D:\DeepSeek Harness`（app.asar）里的代码；也不要动 `E:\test\dsh-unslop\AGENTS.md`（那是 AOCI 的仓库说明，产出写在本文件）。
- 不要改 `host/session-state.js` 的默认值来「掩盖」问题（把默认档位改成开只会让泄漏看起来像设计）。

## 未确认

- **浏览器控制台**：`react-19-client-runtime/guide.md` 的验收第 4 条要求「在 Web UI 里看 console 无 React 报错」。本次只证明了 slot occupant active、路由 200/401 行为正常、chip 的 props 里有 `sessionId`，**没有**读浏览器 console。
- **chip 实际取值**：`GET /unslop/api/mode` 从 curl 一律 401（宿主连接准入，非插件 token 校验），所以「chip 在真页面里拿到了 mode 而不是落到 `state.mode='unknown'`」是从「occupant active」间接推断的，未抓页面 DOM 证实。
- **remote / 非本地 exec host**：`ToolDefinition.host` 省略即「仅本地、跨 host 调用报 `HOST_UNSUPPORTED`」（`subsystems/tools.md:78-92`）。本机未配 SSH exec host，未实测；若将来会话切到远端 host，unslop 工具会拒调。这与本轮升级无关，但属既有行为。
- **`dsh.plugin.json`**：宿主是否任何一边消费它（`contributes.tools` / `contributes.mcp`）未核对到消费者；它不影响加载（真正生效的是 `package.json` 的 `dsh.bundle.patch` + `dsh.client`）。不影响本次结论。

## 参考

- 命中指南：`E:\test\dsh030\docs-0.3.0\upgrade-guide\v0.2.3-alpha.2\tool-registry-roots\guide.md`
- 已核对、确认无关（本机同目录）：`v0.2.3-alpha.2\{client-packages-dynamic-plugins,factory-content-roots,list-item-roots,react-19-client-runtime,responsive-standard-props,theme-standard-prop,bundle-row-package-selection}\guide.md`、`v0.2.3-alpha.4\{exec-host-rename,working-directory-context-plugin}\guide.md`；`v0.2.2-rc.5`、`v0.2.3-alpha.1`、`v0.2.3-alpha.3`、`v0.3.0-alpha.1`、`v0.3.0-rc.1`、`v0.3.0-rc.2` 全部条目按 description 过了一遍，无命中。
- 宿主规范文档（本次从 asar 抽出，在 `E:\test\dsh030\_asar\docs\`，文件名前缀 `dsh__node_modules__@deepseek-ai__dsh__docs__` 后接原路径）：`subsystems\tools.md`（第 274 行 `register(tool)`，第 303-307 行讲 root/注册/每步捕获，第 78-92 行 `ToolDefinition.host`）、`subsystems\slots.md`（第 40-56、93-97、150-176 行讲 `slots.register`、list item roots、standard props）、`subsystems\web-server.md`、`subsystems\skills.md`、`capability-seams.md`（第 837 行 `ctx.workingDirectory`）。
- 宿主源码（同法抽出到 `E:\test\dsh030\_asar\src\` 与 `src2\`；抽取脚本 `E:\test\dsh030\_asar\extract.cjs`，其内容即按 asar header 取文件，可复用）：`…\@deepseek-ai\dsh-tools\src\{index.ts,registry.ts,entries.ts,agent-tools.ts,native-registry.ts}`、`…\dsh-working-directory\src\index.ts`、`…\dsh-skill-filesystem\src\discover.ts`、`…\dsh-package-manifest\src\types.ts`、`…\dsh-mcp-client\src\index.ts`、`…\dsh-agent\src\runtime-types.ts`。
  - 注意：`D:\DeepSeek Harness\resources\app.asar` 只能用能读 asar 的进程读；普通 Node/PowerShell 读 `app.asar\dsh\…` 会 ENOENT，必须走上面的抽取脚本。
- 插件侧：`E:\test\dsh-unslop\host\index.js:816-822,899-914`、`host\session-state.js:5-6`、`host\mcp-client.js:3-8,14`、`client.js:144-162`、`cordis.patch.yml:17-25`、`tests\hosttest.mjs:34-36,74`。

## 执行结果（0.6.8，2026-12-15）

- `host/index.js`：
  - 顶部可选 `await import('@deepseek-ai/dsh-tools/pipeline')` 取 `AgentToolRegistry`；取不到时用本地等价实现（`register/get/getAll/set`，WeakMap 按 Agent 对象身份存名字集）。
  - 删掉 `ctx.tools.register(def, { when })` 与 `registerMcpTools()`/`runtime.disposers` 重注册机器。六个 host 工具与四个桥接工具都注册进 `runtime.agentTools`；`ctx.tools.include(runtime.agentTools)` 用 effect 接入，卸载自动移除。
  - `agent/created` / `agent/disposed` 维护 `runtime.liveAgents`；启动时 `ctx.inject(['agents'])` + `agents.list()` 补入已有 Agent。`syncAgents()` 对每个 live Agent 调 `set(agent, names)`；`applySurface()` 每次切换都会重算。工具 `execute` 里的 `exec.agent` 也会被 `hooks.syncAgent(exec.agent)` 纳入并同步，避免切换发生在本步内时漏同步。
  - 准入：`designGate(agent.id)`；桥接工具再按 surface 白名单（用 MCP 短名 `unslop_read` 等，不是 `mcp__unslop__unslop_read`）过滤；surface 不再过滤六个 host 工具（与旧 `hostGate` 行为一致）。
- `tests/hosttest.mjs` / `routetest.mjs` / `adversarial.mjs`：stub 改为 0.3.0 形状（`register(tool)` 单参 + `include(registry)`）；每会话复用同一个 Agent 对象（`AgentToolRegistry` 用对象身份做 WeakMap key）；断言从「when 存在」改为「include 的 registry 按 Agent 过滤」。
- 验证：六套测试 **236 passed, 0 failed**（0.6.7 时 230）。
- 版本：`package.json` / `dsh.plugin.json` → 0.6.8；README 兼容性表补 `0.3.0-rc.2`；CHANGELOG 增 0.6.8 段。
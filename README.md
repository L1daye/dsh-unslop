<img src="docs/banner-dark-ember.png" alt="dsh-unslop" width="100%">

# dsh-unslop

**English** · [简体中文](README.zh-CN.md)

[![npm](https://img.shields.io/npm/v/dsh-unslop?label=npm&color=orange)](https://www.npmjs.com/package/dsh-unslop) [![license](https://img.shields.io/npm/l/dsh-unslop?color=blue)](./LICENSE)

Brings [heydamir/unslop](https://github.com/heydamir/unslop) into DeepSeek Harness, and adds Google's **Material 3 Expressive** alongside it. unslop is a skill that turns a "vibecoded, obviously AI" interface into a designed one: it audits the slop (purple gradients, glows, emoji labels, "New ✨" badges, arbitrary spacing), derives a direction from the product itself, then fixes it layer by layer in nine passes. This project packages it as a **standalone, host-agnostic MCP server** with a thin dsh plugin bridging it in.

## What it solves

AI-generated interfaces fail in the same ways: purple-to-blue gradients, coloured glows, emoji as icons, gradient text, a screenful of `New ✨` badges, `animate-pulse` breathing, spacing written by hand. "Make it look nicer" cannot fix this, because the agent has no standard for "nicer".

The plugin gives an agent two things:

1. **A design method with a standard**, in one of two languages:
   - **Original unslop** — derive a direction from the product, then rework in nine passes: spacing → colour → icons → copy → type → layout → details → visuals → motion.
   - **Material 3 Expressive** — Google's token system: 13-tone palettes and colour roles, 15 type roles, the 4/8/12/16/28/full radius scale, spatial/effects spring motion, elevation levels 0–5, full component specs.
2. **A scorer** (`unslop_detect`) that takes a baseline before the work and reports a delta after — "25 → 96" instead of a feeling. With Playwright installed it also measures horizontal overflow, contrast and minimum font size on a real render.

## What you get

| Capability | What it does |
|---|---|
| Audit + rework | Finds every slop sign with its location, reworks by pass, keeps the product's features and content order |
| Scope boundary | unslop changes the design of an existing interface — it does not build new ones. The M3E set keeps a seven-step build order only as a reference for a rebuild that happens elsewhere |
| Before/after score | `unslop_detect` baseline / compare, with the delta |
| Palette generation | `unslop_theme` turns one seed colour into a full palette plus light/dark CSS |
| Capture a live page | `unslop_snapshot` saves a self-contained HTML copy plus a screenshot, so a bare URL is enough |
| Render-level check | `render:true` measures overflow, contrast, font size and tap targets |
| Story video | `unslop_story` renders a 10-second "interface unslopping itself" video with ffmpeg |
| Three tiers | Off / original unslop / MD3E, **per session**: switched from the composer chip, applied immediately |

## Install

The bundle row is resolved from the **profile's** `node_modules`, so install into the profile (or let the plugin manager do it) — a copy sitting in some unrelated project never loads:

```powershell
cd $env:USERPROFILE\.dsh\profiles\<profile>
npm install dsh-unslop
```

Then add `dsh-unslop` to `dsh.profile.bundles` in that profile's `package.json` and restart the Harness.

From a checkout instead:

```powershell
pwsh -File .\install.ps1 -DryRun     # see which files would change
pwsh -File .\install.ps1             # copy into the profile, register the bundle
```

Or by hand:

1. Copy this directory to `<DSH_HOME>/profiles/<profile>/node_modules/dsh-unslop`;
2. Add `dsh-unslop` to `dsh.profile.bundles` in that profile's `package.json`;
3. Restart the Harness.

No separate runtime: it runs on the Node the Harness already uses (verified on Node 24).

Then **turn the tier on** — click the chip left of the composer and pick 原版 unslop or MD3E. A session starts with every unslop tool gated off, so nothing appears until you do that in that conversation. Then ask:

```
unslop this page for me
```

## Optional dependencies

- `unslop_snapshot` needs Playwright + Chromium; `unslop_story` needs ffmpeg.
- The core audit workflow **works without either**. `unslop_status` reports what is missing, and `unslop_deps {install:true}` runs `npm install -D playwright` and `npx playwright install chromium`.

## Design tiers: Off / unslop / MD3E — per session

A chip to the left of the composer (`● unslop MD3E 4/4 ▾`) switches the **design language of the conversation you are in**. Inside a session you can also call `unslop_mode {mode:"md3e"}` directly.

| Tier | Behaviour |
|---|---|
| **Off** (default) | No design guidance, and this session sees no unslop tool at all |
| **Original unslop** | The original method: audit → direction → nine passes |
| **MD3E** | **Material 3 Expressive**: all nine md3e references |

**The tier belongs to one session.** All ten tools live in a per-agent tool registry that the host consults for the viewing agent on every step (`AgentToolRegistry` + `ctx.tools.include()` on DSH 0.3.x, and the built-in local equivalent when the host package is not importable). A session that never switched unslop on resolves to an empty tool set: neither `mcp__unslop__*` nor the six host tools enter its schema, and a call fails as an unknown tool. Nothing leaks into another conversation's tool list or context. Because every tool is admitted per agent, a session that is off has nothing left to call — the chip is the way in. Switching takes effect **immediately, no restart**: the tier is written to `<DSH_HOME>/plugins-data/unslop/sessions.json`, the skill's `MODE.md` records the most recent activation, and the per-agent set is refreshed on the next step.

> The `4/4` on the chip is the **tool** count (list references / read / snapshot / video). The MD3E material does not occupy tool slots — it is markdown on disk, loaded on demand by `unslop_read`. Four tools, unbounded content.

**MD3E references** (the names you pass to `unslop_read`)

`md3e-overview` (the token-system idea and the expressive-vs-slop line), `md3e-color` (13 tones, roles, light/dark mapping), `md3e-typography` (15 roles plus emphasized variants), `md3e-shape` (radius scale and morphing), `md3e-motion` (spring tokens and CSS fallbacks), `md3e-components` (buttons, FAB, cards, chips, navigation, lists, dialogs), `md3e-layout` (window size classes, grid, elevation, dark theme), `md3e-audit` (the pass/fail checklist), `md3e-new` (the build order, kept as a reference).

**Chapter-level reading.** The nine documents total roughly 12.6k tokens, which is too much to read whole. List the outline, then read only the chapter you need — most chapters land between 70 and 370 tokens; the two big outliers are `08-new-work`'s at ~950 and the audit's G section at ~750:

```
unslop_read {"name":"md3e-typography","outline":true}          # chapters and their cost
unslop_read {"name":"md3e-typography","section":"15 roles"}    # just that chapter
```

**Under MD3E the scorer swaps its criteria** (`profile:"md3e"`) — instead of asking "is it plain enough", it asks whether **every value comes from the system**:

| What it checks | Criterion |
|---|---|
| Colour comes from the system | Semantic colour variables, not literal hex values |
| Sizes come from the scale | One of 11 / 12 / 14 / 16 / 22 / 24 / 28 / 32 / 36 / 45 / 57 |
| Radii come from the scale | 4 / 8 / 12 / 16 / 28 / full |
| Weights are legal | 400–700 (900 fails outright) |
| Motion uses the standard curves | Standard duration and easing variables; no infinite loops, no `transition:all` |
| Banned tells | Hue-to-hue gradients, coloured glows, ALL CAPS labels, emoji as icons, full-radius cards |
| Expressiveness (section G) | At least one accent doing a named job, spring motion on state change, every non-rectangular shape naming what it replaced, accent area kept tiny — a **compliant M3 page is not M3E**, but G is a ceiling, not a checklist: one accent and no stagger are complete answers |

Measured discrimination, on the fixtures the test suite ships: **a page actually built on M3E scores 100; one that merely looks bold (gradients, glows, 900 weights, a screenful of pills, no system behind it) scores 24.**

## Theme generation `unslop_theme`

One seed colour in, a complete M3 / M3E palette out — deterministically, using Google's official colour algorithm rather than estimation.

```
unslop_theme {"seed":"#0B57D0","scheme":"fidelity"}                      # summary: seed HCT + key roles
unslop_theme {"seed":"#0B57D0","action":"palette"}                       # all six palettes, 13 tones each
unslop_theme {"seed":"#0B57D0","action":"write","out":"src/theme.css"}   # save it, light and dark
```

Output: **6 palettes × 13 tones = 78 colours**, **49 semantic roles**, and a ready-to-use stylesheet (`:root` + `[data-theme="dark"]` + `prefers-color-scheme`).

**Why a tool rather than letting the model estimate**: HCT (CAM16 + L\*) is not something to do in your head. More to the point, the scorer verifies that a token layer *exists* — **it cannot tell whether the values are right**. A palette with perfect role names and wrong numbers scores 100.

Nine schemes: `expressive` (the M3E default), `fidelity` (closest to the brand hue), `content`, `tonal-spot`, `vibrant`, `neutral`, `monochrome`, `rainbow`, `fruit-salad`.

> ⚠️ **The seed tints every surface.** Under `fidelity` the neutral palette takes the seed hue at chroma/8, so a saturated seed colours the background and every container, not just the accent. A seed above chroma 65 makes a dark UI read as muddy and a full-strength accent glare — the tool reports the neutral chroma and warns (see `md3e-color` section 3).

> ⚠️ **The scheme choice matters.** `expressive` deliberately moves hue away from the seed — seed `#0B57D0` lands on green `#2e6a3a`. To keep a brand colour you must use `fidelity`. The tool warns about this in its summary.

Google's colour algorithm is vendored (Apache-2.0) under `vendor/`, so there are no npm runtime dependencies. Every result stamps the algorithm version — **different versions produce different values from the same seed**, so align versions before validating an older project (see "Colour library version differences" at the end).

## Scoring `unslop_detect` (optional impeccable)

An **offline, deterministic** slop detector that scores a UI **0–100** (higher is cleaner) and lists issues with `file:line`, making "how much better is it now" a number:

```
unslop_detect {path:".", action:"baseline"}   # before the work
…  let it rework in nine passes  …
unslop_detect {path:".", action:"compare"}    # after, with the delta (e.g. +44)
```

It **prefers the [impeccable](https://github.com/pbakaus/impeccable) CLI** when installed (its 62 rules), otherwise falls back to **26 built-in rules** — zero dependencies, no network, no model calls. The scan is confined to the project root.

Built-in rules cover: purple/blue gradients, gradient text, coloured glows, radial washes, neon borders, emoji icons, uppercase wide-tracked labels, 800/900 weights, glassmorphism, `transition-all`, `hover:scale`, badge noise, arbitrary pixel spacing, hype words, exclamation marks, fake data, greeting headlines, pill overload, tiny text, default graphite.

Add `render:true` to also measure **horizontal overflow, contrast, minimum font size and tap targets** in a real browser — none of which are visible in source.

## Compatibility

Targets DSH **0.2.2 through 0.3.0** (`engines.dsh: >=0.2.2-rc.1`):

| DSH client | Platform | Status |
|---|---|---|
| `0.2.2-rc.1` | Windows | ✅ Tested on this machine (host + MCP + skill + chip) |
| `0.2.2-rc.3` | Windows | ✅ End-to-end (host + MCP + skill + chip) |
| `0.2.2-rc.5` | Windows | ✅ Host + MCP + skill + chip, per-session tiers |
| `0.3.0-rc.2` | Windows | ✅ Current: per-agent registry via `ctx.tools.include()` |

After a DSH upgrade, run `npm test` first, then `unslop_status`.

## Tests

```powershell
npm test        # no Harness needed: runs against a stub ctx (236 assertions)
```

## Security

- **Management routes** (`/unslop/api/*`): a per-process random Bearer token plus a loopback fence — beyond Host/Origin checks, the connection itself must come from this machine (headers can be forged); the token is compared with `timingSafeEqual`, written with mode 0600, never logged.
- **Path confinement**: snapshot and video inputs and outputs must stay inside the project root (`..` and absolute paths are rejected).
- **Playwright resolution**: only from the plugin directory and a persistent directory, with the child process `cwd` pinned to a trusted location — a poisoned `node_modules/playwright` inside a project is never loaded.
- **MCP protocol**: malformed or `null` lines no longer crash the server (they return `-32600`), notifications are never answered, cancellation actually kills the child, buffers are capped.

## License

- Plugin code: MIT (`LICENSE`).
- The vendored unslop content under `skills/unslop/`: **CC BY 4.0**, by Damir Sokolovsky (@heydamir). See `LICENSE-unslop-CC-BY-4.0.txt` and `THIRD-PARTY-NOTICES.md`. Any redistribution or adaptation must keep the attribution and link back to the repository.

---

## Internals (maintainers)

<details>
<summary><b>Repository layout</b></summary>

```
dsh-unslop/
├─ dsh.plugin.json        plugin manifest (contributes.tools / mcp / skills)
├─ package.json           exports host/client/mcp; bundle → cordis.patch.yml
├─ cordis.patch.yml       inserts one host row (id: unslop-host)
├─ client.js              composer design-tier chip (Off / unslop / MD3E, per session)
├─ host/
│  ├─ index.js            apply(ctx,config): MCP client, tool surface, tiers, /unslop/api routes
│  ├─ mcp-client.js       zero-dependency stdio MCP client
│  ├─ http-util.js        Bearer + loopback fence
│  └─ session-state.js    per-session tier store (sessions.json, off by default)
├─ mcp/
│  ├─ server.mjs          ★ standalone MCP server (any MCP host can connect)
│  ├─ detect.mjs          offline deterministic slop detector (26 rules + saturating score)
│  ├─ theme.mjs           seed colour → M3/M3E palette (pure module, portable)
│  └─ render-check.mjs    Playwright render-level QA
├─ vendor/                vendored Google colour algorithms (Apache-2.0)
├─ skills/unslop/
│  ├─ SKILL.md            vendored upstream skill (CC BY 4.0)
│  ├─ references/*.md      signs / tokens / visuals / refs / effects / rtl
│  ├─ references/md3e/    Material 3 Expressive, nine docs (chapter-readable)
│  └─ scripts/*.mjs        snapshot / story / story-path
└─ tests/                 smoke / hosttest / routetest / adversarial / detecttest / themetest
```

</details>

<details>
<summary><b>MCP surface</b></summary>

`mcp/server.mjs` is a real MCP endpoint (newline-delimited JSON-RPC 2.0 over stdio):

- **tools**
  - `unslop_references` — one-line summaries of every reference (read-only)
  - `unslop_read {name, outline?, section?}` — read one; `outline:true` lists chapters with their token cost, `section` returns a single chapter
  - `unslop_snapshot {url,out,...}` — capture a live page into self-contained HTML plus a screenshot
  - `unslop_story {storyHtml,out?}` — render a square story video with ffmpeg
- **resources**: `unslop://reference/<name>` (lazy, 15 total: 6 unslop + 9 md3e)
- **prompts**: `unslop {target,language,mode}` — the orchestration prompt, branching by language

In dsh the four tools register as `mcp__unslop__*`; resources are also reachable through `unslop_read`, because dsh's tool registry only accepts tools. Six host-side tools sit alongside: `unslop_status`, `unslop_deps`, `unslop_surface`, `unslop_mode`, `unslop_theme`, `unslop_detect`.

The plugin relies on DSH internals: `ctx.tools.register`, `ctx.inject(['webServer'])` / `webServer.register({kind:'exact'})`, `ctx.workingDirectory`, `ctx.slots.inject('conversation.input.left', …)`, `window.__ModuleLoader__.load`.

</details>

<details>
<summary><b>Upstream script contracts</b> (read before touching the outer code)</summary>

`skills/unslop/` is vendored upstream content (CC BY 4.0) — **do not modify it to fit**. Its behaviour depends on the conventions below.

**`scripts/snapshot.mjs` — capture a page into self-contained HTML**

- **Playwright resolves from `cwd`**: it tries a bare `import("playwright")` first, then `createRequire(join(process.cwd(), "package.json"))(name)`. So **cwd decides which Playwright loads** — which is why the host pins the child `cwd` to a trusted directory; otherwise a poisoned `node_modules/playwright` in the project would be loaded.
- **3MB inline cap**: stylesheets and images are inlined as data URLs; a single resource over 3MB keeps its original URL, so the output never becomes a giant file.
- **File paths must be converted to URLs first**: a bare path is not a valid URL and Playwright rejects it with a protocol error.
- **dark/light is forced by rewriting media queries**: `prefers-color-scheme: dark` becomes `min-width: 0px` (always true) and the other set becomes `max-width: 0px` (always false). It is not a CSS variable change.

**`scripts/story-path.mjs` — the only path funnel**

26 lines, and **none of it is simplifiable**:

- After `normalize(join(root, path))`, **both root and target must be `realpathSync`'d** before the `relative` check.
- A bare `startsWith(root)` has two holes: `/a/site-private` passes a `/a/site` prefix test, and a symlink inside root can point outside.
- `rel === ""` (target is root itself) must also be rejected — that is a directory, not a servable file.

**`scripts/story.mjs` — story video rendering**

- Starts a local server on a **random port bound to `127.0.0.1`**, loads the page in an iframe, and overlays annotations in the parent window. **Every request goes through `resolveStoryFile`** — that is the only entry point; do not open a second file-reading path beside it.
- The page renders 1440 wide; frames are 1080×1080 (1920×1080 with `--wide`), 60fps, 10 seconds, dpr 2.
- Animation does not use wall-clock time: `tick(ms)` drives the Web Animations clock manually and frames are captured one by one, so output is reproducible.
- Six `warn` thresholds never block: more than 8 swaps, a `9999px` radius, any `100vh`, more than 5 `data-slop` marks, `data-radius` outside 2–4, or `data-gap` stacks outside 5–7 blocks.

**`references/*.md` — easy to misread**

- **The "Template look" section of `signs.md` is not slop**: it is the degenerate form a cleaned-up screen falls into when nobody made a decision. Re-check it **after** the nine passes.
- **`tokens.md` holds starting points, not house style**: when a project already has a system, keep its values and fix only how they are used. One easing curve for the whole page; nested radius `inner = outer − padding`, never below 4; letter spacing must be 0 below 16px.
- **`rtl.md` wins on conflict**: Arabic tracking is always 0, there are no capitals and no italics, body line height must be 1.6–1.8, and never flip a container with `transform:scaleX(-1)`.
- **`effects.md` performance rule**: `getImageData` runs once when the image loads, never inside the animation loop; animate at 8–12 steps per second, not 60; pause off-screen; cap dpr at 2.
- **`visuals.md`**: dashboards and settings screens do not need a visual, only landing heroes and empty states do; never ask for film grain or paper grain in a prompt; when no image tool exists, leave an empty slot and put the prompt in the report.

</details>

<details>
<summary><b>Colour library version differences</b> (the same seed gives different values across versions)</summary>

The tool pins `material-color-utilities` **0.3.0** (Apache-2.0, Google). It does not use the newer 0.4.0: that published build has ten extensionless ESM imports and fails to load in Node with `ERR_MODULE_NOT_FOUND`.

Known differences from **0.2.7**:

| Role | 0.2.7 | 0.3.0 |
|---|---|---|
| Fidelity `primary-container` | `performAlbers()` shifts ±5 tone per mode (light `#2b67e0` / dark `#004ec0`) | the raw seed tone, identical in both modes (`#0b57d0`) |
| Fidelity `on-primary-container` | `#ffffff` | `#ced9ff` |
| Fidelity `primary` contrast curve | `(1,1,3,7)` | `(1,1,3,4.5)` |

So before validating an older project, confirm which version it used — otherwise a version difference reads as a mistake. That is why every result stamps the version.

</details>

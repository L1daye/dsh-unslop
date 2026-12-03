# M3E — Building something new

> **本档的边界：unslop 只改设计，不改产品。**
> 这份文档保留下来，是给"改造时需要对标的顺序"，**不是** unslop 承接从零新建的依据。
> 真要造一个新界面，用 `dsh-m3e-mcp`（六个组件查询工具，如 `mcp__m3e__get_component`）+ `m3e-studio`（把设计语言导成 brief）。
> 在这里手写组件属性会**静默渲染成默认样式**——属性名写错不报错。
> 判据留在本档（`md3e-audit`）；造的部分归 m3e。

The nine passes start with an audit. On a new project there is nothing to audit, so the order is
reversed: decide the direction and the tokens **before** the first line of markup, then build the shell,
then the screens. This doc is the procedure for that.

Read `md3e-overview` first; the token values live in `md3e-color`, `md3e-typography`, `md3e-shape`,
`md3e-motion`, `md3e-components` and `md3e-layout`.

> **实现优先用组件库，别照文档手抄。** 装了 `dsh-m3e-kit` 时，先 `m3e_kit {action:"list"}`，
> 用 `copy` 把 `m3e.css` / `m3e-theme.css` / `m3e.js` 落进项目，再按 `m3e_kit {action:"html"}` 的标记组装。
> 字阶、圆角、弹簧曲线、48dp 热区、状态表达都在那里，手抄一遍只会漂移。
> 这套文档解释**为什么**这样定；组件库负责**做得对**。没有装那个插件时才回到手写，并按 `md3e-audit` 收尾。

## Why the nine passes don't apply

| Remediation | Greenfield |
|---|---|
| Audit what is there | Nothing is there yet |
| Fix spacing, color, icons… in order | Choose spacing, color, icons… once, as tokens |
| Remove what is wrong | Avoid adding it in the first place |
| One screen, existing content | Many screens, content not written yet |

What carries over is the **direction** (product, character, world, moments, signature) and the
**audit checklist** at the end. Everything between is different.

## The procedure (seven steps, in this order)

### 1. Brief — three lines, no vision statements

Who uses it, what it does, what constrains it.

```
Who: independent developers checking revenue from a phone
What: current month revenue, which plans it comes from, what changed recently
Constraints: single page, read-mostly, works offline, no auth
```

If the brief needs more than three lines, the scope is not decided yet.

### 2. Direction — the five lines from unslop

```
Product:
Character:
World:
Moments:
Signature:
```

This is unslop's strongest idea and it applies unchanged. The world line matters most here: it decides
the palette seed in step 3.

**Decide the expressive moves now, not at the end.** Name them in the direction, while the page does not
exist yet:

- which single data moment carries the screen, and at which display size
- which two or three accents do work, and what each one owns
- where the one large shape goes (16 or 28), and what state change morphs it
- whether there is an entrance stagger at all, and if so where it lands and how many items it covers
- which M3E component earns its place

If you leave these to the end, the audit checklist's guardrail wins: every move looks like a risk, each
one gets trimmed, and you ship a compliant-but-quiet M3 page that scores 100 and satisfies nobody. That
failure mode is common enough to have its own section in `md3e-audit` (G).

### 3. Seed → palette

Take **one** seed from the world, then generate the 13-tone palettes from it. Never pick 13 tones by
hand, and never pick a hue because it looks premium.

| World | Seed family |
|---|---|
| ledgers, invoices, banking | ledger green, bank blue |
| paper, craft, publishing | warm neutral, oxblood, ink |
| night, sky, water | deep indigo, slate |
| nature, food, growth | moss, sage, clay |

See `md3e-color` for the palette and role tables.

### 4. Token layer — write this file before any business code

One theme file holding:

- `--md-sys-color-*` resolved from the palette (roles, not raw tones)
- `--md-sys-typescale-*` for every role you will actually use
- `--md-sys-shape-corner-*`
- `--md-sys-motion-*` (spring tokens)
- elevation levels

**Only add the roles you will use.** A theme with 200 custom properties where the page uses 12 is
system theatre, not a design system.

### 5. Shell

Decide once, before screens:

- Window size classes: `<600` compact, `600–839` medium, `840+` expanded, `1200+` large
- Navigation: bar (compact), rail (medium), drawer (expanded)
- Content max width and page margins per class
- Panes: one column, or list–detail

`md3e-layout` has the numbers. Getting the shell wrong is the most expensive mistake to undo later.

### 6. Screen inventory — two decisions per screen

For every screen write exactly two lines:

```
Primary action: <the one filled button>
Data moment:    <the one number or chart that carries the screen>
```

If a screen has no primary action, it is a read-only view — say so. If it has no data moment, it is a
form — say so. If it has three of either, the screen is doing two jobs and should split.

### 7. Build the shell, then one screen, then components

Order: shell → **one representative screen, end to end** → extract components → remaining screens.

Do **not** build horizontally by component type (all buttons, then all cards, then all dialogs). You
will produce components no screen needs and discover the wrong ones late.

## Four failure modes of greenfield

### System theatre

Generating the whole token surface up front — 13 tones × 5 key colors × light and dark, 15 type roles,
6 spring tokens, 6 shape tokens — then using twelve of them.

Fix: palette is cheap to generate, **roles are the expensive part**. Add roles when a screen needs them.

### Everything at once

Every section a card, every feature a badge, every number glowing, every list row with an icon. With no
existing page to restrain it, a new build tends to fill every slot.

Fix: one moment per screen (step 6). Everything else stays quiet. A screen with four equally emphasised
blocks has no emphasis at all.

### Picking a palette by adjective

"Premium" → purple. "Modern" → blue-violet. "Fresh" → mint. This is the same reflex that produces slop,
just wearing M3E tokens.

Fix: the seed must be a noun you can point at — ledger green, cardboard, fountain-pen ink, harbour water.
If you cannot name the object, the seed is a mood and will not survive contact with the product.

### Data that looks fake

`$123,456`, `Lorem ipsum`, `user@example.com`, `Acme Corp`, `99+`. On a real product this reads as a
template immediately.

Fix: make the data agree with itself. 189 subscriptions = 96 Solo + 80 Pro + 13 Team; MRR = the sum of
those; the delta matches the previous month. Use plausible names, not placeholders.

## Implementation strategy

**Default: hand-write.** Once the token layer exists, a static screen is plain CSS plus semantic HTML.
Zero dependencies, no library defaults to fight, and the output is a single file you can hand to anyone.

Both reference builds produced this way are single files with no dependencies (~44–54 KB).

Reach for a component library only when:

- The user asks for one, or the project already uses one
- You need a genuinely complex component — date picker, tree, draggable panel, data grid
- A team standard requires it

Known M3E implementations (**community, not Google** — there is no official M3E web library; the
official `@material/web` stops at M3 and is in maintenance):

| Target | Package | Notes |
|---|---|---|
| Web Components | `@m3e/web` | 60+ components, 35 Material Shapes, spring easing, MIT |
| React | `material3-expressive` | 41 components, MIT |

**Hard rule:** before writing an import, confirm the package is actually installed (read
`package.json`) or ask the user. A remembered import that resolves to nothing breaks the build.

**Never rewrite an existing project onto a library just to get M3E.** Map the tokens onto whatever the
project already uses.

## Verify before calling it done

1. Run `md3e-audit` — all six groups (A color, B typography, C shape, D components, E motion, F layout).
2. Run `unslop_detect {profile:"md3e", render:true}` at 390 and 1440. Overflow must be zero at both.
3. Ask the three questions about every bold decision: **token? job? repeatable?**
4. Check the brief: does the built thing do what step 1 said, or did it drift into something more
   interesting?

A greenfield build is done when it passes the same audit an unslop job passes. The checklist does not
care whether the slop was added today or imported from a template.

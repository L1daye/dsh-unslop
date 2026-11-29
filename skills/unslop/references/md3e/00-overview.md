# Material 3 Expressive — the whole language, for an agent

This is the reference set the `md3e` design mode uses. It is **not** "make it look like Google". It is a
token-driven system: pick a seed color, generate tonal palettes, then compose with the type scale, the
corner-radius scale, and the motion physics. Everything below is a starting value — when a project
already has an M3 theme (Material Theme Builder export, Compose `ColorScheme`, `--md-sys-color-*`
custom properties), **keep its tokens and only fix how they are used**.

Read order: `01-color` → `02-typography` → `03-shape` → `04-motion` → `05-components` →
`06-layout-elevation` → `07-audit-checklist`.

## The one idea

M3 Expressive adds **emotional impact** on top of M3's structure: bolder type, larger and morphing
shapes, springy motion, and multi-accent color. The structure does not change — it is still a token
system with roles, not a mood board.

## Expressive is not slop — the guardrail

M3E deliberately uses bold color, big shapes and spring motion, which a naive "anti-AI-slop" rule set
would flag. The difference is **intent and system**:

| Expressive (good) | Slop (bad) |
|---|---|
| Color from a generated tonal palette, assigned to **roles** | Hue-to-hue gradients picked by vibes (purple→blue) |
| One primary + one secondary + one tertiary accent family, each doing a job | Every element a different gradient |
| Shape from the radius scale, morphing between **two named states** | Random `rounded-full` on everything, no scale |
| Spring motion on **state change and entrance**, one scheme | `animate-pulse` looping forever on static things |
| Emphasized type = one heavier/tighter style from the scale | 800/900 everywhere, tracking hacks |
| Elevation from levels 0–5 + tonal surfaces | Colored glows and neon shadows |

So in `md3e` mode the target is: **systematic boldness**, not maximal decoration. If a value cannot be
traced to a token in these docs, it does not belong.

## The nine passes, mapped

The unslop nine passes still apply; M3E changes what "correct" means in each:

1. **Spacing** — M3 layout grid: 4dp base, 8dp rhythm; window margins 16 (compact) / 24 (medium) / 24–32 (expanded).
2. **Color** — tonal palettes + roles (this file set, `01-color`). No ad-hoc hex except the seed.
3. **Icons** — Material Symbols, 20/24px, weight 400, optical size matched, one fill setting per context.
4. **Copy** — plain, specific, sentence case; M3 labels are sentence case, never ALL CAPS.
5. **Type** — the 15 roles + emphasized variants (`02-typography`).
6. **Layout** — window size classes and panes (`06-layout-elevation`).
7. **Details** — shape scale, elevation levels, state layers, dividers.
8. **Visuals** — M3E has no "hero image" rule; product UI shows product data. Illustration only where M3 uses it (empty states, onboarding).
9. **Motion** — the physics system (`04-motion`), expressive scheme, reduced-motion fallback.

## What "complete" means here

Complete = every visual decision in the output maps to one of: a **color role**, a **type role**, a
**shape token**, an **elevation level**, a **motion token**, or a **component spec**. If the agent
invents a value, the implementation is incomplete.

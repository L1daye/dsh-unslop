# Material 3 Expressive — the whole language, for an agent

This is the reference set the `md3e` design mode uses. It is **not** "make it look like Google". It is a
token-driven system: pick a seed color, generate tonal palettes, then compose with the type scale, the
corner-radius scale, and the motion physics. Everything below is a starting value — when a project
already has an M3 theme (Material Theme Builder export, Compose `ColorScheme`, `--md-sys-color-*`
custom properties), **keep its tokens and only fix how they are used**.

Read order: `01-color` → `02-typography` → `03-shape` → `04-motion` → `05-components` →
`06-layout-elevation` → `07-audit-checklist`.

## M3 and M3E are not the same page

This is the trap. A page can be **fully compliant with Material 3** — correct roles, legal radii, no banned
tells — and still be the wrong answer when the brief says Expressive. Compliance is the floor, not the goal.

| | Material 3 (compliant) | Material 3 Expressive |
|---|---|---|
| Colour | one accent, everything else neutral | two or three accents, each with a job, and generous colour **area** |
| Type | correct roles, quiet scale | display sizes used boldly, emphasized contrast that is visible |
| Shape | 8–12 on most containers | 16–28 on hero containers, shape morph on state change |
| Motion | one easing curve, one fade-and-rise | spring with slight overshoot; a staggered entrance is available, not required |
| Components | the standard set | FAB menu, split button, button group, floating toolbar, shape-morph toggle, expressive loading |
| Feeling | calm, correct, a little anonymous | energetic, opinionated, recognisably this product |

If you build the left column and the brief asked for the right one, the deliverable is wrong even at a
perfect compliance score. `md3e-audit` section **G** exists to catch exactly this.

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

## How to read this set without blowing up the context

The eight docs (01–08) total ~10.8k tokens, and the nine together ~12.6k. Do **not** read them all up
front. `unslop_read` is chapter-level:

```
unslop_read {name:"md3e-typography", outline:true}            # list chapters + token cost
unslop_read {name:"md3e-typography", section:"15 roles"}      # read only that chapter
```

Route by what you are doing:

| You are about to… | Read |
|---|---|
| pick colors / build a palette | `md3e-color` → "five key colors", "tonal palettes" |
| choose a text style | `md3e-typography` → "15 roles" (+ "emphasized styles") |
| set a corner radius | `md3e-shape` → "corner radius scale" |
| add a transition / entrance | `md3e-motion` → "six spring tokens" (+ "what moves") |
| build a button/card/nav/dialog | `md3e-components` → the matching section |
| fix layout / breakpoints / elevation | `md3e-layout` → "window size classes", "elevation" |
| verify the result | `md3e-audit` → the matching letter (A–F) |
| build something from scratch | **不在 unslop 的职责内** — 用 `dsh-m3e-mcp`（组件编目）+ `m3e-studio`（brief）。本档 `md3e-new` 只在改造时用来对顺序 |

Minimum viable read for a full M3E pass: `md3e-overview` (this page) + `md3e-audit` + the specific
chapters for the passes you touch. That is roughly 3.5k tokens instead of 10.8k.

## Reading order for a full redesign

1. `md3e-overview` (whole, ~1.8k tok) — the guardrail and the map.
2. `md3e-color` "five key colors" + "tonal palettes" (~460 tok) — decide the seed and palettes **before**
   touching code.
3. `md3e-typography` "15 roles" (~250 tok) — map the role table once.
4. `md3e-shape` "corner radius scale" (~260 tok) — the radius tokens.
5. `md3e-motion` "six spring tokens" (~250 tok) — the motion tokens.
6. `md3e-components` sections as you build them (50–280 tok each, on demand).
7. `md3e-layout` "window size classes" + "elevation" (~350 tok).
8. `md3e-audit` (whole, ~1.7k tok) — the final check.

Total for a real pass: ~5k tokens, and every one of them is a value you will actually use.

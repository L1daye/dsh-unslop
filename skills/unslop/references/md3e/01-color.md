# M3E — Color

M3 color is **dynamic**: one seed color produces five tonal palettes, and every UI color is a **role**
resolved from those palettes. Never pick component colors directly; pick a role.

## 1. The five key colors

| Key color | Role in the UI | How often it appears |
|---|---|---|
| **Primary** | main brand action, selected state, key figure | the most-used accent |
| **Secondary** | supporting accents, less prominent actions | supplementary |
| **Tertiary** | contrasting accent, "surprise" moments, data series | sparing |
| **Neutral** | surfaces, backgrounds, text | 90% of the screen |
| **Neutral variant** | outlines, dividers, muted surfaces | structure |

M3E's expressive shift: you may use **all three** accent families on one screen, each with a job
(primary = action, secondary = secondary info, tertiary = the one data moment). What you may not do is
scatter arbitrary hues.

## 2. Tonal palettes

Each key color expands to **13 tones: 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99, 100**. Tones are
perceptual (HCT), not HSL — tone 40 in any hue has similar lightness.

Light theme mapping (standard):

| Role | Tone |
|---|---|
| primary | 40 |
| on-primary | 100 |
| primary-container | 90 |
| on-primary-container | 10 |
| secondary / tertiary | 40 |
| secondary-container / tertiary-container | 90 |
| surface | neutral 98 |
| surface-dim | neutral 87 |
| surface-bright | neutral 98 |
| surface-container-lowest / low / (base) / high / highest | 100 / 96 / 94 / 92 / 90 |
| on-surface | neutral 10 |
| on-surface-variant | neutral-variant 30 |
| outline | neutral-variant 50 |
| outline-variant | neutral-variant 80 |
| error / error-container | 40 / 90 |

Dark theme: primary 80, on-primary 20, primary-container 30, on-primary-container 90, surface neutral
6, surface-container 12–24, on-surface neutral 90.

## 3. Your seed tints every surface (the mechanism people miss)

The neutral palette is **derived from the seed**, not neutral in the everyday sense:

```
neutral.hue     = seed.hue
neutral.chroma  = seed.chroma / 8        (under fidelity)
neutral-variant.chroma = seed.chroma / 8 + 4
```

So a saturated seed does not only produce a bright accent — **it tints the background, every container,
and every divider.** A seed with chroma 73 gives neutral chroma 9.2, which is a visible cast: at hue 122
(yellow-green) the dark surfaces come out `#121409` / `#1e2115`, olive rather than black. On a dark UI
that reads as muddy or sick, and the accent on top of it reads as neon. Users describe this as
"hard on the eyes" even though every value is correct.

**Seed chroma is therefore a design decision, not a detail.** Guidance:

| seed chroma | What happens | When to accept it |
|---|---|---|
| 40–55 | surfaces carry a faint tint; accents are clear without shouting | the default for product UI |
| 56–65 | the tint is obvious; accents need area discipline | brand colour really is this vivid |
| **> 65** | **every surface is visibly tinted and full-strength accents glare** | almost never for large UI areas — reserve it for a logo or one small mark |

Two ways out when a brand colour is very saturated:

1. **Use the brand colour as the accent, not the seed.** Seed with a calmer relative of the same hue and
   paint the true brand colour only in the small places the colour rules allow.
2. **Accept the tint deliberately.** If the product's world really is chartreuse (a highlighter, a
   sports drink, a night-run route marker), keep it — but then the accent must stay small and the
   surfaces must carry no additional tint of their own.

> 工具与权威：`unslop_theme` 是独立近似，不是官方 `<m3e-theme>` 的实现。实测同一种子下 `expressive` 给出不同结果（`#ffb4a7` vs `#ffb0a3`），role 数也不同（49 vs 53）。**有官方组件时以组件为准**；本工具只在没有它时使用。

Check the number before committing: `unslop_theme` reports the neutral chroma in its summary and warns
when the seed is above 65.

## 4. Emphasis with tonal color

M3E expresses with **tonal blocks**, not gradients:

- A filled **primary-container** block behind one section, with `on-primary-container` text.
- A **tertiary-container** chip on the one number that matters.
- **Surface-container steps** (lowest → highest) to create depth without shadows.
- A bold **primary** block for the primary action only.

Rules:
- No hue-to-hue gradients on surfaces, buttons or text. (A tonal gradient inside one hue, e.g. primary
  40 → 30 for a pressed state, is acceptable.)
- No colored glows or colored shadows. Depth = surface-container steps + elevation levels.
- No more than **three** accent-colored areas per screen; the rest is neutral.
- Semantic colors only carry meaning: error, and (if the product needs them) success/warning toned to
  the palette.

## 5. Contrast

| Text | Minimum |
|---|---|
| Body / label on surface | 4.5:1 |
| Large text (≥24px regular or ≥19px bold) | 3:1 |
| Icons and UI boundaries | 3:1 |

`on-*` roles are designed to pass against their container. If you tint a custom surface, re-check.

## 6. Implementation notes

- **Web**: Material Theme Builder emits `--md-sys-color-primary`, `--md-sys-color-on-primary`,
  `--md-sys-color-surface-container-high`, … Use those variables verbatim; do not re-map them.
- **Compose**: `MaterialTheme.colorScheme` already holds the roles.
- **Seed → palette**: if the project has no theme, generate one seed from the product's world (brand
  color, or a material the product deals with) and derive palettes with Material Theme Builder's
  algorithm; never hand-pick 13 tones.
- **Dark mode is a separate mapping**, not an inverted light theme — surfaces go to neutral 6–24 and
  accents to tone 80.

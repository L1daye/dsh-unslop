# M3E — Motion

M3 Expressive replaced duration/easing pairs with a **physics-based motion system**: springs described by
what they feel like, not by milliseconds. Two preset **motion schemes**: **Expressive** (default for
M3E) and **Standard** (conservative). Pick one per product and stay in it.

## 1. Spring types

| Type | Property | Feel | Use |
|---|---|---|---|
| **Spatial** | position, size, rotation, shape | can overshoot slightly | movement and size/shape changes |
| **Effects** | color, opacity, elevation | **never overshoots** | fades, ripples, state layers |

Never apply an overshooting spring to opacity or color — that reads as flicker.

## 2. The six spring tokens

| Token | Type | Feel | Approx. settle | Typical use |
|---|---|---|---|---|
| `spatial-fast` | spatial | crisp, minimal overshoot | ~150–200ms | small moves, icon shifts, ripples that move |
| `spatial-default` | spatial | the workhorse | ~300–400ms | most transitions, sheets, morphs |
| `spatial-slow` | spatial | heavy, expressive | ~500–700ms | large surface changes, hero morphs |
| `effects-fast` | effects | immediate | ~100–150ms | hover, press state layer |
| `effects-default` | effects | smooth | ~200–250ms | color/opacity transitions |
| `effects-slow` | effects | gentle | ~300–400ms | large fades, scrim |

**Expressive scheme** = more overshoot, slightly longer; **Standard** = no overshoot, shorter. Durations
above are CSS-friendly approximations — when the platform supports springs (Compose
`spring(dampingRatio, stiffness)`), use the spring, not the duration.

## 3. Spring parameters (for code that takes damping/stiffness)

| Token | dampingRatio | stiffness |
|---|---|---|
| spatial-fast | 0.8 | 1400 |
| spatial-default | 0.75 | 700 |
| spatial-slow | 0.7 | 300 |
| effects-fast | 1.0 | 1800 |
| effects-default | 1.0 | 1200 |
| effects-slow | 1.0 | 800 |

`dampingRatio < 1` overshoots (spatial); `1.0` never does (effects). These are calibration values —
match the feel, then keep them consistent.

## 4. CSS fallback

If you only have CSS transitions, emulate with `cubic-bezier` and the durations above:

- spatial (slight overshoot): `cubic-bezier(0.34, 1.20, 0.64, 1)`
- effects (no overshoot): `cubic-bezier(0.2, 0, 0, 1)`

Animate **transform, opacity, color, background-color, border-color, box-shadow, border-radius** only.
Never animate `width`, `height`, `top`, `left`, `margin` — use transform/scale or layout that settles.

## 5. What moves in M3E

| Interaction | Motion |
|---|---|
| Page/section entrance | one `spatial-default` rise (8–16px) + `effects-default` fade, staggered 40–60ms, max 6 items |
| Button press | state layer `effects-fast` + 0.97 scale |
| FAB → menu | `spatial-slow` morph of shape + size; items stagger `spatial-fast` |
| Nav indicator | `spatial-default` slide + width morph |
| Dialog / sheet | `spatial-default` (sheet: `spatial-slow`), scrim `effects-slow` |
| Shape morph on toggle | `spatial-default` on `border-radius`/corner |
| Loading indicator | M3E's expressive loading: looping shape morph, **only** when actually loading |

## 6. Don'ts

- No infinite `pulse`/`ping`/`bounce` on static content.
- No `transition-all`; name the properties.
- No hover `scale(1.1+)` on cards; press is 0.97, hover is a state layer.
- No parallax, no scroll-jacking, no floating loops.
- No animating more than ~6 elements in a stagger.

## 7. Accessibility

- Respect `prefers-reduced-motion`: replace spatial motion with a `effects-default` fade (or none), keep
  state changes instant.
- Nothing that flashes more than 3 times per second.
- Motion must never be the only signal of a state change (pair with color/shape/text).

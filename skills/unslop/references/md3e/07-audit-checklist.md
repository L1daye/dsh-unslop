# M3E — Audit checklist & the expressive-vs-slop test

Use this instead of the generic `signs.md` when the design mode is **md3e**. Each item is a
pass/fail check against a token, not a taste call.

## A. Color

- [ ] Every color resolves to a **role** (`primary`, `surface-container-high`, `on-surface`, …) or to a
      documented tone in a key color's 13-tone palette.
- [ ] No hue-to-hue gradients on surfaces, buttons, or text.
- [ ] No colored glows, neon borders, or colored shadows.
- [ ] ≤ 3 accent-colored areas per screen; the rest neutral.
- [ ] `on-*` pairs pass contrast (4.5:1 body, 3:1 large/icon).
- [ ] Dark theme is a real dark mapping (neutral 6–24 surfaces, tone 80 accents), not an inversion.

## B. Typography

- [ ] Every text style is one of the 15 roles (plus emphasized) — no ad-hoc sizes.
- [ ] Sentence case; no ALL CAPS labels; no wide tracking to fake hierarchy.
- [ ] ≤ 3 weights per screen; emphasized used at most once.
- [ ] No gradient text, text-shadow, or italic emphasis.
- [ ] Numbers tabular; one format per screen; nothing below 11px.

## C. Shape

- [ ] Every radius is from the scale (4 / 8 / 12 / 16 / 28 / full).
- [ ] Component classes are consistent (buttons 8, cards 12, dialogs 16–28, FAB full).
- [ ] Nested radius = outer − padding, ≥ 4.
- [ ] Morphs, if any, go between two named tokens.

## D. Components

- [ ] One primary action; others tonal/outlined/text.
- [ ] Buttons ≥ 40dp tall, touch targets ≥ 48dp.
- [ ] Cards are one object each; no card-in-card.
- [ ] Badges only where the count means something; no emoji icons.
- [ ] State layers present (hover 8 / focus 12 / pressed 12 / disabled 38).

## E. Motion

- [ ] One scheme (Expressive or Standard) across the product.
- [ ] Spatial springs for movement, effects springs for color/opacity (no overshoot on fades).
- [ ] No infinite pulse/ping/bounce on static content; no `transition-all`.
- [ ] Entrance: one fade+rise, stagger ≤ 6 items.
- [ ] `prefers-reduced-motion` respected.

## F. Layout

- [ ] 4dp grid; only 4/8/12/16/24/32/48/64/96.
- [ ] Window size class navigation matches width (bar < 600, rail 600–1199, drawer ≥ 1200).
- [ ] No horizontal overflow at 390 and 1440.
- [ ] Elevation from levels 0–5; dark theme uses surface steps.

---

## The expressive-vs-slop test

For each "bold" decision, ask three questions. **All three must be yes**, otherwise it is slop:

1. **Token?** Can I name the token it comes from (role / type role / radius / elevation / spring)?
2. **Job?** Does it do a job (one primary action, one data moment, one state change), or is it decoration?
3. **Repeatable?** If I applied this rule to the next screen, would it still look intentional?

If a decision fails (1), it is un-systematic. If it fails (2), it is decoration. If it fails (3), it is a
one-off gimmick. M3E is systematic boldness — the boldness must survive being repeated.

## Quick red flags (immediate fix)

| Symptom | Likely cause |
|---|---|
| Purple→blue gradient anywhere | no palette; using a vibes gradient |
| `rounded-full` on cards/inputs/sections | shape scale not used |
| 800/900 headings + wide tracking caps | type scale not used |
| Every card glowing | elevation replaced by shadow |
| `animate-pulse` on non-loading elements | motion used as decoration |
| Emoji as icons | icon system missing |
| > 3 accent hues on one screen | no role discipline |

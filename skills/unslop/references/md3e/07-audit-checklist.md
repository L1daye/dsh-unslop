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

## G. Expressiveness — is it M3E, or just compliant M3?

Sections A–F only ask whether the page obeys the system. **A page can pass all of them at 100 points and
still be quiet M3** — correct, calm, anonymous. If the brief said Expressive, that is a failed deliverable,
not a clean one.

| # | Check | Passes when |
|---|---|---|
| G1 | Seed and scheme suit the brief | the seed has real chroma (HCT chroma ≥ 40, not a greyed pastel), and the scheme choice is deliberate: `expressive` rotates hue about 240° on purpose, `fidelity` keeps the brand hue |
| G2 | More than one accent does work | at least **two** of primary / secondary / tertiary appear repeatedly in the UI, each with a job — not one accent and two unused tokens |
| G3 | One large shape in the real UI | at least one container **in the actual screen** uses ≥16, or morphs between two named tokens. A radius that only appears on a desktop mockup frame does not count |
| G4 | Display type is used | at least one display role (36 / 45 / 57), not only title and body |
| G5 | Motion has spring or stagger | a spatial spring with slight overshoot, or a staggered entrance across ≥2 items |
| G6 | One M3E-specific component | FAB menu / split button / button group / floating toolbar / shape-morph toggle / expressive loading indicator |
| G7 | Accent area stays small | full-strength accent (`primary` / `primary-container`) covers roughly a twentieth of the screen at most. Large regions use `surface-container-*`, not accent fills. A seed with chroma > 65 makes this rule non-negotiable — a vivid hue over a large area is the most common "correct but glaring" failure |
| G8 | Shape language is considered | either **one** named Material Shape carries a job (avatar container, FAB-menu backdrop, loading indicator, empty state, section marker), **or** the screen is dense data and the author says explicitly why a shape would be decoration here. Silently ignoring the shape library is a fail — the vocabulary is the most recognisable part of Expressive |

G2 and G5 are also scored mechanically by `unslop_detect {profile:"md3e"}` (rules `m3e-mono-accent` and
`m3e-no-stagger`). G1, G3, G4, G6, G7 and G8 are judgement calls — **the score cannot see them, so report
them explicitly** rather than letting a 100 imply everything is fine.

G7 is the one most often missed: a page can pass every other check and still glare, because a very
saturated seed is applied full-strength over large areas. See `md3e-color` section 3 for the mechanism.

### What expressiveness does not mean

Every move above still has to pass the three questions (token? job? repeatable?). Otherwise it becomes slop
with better paperwork:

- Bigger type is not "make everything 900" — it is one display role doing the work.
- A large shape is not "round everything" — it is one container that deserves the weight.
- More accents is not a rainbow — it is two or three families, each with a named job.
- Spring motion is not "bounce on hover" — it is the scheme's spatial spring, on state change.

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

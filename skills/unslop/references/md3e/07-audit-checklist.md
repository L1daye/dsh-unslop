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
- [ ] Entrance: at most one fade+rise. Stagger is optional; if used, ≤ 6 items and only once.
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

**G1–G8 是上限，不是必答清单。** 每一项都可以写"不用，因为……"，只要理由成立就算通过。克制是默认状态，
表现力要申请配额。把八项当成 KPI 全部打满，产出的正是一堆小装饰——那不是 Expressive，是忙。

| # | Check | Passes when |
|---|---|---|
| G1 | Seed and scheme suit the brief | the seed has real chroma (HCT chroma ≥ 40, not a greyed pastel), and the scheme choice is deliberate: `expressive` rotates hue about 240° on purpose, `fidelity` keeps the brand hue |
| G2 | 强调色有职责 | 至少一个 accent role（primary / secondary / tertiary）真的在用，且能点名它干的活。**第二个 accent 只有第一族干不了时才加**——一屏只用 primary 是完整答案，不是缺项 |
| G3 | One large shape in the real UI | at least one container **in the actual screen** uses ≥16, or morphs between two named tokens. A radius that only appears on a desktop mockup frame does not count |
| G4 | Display type is used | at least one display role (36 / 45 / 57), not only title and body |
| G5 | 动效发生在状态变化 | 位移/形变用 spatial 弹簧（可以过冲），颜色/透明度用 effects。**错峰可选**：最多一次，覆盖不超过六个元素；没有错峰不算失败 |
| G6 | One M3E-specific component | FAB menu / split button / button group / floating toolbar / shape-morph toggle / expressive loading indicator |
| G7 | Accent area stays small | full-strength accent (`primary` / `primary-container`) covers roughly a twentieth of the screen at most. Large regions use `surface-container-*`, not accent fills. A seed with chroma > 65 makes this rule non-negotiable — a vivid hue over a large area is the most common "correct but glaring" failure |
| G8 | 形状预算按职责，不按数量 | 每个非矩形轮廓都要回答"它替掉了什么"（一个图标 / 一行文字 / 一条分隔线）；答不出就是装饰，删。同屏两个 silhouette 抢同一个视觉焦点时删掉一个，各管各的事就不算多。**一个都没有是正常结果**，写清为什么 |

G2 有一个机械下限：`unslop_detect {profile:"md3e"}` 的 `m3e-mono-accent` 只在**整页一处 accent 都没有**时报。
其余 G1、G3–G8 全是判断项——**分数看不见它们**，所以要逐条写结论和证据，别用 100 分冒充"表达力到位"。
（`m3e-no-stagger` 已删除：它把"必须有错峰"写成了硬要求，而那正是堆动效的入口。）

G7 is the one most often missed: a page can pass every other check and still glare, because a very
saturated seed is applied full-strength over large areas. See `md3e-color` section 3 for the mechanism.

### What expressiveness does not mean

Every move above still has to pass the three questions (token? job? repeatable?). Otherwise it becomes slop
with better paperwork:

- Bigger type is not "make everything 900" — it is one display role doing the work.
- A large shape is not "round everything" — 一个容器值得那份重量，其余保持安静。
- More accents is not a rainbow — 一族能说清就不要第二族；第二族必须干第一族干不了的活。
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

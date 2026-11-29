# M3E — Typography

M3E ships **15 roles in 5 groups**, each with a normal and an **emphasized** style. The typeface is
**Google Sans Flex** (variable: weight, width, grade, optical size); fall back to Google Sans / Roboto /
system sans, and use a variable font when you can.

## 1. The 15 roles

| Group | Role | Size (px) | Line height | Weight | Tracking |
|---|---|---|---|---|---|
| Display | Large | 57 | 64 | 400 | −0.25 |
| Display | Medium | 45 | 52 | 400 | 0 |
| Display | Small | 36 | 44 | 400 | 0 |
| Headline | Large | 32 | 40 | 400 | 0 |
| Headline | Medium | 28 | 36 | 400 | 0 |
| Headline | Small | 24 | 32 | 400 | 0 |
| Title | Large | 22 | 28 | 400 | 0 |
| Title | Medium | 16 | 24 | 500 | 0.15 |
| Title | Small | 14 | 20 | 500 | 0.1 |
| Body | Large | 16 | 24 | 400 | 0.5 |
| Body | Medium | 14 | 20 | 400 | 0.25 |
| Body | Small | 12 | 16 | 400 | 0.4 |
| Label | Large | 14 | 20 | 500 | 0.1 |
| Label | Medium | 12 | 16 | 500 | 0.5 |
| Label | Small | 11 | 16 | 500 | 0.5 |

Trackings above are in px at that size (M3 expresses them in px, not em). Values are the standard M3
scale; treat them as the baseline and keep the project's own scale when one exists.

## 2. Emphasized styles (the M3E addition)

Every role has an **emphasized** counterpart. What changes:

- **Weight** goes up one step (400 → 500, 500 → 600/700).
- **Tracking** tightens slightly for display/headline; stays for label.
- **Width/grade** can shift via the variable font's width and grade axes instead of a second family.

Use emphasized when **one** element must carry the screen: the page title, the key figure, the hero
headline. Never apply emphasized to body text, labels, buttons, or more than one role per screen.

## 3. Choosing roles

| Need | Role |
|---|---|
| App page title | Headline Medium (or Large when the page is a landing surface) |
| Section title | Title Large |
| Card title | Title Medium |
| Body copy | Body Large (or Medium in dense UI) |
| Secondary/meta text | Body Small |
| Button / chip / tab label | Label Large |
| Badge / caption | Label Small |
| One hero number | Display Small/Medium **emphasized**, tabular figures |

## 4. Rules

- **Sentence case only.** No ALL CAPS labels, no wide tracking to fake hierarchy. M3 labels are sentence
  case with the trackings above.
- **Two or three weights per screen.** 400 body, 500 label/title, one emphasized weight. No 900.
- **No gradient text, no text-shadow, no italic for emphasis.** Emphasis comes from role + weight.
- **Numbers**: tabular figures (`font-variant-numeric: tabular-nums`), one format per screen.
- **Line length**: body 45–75 characters; M3 cards keep body ≤ 3 lines before truncation.
- **Minimum rendered size 11px** (Label Small). Nothing smaller.
- **Line height** comes from the role table; do not compress below it.

## 5. Implementation

- **Web**: map roles to CSS custom properties (`--md-sys-typescale-headline-medium-size`,
  `-line-height`, `-weight`, `-tracking`) or to utility classes generated from the same table.
- **Compose**: `MaterialTheme.typography.headlineMedium` etc.
- If the project uses a different family, keep it and keep these **sizes/weights/trackings** — the
  scale is the system, the family is the brand.

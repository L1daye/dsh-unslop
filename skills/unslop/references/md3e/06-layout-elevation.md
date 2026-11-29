# M3E — Layout, elevation, density

## 1. Window size classes

| Class | Width | Navigation | Margins | Panes |
|---|---|---|---|---|
| Compact | < 600dp | navigation bar (bottom) | 16dp | 1 |
| Medium | 600–839dp | navigation rail | 24dp | 1–2 |
| Expanded | 840–1199dp | rail or drawer | 24dp | 2 |
| Large | 1200–1599dp | drawer | 32dp | 2–3 |
| Extra large | ≥ 1600dp | drawer | 32dp | 3 |

Breakpoints in CSS: `@media (min-width: 600px)`, `840px`, `1200px`, `1600px`.

## 2. Grid & spacing

- Base unit **4dp**; rhythm **8dp**. Allowed steps: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Component internal padding: 8/12/16/24. Screen margins per the table above.
- Gutters: 16dp compact, 24dp expanded. No arbitrary values (`13px`, `7px`, `31px` are not in the system).
- Vertical rhythm: 8dp between related items, 16–24 between groups, 32–48 between sections.

## 3. Elevation

| Level | dp | Shadow (light) | Typical |
|---|---|---|---|
| 0 | 0 | none | surface, filled cards |
| 1 | 1 | `0 1px 2px rgba(0,0,0,.3), 0 1px 3px 1px rgba(0,0,0,.15)` | elevated card, elevated button |
| 2 | 3 | `0 1px 2px rgba(0,0,0,.3), 0 2px 6px 2px rgba(0,0,0,.15)` | FAB, toolbar, menu |
| 3 | 6 | `0 4px 8px 3px rgba(0,0,0,.15), 0 1px 3px rgba(0,0,0,.3)` | dialog, navigation drawer |
| 4 | 8 | `0 6px 10px 4px rgba(0,0,0,.15), 0 2px 3px rgba(0,0,0,.3)` | — |
| 5 | 12 | `0 8px 12px 6px rgba(0,0,0,.15), 0 4px 4px rgba(0,0,0,.3)` | — |

**Tonal elevation**: in dark theme, prefer raising the `surface-container-*` step over adding shadow.
M3E keeps shadows neutral — **no colored shadows, no glows**.

## 4. Density

- Dense UIs (tables, sidebars) may use `-1` or `-2` density: reduce vertical padding by 4/8dp and row
  heights by 4/8dp; **never** shrink type below the role table or touch targets below 48dp (compact: 40dp).
- Minimum touch target 48×48dp regardless of visual size (use padding/hit area).

## 5. Panes

- List–detail: list 360dp fixed + detail fluid, divider 1dp `outline-variant`.
- Supporting pane: main ≥ 60% width; supporting pane 360–400dp.
- Never shrink an app into a centered column; the shell fills the viewport.

## 6. Scroll & overflow

- Page scrolls vertically; horizontal scrolling only inside a designated carousel/table.
- A page must have **no horizontal overflow** at 390px and at 1440px.
- Sticky app bar: `surface` with a 1dp `outline-variant` bottom divider that appears on scroll (no blur).

## 7. Dark theme

- Surfaces: neutral 6 (background) → 12/17/22/24 (containers).
- Text: on-surface 90, on-surface-variant 80.
- Accents: tone 80 for primary/secondary/tertiary; containers tone 30.
- Elevation = surface step, not shadow.
- Dividers `outline-variant` at tone 30, 1dp.

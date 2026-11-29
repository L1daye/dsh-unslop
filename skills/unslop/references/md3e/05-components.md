# M3E — Components

M3E updated **14 components** with more shape, emphasis and configuration. This is the practical
vocabulary: which component, which variant, which measurements, which states.

## 1. Buttons

| Variant | Fill | Text | Use |
|---|---|---|---|
| **Filled** | primary | on-primary | the one primary action |
| **Filled tonal** | secondary-container | on-secondary-container | secondary action |
| **Elevated** | surface-container-low + elevation 1 | primary | action on a busy surface |
| **Outlined** | transparent + outline | primary | tertiary / low-emphasis action |
| **Text** | transparent | primary | inline, low emphasis |

- Height 40dp (default), 32dp dense, 56dp large. Padding 24dp horizontal (16dp with icon). Radius **Small (8)**.
- Icon 18dp, gap 8dp; icon-only = 40×40 with **Full** radius.
- **Split button** (M3E): a filled button + a trailing icon segment with a 2dp divider; the segment opens a menu.
- **Button group** (M3E): 2–5 connected buttons sharing a track; selected segment gets `secondary-container`.
- States: enabled / hovered (state layer 8%) / focused (12% + 2dp focus ring) / pressed (12%) / disabled (38% content, 12% container).

## 2. FAB and FAB menu

- FAB: 56dp, **Full** radius, `primary-container` by default; large FAB 96dp; small 40dp.
- **FAB menu** (M3E): the FAB morphs to **Large (16)** radius and expands into a stack of labeled items
  (`spatial-slow` morph, items stagger `spatial-fast`).
- Only one FAB per screen, bottom-end, 16dp from the safe edges.

## 3. Cards

| Variant | Surface | Elevation |
|---|---|---|
| Elevated | surface-container-low | 1 |
| Filled | surface-container-highest | 0 |
| Outlined | surface | 0 + 1dp outline-variant |

- Radius **Medium (12)**. Padding 16dp. Title = Title Medium, body = Body Medium, meta = Body Small.
- Cards are for **one** coherent object. Do not nest cards in cards; use surface-container steps.
- Interactive card: state layer 8% on hover, 12% on press; optional `spatial-fast` 0.98 scale.

## 4. Chips

- Assist / filter / input / suggestion. Height 32dp, radius **Small (8)** (not full — only input chips'
  avatars are round). Label Large. Leading icon 18dp.
- Selected filter chip: `secondary-container` + check icon. Unselected: outline.

## 5. App bars & toolbars

- Top app bar: 64dp (small), 112dp (medium), 152dp (large). Title = Title Large (small) / Headline Medium
  (medium/large). One trailing action max, plus overflow.
- **Toolbar** (M3E): a floating pill (`Full`) of 3–5 icon buttons, `surface-container` + elevation 2.

## 6. Navigation

- **Navigation bar** (compact): 80dp tall, 3–5 destinations, icon 24dp, label Label Medium, active
  indicator = `secondary-container` **Full** pill, 64×32, sliding with `spatial-default`.
- **Navigation rail** (medium+): 80dp wide, same indicator logic, FAB optional at top.
- **Navigation drawer** (expanded): 360dp, active item = `secondary-container` Full pill, 56dp rows.

## 7. Lists

- One-line 56dp, two-line 72dp, three-line 88dp. Leading 24dp icon at 16dp inset; trailing meta Label Small.
- Dividers = 1dp `outline-variant`, inset to the text start.

## 8. Dialogs, sheets, snackbars

- Dialog: **Extra large (28)** radius, `surface-container-high`, max width 560dp, 24dp padding.
- Bottom sheet: **Large (16)** top corners, drag handle 32×4 `outline-variant`, `spatial-slow`.
- Snackbar: **Small (8)**, `inverse-surface` / `inverse-on-surface`, 4s, one action.

## 9. Progress & loading

- Linear 4dp height, indicator 4dp, track `surface-container-highest`, indicator `primary`.
- Circular 48dp default; **expressive loading indicator** = a looping shape-morphing indicator (only while
  loading, never as decoration).

## 10. Selection controls

- Switch: track 52×32 **Full**, thumb 24dp (pressed 28), `primary` track when on.
- Checkbox 18dp, radius **Extra small (4)**; radio 20dp Full.
- Slider: track 4dp, thumb 20dp Full, active `primary`, `spatial-fast` on drag.

## 11. State layers (all components)

| State | Overlay opacity |
|---|---|
| Hover | 8% |
| Focus | 12% (+2dp focus ring, `primary`) |
| Pressed / dragged | 12% |
| Disabled | 12% container, 38% content |

Overlay color = the component's `on-*` color (so it tints, not greys).

## 12. Component anti-slop rules

- One primary action per view; secondary actions use tonal/outlined/text.
- No badge soup: at most one badge per item, and only when the count means something.
- No icon in every card title; no emoji as icons.
- No component with an invented radius; every radius comes from `03-shape`.

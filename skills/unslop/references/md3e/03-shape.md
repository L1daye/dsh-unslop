# M3E — Shape

M3's shape system has three parts: a **corner radius scale**, **shape morphing**, and **built-in shapes**
(circle, square, "cookie" etc.). M3E makes shape a primary expressive tool — large radii and morphs on
state change, still from the scale.

## 1. Corner radius scale

| Token | Radius | Typical use |
|---|---|---|
| None | 0 | full-bleed media, tables that touch edges |
| Extra small | 4 | badges, small chips, input adornments |
| Small | 8 | **buttons**, text fields, segmented buttons |
| Medium | 12 | **cards**, menus, snackbars |
| Large | 16 | **dialogs**, bottom sheets (top corners), FAB menu |
| Extra large | 28 | large sheets, hero containers, prominent cards |
| Full | 50% | **FAB**, chips, avatars, switch tracks, icon buttons |

Rules:
- **One scale per screen.** A screen with 8px buttons uses 12px cards and 16/28px sheets — not 21/23/27.
- **Nested radius**: inner = outer − padding, never below 4. A 16px card with 12px padding holds 4px items.
- **Not everything is a pill.** `Full` is for FAB, chips, avatars, switches, icon buttons. Buttons use
  Small (8), cards Medium (12).
- Legacy values are not part of the system: 21px, 23px, 27px, 999px-on-cards are wrong.

## 2. Shape morphing

M3E's signature: a component **animates between two named shapes** when its state changes.

- FAB: `Small` (12) → `Large` (16) on expand; or a "squircle" morph when it becomes a menu.
- Button: `Small` (8) → `Full` on press-and-hold for a toggle (M3E "shape morph" on toggle buttons).
- Selected nav indicator: `Full` pill slide + width change.
- Cards on selection: Medium (12) → Large (16) with a subtle scale.

Implement as a transition on `border-radius`/`corner-size` plus `transform`; keep the **morph duration**
in the motion "spatial" range (see `04-motion`). Only morph between two tokens from the table — never
animate to an arbitrary value.

## 3. Built-in shapes (the Material Shape library)

Beyond rounded rectangles, M3 defines a **named shape library**. This is the most visually distinctive
part of Expressive — the scalloped "cookie", the clover, the burst — and it is the part most often
missing from an otherwise correct build.

### The vocabulary (35 names)

| Family | Names |
|---|---|
| Cookies / clovers (scalloped) | `4-sided-cookie`, `6-sided-cookie`, `7-sided-cookie`, `9-sided-cookie`, `12-sided-cookie`, `4-leaf-clover`, `8-leaf-clover` |
| Bursts | `burst`, `soft-burst`, `boom`, `soft-boom`, `sunny`, `very-sunny` |
| Pillows | `puffy`, `puffy-diamond`, `bun`, `bun` variants |
| Geometric | `circle`, `square`, `triangle`, `diamond`, `hexagon`, `pentagon`, `oval`, `semicircle`, `pill`, `arch`, `slanted`, `fan`, `gem`, `arrow` |
| Stylised | `flower`, `heart`, `pixel-circle`, `pixel-triangle`, `ghost-ish` |

### Where they legitimately appear

A shape earns its place only where it carries a job. Sanctioned placements:

| Placement | Why |
|---|---|
| Avatar / profile container | gives one element a silhouette instead of another circle |
| FAB menu backdrop, or the FAB itself when it opens | the shape marks a mode change |
| Loading indicator | M3E's expressive loader morphs between shapes while it works |
| Empty state or onboarding mark | a place with no data of its own |
| A section marker or divider | one decorative accent, replacing an icon |
| A destination or nav indicator during transition | rarely — only when the nav is the product's centre |

### Rules

- **One non-rectangular shape per job, not one per screen.** Two silhouettes competing for the same
  focal point read as decoration — keep the one that does a job. Shapes serving different jobs (a FAB,
  an avatar, a loader) may coexist; if you cannot say what each one replaced, it is decoration.
- **Never behind text or data.** Shapes carry no information; keep them off charts, tables and lists.
- **Morph between two named shapes**, never to an arbitrary path — and only on a state change.
- **A dense data screen may legitimately use none.** If the whole page is numbers and charts, adding a
  cookie shape would be the decoration the audit warns about. Say so rather than forcing one in.
- Do not invent blobs. The vocabulary is closed: if the shape is not in the table, it is slop.

## 4. Shape and slop — the line

| Good (M3E) | Bad (slop) |
|---|---|
| Radius from the scale, consistent per component class | Random radii; every card different |
| Large radius on one hero container | `rounded-full` on cards, inputs, buttons, and sections |
| Morph between two named tokens | Elastic/bouncy warping on hover |
| One named shape carrying one job | A shape on every card, or invented blobs |
| Circular FAB, pill chips | Pills used as a layout crutch |

## 5. Implementation

- **Web**: `border-radius: var(--md-sys-shape-corner-medium)`; if no token layer, use the px table.
- **Compose**: `MaterialTheme.shapes.medium`.
- Clip children to the parent radius (`overflow: hidden` with padding accounted for) so the nested radius
  math holds.

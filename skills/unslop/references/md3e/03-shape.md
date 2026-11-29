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

## 3. Built-in shapes

M3 also defines non-rectangular shapes used in expressive surfaces: circle, square, "cookie" (a
squircle with notches), "clover", "burst". Use them only where Google's components use them (e.g. a
shape in an onboarding illustration or a FAB menu backdrop). Do not invent blobs.

## 4. Shape and slop — the line

| Good (M3E) | Bad (slop) |
|---|---|
| Radius from the scale, consistent per component class | Random radii; every card different |
| Large radius on one hero container | `rounded-full` on cards, inputs, buttons, and sections |
| Morph between two named tokens | Elastic/bouncy warping on hover |
| Circular FAB, pill chips | Pills used as a layout crutch |

## 5. Implementation

- **Web**: `border-radius: var(--md-sys-shape-corner-medium)`; if no token layer, use the px table.
- **Compose**: `MaterialTheme.shapes.medium`.
- Clip children to the parent radius (`overflow: hidden` with padding accounted for) so the nested radius
  math holds.

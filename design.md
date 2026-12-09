# AI Home Solution BD Limited Design System

## Brand and visual direction

The storefront should feel like a Bangladeshi architectural lighting and smart-home specialist. Lead with precise typography, clear quotations, accurate specifications, and photography or drawings with a clear connection to the product or project. Use the official company artwork and original catalog illustrations. Build section layouts around the content and its hierarchy. Avoid generic AI templates, copied layouts or assets, stock-looking decoration, and claims without published evidence.

Use the **60–30–10** balance across a full page as a visual guide.

- **60% calm surfaces.** Warm alabaster gives the page breathing room. Crisp white lifts cards and navigation. Soft Mineral grounds illustrations, secondary sections, and empty states, with a slightly darker shade for hover.
- **30% authority and contrast.** Obsidian Slate anchors the type. Deep Slate frames the hero and footer. Elevated Slate differentiates panels within dark sections. Graphite supports longer reading, and Muted Slate recedes on white.
- **10% architectural brass.** Reserve brass for primary actions, active markers, focus feedback, and small illustration details. Use the deeper shade for hover and rules on light backgrounds. Status colors are reserved for feedback.

## Design tokens

Public storefront CSS uses the `--sf-*` names below. Login CSS maps the same palette and focus treatment to its local controls.

| Role | Storefront token | Value | Application |
| --- | --- | --- | --- |
| Warm Alabaster | `--sf-page` | `#F7F7F5` | Default page canvas |
| Crisp White | `--sf-white` | `#FFFFFF` | Elevated surfaces, navigation, and inverse text |
| Soft Mineral | `--sf-mineral` | `#F0F2EF` | Tinted sections, icon plates, and dark-surface supporting text |
| Interactive surface | `--sf-hover` | `#EAECE8` | Hover on neutral light controls |
| Obsidian Slate | `--sf-ink` | `#0B1217` | Primary text, icons, and light-surface focus outline |
| Deep Slate | `--sf-dark` | `#111B22` | Hero, footer, and dark secondary controls |
| Elevated Slate | `--sf-dark-elevated` | `#18252F` | Dark cards and after-footer strip |
| Cool Graphite | `--sf-secondary` | `#4B555E` | Secondary body, help, and text on light tints |
| Muted Slate | `--sf-muted` | `#6E7880` | Metadata on solid white |
| Architectural Brass | `--sf-brass` | `#C89B3C` | Primary action fill and accents on dark |
| Deep Brass | `--sf-brass-deep` | `#B0852B` | Primary hover and light-surface active rules |
| Brass tint | `--sf-brass-tint` | `rgba(200, 155, 60, 0.12)` | Badges and duotone illustrations |
| Dark-mode text | `--ui-ink` in dark mode | `#F5F6F3` | Primary text on dark surfaces |
| Light border | `--sf-border` | `#E2E6E3` | Decorative 1px solid borders on light surfaces |
| Dark border | `--sf-dark-border` | `rgba(255, 255, 255, 0.10)` | Decorative 1px solid borders on dark surfaces |
| Success | `--sf-success` / `--sf-success-tint` | `#1E6F4E` / `#EBF5F0` | Confirmations and completed states |
| Warning | `--sf-warning` / `--sf-warning-tint` | `#B4690E` / `#FDF4E7` | Warning marker and surface, with Graphite text for small labels |
| Danger | `--sf-danger` / `--sf-danger-tint` | `#B42318` / `#FEF3F2` | Errors and invalid states |
| Media scrim | `--sf-scrim` | `rgba(17, 27, 34, 0.76)` | Image text overlays and modal backdrop |
| Strong media scrim | `--sf-scrim-strong` | `rgba(17, 27, 34, 0.94)` | Hero gradients and dense text over photography |
| Rest elevation | `--sf-shadow-rest` | `0 1px 2px rgba(11, 18, 23, 0.04)` | Resting cards and navigation |
| Raised elevation | `--sf-shadow-hover` | `0 8px 24px rgba(11, 18, 23, 0.07)` | Interactive cards, disclosure panels, and scrolled navigation |
| Focus halo | `--sf-focus-ring` | `0 0 0 3px rgba(200, 155, 60, 0.28)` | Paired with a solid, high-contrast outline |
| Control radius | `--sf-radius-control` | `8px` | Buttons, inputs, and action rows |
| Icon radius | `--sf-radius-icon` | `12px` | Icon boxes and illustration plates. A 10px radius fits compact containers |
| Card and modal radius | `--sf-radius-card` | `14px` | Cards, disclosures, and modal surfaces |
| Pill radius | — | `999px` | Count badges and compact status pills |
| Motion | `--sf-motion` | `180ms cubic-bezier(0.2, 0, 0, 1)` | Hover elevation, disclosure, and color feedback |

## Light and dark modes

Light mode is the default. It uses Alabaster for the canvas, white for elevated surfaces, and Obsidian for text. Dark mode uses Obsidian for the canvas, Deep Slate for elevated cards, Elevated Slate for interactive surfaces, and Alabaster-tinted white for text. Both retain Architectural Brass for primary actions. Persist the chosen appearance locally and keep the photography and footer treatments dark.

## Typography and spacing

Use **Cormorant Garamond** for English display type, with Georgia as fallback. Use **Geist** for English body and interface text, with Arial and sans-serif fallbacks. The public typography is left-aligned and uses sentence case except for established navigation labels. Center button labels within their controls. Existing archived documents retain the fonts and language used when they were issued.

| Role | Face and weight | Size / line height | Letter spacing |
| --- | --- | --- | --- |
| Hero heading | Cormorant Garamond 600 | Fluid 44–68px / 1.06 | `-0.025em` |
| Section heading | Cormorant Garamond 600 | Fluid 34–44px / 1.12 | `-0.02em` |
| Warranty heading | Cormorant Garamond 600 | Fluid 32–36px / 1.12 | `-0.02em` |
| Card heading | Cormorant Garamond 600 | 20px / 28px for catalogs, 24px / 1.1 for spaces | Normal |
| Review quote | Cormorant Garamond 600 | 19px / 1.55 | Normal |
| Introductory copy | Geist 400 | 18px / 28px | Normal |
| Body and navigation | Geist 400 for body, 500 for navigation | 15px / 24px | Normal |
| Buttons and section actions | Geist 600 | 15–16px / 1.6 | Normal |
| Caption and metadata | Geist 400–600 | 12–14px / 1.6 | Normal |
| Eyebrow | Geist 600 | 14px / 1.6 | `0.04em` |

Use a **4px base unit** and an **8px layout rhythm**. Use 4px for compact label gaps, 8px for icon and label spacing, 12–16px for control padding, 16px for card interiors, and 16–24px for grid gutters. Use 24–32px between section headings and adjacent content groups, with 48–88px section padding. Constrain long reading lines to roughly 64 characters. Reserve 1px and 2px values for borders, artwork, focus outlines, and underlines.

## Component standards

| Component | Standard |
| --- | --- |
| Primary button | Brass fill with Obsidian label. Use Deep Brass on hover. Minimum height 44px, radius 8px, 8px icon gap, and centered text. Prominent hero actions are 56px tall. |
| Secondary button | White fill, Obsidian label, and 1px Light Border on light surfaces. On dark surfaces use Deep Slate, white labels, and Dark Border. Hover with the corresponding Interactive or Elevated Slate surface. Minimum height 44px, 8px radius, and centered text. |
| Ghost action | Transparent fill, surface-appropriate label, and optional underline for navigational links. Use the corresponding hover surface. Minimum height 44px, 8px radius, and centered label for standalone buttons. |
| Inputs | Always use a persistent label. Use a white field, Obsidian text, Graphite placeholder and help, 8px radius, and at least 44px height. Pair the light border with a visibly contrasting identification cue, such as the login field’s Graphite bottom edge. Use the outline and brass halo on focus. Use a Danger border and a readable message for invalid values. |
| Navigation | Use a 72px sticky bar with a white light-mode surface or Deep Slate in dark mode with a 1px divider. Elevate it on scroll. Show the active route with a 2px Deep Brass underline or an outlined utility control. Use a 14px panel for disclosures and a 44px minimum target. Keep the Product menu at two levels. Search has one magnifying-glass trigger at each width and a text submit action in its disclosure. Escape dismisses the disclosure and restores focus. |
| Catalog and editorial cards | Use a 14px outer radius, a 1px border, 16px padding, and rest elevation. Interactive cards raise to the hover shadow over 180ms. Draw category artwork with consistent strokes and a restrained brass tint. Catalog plates use Mineral and a 12px corner. |
| Icon containers | Use 44–48px square targets for icon-only controls, a 10–12px radius, and visible icon contrast. Catalog illustrations may sit in a wider Mineral plate with a 48px-high mark. |
| Badges | Use a pill for a compact count or status. Use Obsidian on Brass tint for quantity, semantically appropriate colors for status, and readable text or labels in both cases. |
| Empty state | Use a Mineral surface, Light Border, 14px radius, and Graphite text with one short explanation. Link to a genuine next action where useful. Use only published records in catalog and editorial components. |
| Footer | Use Deep Slate for the company information and Elevated Slate for the after-footer catalog strip. Use white and Mineral for readable text and Brass for small accents. Leave clearance for floating utility controls. Embed the office map at 168px high with a 12px radius, a 1px border, and a separate directions link. |
| Dialog and drawer | Use a 14px radius on exposed corners, a 1px border, and raised elevation. Use a Deep Slate scrim, trap focus in a modal, and restore it when dismissed. |

## Accessibility and responsive layout

- Target WCAG 2.2 AA. Use a contrast ratio of at least **4.5:1** for normal text and **3:1** for large text. Large text starts at 24 CSS px regular or about 18.7 CSS px bold. Required graphical objects and control-state indicators need **3:1** against adjacent colors. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- Graphite on Mineral is approximately **6.76:1**. Muted Slate on white is approximately **4.50:1** and falls to **4.20:1** on Alabaster. Use Graphite on tinted backgrounds and hover surfaces. Use Obsidian on Brass and Deep Brass fills. Use Graphite for small warning text, with the warning hue on the icon or state marker.
- Use a 2px Obsidian outline on light surfaces and a white outline on dark surfaces, plus the 3px brass halo. Set the outline inside cards when it would otherwise land against the wrong background. Preserve visible focus in forced colors. Scrollable menus must keep focused items visible and avoid clipping their focus indicators.
- Provide at least 44px for interactive targets. Keep labels visible when text wraps or zooms. Honor reduced-motion preferences by removing transitions and hover translation. Provide a playback control for motion media.
- Use the widths below as layout checkpoints. Use fluid insets and a 1,200px maximum content width so the layout also works between the stated breakpoints.

| Width | Layout |
| --- | --- |
| **320px** | Minimum layout width. Use compact navigation, a single-column homepage grid, and full-width hero actions. Keep the 16px page inset and account for safe areas. |
| **480px** | Use two columns for catalog and space cards and the after-footer strip. Allow titles and actions to wrap. |
| **768px** | Use roomier tablet spacing and side-by-side editorial media where content permits. Keep the drawer navigation. |
| **1024px** | Show the full sticky desktop navigation. Use up to four columns for catalog cards and footer navigation groups. |
| **1280px** | Increase desktop navigation and catalog column gaps to 24px. |
| **1440px** | Center the 1,200px content frame with 120px side margins. Keep long text on a narrower measure. |

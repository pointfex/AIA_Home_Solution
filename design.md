# AIA Home Solutions BD design system

Warm ivory surfaces, espresso typography, and restrained bronze accents carry through the storefront, customer account, Staff workspace, and Admin CMS. Published media supplies the imagery. Empty collections explain what is available.

## Color

Use the theme-aware `--ui-*` aliases in controls and text. The fixed colors and light and dark definitions live in `app/design-tokens.css`.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#FCF7EF` | `#1B140F` |
| Header and hero base | `#FBEFE4` | `#261D16` |
| Raised surface | `#FFFDF9` | `#261D16` |
| Alternate surface | `#F4E5D5` | `#30241B` |
| Main text | `#39200E` | `#FFF3E6` |
| Secondary text | `#624B39` | `#D9C5B2` |
| Primary action | `#412207` | `#EBBE91` |
| Accent text and focus | `#8D4C15` | `#E9AF75` |
| Decorative rule | `#D6C3B0` | `#3E2E22` |
| Control boundary | `#907A67` | `#927B67` |

Use `#B7732C` for decorative bronze details and `#128C4A` for the WhatsApp button. Status colors pair with labels and theme-specific tints. The fixed espresso Admin sidebar and footer use ivory text and the original ivory logo. Light is the default and the existing theme setting persists before paint.

## Typography and layout

- Use Cormorant Garamond for editorial headings, including the italic homepage headline. Use Manrope for controls, body copy and dense workspace titles. Use tabular numerals for quantities and amounts.
- Use a 4px base unit, 8px corners for controls and cards, and 16px corners for large panels. Keep prose near 68 characters per line.
- The main public container uses a 1440px maximum with fluid side gutters. Photo and video banners cover the viewport below the navigation. Editors can set headlines, subtitles and buttons for each medium. Mobile overlays sit toward the bottom so the subject stays visible.
- Keep delays and interaction transitions short. Respect reduced motion in navigation, reviews and hero playback.

## Components

| Surface | Treatment |
| --- | --- |
| Storefront header | Original full logo, shared active and focus styles, one disclosure open at a time, 44px utility controls, icon-only account, and a mobile drawer with a labeled theme switch |
| Home collections | Uniform catalog tiles, a room photo carousel with a featured center card, an inset sand warranty panel, a split espresso section for Our Future, a wrapping partner and credential grid, and manually controlled reviews |
| Cart | Product images, specifications, availability, quantities and a clear quotation action. Product pricing remains in the catalog. |
| Authentication | Original logo, a single form surface, accessible auth-mode tabs and visible validation |
| Customer portal | Warm header and summary, status labels and explicit quotation preview actions |
| Workspace | Espresso rail, ivory work area, compact Manrope module headers, and scrollable tables with stable actions |
| Document studio | Shared fields and toolbar, independently scrollable A4 preview, and existing export and issue controls |
| Printable documents | Independent forest-and-copper paper palette with existing totals, watermark and page numbering |

Use the actual content and data source for each surface. Keep focus visible, label every field and icon action, and verify desktop, tablet and mobile layouts in both themes.

Page introductions share a compact title, description, and divider. Mobile form fields use 16px text. Workspace panels use Manrope headings, 13px table values, and clear field labels. Information pages keep a comfortable reading measure and show an accessible fallback when a published image cannot load.

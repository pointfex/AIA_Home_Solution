# AIA Home Solutions BD design system

The storefront pairs warm ivory and stone with spruce and restrained copper. The same palette supports the customer account, Staff workspace, and Admin CMS. Published media supplies the imagery. Empty collections show a short explanation.

## Color and dark mode

`app/design-tokens.css` is the web palette. Use theme-aware `--ui-*` values for interfaces and fixed `--sf-*` values for swatches and surfaces that deliberately retain one color in both modes, such as the spruce sidebar.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Canvas | `#F7F3EC` | `#14120F` | Page and workspace background |
| Surface | `#FCFAF6` | `#1C1A16` | Cards, forms, raised panels |
| Stone | `#EFE9DE` | `#27231D` | Alternate section and input surface |
| Rule | `#E4DCCD` | `#2E2A23` | Decorative separators |
| Ink | `#1C1A17` | `#F1ECE2` | Main copy and focus outline |
| Secondary | `#5E574C` | `#C9BEAD` | Body copy and helper text |
| Spruce | `#1F3A34` | `#7FB09F` | Primary actions and selected controls |
| Copper | `#914524` | `#D98862` | Text accent, section rules and focus detail |
| Amber | `#D9A441` | `#D9A441` | Small decoration and markers |

Use the theme-specific success, warning, danger, and information tints with their matching foregrounds. Pair color with visible state text. Use warm ink at 50% for modal backdrops. Scannable QR artwork and the Google sign-in mark use dedicated fixed color tokens. Printed documents carry their own small inline palette so archived output works independently of the website and its theme.

Light is the default. Persist the visitor’s choice and apply it before paint. In dark mode use the lifted spruce and copper for text and controls, and keep large surfaces a warm neutral.

The color audit covered `app/{globals,refinements,business,branding,public-updates,admin,administration,design-tokens}.css`, `app/login/auth.css`, and the storefront and Information stylesheets. Component colors appeared in the Google mark, QR codes, preview backgrounds, charts, loading skeletons, and product concept artwork. These web surfaces now reference the shared tokens. Official image files and document print styling carry their intrinsic colors.

## Type, size, and spacing

- Use Cormorant Garamond for display and headings, Manrope for interface copy, and tabular figures for registers and amounts. Geist and the Bengali fallback remain available to the independent PDF renderer.
- Use the fluid display, H1, H2, and H3 tokens. H4 is 18px, body is 16px at 1.6 line height, small text is 14px, and captions are 12px.
- Use a 4px base with 8, 12, 16, 20, 24, and 32px spacing steps. Keep reading lines around 68ch. Use 20–24px card padding and fluid page gutters.
- Use 6px for controls, 10px for cards, and 16px for large panels and dialogs. Pills suit status and count badges. Warm shadows separate raised items from the canvas.

## Components

| Component | Treatment |
| --- | --- |
| Storefront header | Spruce top rule, warm sticky surface, 44px action targets, keyboard disclosures and native mobile drawer |
| Editorial hero | Text and primary action on the canvas beside framed media. Stack copy and media on mobile and offer explicit playback controls |
| Home collections | Image tiles with captions for supplied space images, asymmetric category layouts, a flat warranty band, framed certificates, a quiet partner strip, and manually controlled pull quotes |
| Buttons and forms | Spruce primary actions, labeled controls, visible invalid and focus states, and disabled and loading feedback |
| Tables | Hairline rows, spruce-tinted headings, sticky headers in longer desktop registers, a workspace density toggle, and intentional contained overflow |
| Workspace | Fixed spruce rail, light or dark neutral content, an editorial module heading, and clearly separated metrics and form panels |
| Customer account | Spruce introduction, summary metrics, and individually labeled status and quotation actions |
| Dialog and preview | Controlled width, focus containment, restored focus, independent scrolling, and explicit close controls |
| PDF | Independent A4 palette, readable totals, watermark and page numbering |

Use published imagery, theme aliases, visible focus, and semantic state labels. Keep data and business rules in their existing sources. Avoid decorative badges, placeholder imagery, auto-scrolling copy, and hardcoded hex in UI components. Keep in-page motion short and honor reduced motion.

Check 360, 390, 768, 1024, 1280, 1440, and 1920 CSS pixels in both themes. Check keyboard focus, intentional inner scrolling, readable text and control contrast against the actual adjacent background.

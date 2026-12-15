# AIA Home Solutions BD design system

The public storefront uses Deep Architectural Teal, Crisp White, and Obsidian-Teal with coordinated light and dark surfaces. Shared tokens also support the account and Admin CMS, while each surface keeps its own theme-aware background and contrast. Published media supplies imagery. Empty collections show a short explanation.

## Color and dark mode

`app/design-tokens.css` is the web palette. Use theme-aware `--ui-*` values for interfaces and fixed `--sf-*` values for swatches and surfaces that deliberately retain one color in both modes, such as the spruce sidebar.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Canvas | `#F9FAFB` | `#0B1417` | Public page background |
| Surface | `#FFFFFF` | `#122025` | Cards, forms, raised panels |
| Mineral | `#EEF5F6` | `#182B31` | Alternate section, hover, and input surface |
| Rule | `#DCE7E9` | `#1D3238` | Borders and separators |
| Ink | `#142024` | `#F1F6F7` | Main copy and focus outline |
| Secondary | `#3E5056` | `#B8CCD0` | Body copy and helper text |
| Deep Architectural Teal | `#146C75` | `#2BA3AF` | Primary actions, active states, and storefront accents |
| Obsidian-Teal | `#0F1E22` | `#081114` | Workspace and dark navigation surfaces |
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
| Storefront header | Theme-aware sticky surface, 44px action targets, keyboard disclosures, a 3-column Products mega-menu, 2×2 Our Works menu, single-line Info menu, and native mobile drawer |
| Editorial hero | Text and primary action on the canvas beside framed media. Stack copy and media on mobile and offer explicit playback controls |
| Home collections | Full-bleed Top Catalogs cards with 112px media, aligned 44px white label bars and hover-only image zoom; responsive image grids; a flat warranty band, framed certificates, partner strip, and manually controlled pull quotes |
| Buttons and forms | Spruce primary actions, labeled controls, visible invalid and focus states, and disabled and loading feedback |
| Tables | Hairline rows, spruce-tinted headings, sticky headers in longer desktop registers, a workspace density toggle, and intentional contained overflow |
| Workspace | Collapsible navigation rail, light or dark content, executive CMS sections, and compact horizontal portfolio/review rows with a 56px thumbnail, flexible text, and right-aligned actions |
| Customer account | Spruce introduction, summary metrics, and individually labeled status and quotation actions |
| Dialog and preview | Controlled width, focus containment, restored focus, independent scrolling, and explicit close controls |
| PDF | Independent A4 palette, readable totals, watermark and page numbering |

Use published imagery, theme aliases, visible focus, and semantic state labels. Keep data and business rules in their existing sources. Avoid decorative badges, placeholder imagery, auto-scrolling copy, and hardcoded hex in UI components. Keep in-page motion short and honor reduced motion.

For `/our-works`, use four equal columns for Clients and Partners and three for Projects on desktop, with two columns at tablet widths and one on mobile. Keep client portraits framed at `center 15%` in a 224px media stage on desktop; tablet and mobile stages are 200px. Check 360, 390, 768, 1024, 1280, 1440, and 1920 CSS pixels in both themes. Check keyboard focus, intentional inner scrolling, readable text and control contrast against the actual adjacent background.

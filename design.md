# AIA Solutions Design Guide

Use these shared tokens for matching UI roles. All sizes are desktop CSS pixels.

## Colors

| Token | HEX | Use |
| --- | --- | --- |
| `surface-page` | `#F5F6F3` | Navigation and main sections |
| `surface-white` | `#FFFFFF` | Benefit strip |
| `brand-tan` | `#B79B78` | Hero text panel and footer |
| `surface-warranty` | `#E2C18E` | Warranty banner |
| `surface-button-primary` | `#E9DFD0` | Primary button background |
| `surface-top-strip` | `#0C151C` | Strip above navigation |
| `text-primary` | `#13202A` | Headings, navigation, labels, prices, quotes and links |
| `text-secondary` | `#5B6770` | Descriptions, model codes and designations |
| `text-inverse` | `#FFFFFF` | Hero heading, secondary button label and dark card titles |
| `text-hero-body` | `#FBF9F5` | Hero description |
| `text-on-dark-muted` | `#A9B6BE` | Dark card descriptions |
| `text-button-primary` | `#1B2B37` | Primary button label |
| `text-footer-strong` | `#211A14` | Footer logo, headings, social text and copyright |
| `text-footer-body` | `#34291F` | Footer links, addresses and contact details |
| `accent-gold` | `#E3A93B` | Link underlines and lighting accents |
| `border-default` | `#DADDD6` | Benefit and product dividers |
| `border-button-secondary` | `#5A6C79` | Secondary button outline |
| `border-footer` | `#806B50` | Footer divider |
| `surface-map` | `#20323C` | Map placeholder |

### Card Backgrounds

| Token | HEX | Cards |
| --- | --- | --- |
| `surface-card-sage` | `#E4E8E2` | Downlights, Magnetic track lights, Wall washers, Garden lights |
| `surface-card-mist` | `#D7DEDC` | Spotlights, LED strip lights, Chandeliers, Table and floor lamps |
| `surface-card-stone` | `#E8E5DC` | Track lights, Pendant lights, Panel lights, Industrial ceiling lights |
| `surface-space-restaurants` | `#1B2B37` | Restaurants |
| `surface-space-office` | `#2F4A5C` | Office and reception |
| `surface-space-bedroom` | `#24384A` | Bedrooms |
| `surface-space-landscape` | `#2A4040` | Landscape and gardens |
| `surface-space-hospital` | `#33485A` | Hospitals and clinics |

Product images use `surface-card-*`: row 1 **sage, mist, stone, sage**; row 2 **mist, stone, sage, mist**. Space cards use `text-inverse` titles and `text-on-dark-muted` descriptions.

### Hero Artwork

| Token | HEX |
| --- | --- |
| `artwork-background` | `#F1E7D8` |
| `artwork-lamp` | `#0F1A22` |
| `artwork-base` | `#22343F` |
| `artwork-platform` | `#2C4250` |
| `artwork-light-beam` | `#ECD1A1` |

## Typography

Use serif for headings, logo, product titles and quotes; sans-serif for body text and UI labels. Exact font families and numeric weights are unspecified.

`—` means unspecified line spacing; `~` means approximate.

| Text role | Style | Size / line spacing | Color token |
| --- | --- | --- | --- |
| Hero heading | Serif, bold | `68 / 72` | `text-inverse` |
| Section heading | Serif, bold | `44 / 49` | `text-primary` |
| Warranty heading | Serif, bold | `36 / 41` | `text-primary` |
| Logo | Serif, bold | `27 / —` | Header: `text-primary`; footer: `text-footer-strong` |
| Space card title | Serif, bold | `24 / —` | `text-inverse` |
| Product title | Serif, bold | `20 / 28` | `text-primary` |
| Testimonial quote | Serif, bold | `19 / ~29–30` | `text-primary` |
| Hero description | Sans-serif, regular | `18 / 28` | `text-hero-body` |
| Benefit title / category label | Sans-serif, emphasized | `17 / —` | `text-primary` |
| Section link / client company name | Sans-serif, emphasized | `16 / —` | `text-primary` |
| Warranty supporting text | Sans-serif, regular | `16 / 25` | `text-primary` |
| Footer column heading | Sans-serif, emphasized | `16 / —` | `text-footer-strong` |
| Navigation / product price | Sans-serif; price emphasized | `15 / —` | `text-primary` |
| Button label | Sans-serif, emphasized | `15 / —` | Primary: `text-button-primary`; secondary: `text-inverse` |
| Benefit description | Sans-serif, regular | `15 / 24` | `text-secondary` |
| Product description | Sans-serif, regular | `15 / —` | `text-secondary` |
| Space card description | Sans-serif, regular | `15 / —` | `text-on-dark-muted` |
| Footer body / links | Sans-serif, regular | `15 / 23` (body); `33` link row spacing | `text-footer-body` |
| Footer address heading / social text | Sans-serif; heading emphasized | `15 / —`; social: `23` line spacing | `text-footer-strong` |
| Client designation | Sans-serif, regular | `14 / —` | `text-secondary` |
| Product model code / copyright | Sans-serif | `13 / —` | Model: `text-secondary`; copyright: `text-footer-strong` |
| Logo tagline | Sans-serif, regular | `12 / —` | Header: `text-secondary`; footer: `text-footer-body` |

Use sentence case and left alignment.

## Components

| Element | Desktop specification |
| --- | --- |
| Page | `1440px` frame; `1200px` content; `120px` side insets |
| Category grid | 4 columns; `16px` gaps; `288 × 230px` cards |
| Product grid | 4 columns; `24px` column gaps; `282 × 300px` images |
| Space cards | `16px` gaps; one large card beside a 2 × 2 grid |
| Primary button | `surface-button-primary` fill, `text-button-primary` label; ~`56px` high |
| Secondary button | Transparent fill, `text-inverse` label, `border-button-secondary` outline; ~`56px` high |
| Corners | Approximately `2px` cards; `3px` buttons |
| Rules | ~`1px` dividers/outlines; ~`2px` `accent-gold` link underlines and `text-primary` testimonial rules |

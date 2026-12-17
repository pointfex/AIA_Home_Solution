# Homepage banner carousels

In **Admin → Homepage → Homepage Manager → Banner carousel**, use **Add banner** to add images to the same carousel. Upload or replace each image, provide an image description, and use the arrows to change its position. **Delete banner** removes that slide from the draft. Each carousel supports up to 20 images.

Each banner has an optional **Destination link**. Enter a site path such as `/products` or an HTTPS URL. Leave it blank for an image without a link. Invalid destinations show a field error and block saving/publishing; the API also validates destinations. Replacing or reordering images preserves their links. Links open in the same tab after an ordinary click, tap or keyboard activation.

**Save to Draft** keeps changes private. **Publish** updates only that carousel. Empty upload slots are excluded from publication. Publishing an empty carousel removes it from the public page without restoring the old fallback image.

Use **Add carousel** only for a separate banner area elsewhere on the homepage. Each additional carousel has independent draft, publication and visibility controls. Publish **Section order** separately to change its position. Up to 20 additional carousels are supported.

Images match the surrounding **page content container**, using the same responsive gutters and 1200px maximum width as other sections, with **24px padding above and below**. They keep the **970:90 large leaderboard ratio**; use **970 × 90 px** or a larger image with the same ratio to avoid cropping. There are no public arrows, dots or empty navigation row.

Multiple banners rotate every five seconds while visible. Pressing and holding pauses rotation; releasing starts a fresh five-second interval. Releasing a hold or finishing a swipe/drag does not follow a banner link. Visitors can also use mouse drag, touch swipe, Left/Right keys and Home/End. Keyboard focus pauses rotation. Reduced motion disables automatic rotation while preserving manual navigation; offscreen/hidden banners also stop rotating. A single image stays still.

## Verification — 18 December 2026

Node 26 lint, TypeScript, all 119 tests, and the production build passed. The destination unit test covers accepted and rejected links, draft preservation, and publication.

Live Chromium against the running local development server returned `200` at 390px and 1440px. The visible two-slide banner aligned with the Warranty content container, had no public controls or horizontal overflow, and produced no page errors. At 390px, Home/End navigation and the reduced-motion pause passed.

The full Admin and public browser workflow was attempted but stopped before seeding because the configured QA schema already contained active users. Its fresh-schema guard prevented changes to that database. Admin upload/save/publish, link navigation, autoplay and hold behavior, all-width/theme checks, and the 20-slide case remain unverified for this change. No production database or provider configuration was changed.

The browser check is reproducible with `scripts/verify-homepage-banners.mjs`. Its header documents the required target JSON and browser environment variables. It requires a fresh local schema named `banner_qa_*`, seeds synthetic data, and disables its synthetic account when finished. Results and screenshots are written under ignored `.tmp/banner-qa/`.

Production deployment and remote object storage delivery were not verified.

The local production server repeatedly emitted a Node response-listener warning during browser navigation. All tested workflows completed successfully; the warning's cause and long-running memory behavior were not established. An anonymized framework feedback draft was prepared for review.

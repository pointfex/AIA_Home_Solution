# Homepage banner carousels

In **Admin → Homepage → Homepage Manager → Banner carousel**, use **Add banner** to add images to the same carousel. Upload or replace each image, provide an image description, and use the arrows to change its position. **Delete banner** removes that slide from the draft. Each carousel supports up to 20 images.

**Save to Draft** keeps changes private. **Publish** updates only that carousel. Empty upload slots are excluded from publication. Publishing an empty carousel removes it from the public page without restoring the old fallback image.

Use **Add carousel** only for a separate banner area elsewhere on the homepage. Each additional carousel has independent draft, publication and visibility controls. Publish **Section order** separately to change its position. Up to 20 additional carousels are supported.

Images fill the page width at the **970:90 large leaderboard ratio**; use **970 × 90 px** or a larger image with the same ratio to avoid cropping. The image scales proportionally on all screens. Visitors can use arrows, dots, keyboard, mouse drag or touch swipe. Motion follows the visitor's reduced-motion preference. A single image has no navigation controls. Navigation sits in a separate 56px row below the image so it does not cover narrow banners.

## Verification — 18 December 2026

Verified locally on Node 26 against isolated PostgreSQL schemas and local media storage. No production database or provider configuration was changed.

- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` (118 tests), and `pnpm build` passed.
- Real Chromium workflows passed against both development and the final production server. The final production run passed all 10 workflow groups with no browser runtime/hydration errors or unexpected same-origin HTTP failures. No API interception was used.
- Checked full-width rendering, loaded images, 44px controls, navigation and horizontal overflow at 320, 390, 768, 970, 1024, 1280, 1440 and 1920 CSS pixels in light and dark themes. The final leaderboard run measured the image height against `width × 90 / 970` and verified that controls neither cover the image nor overlap each other at all 16 size/theme combinations.
- Checked actual sign-in, uploads, descriptions, reordering, private drafts, reload, publishing, empty-slot filtering, invalid uploads, deletion, single/empty carousels, independent visibility and DOM section order.
- Checked keyboard wrapping, Home/End, mouse drag, touch swipe, resize, reduced motion and active-dot visibility with 20 slides.
- Checked unsafe image rejection, stale revisions, missing/untrusted origins, anonymous writes, carousel limits and updating existing records at the limit.
- Reviewed the connected validation, API, persistence, publication, editor and public rendering changes. Fixed upload locking, resize alignment, overflow navigation, conflict handling at the carousel limit and light-theme arrow focus visibility. Independent standards and specification reviews found no remaining actionable issues after the focus fix; browser checks verify the inset keyboard focus outline in both themes.

The browser check is reproducible with `scripts/verify-homepage-banners.mjs`. Its header documents the required target JSON and browser environment variables. It requires a fresh local schema named `banner_qa_*`, seeds synthetic data, and disables its synthetic account when finished. Results and screenshots are written under ignored `.tmp/banner-qa/`.

Production deployment and remote object storage delivery were not verified.

The local production server repeatedly emitted a Node response-listener warning during browser navigation. All tested workflows completed successfully; the warning's cause and long-running memory behavior were not established. An anonymized framework feedback draft was prepared for review.

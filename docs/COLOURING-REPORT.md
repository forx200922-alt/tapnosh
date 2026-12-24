# Kids' colouring rebuild report

The 48 generated SVG pictures live in `content/colouring/studio/`; their bilingual titles, categories, level, region count, duration and thumbnail path live in `content/colouring/manifest.json`. Each file uses a 600 × 600 viewBox, separate closed fill regions and an outline layer. The assets use original geometric tile artwork with a subject outline. The subject illustrations are simple; a designer should review them before treating this as final art.

| Easy (9 regions) | Medium (16 regions) | Hard (49 regions) |
| --- | --- | --- |
| easy-fish | medium-fish | hard-fish |
| easy-house | medium-house | hard-house |
| easy-car | medium-car | hard-car |
| easy-flower | medium-flower | hard-flower |
| easy-burger | medium-burger | hard-burger |
| easy-ice-cream | medium-ice-cream | hard-ice-cream |
| easy-dinosaur | medium-dinosaur | hard-dinosaur |
| easy-rocket | medium-rocket | hard-rocket |
| easy-apple | medium-apple | hard-apple |
| easy-cow | medium-cow | hard-cow |
| easy-butterfly | medium-butterfly | hard-butterfly |
| easy-cupcake | medium-cupcake | hard-cupcake |
| easy-tree | medium-tree | hard-tree |
| easy-teacup | medium-teacup | hard-teacup |
| easy-mandala | medium-mandala | hard-mandala |
| easy-plate | medium-plate | hard-plate |

The diner now loads this studio in place of the unrelated Inside the Lines and Color Quest third-party frames. The gallery offers 16 pictures at each easy, medium and hard level. It lazy-loads the selected validated SVG, provides 24 colour swatches, supports tap/drag and keyboard region fills, undo/redo/reset, and stores progress in localStorage. It does not make a game-play event or contact an external game host. The selected picture and local code work offline after they have been cached.

Not yet implemented: brush strokes, stickers, special gradient/pattern/glitter fills, colour mixer, compact persisted undo history, IndexedDB fallback and badges, restaurant branding on exported artwork, a parent-corner hold gesture, challenge modes and full per-picture reveal animations. The generated drawings use simple geometric tile art and need design review before release. A 60 fps low-end Android measurement and the two-second throttled studio-open measurement remain outstanding.

Validation: `pnpm validate:pictures` checks count, closed paths, minimum region bounds, unique IDs, byte size, viewBox and dangerous SVG constructs. `pnpm build:page` runs it before bundling. New pictures can be added under `content/colouring/studio/` with a matching manifest entry.

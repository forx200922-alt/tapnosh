# Game sources, licenses, and permission status

Tapnosh's diner games are loaded from local app assets or local game code. No game iframe requires a third-party host. Internet-only game pages listed by the owner are reference links and are not used at runtime.

| Diner slot | Tapnosh implementation | Supplied reference | License / permission status |
| --- | --- | --- | --- |
| Snake | `src/page/games/snake.ts` | [Plasma Viper by gamingconsole](https://gamingconsole.itch.io/plasma-viper) | Original Tapnosh code; no third-party code or assets copied. Commercial-use permission for the reference was not verified, so it is not embedded. |
| Sky Shooter | `src/page/games/sky-shooter.ts` | [Bullets Through Time by BhimZ](https://bhimz.itch.io/bullets-through-time) | Original Tapnosh code; no third-party code or assets copied. Commercial-use permission for the reference was not verified, so it is not embedded. |
| Doodle Pad | `src/page/games/doodle-pad.ts` | [Dudel Rush by GabrielH and egg](https://gabrielholtschlag.itch.io/dudelrush) | Original Tapnosh code; no third-party code or assets copied. Commercial-use permission for the reference was not verified, so it is not embedded. |
| Memory Match | `src/page/games/memory-match.ts`, `src/page/public/games/h5p-memory/` | [H5P Memory Game](https://h5p.org/memory-game) | Self-hosted H5P Memory Game and Font Icons (MIT), Timer (public domain), and H5P Standalone (MIT). Font Awesome CSS uses MIT and its fonts use SIL OFL 1.1. Inter also uses SIL OFL 1.1. Tapnosh-authored bilingual content and coloring artwork are bundled locally. The generated standalone stylesheet drops an obsolete IE `*width` hack. See [the notices](../licenses/h5p-memory.txt), also shipped with the game. |
| Sliding Puzzle | `src/page/public/games/webpuzzle/` | [Jochen's Sliding Picture Puzzle](https://www.seehuhn.de/programs/webpuzzle/) | Webpuzzle 3.0 is adapted and redistributed under AGPL-3.0-or-later; Tapnosh's current adaptation date is 2026-12-20. Original photos and audio were omitted; Tapnosh food illustrations replace the puzzle images. Complete corresponding source and the license are offered at `/page/games/webpuzzle/source.tar.gz`. |
| Truth or Dare | `src/page/games/truth-dare.ts`, `content/seed/truth-dare.json` | [Truth or Dare: You&Me](https://theomestre.itch.io/truth-or-dare-you-n-me) | Local Tapnosh prompts and game logic only. The itch.io build is a reference and is not loaded; its online content and assets are not copied. |
| Other vendored adult games | See [`THIRD-PARTY.md`](THIRD-PARTY.md) and `licenses/` | — | Individual licenses and attribution are listed with each vendored copy. |
| Open Trivia DB | `src/server/public/trivia-sync.ts` | [Open Trivia DB](https://opentdb.com/) | Imported questions are stored in D1; CC BY-SA 4.0 attribution appears in Table Trivia. |

Snake, Sky Shooter, Doodle Pad, Memory Match and Truth or Dare load from lazy local chunks. They do not request itch.io or H5P and work offline after the diner page and game chunks have been cached.

# Bundled game credits

These games are copied into `src/page/public/games/` and served from Tapnosh's own assets. The complete licence texts are kept in `licenses/` and beside each copied game. All seven copies permit commercial use according to their included licences.

| Game | Original author or project | Licence copy |
| --- | --- | --- |
| 2048 | Gabriele Cirulli | `licenses/2048.txt` (MIT) |
| Asteroids | Doug McInnes | `licenses/asteroids.txt` (MIT) |
| Astray 3D Maze | Astray | `licenses/astray-3d.txt` (Unlicense) |
| Parity | Abe Fehr | `licenses/parity.txt` (MIT) |
| Prism | Zolmeister | `licenses/prism.txt` (MIT) |
| Sudoku | Thomas Baruchel | `licenses/sudoku.txt` (MIT) |
| Zop | Zolmeister | `licenses/zop.txt` (MIT) |

`scripts/sanitize-vendored-games.mjs` removes external scripts, ads, analytics, social widgets and outbound links from the copied HTML. Prism's ad and share hooks are removed from its game code; Zop's share hooks are disabled. The Worker applies a game-specific Content Security Policy that blocks outside requests and permits these games inside the Tapnosh frame. Re-run the sanitiser after replacing any copy from upstream, then run the checks before release.

## Kids' Corner games

Kids' Corner uses local Tapnosh colouring, memory, puzzle, and drawing implementations. It does not embed the previously reviewed itch.io colouring pages, H5P memory demo, or remote Truth or Dare build. This keeps those game screens available after the local assets have been cached.

## Restaurant page photography

The page requests these photos through the Tapnosh image endpoint while online. The endpoint sends `no-store`.

| Section | Source |
| --- | --- |
| Games | [Gabriel Schincariol Cavalcante on Pexels](https://www.pexels.com/photo/a-chessboard-on-a-table-17768376/) |
| Kids' Corner | [Vlada Karpovich on Pexels](https://www.pexels.com/photo/coloring-materials-on-a-table-7025517/) |
| Menu | [Unsplash](https://images.unsplash.com/photo-1753029332903-b9724d84ea39) |
| Deals | [Nadin Sh on Pexels](https://www.pexels.com/photo/food-on-table-in-restaurant-20862562/) |

See the [Pexels licence](https://www.pexels.com/license/) and [Unsplash licence](https://unsplash.com/license).

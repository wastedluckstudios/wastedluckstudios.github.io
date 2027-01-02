# Wasted Luck Studios website

https://wastedluckstudios.github.io

- `index.html`: the page and its texts. `style.css`: the look. `gore.js`: the trailer and the two showcases of the Gorequiem part, the hall of heroes (17 classes, 51 specializations, each a turning model) and the descent (12 dungeons and the Limitless on one screen). `img/`: pictures and film; `img/gore/` holds the trailer, the hero films (`hero/`), class icons (`class/`) and dungeon films and pictures (`place/`). `press/`: logos to send to press (not linked on the page).
- `404.html`: the page for every address that does not exist, and the door to the pages for testers. `tools/share-build.mjs` puts a game's newest release there, encrypted; how it works stands at its top. `gate/` is written by it. Never write a hidden address or a password into this repository, it is public.
- The two showcases in `index.html` (between `<!-- gore:heroes -->` and `<!-- gore:places -->` and their closing marks) and everything in `img/gore/` are made from the game itself by the scripts in `website/source/` of the Gorequiem folder. Do not edit them by hand: change the script and run it again.
- Every change pushed to `main` goes live on the site.

The studio name, logos, game images and texts are © Wasted Luck Studios. The fonts are under the SIL Open Font License (see `fonts/`).

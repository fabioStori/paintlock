# Paintlock

A fast jigsaw roguelite in the browser, played on public domain paintings. Still in development, and free to play:

**https://fabiostori.github.io/paintlock/**

It plays on computers and phones, with a mouse, a finger or a controller, alone or with a friend.

## Run it yourself

Needs Node.js 24.

- `npm ci`, then `npm run dev` to play locally
- `npm test` for the unit tests
- `npm run e2e` for the browser tests. They use the Microsoft Edge on your computer, and Safari's engine, which needs `npx playwright install webkit` once. Add `-- --project=edge` or `-- --project=safari` for one of the two
- `npm run build` writes the site to `dist`

## Where things are

- `src/core`: the rules, with no drawing in them
- `src/view`: the table, drawn with PixiJS
- `src/audio`: the sounds and the music
- `src`: the menu, the cards and everything between
- `tests`: unit tests (`*.test.ts`) and browser tests (`*.e2e.ts`)
- `tools`: simulated players that check the balance

Every push to `main` is published by GitHub Actions once the unit tests and the build pass. The browser tests run alongside and do not hold it back.

## Credits

Paintings are CC0 images from The Metropolitan Museum of Art and the Art Institute of Chicago, which do not endorse this game; `public/puzzles/puzzles.json` names the source of each one. The music is public domain or CC0 recordings, mostly from Musopen; `public/music/music.json` names each one. Library and font licences ship with the game in `licenses.txt`. No licence is granted for the game's own code.

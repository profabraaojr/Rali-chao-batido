# Chão Batido

[Português](README.md)

## [Play the test version in your browser](https://profabraaojr.github.io/Rali-chao-batido/)

Runs on a computer, with nothing to install. You need a keyboard or gamepad; see the [controls](#controls) below.

A free, open source 3D rally game for the browser, on dirt roads inspired by the Brazilian countryside. "Chão batido" means
packed earth. Your opponent is the clock.

**Status: stage 2, first track, in progress (version 0.3).** You can race against the clock on the Olaria stage, in both directions,
with provisional car and scenery. See the [roadmap](docs/ROADMAP.md) (in Portuguese) for the path to version 1.0.

## Run it locally

You need [Node.js](https://nodejs.org) 22.12 or newer and a current browser with WebGL 2.

```bash
git clone https://github.com/profabraaojr/Rali-chao-batido.git
cd Rali-chao-batido
npm ci
npm run dev
```

Open the address shown in the terminal, usually `http://localhost:5173`.

## Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Accelerate, brake and reverse | W and S, or arrows | Triggers |
| Steer | A and D, or arrows | Left stick |
| Handbrake | Space | A or Cross |
| Gear up and down (manual) | E and Q | RB and LB |
| Change camera | C | Y or Triangle |
| Turn upright or return to the road (+5 s) | R | B or Circle (hold) |
| Restart the race | Backspace | View |
| Pause | Esc | Menu |
| Proving ground panels | T | |

## Track editor

The [editor](https://profabraaojr.github.io/Rali-chao-batido/editor/) draws a track, checks it, opens it in the game and exports the
file. In a local copy it is at `/editor/`.

## Check it

```bash
npx playwright install chromium
npm run verify
```

The first command downloads the test browser and is needed only once. The second checks style, licences, tests, types, the
build and the page in a browser.

## Documentation

Project documents are in Portuguese, under [docs](docs). Code, comments and commits are in English. Start with
[CONTRIBUTING](CONTRIBUTING.en.md).

## Licences

- Code: [MIT](LICENSE).
- Art, sound, text and track data, in `content/`: [CC BY 4.0](LICENSE-CC-BY-4.0.txt), credited to "Chão Batido".
- Dependencies: [full list](docs/DEPENDENCIES.md). Third-party skills: [record](docs/third-party/README.md).

Development is assisted by artificial intelligence (Claude Code), under the direction and approval of the creator.

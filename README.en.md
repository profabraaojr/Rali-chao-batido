# Chão Batido

[Português](README.md)

A free, open source 3D rally game for the browser, on dirt roads inspired by the Brazilian countryside. "Chão batido" means
packed earth. Your opponent is the clock.

**Status: foundation complete (version 0.1).** The project opens an empty scene running the simulation base. There is no car,
track or game yet. See the [roadmap](docs/ROADMAP.md) (in Portuguese) for the path to version 1.0.

## Run it locally

You need [Node.js](https://nodejs.org) 22.12 or newer and a current browser with WebGL 2.

```bash
git clone https://github.com/profabraaojr/Rali-chao-batido.git
cd Rali-chao-batido
npm ci
npm run dev
```

Open the address shown in the terminal, usually `http://localhost:5173`.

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

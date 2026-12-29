# Contributing

[Português](CONTRIBUTING.md)

The project moves in stages approved by its creator. Open an issue and agree on the change before writing code: a feature
outside the [current stage](docs/ROADMAP.md) may be good and still have to wait.

## Steps
1. Read the [decisions](docs/DECISIONS.md) and the [architecture](docs/ARCHITECTURE.md). Both are in Portuguese; ask in an
   issue if anything is unclear.
2. Create a branch from `main`.
3. Make one change at a time, with a test.
4. Run `npm run format` and `npm run verify`.
5. Open a pull request with the reason, what you tested and what you left out.

## Rules
- Code, comments and commits in English. Documents in Portuguese.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org), for example `feat(vehicle): add anti-roll bar`.
- Game text lives in `content/text/`, always in Portuguese and English.
- A new dependency needs a reason, an accepted licence and approval. Then run `npm run licenses:write`.
- A change that contradicts a recorded decision must cite its number, the reason and the consequences.
- Never send passwords, keys or personal data.

## Art and sound
State the author, source and licence of every file. Only material that can be redistributed under CC BY 4.0 or a compatible
licence is accepted. Vehicles must not reproduce real brands or models.

By contributing, you agree to license code under MIT and other content under CC BY 4.0.

The [Portuguese version](CONTRIBUTING.md#glossário) has a glossary of the terms used in the code.

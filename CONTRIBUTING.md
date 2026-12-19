# Contributing

Thanks for helping. This is a small project, so the process is light.

## Set up

You need Node 22 (`nvm use` reads [`.nvmrc`](.nvmrc)).

```bash
git clone https://github.com/guilyx/pandemic-dataviz.git
cd pandemic-dataviz
npm ci
npm run dev
```

## Make a change

1. Open an issue first for anything bigger than a small fix, so we agree on the approach.
2. Branch from `master` with a short descriptive name: `fix/agent-respawn`, `feat/age-groups`, `docs/readme-typo`.
3. Keep model logic in `src/lib/` (pure, no DOM) and drawing in `src/ui/`.
4. Add or update tests for any change to the models, presets or URL state. Tests live in `tests/`.
5. Run the full check before you push:

   ```bash
   npm run check   # typecheck, lint, format check, tests
   npm run build
   ```

   `npm run format` fixes formatting for you.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add an age-structured scenario
fix(agents): keep isolated cases inside the ward
docs: explain the final-size relation
```

Common types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `chore`, `ci`.

## Pull requests

Fill in the [pull request template](.github/PULL_REQUEST_TEMPLATE.md). Before asking for review:

- [ ] `npm run check` and `npm run build` pass
- [ ] Model changes come with tests
- [ ] UI changes are checked in dark and light themes and at phone width, with a screenshot in the PR
- [ ] The README or [CHANGELOG](CHANGELOG.md) is updated if behaviour changed

## Reporting bugs and asking for features

Use the [issue forms](https://github.com/guilyx/pandemic-dataviz/issues/new/choose). For bugs, a link to the run helps most: the URL holds the settings and the seed, so it reproduces exactly what you saw.

Security issues go through [SECURITY.md](SECURITY.md), not public issues.

## Code of conduct

By taking part you agree to follow the [code of conduct](CODE_OF_CONDUCT.md).

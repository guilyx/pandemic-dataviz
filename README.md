# pandemic-dataviz

An interactive epidemic explorer: an agent simulation of an outbreak running next to the SEIRD model it approximates.

[![CI](https://github.com/guilyx/pandemic-dataviz/actions/workflows/ci.yml/badge.svg)](https://github.com/guilyx/pandemic-dataviz/actions/workflows/ci.yml)
[![Deploy](https://github.com/guilyx/pandemic-dataviz/actions/workflows/pages.yml/badge.svg)](https://github.com/guilyx/pandemic-dataviz/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-8b95f0?style=flat)](LICENSE)
[![Live demo](https://img.shields.io/badge/demo-live-8b95f0?style=flat)](https://guilyx.github.io/pandemic-dataviz/)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshot-light.png" />
  <img alt="The explorer: a town of people drifting and infecting each other, with the scenario and disease controls beside it" src="docs/screenshot.png" />
</picture>

**Live:** https://guilyx.github.io/pandemic-dataviz/

A few hundred people drift around a town and pass an infection on when they get close, while the SEIRD equations run on the same numbers next to them. Change the disease or the response and watch both models react, and where they disagree.

## Learn from this project

Agent-based simulation versus the SEIRD equations: RK4, spatial hashing, calibration, herd immunity and why the two models disagree. [docs/LEARNING.md](docs/LEARNING.md) has flashcards, the matching LeetCode-style problems and exercises.

## Features

- **Scenarios.** Free spread, walls (distancing), a deadly strain, reinfection, a market day, isolation, masks and vaccination. The first four are the scenarios from the 2020 terminal version of this repo.
- **Every parameter.** R0, incubation and infectious periods, fatality rate, how many people stay put, mask use and efficacy, how many cases are isolated and how fast, vaccination, how long immunity lasts, and population.
- **Compare two runs.** Pin a run, change something, and see peak, timing, attack rate and deaths side by side, with the pinned curve overlaid.
- **Reproducible.** Every run is seeded. The URL holds the settings and the seed, so a link brings back exactly the same outbreak.
- **The numbers.** Live R, observed R from the agents, peak, share ever infected, deaths, the herd immunity threshold, and a table view of every chart.
- **Accessible.** Dark and light themes, keyboard controls, phone layout, and no autoplay or pulsing when the system asks for reduced motion.

## Quick start

Requires Node 22 (see [`.nvmrc`](.nvmrc)).

```bash
npm ci
npm run dev        # http://localhost:5173/pandemic-dataviz/
```

## Scripts

| Script                  | What it does                                                  |
| ----------------------- | ------------------------------------------------------------- |
| `npm run dev`           | Start the Vite dev server                                     |
| `npm run build`         | Typecheck, then build the GitHub Pages site into `dist/`      |
| `npm run build:preview` | Build one self-contained HTML file into `dist-preview/`       |
| `npm run preview`       | Serve the production build locally                            |
| `npm test`              | Run the model tests (Vitest)                                  |
| `npm run typecheck`     | Type-check with `tsc --noEmit`                                |
| `npm run lint`          | Lint with ESLint                                              |
| `npm run format`        | Format everything with Prettier                               |
| `npm run format:check`  | Check formatting without writing                              |
| `npm run check`         | Typecheck, lint, format check and tests: run this before a PR |

## Project structure

```
src/
  lib/       models and pure logic: seird.ts (RK4), agents.ts, params.ts,
             presets.ts, rng.ts (seeded), series.ts, url.ts (shareable state)
  ui/        canvas world, stacked-area and R0 charts, controls, theme
  main.ts    wires the models to the page
tests/       Vitest tests for the models and presets
docs/        README screenshots
```

## How it works

**SEIRD (ODE).** Everyone is perfectly mixed.

```
S' = −β S I / N + ω R        β = R0 / infectious days × interventions
E' =  β S I / N − σ E        σ = 1 / incubation days
I' =  σ E − γ I              γ = 1 / infectious days
R' = (1 − ifr) γ I − ω R     ω = 1 / immunity days (0 = permanent)
D' =  ifr γ I
```

Integrated with fourth-order Runge–Kutta (`src/lib/seird.ts`).

**Agents.** Each person is a particle. A susceptible person within a small radius of an infectious one is infected at a rate proportional to their relative speed, calibrated so that one case infects R0 people in an evenly mixed crowd. People who stay put never meet each other. Masks scale each contact. Isolated cases walk to a ward. Durations are exponential, like the ODE's (`src/lib/agents.ts`).

Interventions map onto the ODE with the same physics (`transmissionFactor` in `src/lib/params.ts`), so the two are comparable. They still differ, and that's the point: agents infect their neighbours, who are often already infected, small outbreaks can die out by chance, and a market concentrates people in a way the equations cannot see.

Tests cover the parts that are easy to get subtly wrong: RK4 conserves the population, the ODE's attack rate matches the analytic final-size relation `z = 1 − e^(−R0·z)`, the herd immunity threshold is `1 − 1/R0`, seeded agent runs are deterministic, and nobody is lost or created.

## Deployment

Every push to `master` builds the site and deploys it to GitHub Pages through [`pages.yml`](.github/workflows/pages.yml). The repository's Pages source must be set to **GitHub Actions** (Settings → Pages). The build reads `BASE_PATH` (default `/pandemic-dataviz/`).

## Contributing

Bug reports, scenario ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

## Security

See [SECURITY.md](SECURITY.md) for how to report a vulnerability.

## Credits

Rebuilt from the original 2020 Python terminal simulation (still in the git history). Colours follow the Ink & Iris palette from [guilyx/branding](https://github.com/guilyx/branding). This is a toy for building intuition, not a forecast.

## License

[MIT](LICENSE) © 2020–2026 Erwin Lejeune

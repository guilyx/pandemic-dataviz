# pandemic-dataviz

An interactive epidemic explorer. A few hundred people drift around a town and
pass an infection on when they get close, while the SEIRD equations run on the
same numbers next to them. Change the disease or the response and watch both
models react, and where they disagree.

**Live:** https://guilyx.github.io/pandemic-dataviz/

## What you can do

- **Pick a scenario.** Free spread, walls (distancing), a deadly strain,
  reinfection, a crowded market, isolation, masks, vaccination. The first four
  are the scenarios from the 2020 terminal version of this repo.
- **Change any parameter.** R0, incubation and infectious periods, fatality
  rate, how many people stay put, mask use and efficacy, how many cases are
  isolated and how fast, vaccination, how long immunity lasts, and population.
- **Compare two runs.** Pin a run, change something, and see peak, timing,
  attack rate and deaths side by side, with the pinned curve overlaid.
- **Reproduce a run.** Every run is seeded. The URL holds the settings and the
  seed, so a link brings back exactly the same outbreak.
- **Read the numbers.** Live R, observed R from the agents, peak, share ever
  infected, deaths, the herd immunity threshold, and a table view of every
  chart.

## The two models

**SEIRD (ODE).** Everyone is perfectly mixed.

```
S' = −β S I / N + ω R        β = R0 / infectious days × interventions
E' =  β S I / N − σ E        σ = 1 / incubation days
I' =  σ E − γ I              γ = 1 / infectious days
R' = (1 − ifr) γ I − ω R     ω = 1 / immunity days (0 = permanent)
D' =  ifr γ I
```

Integrated with fourth-order Runge–Kutta (`src/lib/seird.ts`).

**Agents.** Each person is a particle. A susceptible person within a small
radius of an infectious one is infected at a rate proportional to their relative
speed, calibrated so that one case infects R0 people in an evenly mixed crowd.
People who stay put never meet each other. Masks scale each contact. Isolated cases walk to
a ward. Durations are exponential, like the ODE's (`src/lib/agents.ts`).

Interventions map onto the ODE with the same physics (`transmissionFactor` in
`src/lib/params.ts`), so the two are comparable. They still differ, and that's
the point: agents infect their neighbours, who are often already infected, small
outbreaks can die out by chance, and a market concentrates people in a way the
equations cannot see.

## Develop

```bash
npm install
npm run dev            # http://localhost:5173/pandemic-dataviz/
npm test               # model tests (vitest)
npm run typecheck
npm run build          # GitHub Pages build in dist/
npm run build:preview  # one self-contained HTML file in dist-preview/
```

Tests cover the parts that are easy to get subtly wrong: RK4 conserves the
population, the ODE's attack rate matches the analytic final-size relation
`z = 1 − e^(−R0·z)`, the herd immunity threshold is `1 − 1/R0`, seeded agent
runs are deterministic, and nobody is lost or created.

## Credits

Rebuilt from the original 2020 Python terminal simulation (still in the git
history). Colours follow the Ink & Iris palette from
[guilyx/branding](https://github.com/guilyx/branding). This is a toy for building
intuition, not a forecast.

## License

MIT

# Learning notes: pandemic-dataviz

Built in 2020 as a terminal outbreak simulator (grid, walls, a deadly strain, reinfection), rebuilt
as a side-by-side explorer: an agent-based simulation next to the SEIRD differential equations it
approximates. After reading this you should be able to explain both models, why they disagree, and
the handful of classic algorithms (spatial hashing, RK4, Newton's method, Fisher–Yates) that make
them work.

![The two models side by side for the free-spread scenario: the agent epidemic peaks around day 54, the SEIRD curve around day 35](learning/agents-vs-seird.png)

_A real run (`npm run build && npx vite preview`, seed 42, default free spread). Same R0, same
durations: the agents peak later and lower than the equations, and fewer of them are ever infected._

## Concept map

```mermaid
flowchart LR
  P[Params<br/>R0, durations, interventions] --> TF[transmissionFactor<br/>mean-field of the interventions]
  TF --> ODE[SEIRD ODE<br/>integrated with RK4]
  P --> AG[Agent sim<br/>particles + timers]
  AG --> SH[Spatial hash<br/>neighbour search]
  AG --> RNG[Seeded PRNG<br/>exponential durations]
  ODE --> TH[Herd threshold 1 − 1/R0<br/>final size z = 1 − e^−R0·z]
  AG --> OR[Observed R<br/>sliding window]
  P --> URL[URL hash<br/>reproducible runs]
```

- **Compartment model (SEIRD).** Five numbers and five rates:
  [`derivatives`](../src/lib/seird.ts#L15).
- **Numerical integration.** Classic 4th-order Runge–Kutta at `dt = 0.05` days:
  [`rk4Step`](../src/lib/seird.ts#L32), [`simulateSeird`](../src/lib/seird.ts#L49).
- **Agent-based model.** Struct-of-arrays particles with per-person timers:
  [`AgentSim`](../src/lib/agents.ts#L45), [`step`](../src/lib/agents.ts#L141).
- **Spatial hashing.** Grid buckets of size `radius` so each infectious agent only checks 9 cells:
  [`transmit`](../src/lib/agents.ts#L295).
- **Calibration between models.** The contact rate is set so one case infects R0 others:
  [`agents.ts` L104](../src/lib/agents.ts#L104); interventions share one formula:
  [`transmissionFactor`](../src/lib/params.ts#L58).
- **Closed-form epidemiology.** [`herdImmunityThreshold`](../src/lib/params.ts#L72) and
  [`finalSize`](../src/lib/params.ts#L80) (Newton's method).
- **Reproducibility.** mulberry32 + string seeds in [`rng.ts`](../src/lib/rng.ts); settings in the
  URL hash: [`url.ts`](../src/lib/url.ts#L22).

## Flashcards

<details>
<summary><b>Q:</b> What do S, E, I, R and D stand for, and which rate moves people between them?</summary>

**A:** Susceptible → Exposed (infected, not yet contagious) → Infectious → Recovered or Dead.
`β·S·I/N` moves S to E, `σ = 1/incubation` moves E to I, `γ = 1/infectious period` moves I out,
split `ifr` to D and `1 − ifr` to R. With waning immunity `ω = 1/immunityDays` sends R back to S
([`seird.ts` L6–L29](../src/lib/seird.ts#L6)).

</details>

<details>
<summary><b>Q:</b> Why is β set to <code>R0 × γ</code>?</summary>

**A:** One case stays infectious for `1/γ` days on average and infects `β` people per day in a fully
susceptible crowd, so it infects `β/γ` people in total. That is R0 by definition, hence
`β = R0·γ` (times the intervention factor) on [line 20](../src/lib/seird.ts#L20).

</details>

<details>
<summary><b>Q:</b> Why RK4 instead of a simple Euler step?</summary>

**A:** Euler's error per unit time shrinks like `dt`; RK4's like `dt⁴`. With four derivative
evaluations per step you get curves that conserve the population to integration precision (a test
checks `S+E+I+R+D = N`), without tiny steps. Try `y + h·f(y)` in
[`rk4Step`](../src/lib/seird.ts#L32) and watch the peak shift with `dt`.

</details>

<details>
<summary><b>Q:</b> How does the agent sim avoid checking every pair of people (O(n²))?</summary>

**A:** A uniform grid with cell size = infection radius. Susceptibles are bucketed into cells as
singly linked lists stored in two typed arrays (`heads[cell]`, `next[i]`). Each infectious agent
then scans only its own cell and the 8 around it
([`agents.ts` L298–L341](../src/lib/agents.ts#L298)). Roughly O(n + I·k) per tick, with k the
neighbours per cell.

</details>

<details>
<summary><b>Q:</b> Why only 9 cells? Could an infection be missed?</summary>

**A:** Because the cell side equals the radius `r`. Anyone within distance `r` of you is at most one
cell away on each axis, so the 3×3 block covers the whole disc. Make the cells smaller than `r`
and you would have to scan more rings; make them much larger and each cell holds too many people.

</details>

<details>
<summary><b>Q:</b> How is "infect with probability per contact" made independent of the tick length?</summary>

**A:** It uses a rate, not a fixed probability: `prob = 1 − exp(−rate · rel · mask · dt)`
([L332](../src/lib/agents.ts#L332)). That is the chance a Poisson process with that rate fires
within `dt`. Halve `dt` and you get two chances at roughly half the probability, the same result.

</details>

<details>
<summary><b>Q:</b> Why does relative speed appear in the infection rate?</summary>

**A:** Contacts are modelled like gas particles: the faster two people move past each other, the
more "new neighbours" they sweep through. So two people who both stay put never infect each other
(`rel === 0` skips them). [`transmissionFactor`](../src/lib/params.ts#L58) gives the ODE the same
physics: a mover meets a stationary person at π/4 of the mover–mover rate.

</details>

<details>
<summary><b>Q:</b> Why are durations drawn from an exponential distribution?</summary>

**A:** To match the ODE. A constant outflow rate `γ·I` means each person leaves I with a
memoryless, exponential waiting time of mean `1/γ`. [`exponential`](../src/lib/rng.ts#L16) draws one
by inverse-transform sampling: `−ln(1 − u) · mean` for uniform `u`.

</details>

<details>
<summary><b>Q:</b> In the screenshot, why do the agents peak later and lower than the ODE?</summary>

**A:** The ODE assumes perfect mixing: every infectious person can reach every susceptible. Agents
only infect their neighbours, and those neighbours are often already infected or immune, so
local depletion slows the spread. The model explainer in the app says the same; the calibration
only holds "in an evenly mixed population" ([comment, L38–L44](../src/lib/agents.ts#L38)).

</details>

<details>
<summary><b>Q:</b> What is the herd immunity threshold, and why does the epidemic overshoot it?</summary>

**A:** `1 − 1/R0`: once that share is immune, each case infects fewer than one new person on
average ([`herdImmunityThreshold`](../src/lib/params.ts#L72)). It overshoots because the people
already infectious at that moment keep infecting. With R0 = 3: threshold 67%, final size 94%.

</details>

<details>
<summary><b>Q:</b> How is the final size <code>z = 1 − e^(−R0·z)</code> solved, and why start at 0.99?</summary>

**A:** Newton's method on `f(z) = z − 1 + e^(−R0·z)` ([`finalSize`](../src/lib/params.ts#L80)).
`z = 0` is always a root (no epidemic). Starting near 1 makes Newton converge to the other, useful
root when R0 > 1.

</details>

<details>
<summary><b>Q:</b> How does a shared link reproduce the exact same outbreak?</summary>

**A:** Everything random goes through one mulberry32 stream seeded from the URL
(`seedFrom` turns words into a 32-bit seed with FNV-1a). [`toHash`](../src/lib/url.ts#L22) writes
only the parameters that differ from `DEFAULTS`, plus the seed. Same params + same seed + same
order of `rng()` calls = same run. A test checks determinism.

</details>

<details>
<summary><b>Q:</b> Spot the subtlety: someone infected this tick also loses a tick of incubation. Why?</summary>

**A:** `step()` calls `transmit()` first, which sets `state[j] = E` and a fresh timer, then loops
over everyone and decrements E timers by `dt` ([L144–L151](../src/lib/agents.ts#L144)). The newly
exposed person is already in E, so their incubation is 0.1 day shorter than drawn. Tiny bias, but
the same class of bug as updating a Game of Life board in place. Fix: record new exposures and
apply them after the loop.

</details>

<details>
<summary><b>Q:</b> Open question: should the "Immune … need X%" stat use R0 or the effective R0?</summary>

**A:** [`renderStats`](../src/main.ts#L300) shows `herdImmunityThreshold(params.r0)`, the base R0.
With masks or distancing on, the outbreak already shrinks at `1 − 1/R_eff`. Both readings are
defensible ("immunity needed with no response" vs "with this response"); the label doesn't say
which. Worth deciding.

</details>

<details>
<summary><b>Q:</b> LeetCode-style: which classic problems hide in this code?</summary>

**A:**

- Bucketing points into cells of width `r` is the trick in **LC 220 Contains Duplicate III**.
- Spreading infection on a grid is **LC 994 Rotting Oranges** (multi-source BFS); compare with the
  continuous version here.
- The vaccinate-then-seed order uses Fisher–Yates: **LC 384 Shuffle an Array**
  ([`shuffle`](../src/lib/agents.ts#L389)).
- Newton's method for a root is **LC 69 Sqrt(x)**.
- `observedR` is a time-window average: **LC 346 Moving Average from Data Stream**
  ([L372](../src/lib/agents.ts#L372)).

</details>

<details>
<summary><b>Q:</b> Why typed arrays (<code>Float64Array</code>, <code>Uint8Array</code>) instead of an array of person objects?</summary>

**A:** Struct-of-arrays. Each field is one contiguous block of memory, there is no per-object
allocation, and the hot loops (`moveAll`, `transmit`) walk memory in order. It's the
data-oriented-design trick behind most particle systems and game engines.

</details>

## Try it yourself

1. **Euler vs RK4.** Add an `eulerStep` next to `rk4Step` and a test that compares peak day at
   `dt = 0.5` and `dt = 0.05` for both.
   <details><summary>Hint</summary><code>y.map((v, i) =&gt; v + h * derivatives(p, y)[i])</code>.
   Euler's peak moves visibly with <code>dt</code>; RK4's barely does.</details>

2. **Fix the extra incubation tick.** Make people exposed during `transmit()` skip the timer
   decrement in the same tick, and keep the determinism test green.
   <details><summary>Hint</summary>Collect new exposures in a list (or a <code>Uint8Array</code>
   flag) and apply <code>state = E</code> after the update loop, like double-buffering in Game of
   Life.</details>

3. **Household structure.** Give each agent a home cell they return to every night, and compare the
   attack rate with the free-spread preset.
   <details><summary>Hint</summary>Reuse <code>goTo(i, Move.Home, x, y)</code> once per day
   (<code>tick % ticksPerDay</code>) with a stored home position per agent.</details>

4. **Masks on both sides.** Right now only the infectious person's mask counts. Add the
   susceptible's mask in `transmit()` and in `transmissionFactor`, then check the two models still
   agree.
   <details><summary>Hint</summary>Per contact multiply by <code>(1 − e·m_i)(1 − e·m_j)</code>;
   in the mean field that averages to <code>(1 − maskUse·e)²</code>.</details>

5. **Estimate R0 from data.** Fit R0 to the agent curve by minimising squared error against
   `simulateSeird` over a range of R0 values.
   <details><summary>Hint</summary>A golden-section or plain grid search over 1–6 is enough; the
   error curve is smooth.</details>

## Go deeper

- W. O. Kermack and A. G. McKendrick, "A contribution to the mathematical theory of epidemics",
  _Proc. Royal Society A_, 1927. The original SIR model and the final-size relation.
- Herbert W. Hethcote, "The Mathematics of Infectious Diseases", _SIAM Review_ 42(4), 2000.
- Matt J. Keeling and Pejman Rohani, _Modeling Infectious Diseases in Humans and Animals_,
  Princeton University Press, 2008.
- William H. Press et al., _Numerical Recipes_, the chapter on integration of ordinary
  differential equations (Runge–Kutta).
- Grant Sanderson (3Blue1Brown), "Simulating an epidemic" (2020), an agent-based model in the same
  spirit.

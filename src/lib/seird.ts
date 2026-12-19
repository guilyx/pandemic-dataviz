import { Params, transmissionFactor } from './params';
import { Sample } from './series';

type State = [number, number, number, number, number]; // S E I R D

/**
 * SEIRD with optional waning immunity:
 *   S' = −β S I / N + ω R
 *   E' =  β S I / N − σ E
 *   I' =  σ E − γ I
 *   R' =  (1 − ifr) γ I − ω R
 *   D' =  ifr γ I
 * β = R0 γ × interventions, σ = 1 / incubation, γ = 1 / infectious period.
 */
export function derivatives(p: Params, y: State): State {
  const [S, E, I, R] = y;
  const N = p.population;
  const gamma = 1 / p.infectiousDays;
  const sigma = 1 / p.incubationDays;
  const beta = p.r0 * gamma * transmissionFactor(p);
  const omega = p.immunityDays > 0 ? 1 / p.immunityDays : 0;
  const infection = (beta * S * I) / N;
  return [
    -infection + omega * R,
    infection - sigma * E,
    sigma * E - gamma * I,
    (1 - p.ifr) * gamma * I - omega * R,
    p.ifr * gamma * I,
  ];
}

export function rk4Step(p: Params, y: State, h: number): State {
  const add = (a: State, b: State, k: number): State => a.map((v, i) => v + k * b[i]) as State;
  const k1 = derivatives(p, y);
  const k2 = derivatives(p, add(y, k1, h / 2));
  const k3 = derivatives(p, add(y, k2, h / 2));
  const k4 = derivatives(p, y.map((v, i) => v + h * k3[i]) as State);
  return y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])) as State;
}

export function initialState(p: Params): State {
  const N = p.population;
  const vaccinated = Math.round(N * p.vaccination);
  const I0 = Math.min(p.initialInfected, N - vaccinated);
  return [N - vaccinated - I0, 0, I0, vaccinated, 0];
}

/** Integrate for `p.days` days; returns one sample per `sampleEvery` days. */
export function simulateSeird(
  p: Params,
  opts: { dt?: number; sampleEvery?: number } = {},
): Sample[] {
  const dt = opts.dt ?? 0.05;
  const sampleEvery = opts.sampleEvery ?? 0.5;
  let y = initialState(p);
  const out: Sample[] = [toSample(0, y)];
  const steps = Math.round(p.days / dt);
  const stride = Math.max(1, Math.round(sampleEvery / dt));
  for (let i = 1; i <= steps; i++) {
    y = rk4Step(p, y, dt);
    if (i % stride === 0) out.push(toSample(i * dt, y));
  }
  return out;
}

function toSample(day: number, [S, E, I, R, D]: State): Sample {
  return { day: Math.round(day * 1000) / 1000, S, E, I, R, D };
}

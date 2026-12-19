import { describe, expect, it } from 'vitest';
import { AgentSim } from '../src/lib/agents';
import {
  DEFAULTS,
  effectiveR0,
  finalSize,
  herdImmunityThreshold,
  Params,
  transmissionFactor,
} from '../src/lib/params';
import { mulberry32, seedFrom } from '../src/lib/rng';
import { initialState, rk4Step, simulateSeird } from '../src/lib/seird';

const P = (over: Partial<Params> = {}): Params => ({ ...DEFAULTS, ...over });

describe('herd immunity threshold', () => {
  it('is 1 − 1/R0', () => {
    for (const r0 of [1.5, 2, 3, 5.7, 12])
      expect(herdImmunityThreshold(r0)).toBeCloseTo(1 - 1 / r0, 12);
  });
  it('is 0 when R0 ≤ 1', () => {
    expect(herdImmunityThreshold(1)).toBe(0);
    expect(herdImmunityThreshold(0.4)).toBe(0);
  });
});

describe('final size', () => {
  it('solves z = 1 − exp(−R0 z)', () => {
    for (const r0 of [1.2, 2, 3, 6]) {
      const z = finalSize(r0);
      expect(z).toBeGreaterThan(0);
      expect(Math.abs(z - (1 - Math.exp(-r0 * z)))).toBeLessThan(1e-12);
    }
    expect(finalSize(2)).toBeCloseTo(0.7968, 4);
  });
});

describe('SEIRD ODE (RK4)', () => {
  it('conserves the population to integration precision', () => {
    const p = P({ population: 10_000, ifr: 0.05, immunityDays: 60, days: 365 });
    let y = initialState(p);
    for (let i = 0; i < 365 * 20; i++) {
      y = rk4Step(p, y, 0.05);
      const total = y.reduce((a, b) => a + b, 0);
      expect(Math.abs(total - p.population)).toBeLessThan(1e-6);
    }
  });

  it('matches the analytic final size relation', () => {
    for (const r0 of [1.8, 2.5, 4]) {
      const N = 1_000_000;
      const p = P({ population: N, initialInfected: 1, r0, days: 1500, ifr: 0 });
      const s = simulateSeird(p);
      const end = s[s.length - 1];
      expect(end.E + end.I).toBeLessThan(1);
      const attack = (N - end.S) / N;
      expect(Math.abs(attack - finalSize(r0))).toBeLessThan(2e-3);
    }
  });

  it('uses the effective R0 when interventions are on', () => {
    const p = P({
      population: 1_000_000,
      initialInfected: 1,
      distancing: 0.3,
      maskUse: 0.6,
      days: 2000,
      ifr: 0,
    });
    const s = simulateSeird(p);
    const end = s[s.length - 1];
    expect((p.population - end.S) / p.population).toBeCloseTo(finalSize(effectiveR0(p)), 2);
  });

  it('counts deaths as ifr of everyone who was infected', () => {
    const p = P({ population: 100_000, ifr: 0.02, days: 600 });
    const end = simulateSeird(p).at(-1)!;
    expect(end.D / (end.R + end.D)).toBeCloseTo(0.02, 6);
  });

  it('starts vaccinated people immune', () => {
    const [S, , I, R] = initialState(P({ population: 1000, vaccination: 0.4, initialInfected: 3 }));
    expect(R).toBe(400);
    expect(S).toBe(597);
    expect(I).toBe(3);
  });
});

describe('interventions', () => {
  it('is 1 with nothing in place and falls as each one is added', () => {
    expect(transmissionFactor(P())).toBe(1);
    expect(transmissionFactor(P({ distancing: 1 }))).toBe(0);
    expect(transmissionFactor(P({ maskUse: 1, maskEfficacy: 0.5 }))).toBeCloseTo(0.5, 12);
    expect(transmissionFactor(P({ quarantine: 0.5 }))).toBeLessThan(1);
  });
});

describe('seeded RNG', () => {
  it('repeats for the same seed and differs for another', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    const c = mulberry32(8);
    const xs = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(xs);
    expect(Array.from({ length: 5 }, () => c())).not.toEqual(xs);
  });
  it('accepts numbers and words as seeds', () => {
    expect(seedFrom('42')).toBe(42);
    expect(seedFrom('spring')).toBe(seedFrom('spring'));
    expect(seedFrom('spring')).not.toBe(seedFrom('autumn'));
  });
});

describe('agent simulation', () => {
  const small = P({
    population: 300,
    days: 80,
    market: true,
    quarantine: 0.3,
    maskUse: 0.3,
    distancing: 0.2,
  });

  it('is deterministic for a given seed', () => {
    const a = new AgentSim(small, 1234).run();
    const b = new AgentSim(small, 1234).run();
    expect(b).toEqual(a);
    const c = new AgentSim(small, 999).run();
    expect(c).not.toEqual(a);
  });

  it('never loses or creates people', () => {
    const s = new AgentSim(P({ population: 400, days: 60, ifr: 0.1, immunityDays: 20 }), 5).run();
    for (const x of s) expect(x.S + x.E + x.I + x.R + x.D).toBe(400);
    expect(s.at(-1)!.day).toBe(60);
  });

  it('has nothing to spread when everyone is immune', () => {
    const s = new AgentSim(P({ population: 200, vaccination: 1, initialInfected: 3 }), 1).run();
    expect(s[0].I).toBe(0);
    expect(s.at(-1)!.R).toBe(200);
  });

  it('lands near the model when everyone mixes', () => {
    // Averaged over seeds, the agent attack rate is in the same ballpark as the mean-field one.
    const p = P({ population: 800, r0: 3, days: 150, initialInfected: 8, ifr: 0 });
    let attack = 0;
    const seeds = [1, 2, 3, 4];
    for (const seed of seeds) {
      const end = new AgentSim(p, seed).run().at(-1)!;
      attack += (p.population - end.S) / p.population / seeds.length;
    }
    expect(attack).toBeGreaterThan(0.6);
    expect(attack).toBeLessThan(1);
  });
});

/** Everything both models read. Times are in days, fractions in [0, 1]. */
export interface Params {
  population: number;
  initialInfected: number;
  /** Basic reproduction number with nobody doing anything. */
  r0: number;
  incubationDays: number;
  infectiousDays: number;
  /** Infection fatality rate: share of infections that end in death. */
  ifr: number;
  /** Share of people who stay put (the original repo's walls). */
  distancing: number;
  /** Share of people wearing masks. */
  maskUse: number;
  /** How much a mask cuts transmission per contact. */
  maskEfficacy: number;
  /** Share of infectious people isolated after `quarantineDelay` days. */
  quarantine: number;
  quarantineDelay: number;
  /** Share immune from day zero. */
  vaccination: number;
  /** Mean days of immunity before becoming susceptible again; 0 = forever. */
  immunityDays: number;
  /** Agents only: a central market that everyone visits now and then. */
  market: boolean;
  days: number;
}

export const DEFAULTS: Params = {
  population: 600,
  initialInfected: 3,
  r0: 3,
  incubationDays: 3,
  infectiousDays: 6,
  ifr: 0.01,
  distancing: 0,
  maskUse: 0,
  maskEfficacy: 0.5,
  quarantine: 0,
  quarantineDelay: 1,
  vaccination: 0,
  immunityDays: 0,
  market: false,
  days: 120,
};

/**
 * Mean-field factor by which interventions scale transmission. The agent model
 * uses the same physics, so the two stay comparable:
 * - Contacts happen at a rate proportional to relative speed (two particles
 *   drifting past each other). Two movers meet at the full rate, a mover and a
 *   person staying put at π/4 of it (|v| against the mean |v1 − v2| = 4v/π), and
 *   two people staying put never meet.
 * - Masks scale each contact by (1 − efficacy) for the share who wear them.
 * - Isolating after `delay` days of an exponential infectious period removes the
 *   remaining exp(−delay / T) of the expected infectious time for that share.
 */
export function transmissionFactor(p: Params): number {
  const d = p.distancing;
  const contacts = (1 - d) ** 2 + 2 * d * (1 - d) * (Math.PI / 4);
  const masks = 1 - p.maskUse * p.maskEfficacy;
  const isolation = 1 - p.quarantine * Math.exp(-p.quarantineDelay / p.infectiousDays);
  return contacts * masks * isolation;
}

/** R0 once interventions are in place (before immunity). */
export function effectiveR0(p: Params): number {
  return p.r0 * transmissionFactor(p);
}

/** Share that must be immune for an outbreak to shrink: 1 − 1/R0 (0 when R0 ≤ 1). */
export function herdImmunityThreshold(r0: number): number {
  return r0 <= 1 ? 0 : 1 - 1 / r0;
}

/**
 * Final size of an SIR/SEIR epidemic with permanent immunity: the share z
 * ever infected solves z = 1 − exp(−R0 z). Solved by Newton's method.
 */
export function finalSize(r0: number): number {
  if (r0 <= 1) return 0;
  let z = 0.99;
  for (let i = 0; i < 100; i++) {
    const f = z - 1 + Math.exp(-r0 * z);
    const df = 1 - r0 * Math.exp(-r0 * z);
    const next = z - f / df;
    if (Math.abs(next - z) < 1e-14) return next;
    z = next;
  }
  return z;
}

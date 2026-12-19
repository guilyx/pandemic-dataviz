import { DEFAULTS, Params } from './params';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: Partial<Params>;
}

/**
 * The first four mirror the scenarios in the 2020 terminal version:
 * free spread, walls (social distancing), the high-mortality `pandemic()` run,
 * and cured people catching it again.
 */
export const PRESETS: Preset[] = [
  {
    id: 'free',
    name: 'Free spread',
    note: 'Nobody changes anything. The baseline every other scenario is measured against.',
    params: {},
  },
  {
    id: 'walls',
    name: 'Walls',
    note: 'Half of people stay put, like the walls in the original grid. Fewer contacts, a later and lower peak.',
    params: { distancing: 0.5 },
  },
  {
    id: 'deadly',
    name: 'Deadly strain',
    note: 'More contagious and far more lethal. Watch how deaths track the size of the peak.',
    params: { r0: 3.5, ifr: 0.12, infectiousDays: 7 },
  },
  {
    id: 'waning',
    name: 'Reinfection',
    note: 'Immunity fades after about 40 days, so recovered people become susceptible again and the outbreak keeps returning.',
    params: { immunityDays: 40, days: 240, r0: 2.6 },
  },
  {
    id: 'market',
    name: 'Market day',
    note: 'Everyone visits a crowded market now and then. The equations cannot see it; the agents can.',
    params: { market: true },
  },
  {
    id: 'isolate',
    name: 'Isolation',
    note: 'Seven in ten cases go to an isolation ward after a day of being infectious.',
    params: { quarantine: 0.7, quarantineDelay: 1 },
  },
  {
    id: 'masks',
    name: 'Masks',
    note: 'Eight in ten wear a mask that halves what they pass on.',
    params: { maskUse: 0.8, maskEfficacy: 0.5 },
  },
  {
    id: 'vaccine',
    name: 'Vaccinated',
    note: 'Seven in ten are immune from day zero, just past the herd immunity threshold for R0 = 3.',
    params: { vaccination: 0.7 },
  },
];

export function presetParams(id: string): Params {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0];
  return { ...DEFAULTS, ...p.params };
}

/** The preset these params match exactly, if any. */
export function matchPreset(p: Params): string | null {
  for (const pr of PRESETS) {
    const q = presetParams(pr.id);
    if ((Object.keys(q) as (keyof Params)[]).every((k) => q[k] === p[k])) return pr.id;
  }
  return null;
}

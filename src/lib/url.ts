import { DEFAULTS, Params } from './params';

const SHORT: Record<keyof Params, string> = {
  population: 'n',
  initialInfected: 'i0',
  r0: 'r0',
  incubationDays: 'inc',
  infectiousDays: 'inf',
  ifr: 'ifr',
  distancing: 'dist',
  maskUse: 'mask',
  maskEfficacy: 'meff',
  quarantine: 'iso',
  quarantineDelay: 'isod',
  vaccination: 'vax',
  immunityDays: 'imm',
  market: 'mkt',
  days: 'days',
};

/** Only what differs from the defaults goes in the hash, so links stay short. */
export function toHash(p: Params, seed: string): string {
  const q = new URLSearchParams();
  for (const k of Object.keys(SHORT) as (keyof Params)[]) {
    if (p[k] !== DEFAULTS[k])
      q.set(SHORT[k], String(typeof p[k] === 'boolean' ? Number(p[k]) : p[k]));
  }
  q.set('seed', seed);
  return '#' + q.toString();
}

export function fromHash(hash: string): { params: Params; seed: string | null } {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const params: Params = { ...DEFAULTS };
  for (const k of Object.keys(SHORT) as (keyof Params)[]) {
    const v = q.get(SHORT[k]);
    if (v === null) continue;
    if (typeof DEFAULTS[k] === 'boolean') (params[k] as boolean) = v === '1' || v === 'true';
    else {
      const n = Number(v);
      if (Number.isFinite(n)) (params[k] as number) = n;
    }
  }
  return { params, seed: q.get('seed') };
}

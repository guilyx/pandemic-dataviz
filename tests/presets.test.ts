import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/lib/params';
import { matchPreset, PRESETS, presetParams } from '../src/lib/presets';
import { summarise } from '../src/lib/series';
import { simulateSeird } from '../src/lib/seird';
import { fromHash, toHash } from '../src/lib/url';

describe('presets', () => {
  it('each preset is recognised as itself', () => {
    for (const p of PRESETS) expect(matchPreset(presetParams(p.id))).toBe(p.id);
  });
  it('a tweak makes it custom', () => {
    expect(matchPreset({ ...presetParams('masks'), r0: 4.2 })).toBeNull();
  });
  it('vaccinating past the herd threshold stops the outbreak in the model', () => {
    const p = presetParams('vaccine');
    const sm = summarise(simulateSeird(p), p.population, Math.round(p.vaccination * p.population));
    expect(sm.peakI).toBeLessThanOrEqual(p.initialInfected);
  });
  it('reinfection keeps the disease around', () => {
    const p = presetParams('waning');
    const end = simulateSeird(p).at(-1)!;
    expect(end.I).toBeGreaterThan(1);
  });
});

describe('url state', () => {
  it('round-trips params and seed', () => {
    const p = { ...DEFAULTS, r0: 4.5, market: true, vaccination: 0.25 };
    const back = fromHash(toHash(p, 'spring'));
    expect(back.params).toEqual(p);
    expect(back.seed).toBe('spring');
  });
  it('keeps defaults out of the hash and ignores junk', () => {
    expect(toHash(DEFAULTS, '1')).toBe('#seed=1');
    expect(fromHash('#r0=abc&n=300').params).toEqual({ ...DEFAULTS, population: 300 });
  });
});

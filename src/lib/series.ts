export const COMPARTMENTS = ['S', 'E', 'I', 'R', 'D'] as const;
export type Compartment = (typeof COMPARTMENTS)[number];

/** One sample: counts per compartment at `day`. */
export interface Sample {
  day: number;
  S: number;
  E: number;
  I: number;
  R: number;
  D: number;
}

export interface Summary {
  peakI: number;
  peakDay: number;
  everInfected: number;
  deaths: number;
}

export function summarise(series: Sample[], population: number, vaccinated = 0): Summary {
  let peakI = 0;
  let peakDay = 0;
  for (const s of series) {
    if (s.I > peakI) {
      peakI = s.I;
      peakDay = s.day;
    }
  }
  const last = series[series.length - 1];
  // Everyone not susceptible at the end, minus the vaccinated, was infected at some point
  // (exact when immunity is permanent).
  const everInfected = last ? population - last.S - vaccinated : 0;
  return { peakI, peakDay, everInfected: Math.max(0, everInfected), deaths: last ? last.D : 0 };
}

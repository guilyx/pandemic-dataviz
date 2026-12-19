import { Params } from './params';
import { exponential, mulberry32, Rng } from './rng';
import { Sample } from './series';

export const enum St {
  S = 0,
  E = 1,
  I = 2,
  R = 3,
  D = 4,
}

/** World geometry, in world units. The main area is 4:3; isolation sits to its right. */
export const WORLD = {
  width: 4 / 3,
  height: 1,
  /** Isolation ward: a separate box, only used when quarantine > 0. */
  ward: { x: 4 / 3 + 0.06, w: 0.3 },
  market: { x: 2 / 3, y: 0.5, r: 0.07 },
  radius: 0.018,
  speed: 0.25,
  ticksPerDay: 10,
};

export function worldWidth(p: Params): number {
  return p.quarantine > 0 ? WORLD.ward.x + WORLD.ward.w : WORLD.width;
}

const enum Move {
  Wander = 0,
  ToMarket = 1,
  AtMarket = 2,
  ToWard = 3,
  InWard = 4,
  Home = 5,
}

/**
 * Agent-based SEIRD. Particles drift with a slowly turning heading. A
 * susceptible person within `radius` of an infectious one is infected at a rate
 * proportional to their relative speed, calibrated so that with everyone
 * moving and nothing else in place, one case infects R0 others on average in an
 * evenly mixed population. Durations are exponential, like the ODE's.
 */
export class AgentSim {
  readonly p: Params;
  readonly n: number;
  readonly rng: Rng;
  x: Float64Array;
  y: Float64Array;
  heading: Float64Array;
  speed: Float64Array;
  state: Uint8Array;
  /** Days left in E or I, or of immunity in R. */
  timer: Float64Array;
  /** Days since becoming infectious. */
  age: Float64Array;
  mobile: Uint8Array;
  masked: Uint8Array;
  vaccinated: Uint8Array;
  isolates: Uint8Array;
  move: Uint8Array;
  moveTimer: Float64Array;
  tx: Float64Array;
  ty: Float64Array;
  secondary: Uint16Array;
  day = 0;
  tick = 0;
  series: Sample[] = [];
  /** Secondary-case counts of people who stopped being infectious, with the day they did. */
  finished: { day: number; count: number }[] = [];
  vaccinatedCount = 0;
  over = false;
  private rate: number;
  private dt: number;

  constructor(p: Params, seed: number) {
    this.p = p;
    this.n = p.population;
    this.rng = mulberry32(seed);
    const n = this.n;
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.heading = new Float64Array(n);
    this.speed = new Float64Array(n);
    this.state = new Uint8Array(n);
    this.timer = new Float64Array(n);
    this.age = new Float64Array(n);
    this.mobile = new Uint8Array(n);
    this.masked = new Uint8Array(n);
    this.vaccinated = new Uint8Array(n);
    this.isolates = new Uint8Array(n);
    this.move = new Uint8Array(n);
    this.moveTimer = new Float64Array(n);
    this.tx = new Float64Array(n);
    this.ty = new Float64Array(n);
    this.secondary = new Uint16Array(n);
    this.dt = 1 / WORLD.ticksPerDay;

    const area = WORLD.width * WORLD.height;
    const density = n / area;
    const r = WORLD.radius;
    // R0 = rate × (neighbours inside the radius) × infectious days.
    this.rate = p.r0 / (density * Math.PI * r * r * p.infectiousDays);

    const rng = this.rng;
    for (let i = 0; i < n; i++) {
      this.x[i] = r + rng() * (WORLD.width - 2 * r);
      this.y[i] = r + rng() * (WORLD.height - 2 * r);
      this.heading[i] = rng() * Math.PI * 2;
      this.mobile[i] = rng() >= p.distancing ? 1 : 0;
      this.speed[i] = this.mobile[i] ? WORLD.speed : 0;
      this.masked[i] = rng() < p.maskUse ? 1 : 0;
      this.isolates[i] = rng() < p.quarantine ? 1 : 0;
      this.moveTimer[i] = p.market ? exponential(rng, 4) : Infinity;
    }
    // Vaccinate first, then seed infections among the rest, both chosen at random.
    const order = shuffle(range(n), rng);
    const nVacc = Math.round(n * p.vaccination);
    for (let k = 0; k < nVacc; k++) {
      const i = order[k];
      this.state[i] = St.R;
      this.vaccinated[i] = 1;
      this.timer[i] = p.immunityDays > 0 ? exponential(rng, p.immunityDays) : Infinity;
    }
    this.vaccinatedCount = nVacc;
    for (let k = nVacc; k < Math.min(n, nVacc + p.initialInfected); k++) {
      const i = order[k];
      this.becomeInfectious(i);
    }
    this.record();
  }

  private becomeInfectious(i: number) {
    this.state[i] = St.I;
    this.timer[i] = exponential(this.rng, this.p.infectiousDays);
    this.age[i] = 0;
  }

  /** Advance one tick (1 / ticksPerDay days). */
  step() {
    if (this.over) return;
    const { p, rng, dt, n } = this;
    this.moveAll();
    this.transmit();

    for (let i = 0; i < n; i++) {
      const s = this.state[i];
      if (s === St.E) {
        this.timer[i] -= dt;
        if (this.timer[i] <= 0) this.becomeInfectious(i);
      } else if (s === St.I) {
        this.timer[i] -= dt;
        this.age[i] += dt;
        if (this.isolates[i] && this.move[i] < Move.ToWard && this.age[i] >= p.quarantineDelay) {
          this.goTo(
            i,
            Move.ToWard,
            WORLD.ward.x + 0.02 + rng() * (WORLD.ward.w - 0.04),
            0.02 + rng() * 0.96,
          );
        }
        if (this.timer[i] <= 0) {
          this.finished.push({ day: this.day + dt, count: this.secondary[i] });
          if (rng() < p.ifr) {
            this.state[i] = St.D;
            this.speed[i] = 0;
          } else {
            this.state[i] = St.R;
            this.timer[i] = p.immunityDays > 0 ? exponential(rng, p.immunityDays) : Infinity;
            if (this.move[i] === Move.ToWard || this.move[i] === Move.InWard) {
              this.goTo(
                i,
                Move.Home,
                WORLD.radius + rng() * (WORLD.width - 2 * WORLD.radius),
                0.02 + rng() * 0.96,
              );
            }
          }
        }
      } else if (s === St.R && p.immunityDays > 0) {
        this.timer[i] -= dt;
        if (this.timer[i] <= 0) {
          this.state[i] = St.S;
          this.vaccinated[i] = 0;
          this.secondary[i] = 0;
        }
      }
    }

    this.tick++;
    this.day = this.tick * dt;
    if (this.tick % WORLD.ticksPerDay === 0) this.record();
    let active = 0;
    for (let i = 0; i < n; i++) if (this.state[i] === St.E || this.state[i] === St.I) active++;
    if (active === 0 || this.day >= p.days - 1e-9) {
      this.over = true;
      if (this.tick % WORLD.ticksPerDay !== 0) this.record();
      // Nothing else can change: pad to the horizon so charts line up.
      const last = this.series[this.series.length - 1];
      for (let d = Math.floor(last.day) + 1; d <= p.days; d++)
        this.series.push({ ...last, day: d });
    }
  }

  /** Run to the end (used by tests and the comparison overlay). */
  run(): Sample[] {
    while (!this.over) this.step();
    return this.series;
  }

  private goTo(i: number, mode: Move, x: number, y: number) {
    this.move[i] = mode;
    this.tx[i] = x;
    this.ty[i] = y;
  }

  private moveAll() {
    const { rng, dt, n } = this;
    const r = WORLD.radius;
    const m = WORLD.market;
    for (let i = 0; i < n; i++) {
      if (this.state[i] === St.D) continue;
      const mode = this.move[i];
      if (mode === Move.ToMarket || mode === Move.ToWard || mode === Move.Home) {
        const dx = this.tx[i] - this.x[i];
        const dy = this.ty[i] - this.y[i];
        const dist = Math.hypot(dx, dy);
        const v = (mode === Move.ToMarket ? 1.5 : 4) * WORLD.speed * dt;
        if (dist <= v) {
          this.x[i] = this.tx[i];
          this.y[i] = this.ty[i];
          if (mode === Move.ToMarket) {
            this.move[i] = Move.AtMarket;
            this.moveTimer[i] = 0.3;
          } else {
            this.move[i] = mode === Move.ToWard ? Move.InWard : Move.Wander;
          }
        } else {
          this.x[i] += (dx / dist) * v;
          this.y[i] += (dy / dist) * v;
          this.heading[i] = Math.atan2(dy, dx);
        }
        continue;
      }
      if (mode === Move.AtMarket) {
        this.moveTimer[i] -= dt;
        if (this.moveTimer[i] <= 0) {
          this.move[i] = Move.Wander;
          this.moveTimer[i] = exponential(rng, 4);
        }
      } else if (mode === Move.Wander && this.mobile[i] && this.p.market) {
        this.moveTimer[i] -= dt;
        if (this.moveTimer[i] <= 0) {
          const a = rng() * Math.PI * 2;
          const rr = Math.sqrt(rng()) * m.r * 0.8;
          this.goTo(i, Move.ToMarket, m.x + Math.cos(a) * rr, m.y + Math.sin(a) * rr);
          continue;
        }
      }
      if (!this.mobile[i] && mode !== Move.InWard) continue;
      // Wander: the heading turns a little each tick.
      this.heading[i] += (rng() - 0.5) * 0.8;
      const step = WORLD.speed * dt * (mode === Move.InWard || mode === Move.AtMarket ? 0.3 : 1);
      let nx = this.x[i] + Math.cos(this.heading[i]) * step;
      let ny = this.y[i] + Math.sin(this.heading[i]) * step;
      const [x0, x1, y0, y1] =
        mode === Move.InWard
          ? [WORLD.ward.x + r, WORLD.ward.x + WORLD.ward.w - r, r, WORLD.height - r]
          : mode === Move.AtMarket
            ? [m.x - m.r, m.x + m.r, m.y - m.r, m.y + m.r]
            : [r, WORLD.width - r, r, WORLD.height - r];
      if (nx < x0 || nx > x1) {
        this.heading[i] = Math.PI - this.heading[i];
        nx = Math.min(x1, Math.max(x0, nx));
      }
      if (ny < y0 || ny > y1) {
        this.heading[i] = -this.heading[i];
        ny = Math.min(y1, Math.max(y0, ny));
      }
      this.x[i] = nx;
      this.y[i] = ny;
    }
  }

  /** Effective velocity used for contact rates: zero when staying put. */
  private vel(i: number): [number, number] {
    const mode = this.move[i];
    let s = this.mobile[i] ? WORLD.speed : 0;
    if (mode === Move.ToMarket) s = 1.5 * WORLD.speed;
    else if (mode === Move.AtMarket) s = 0.3 * WORLD.speed;
    return [Math.cos(this.heading[i]) * s, Math.sin(this.heading[i]) * s];
  }

  private transmit() {
    const { n, p, rng, dt } = this;
    const r = WORLD.radius;
    const cell = r;
    const cols = Math.ceil(WORLD.width / cell) + 1;
    const rows = Math.ceil(WORLD.height / cell) + 1;
    const heads = new Int32Array(cols * rows).fill(-1);
    const next = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      if (this.state[i] !== St.S) continue;
      const c = Math.floor(this.x[i] / cell) + Math.floor(this.y[i] / cell) * cols;
      if (c < 0 || c >= heads.length) continue;
      next[i] = heads[c];
      heads[c] = i;
    }
    const vref = (4 / Math.PI) * WORLD.speed;
    const r2 = r * r;
    for (let i = 0; i < n; i++) {
      if (this.state[i] !== St.I) continue;
      const mode = this.move[i];
      if (mode === Move.ToWard || mode === Move.InWard) continue; // isolated
      const [vxi, vyi] = this.vel(i);
      const mask = this.masked[i] ? 1 - p.maskEfficacy : 1;
      const cx = Math.floor(this.x[i] / cell);
      const cy = Math.floor(this.y[i] / cell);
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        if (gy < 0 || gy >= rows) continue;
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          if (gx < 0 || gx >= cols) continue;
          for (let j = heads[gy * cols + gx]; j !== -1; j = next[j]) {
            if (this.state[j] !== St.S) continue;
            const dx = this.x[j] - this.x[i];
            const dy = this.y[j] - this.y[i];
            if (dx * dx + dy * dy > r2) continue;
            const [vxj, vyj] = this.vel(j);
            const rel = Math.hypot(vxi - vxj, vyi - vyj) / vref;
            if (rel === 0) continue;
            const prob = 1 - Math.exp(-this.rate * rel * mask * dt);
            if (rng() < prob) {
              this.state[j] = St.E;
              this.timer[j] = exponential(rng, p.incubationDays);
              this.secondary[i]++;
            }
          }
        }
      }
    }
  }

  counts(): Sample {
    const c = { day: Math.round(this.day * 1000) / 1000, S: 0, E: 0, I: 0, R: 0, D: 0 };
    for (let i = 0; i < this.n; i++) {
      switch (this.state[i]) {
        case St.S:
          c.S++;
          break;
        case St.E:
          c.E++;
          break;
        case St.I:
          c.I++;
          break;
        case St.R:
          c.R++;
          break;
        default:
          c.D++;
      }
    }
    return c;
  }

  private record() {
    this.series.push(this.counts());
  }

  /** Mean secondary cases among people who stopped being infectious in the last `window` days. */
  observedR(window = 7): number | null {
    let sum = 0;
    let k = 0;
    for (let f = this.finished.length - 1; f >= 0; f--) {
      const e = this.finished[f];
      if (e.day < this.day - window) break;
      sum += e.count;
      k++;
    }
    return k >= 5 ? sum / k : null;
  }
}

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

function shuffle<T>(a: T[], rng: Rng): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

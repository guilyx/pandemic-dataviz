import { Compartment, Sample } from '../lib/series';
import { NAMES } from './glyphs';
import { fit, FONT_MONO, FONT_SANS, Palette } from './theme';

/** Bottom to top. This order is the one that clears the CVD checks for adjacent bands in both themes. */
export const STACK: Compartment[] = ['I', 'D', 'E', 'S', 'R'];

export interface StackedOpts {
  series: Sample[];
  population: number;
  days: number;
  pinned?: Sample[] | null;
  hoverDay: number | null;
  pal: Palette;
}

const M = { l: 38, r: 104, t: 8, b: 24 };

export class StackedChart {
  canvas: HTMLCanvasElement;
  private w = 0;
  private h = 0;
  private days = 1;
  onHover: (day: number | null, e: PointerEvent | null) => void = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const move = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (x < M.l || x > this.w - M.r) return this.onHover(null, null);
      const day = ((x - M.l) / (this.w - M.l - M.r)) * this.days;
      this.onHover(Math.max(0, Math.min(this.days, day)), e);
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerdown', move);
    canvas.addEventListener('pointerleave', () => this.onHover(null, null));
  }

  draw(o: StackedOpts) {
    const rect = this.canvas.parentElement!.getBoundingClientRect();
    this.w = rect.width;
    this.h = rect.height;
    this.days = o.days;
    const ctx = fit(this.canvas, this.w, this.h);
    const { pal } = o;
    const pw = this.w - M.l - M.r;
    const ph = this.h - M.t - M.b;
    const X = (d: number) => M.l + (d / o.days) * pw;
    const Y = (share: number) => M.t + (1 - share) * ph;
    ctx.clearRect(0, 0, this.w, this.h);

    // Grid and axes, recessive.
    ctx.font = `11px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const y = Math.round(Y(t)) + 0.5;
      ctx.strokeStyle = t === 0 ? pal.axis : pal.grid;
      ctx.beginPath();
      ctx.moveTo(M.l, y);
      ctx.lineTo(M.l + pw, y);
      ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'right';
      ctx.fillText(`${t * 100}%`, M.l - 6, y);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const step = niceStep(o.days, pw / 70);
    for (let d = 0; d <= o.days + 1e-9; d += step) {
      ctx.fillStyle = pal.muted;
      ctx.fillText(String(d), X(d), M.t + ph + 7);
    }
    ctx.textAlign = 'right';
    ctx.fillText('day', M.l - 12, M.t + ph + 7);

    const s = o.series;
    if (s.length > 1) {
      const N = o.population;
      // Cumulative tops per band.
      const tops: number[][] = STACK.map(() => new Array(s.length));
      for (let k = 0; k < s.length; k++) {
        let acc = 0;
        STACK.forEach((c, b) => {
          acc += s[k][c] / N;
          tops[b][k] = acc;
        });
      }
      STACK.forEach((c, b) => {
        ctx.beginPath();
        for (let k = 0; k < s.length; k++) ctx.lineTo(X(s[k].day), Y(tops[b][k]));
        for (let k = s.length - 1; k >= 0; k--)
          ctx.lineTo(X(s[k].day), Y(b === 0 ? 0 : tops[b - 1][k]));
        ctx.closePath();
        ctx.fillStyle = pal.c[c];
        ctx.fill();
      });
      // 2px surface gap between bands.
      ctx.strokeStyle = pal.raised;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      for (let b = 0; b < STACK.length - 1; b++) {
        ctx.beginPath();
        for (let k = 0; k < s.length; k++) ctx.lineTo(X(s[k].day), Y(tops[b][k]));
        ctx.stroke();
      }

      // Direct labels at the right edge for bands thick enough to hold one.
      const last = s.length - 1;
      const xEnd = X(s[last].day);
      const labels: { c: Compartment; y: number }[] = [];
      STACK.forEach((c, b) => {
        const lo = b === 0 ? 0 : tops[b - 1][last];
        const hi = tops[b][last];
        if ((hi - lo) * ph >= 12) labels.push({ c, y: Y((lo + hi) / 2) });
      });
      ctx.font = `12px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      let prev = -Infinity;
      for (const l of labels.sort((a, b) => b.y - a.y)) {
        const y = Math.min(l.y, prev === -Infinity ? l.y : prev - 14);
        prev = y;
        const share = s[last][l.c] / N;
        ctx.fillStyle = pal.body;
        ctx.fillText(`${NAMES[l.c]} ${pct(share)}`, xEnd + 6, y);
      }
    }

    // Pinned run: its infectious curve as a dashed line, for comparison.
    if (o.pinned && o.pinned.length > 1) {
      const N = o.population;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = pal.heading;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const p of o.pinned) ctx.lineTo(X(p.day), Y(p.I / N));
      ctx.stroke();
      ctx.setLineDash([]);
      const pk = o.pinned.reduce((a, b) => (b.I > a.I ? b : a));
      ctx.fillStyle = pal.heading;
      ctx.font = `11px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      const lx = Math.min(X(pk.day) + 6, M.l + pw - 90);
      ctx.fillText('pinned · infectious', lx, Y(pk.I / N) - 4);
    }

    // Crosshair.
    if (o.hoverDay !== null) {
      const x = Math.round(X(o.hoverDay)) + 0.5;
      ctx.strokeStyle = pal.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, M.t);
      ctx.lineTo(x, M.t + ph);
      ctx.stroke();
    }
  }
}

export function pct(x: number, digits = 0): string {
  if (x > 0 && x < 0.01 && digits === 0) return '<1%';
  return `${(x * 100).toFixed(digits)}%`;
}

export function niceStep(span: number, maxTicks: number): number {
  const raw = span / Math.max(1, maxTicks);
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

/** Sample nearest to `day` (series are daily or half-daily). */
export function at(series: Sample[], day: number): Sample | null {
  if (!series.length) return null;
  let best = series[0];
  for (const s of series) {
    if (Math.abs(s.day - day) < Math.abs(best.day - day)) best = s;
    if (s.day > day + 1) break;
  }
  return Math.abs(best.day - day) <= 1 ? best : null;
}

import { finalSize, herdImmunityThreshold } from '../lib/params';
import { pct } from './stacked';
import { fit, FONT_MONO, FONT_SANS, Palette } from './theme';

const M = { l: 38, r: 104, t: 14, b: 26 };
const MAX = 8;

/** Herd immunity threshold and final size against R0, with the current R0 marked. */
export class R0Chart {
  private w = 0;
  hover: number | null = null;
  onHover: (r0: number | null, e: PointerEvent | null) => void = () => {};

  constructor(public canvas: HTMLCanvasElement) {
    const move = (e: PointerEvent) => {
      const x = e.clientX - canvas.getBoundingClientRect().left;
      const pw = this.w - M.l - M.r;
      if (x < M.l || x > M.l + pw) return this.onHover(null, null);
      this.onHover(1 + ((x - M.l) / pw) * (MAX - 1), e);
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerdown', move);
    canvas.addEventListener('pointerleave', () => this.onHover(null, null));
  }

  draw(r0: number, rEff: number, pal: Palette) {
    const rect = this.canvas.parentElement!.getBoundingClientRect();
    this.w = rect.width;
    const h = rect.height;
    const ctx = fit(this.canvas, this.w, h);
    const pw = this.w - M.l - M.r;
    const ph = h - M.t - M.b;
    const X = (r: number) => M.l + ((r - 1) / (MAX - 1)) * pw;
    const Y = (v: number) => M.t + (1 - v) * ph;
    ctx.clearRect(0, 0, this.w, h);

    ctx.font = `11px ${FONT_MONO}`;
    ctx.lineWidth = 1;
    ctx.textBaseline = 'middle';
    for (const t of [0, 0.5, 1]) {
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
    for (let r = 1; r <= MAX; r++) ctx.fillText(String(r), X(r), M.t + ph + 7);
    ctx.textAlign = 'right';
    ctx.fillText('R0', M.l - 12, M.t + ph + 7);

    const lines: [string, string, (r: number) => number][] = [
      ['Final size', pal.c2, finalSize],
      ['Herd threshold', pal.c1, herdImmunityThreshold],
    ];
    ctx.lineWidth = 2;
    for (const [, color, f] of lines) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (let r = 1; r <= MAX + 1e-9; r += 0.05) ctx.lineTo(X(r), Y(f(r)));
      ctx.stroke();
    }
    // Direct labels at the line ends (they sit well apart at R0 = 8).
    ctx.font = `12px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.body;
    ctx.fillText('Final size', M.l + pw + 6, Y(finalSize(MAX)));
    ctx.fillText('Herd threshold', M.l + pw + 6, Y(herdImmunityThreshold(MAX)) + 4);

    const marker = (r: number, label: string, dashed: boolean) => {
      if (r < 1 || r > MAX) return;
      const x = Math.round(X(r)) + 0.5;
      ctx.strokeStyle = pal.muted;
      ctx.lineWidth = 1;
      ctx.setLineDash(dashed ? [3, 3] : []);
      ctx.beginPath();
      ctx.moveTo(x, M.t);
      ctx.lineTo(x, M.t + ph);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.muted;
      ctx.font = `11px ${FONT_MONO}`;
      ctx.textAlign = x > M.l + pw - 60 ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        label,
        x + (ctx.textAlign === 'right' ? -4 : 4),
        M.t + ph - 4 - (dashed ? 16 : 0),
      );
      for (const [, color, f] of lines) {
        ctx.beginPath();
        ctx.arc(x, Y(f(r)), 4, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = pal.raised;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    };
    marker(r0, `R0 ${r0.toFixed(1)}`, false);
    if (Math.abs(rEff - r0) > 0.05) marker(rEff, `with response ${rEff.toFixed(1)}`, true);
    if (this.hover !== null) {
      const x = Math.round(X(this.hover)) + 0.5;
      ctx.strokeStyle = pal.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, M.t);
      ctx.lineTo(x, M.t + ph);
      ctx.stroke();
    }
  }
}

export function r0Tooltip(r: number): string {
  return `<div class="tt-head">R0 ${r.toFixed(1)}</div>
    <div class="tt-row"><svg viewBox="0 0 10 10"><rect width="10" height="3" y="3.5" fill="var(--c-2)"/></svg><span>Final size</span><b>${pct(finalSize(r))}</b></div>
    <div class="tt-row"><svg viewBox="0 0 10 10"><rect width="10" height="3" y="3.5" fill="var(--c-1)"/></svg><span>Herd threshold</span><b>${pct(herdImmunityThreshold(r))}</b></div>`;
}

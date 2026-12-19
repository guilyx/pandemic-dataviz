import { Compartment } from '../lib/series';

/** Each state has its own shape as well as its colour, so identity never rests on colour alone. */
export const NAMES: Record<Compartment, string> = {
  S: 'Susceptible',
  E: 'Exposed',
  I: 'Infectious',
  R: 'Immune',
  D: 'Died',
};

export function drawGlyph(
  ctx: CanvasRenderingContext2D,
  c: Compartment,
  x: number,
  y: number,
  s: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  switch (c) {
    case 'S':
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'E':
      ctx.lineWidth = Math.max(1.2, s * 0.55);
      ctx.beginPath();
      ctx.arc(x, y, s * 0.9, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'I':
      ctx.beginPath();
      ctx.arc(x, y, s * 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'R':
      ctx.fillRect(x - s * 0.95, y - s * 0.95, s * 1.9, s * 1.9);
      break;
    case 'D':
      ctx.lineWidth = Math.max(1.2, s * 0.5);
      ctx.beginPath();
      ctx.moveTo(x - s, y - s);
      ctx.lineTo(x + s, y + s);
      ctx.moveTo(x + s, y - s);
      ctx.lineTo(x - s, y + s);
      ctx.stroke();
      break;
  }
}

export function glyphSvg(c: Compartment): string {
  const col = `var(--c-${c})`;
  const inner = {
    S: `<circle cx="6" cy="6" r="4" fill="${col}"/>`,
    E: `<circle cx="6" cy="6" r="3.6" fill="none" stroke="${col}" stroke-width="2"/>`,
    I: `<circle cx="6" cy="6" r="5.2" fill="${col}"/>`,
    R: `<rect x="2.2" y="2.2" width="7.6" height="7.6" fill="${col}"/>`,
    D: `<path d="M2.5 2.5 9.5 9.5M9.5 2.5 2.5 9.5" stroke="${col}" stroke-width="2"/>`,
  }[c];
  return `<svg viewBox="0 0 12 12" aria-hidden="true">${inner}</svg>`;
}

export function legendHtml(order: readonly Compartment[]): string {
  return order.map((c) => `<span>${glyphSvg(c)}${NAMES[c]}</span>`).join('');
}

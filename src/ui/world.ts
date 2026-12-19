import { AgentSim, St, WORLD, worldWidth } from '../lib/agents';
import { Compartment } from '../lib/series';
import { drawGlyph } from './glyphs';
import { fit, FONT_MONO, Palette } from './theme';

const KEY: Compartment[] = ['S', 'E', 'I', 'R', 'D'];

export function drawWorld(
  canvas: HTMLCanvasElement,
  sim: AgentSim,
  pal: Palette,
  time: number,
  still: boolean,
) {
  const p = sim.p;
  const ww = worldWidth(p);
  const cssW = canvas.parentElement!.getBoundingClientRect().width;
  const pad = 2;
  const scale = (cssW - pad * 2) / ww;
  const cssH = Math.round(WORLD.height * scale + pad * 2);
  canvas.style.height = `${cssH}px`;
  const ctx = fit(canvas, cssW, cssH);
  ctx.clearRect(0, 0, cssW, cssH);
  const X = (x: number) => pad + x * scale;
  const Y = (y: number) => pad + y * scale;

  // Town.
  ctx.fillStyle = pal.bg;
  roundRect(ctx, X(0), Y(0), WORLD.width * scale, WORLD.height * scale, 8);
  ctx.fill();
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = `11px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  if (p.market) {
    const m = WORLD.market;
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = pal.faint;
    ctx.beginPath();
    ctx.arc(X(m.x), Y(m.y), m.r * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.fillText('market', X(m.x), Y(m.y + m.r) + 4);
  }
  if (p.quarantine > 0) {
    const wd = WORLD.ward;
    ctx.fillStyle = pal.bg;
    roundRect(ctx, X(wd.x), Y(0), wd.w * scale, WORLD.height * scale, 8);
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.faint;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.fillText('isolation', X(wd.x + wd.w / 2), Y(0) + 6);
  }

  const s = Math.max(1.6, Math.min(3.4, scale * 0.0045));
  // Halos first, so they never cover anyone.
  const pulse = still ? 1 : 0.75 + 0.25 * Math.sin(time / 260);
  ctx.globalAlpha = 0.16 * pulse;
  ctx.fillStyle = pal.c.I;
  for (let i = 0; i < sim.n; i++) {
    if (sim.state[i] !== St.I) continue;
    ctx.beginPath();
    ctx.arc(X(sim.x[i]), Y(sim.y[i]), WORLD.radius * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Draw the dead first and fainter, the infectious last and on top.
  for (const st of [St.D, St.R, St.S, St.E, St.I]) {
    const c = KEY[st];
    ctx.globalAlpha = st === St.D ? 0.55 : 1;
    for (let i = 0; i < sim.n; i++) {
      if (sim.state[i] !== st) continue;
      drawGlyph(ctx, c, X(sim.x[i]), Y(sim.y[i]), s, pal.c[c]);
    }
  }
  ctx.globalAlpha = 1;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

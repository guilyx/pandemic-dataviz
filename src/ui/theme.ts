import { Compartment } from '../lib/series';

export interface Palette {
  bg: string;
  raised: string;
  line: string;
  grid: string;
  axis: string;
  heading: string;
  body: string;
  muted: string;
  faint: string;
  accent: string;
  c: Record<Compartment, string>;
  c1: string;
  c2: string;
}

export function palette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return {
    bg: v('--bg'),
    raised: v('--raised'),
    line: v('--line'),
    grid: v('--grid'),
    axis: v('--axis'),
    heading: v('--heading'),
    body: v('--body'),
    muted: v('--muted'),
    faint: v('--faint'),
    accent: v('--accent'),
    c: { S: v('--c-S'), E: v('--c-E'), I: v('--c-I'), R: v('--c-R'), D: v('--c-D') },
    c1: v('--c-1'),
    c2: v('--c-2'),
  };
}

export function isDark(): boolean {
  const t = document.documentElement.dataset.theme;
  if (t === 'dark') return true;
  if (t === 'light') return false;
  return !matchMedia('(prefers-color-scheme: light)').matches;
}

export function toggleTheme(): void {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('pd-theme', next);
  } catch {
    /* storage may be unavailable; the toggle still works for this visit */
  }
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const FONT_SANS = 'Inter, ui-sans-serif, system-ui, sans-serif';
export const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

/** Size a canvas to its CSS box at device pixel ratio; returns a context in CSS pixels. */
export function fit(
  canvas: HTMLCanvasElement,
  cssW: number,
  cssH: number,
): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

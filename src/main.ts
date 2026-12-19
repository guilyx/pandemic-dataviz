import './styles.css';
import { AgentSim } from './lib/agents';
import { effectiveR0, finalSize, herdImmunityThreshold, Params } from './lib/params';
import { matchPreset, PRESETS, presetParams } from './lib/presets';
import { seedFrom } from './lib/rng';
import { COMPARTMENTS, Sample, summarise } from './lib/series';
import { simulateSeird } from './lib/seird';
import { fromHash, toHash } from './lib/url';
import { DISEASE, RESPONSE, RUN, slider, SliderSpec } from './ui/controls';
import { glyphSvg, legendHtml, NAMES } from './ui/glyphs';
import { R0Chart, r0Tooltip } from './ui/r0chart';
import { at, pct, STACK, StackedChart } from './ui/stacked';
import { palette, reducedMotion, toggleTheme } from './ui/theme';
import { drawWorld } from './ui/world';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- state ----------
const fromUrl = fromHash(location.hash);
let params: Params = fromUrl.params;
// A fixed first seed, so the first thing a visitor sees is an outbreak that takes off.
let seed = fromUrl.seed ?? '1';
let sim = new AgentSim(params, seedFrom(seed));
let ode: Sample[] = simulateSeird(params);
let playing = false;
let speed = 6;
let hoverDay: number | null = null;
let pinned: { sim: Sample[]; ode: Sample[]; params: Params; seed: string } | null = null;
let lastFrame = performance.now();
let carry = 0;
let lastRecorded = -1;

// ---------- controls ----------
const fields = new Map<keyof Params, HTMLElement & { set: (v: number) => void }>();
let rebuildTimer = 0;

function setParam(key: keyof Params, value: number | boolean) {
  (params[key] as number | boolean) = value;
  window.clearTimeout(rebuildTimer);
  rebuildTimer = window.setTimeout(rebuild, 90);
}

function addSliders(container: HTMLElement, specs: SliderSpec[]) {
  for (const spec of specs) {
    const el = slider(spec, params[spec.key] as number, (v) => setParam(spec.key, v));
    fields.set(spec.key, el);
    container.append(el);
  }
}
addSliders($('g-disease'), DISEASE);
addSliders($('g-response'), RESPONSE);
{
  const label = document.createElement('label');
  label.className = 'check';
  label.innerHTML = `<input type="checkbox" id="f-market" /> <span>Market everyone visits</span>`;
  const box = label.querySelector('input')!;
  box.checked = params.market;
  box.addEventListener('change', () => setParam('market', box.checked));
  $('g-response').append(label);
}
addSliders($('g-run'), RUN);
{
  const wrap = document.createElement('div');
  wrap.className = 'seed';
  wrap.innerHTML = `<label for="f-seed">Seed <span class="muted small">same seed, same run</span></label>
    <input id="f-seed" type="text" inputmode="text" autocomplete="off" spellcheck="false" />
    <button class="btn" type="button" id="reseed">New seed</button>`;
  $('g-run').append(wrap);
  const input = wrap.querySelector('input')!;
  input.value = seed;
  input.addEventListener('change', () => {
    seed = input.value.trim() || '0';
    rebuild();
  });
  wrap.querySelector('#reseed')!.addEventListener('click', () => {
    seed = String(Math.floor(Math.random() * 1e6));
    input.value = seed;
    rebuild();
  });
}

// Presets as a radio group of chips (arrow keys move between them).
const presetBox = $('presets');
for (const p of PRESETS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.role = 'radio';
  b.dataset.id = p.id;
  b.textContent = p.name;
  b.addEventListener('click', () => applyPreset(p.id));
  presetBox.append(b);
}
presetBox.addEventListener('keydown', (e) => {
  if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
  const chips = [...presetBox.querySelectorAll<HTMLButtonElement>('.chip')];
  const i = chips.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  const next =
    chips[
      (i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : chips.length - 1)) % chips.length
    ];
  next.focus();
  applyPreset(next.dataset.id!);
});

function applyPreset(id: string) {
  params = presetParams(id);
  for (const [k, el] of fields) el.set(params[k] as number);
  ($('f-market') as HTMLInputElement).checked = params.market;
  rebuild();
}

function syncPresetUi() {
  const id = matchPreset(params);
  const chips = presetBox.querySelectorAll<HTMLButtonElement>('.chip');
  chips.forEach((c, i) => {
    const on = c.dataset.id === id;
    c.setAttribute('aria-checked', String(on));
    c.tabIndex = on || (id === null && i === 0) ? 0 : -1;
  });
  const p = PRESETS.find((x) => x.id === id);
  $('preset-note').textContent = p ? p.note : 'Custom: your own mix of settings.';
}

// ---------- rebuild ----------
function rebuild() {
  sim = new AgentSim(params, seedFrom(seed));
  ode = simulateSeird(params);
  lastRecorded = -1;
  carry = 0;
  history.replaceState(null, '', toHash(params, seed));
  syncPresetUi();
  if (sim.over) setPlaying(false);
  renderAll();
}

// ---------- playback ----------
const playBtn = $<HTMLButtonElement>('play');
function setPlaying(on: boolean) {
  if (on && sim.over) {
    sim = new AgentSim(params, seedFrom(seed));
    lastRecorded = -1;
  }
  playing = on;
  playBtn.textContent = on ? 'Pause' : sim.over ? 'Replay' : sim.day > 0 ? 'Resume' : 'Play';
  playBtn.setAttribute('aria-pressed', String(on));
  lastFrame = performance.now();
}
playBtn.addEventListener('click', () => setPlaying(!playing));
$('step').addEventListener('click', () => {
  const target = Math.floor(sim.day) + 1;
  while (!sim.over && sim.day < target - 1e-9) sim.step();
  if (sim.over) setPlaying(false);
  renderAll();
});
$('restart').addEventListener('click', () => {
  sim = new AgentSim(params, seedFrom(seed));
  lastRecorded = -1;
  setPlaying(false);
  renderAll();
});
const speedIn = $<HTMLInputElement>('speed');
const showSpeed = () => {
  speed = Number(speedIn.value);
  $('speed-out').textContent = `${speed} d/s`;
  speedIn.style.setProperty('--fill', `${((speed - 1) / 19) * 100}%`);
};
speedIn.addEventListener('input', showSpeed);
showSpeed();
document.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (e.key === ' ' && !['INPUT', 'BUTTON', 'TEXTAREA', 'SUMMARY'].includes(t.tagName)) {
    e.preventDefault();
    setPlaying(!playing);
  }
});

// ---------- pin / compare ----------
let fullCache: { key: string; series: Sample[] } | null = null;
/** The whole agent run for the current settings, computed once per settings + seed. */
function fullRun(): Sample[] {
  const key = toHash(params, seed);
  if (!fullCache || fullCache.key !== key)
    fullCache = { key, series: new AgentSim(params, seedFrom(seed)).run() };
  return fullCache.series;
}

$('pin').addEventListener('click', () => {
  // Pin the finished run, so the comparison is whole even if this one was paused midway.
  const full = fullRun();
  pinned = { sim: full, ode, params: { ...params }, seed };
  $('unpin').hidden = false;
  renderAll();
});
$('unpin').addEventListener('click', () => {
  pinned = null;
  $('unpin').hidden = true;
  renderAll();
});

// ---------- theme ----------
$('theme').addEventListener('click', () => {
  toggleTheme();
  renderAll();
});
matchMedia('(prefers-color-scheme: light)').addEventListener('change', renderAll);

// ---------- charts ----------
$('world-legend').innerHTML = legendHtml(COMPARTMENTS);
$('chart-legend').innerHTML = legendHtml([...STACK].reverse());
const simChart = new StackedChart($<HTMLCanvasElement>('chart-sim'));
const odeChart = new StackedChart($<HTMLCanvasElement>('chart-ode'));
const r0Chart = new R0Chart($<HTMLCanvasElement>('chart-r0'));
const tooltip = $('tooltip');

function placeTooltip(e: PointerEvent) {
  tooltip.hidden = false;
  const r = tooltip.getBoundingClientRect();
  let x = e.clientX + 14;
  let y = e.clientY + 14;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
  tooltip.style.left = `${Math.max(8, x)}px`;
  tooltip.style.top = `${Math.max(8, y)}px`;
}

function chartHover(day: number | null, e: PointerEvent | null) {
  hoverDay = day;
  if (day === null || !e) {
    tooltip.hidden = true;
  } else {
    const a = at(sim.series, day);
    const m = at(ode, day);
    const N = params.population;
    const d = Math.round(day);
    const cell = (s: Sample | null, c: (typeof COMPARTMENTS)[number]) => (s ? pct(s[c] / N) : '–');
    tooltip.innerHTML =
      `<div class="tt-row"><span></span><span class="tt-head">day ${d}</span><span class="tt-head">agents · ode</span></div>` +
      [...STACK]
        .reverse()
        .map(
          (c) =>
            `<div class="tt-row">${glyphSvg(c)}<span>${NAMES[c]}</span><b>${cell(a, c)} · ${cell(m, c)}</b></div>`,
        )
        .join('');
    placeTooltip(e);
  }
  drawCharts();
}
simChart.onHover = chartHover;
odeChart.onHover = chartHover;
r0Chart.onHover = (r, e) => {
  r0Chart.hover = r;
  if (r === null || !e) tooltip.hidden = true;
  else {
    tooltip.innerHTML = r0Tooltip(r);
    placeTooltip(e);
  }
  r0Chart.draw(params.r0, effectiveR0(params), palette());
};

function drawCharts() {
  const pal = palette();
  const common = { population: params.population, days: params.days, hoverDay, pal };
  simChart.draw({ ...common, series: sim.series, pinned: pinned?.sim });
  odeChart.draw({ ...common, series: ode, pinned: pinned?.ode });
}

// ---------- stats, comparison, explainer, table ----------
function stat(label: string, value: string, sub = '') {
  return `<div><dt>${label}</dt><dd>${value}${sub ? `<small>${sub}</small>` : ''}</dd></div>`;
}

function renderStats() {
  const N = params.population;
  const now = sim.series[sim.series.length - 1] ?? sim.counts();
  const live = sim.counts();
  const rEff = effectiveR0(params);
  const rt = rEff * (live.S / N);
  const obs = sim.observedR();
  const sm = summarise(sim.series, N, sim.vaccinatedCount);
  const immune = (live.R + live.D) / N;
  $('day').textContent = String(Math.floor(sim.day));
  const fizzled =
    sim.over &&
    sm.everInfected <= Math.max(10, params.initialInfected * 3) &&
    effectiveR0(params) > 1;
  $('fizzle').hidden = !fizzled;
  if (fizzled)
    $('fizzle').textContent =
      `It died out by chance on day ${Math.round(sim.day)}: the first cases recovered before passing it on. With R ${effectiveR0(params).toFixed(1)} that happens now and then. Try a new seed.`;
  $('stats').innerHTML = [
    stat('R right now', rt.toFixed(2), obs === null ? 'model' : `seen ${obs.toFixed(2)}`),
    stat('Infectious', pct(live.I / N), `${live.I} people`),
    stat('Peak', pct(sm.peakI / N), sm.peakI ? `day ${Math.round(sm.peakDay)}` : ''),
    stat('Ever infected', pct(sm.everInfected / N), `${sm.everInfected}`),
    stat('Deaths', String(now.D), params.ifr ? `ifr ${(params.ifr * 100).toFixed(1)}%` : ''),
    stat('Immune', pct(immune), `need ${pct(herdImmunityThreshold(params.r0))}`),
  ].join('');
}

function renderCompare() {
  const box = $('compare');
  if (!pinned) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const N = params.population;
  const full = fullRun();
  const a = summarise(full, N, Math.round(params.vaccination * N));
  const b = summarise(
    pinned.sim,
    pinned.params.population,
    Math.round(pinned.params.vaccination * pinned.params.population),
  );
  const NB = pinned.params.population;
  const rows: [string, number, number, (v: number) => string, number][] = [
    ['Peak infectious', a.peakI / N, b.peakI / NB, (v) => pct(v, 1), 100],
    ['Peak day', a.peakDay, b.peakDay, (v) => String(Math.round(v)), 1],
    ['Ever infected', a.everInfected / N, b.everInfected / NB, (v) => pct(v, 1), 100],
    ['Deaths', a.deaths / N, b.deaths / NB, (v) => pct(v, 1), 100],
    ['R0 with response', effectiveR0(params), effectiveR0(pinned.params), (v) => v.toFixed(2), 1],
  ];
  const diff = (Object.keys(params) as (keyof Params)[]).filter(
    (k) => params[k] !== pinned!.params[k],
  );
  const sign = (d: number, scale: number) => {
    const v = d * scale;
    if (Math.abs(v) < 0.05) return '±0';
    return `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(scale === 100 ? 1 : scale === 1 && Math.abs(v) < 10 ? 2 : 0)}${scale === 100 ? ' pts' : ''}`;
  };
  box.innerHTML = `<table><caption class="sr-only">This run against the pinned one, full agent runs</caption>
    <thead><tr><th scope="col">full run</th><th scope="col">this run</th><th scope="col">pinned</th><th scope="col">change</th></tr></thead>
    <tbody>${rows
      .map(
        ([name, x, y, f, sc]) =>
          `<tr><th scope="row">${name}</th><td>${f(x)}</td><td>${f(y)}</td><td>${sign(x - y, sc)}</td></tr>`,
      )
      .join('')}</tbody></table>
    <p class="muted small" style="margin-top:8px">${
      diff.length || seed !== pinned.seed
        ? `Different: ${[...diff, ...(seed !== pinned.seed ? ['seed' as const] : [])].join(', ')}.`
        : 'Same settings and seed as the pinned run.'
    }</p>`;
}

function renderExplainer() {
  const r0 = params.r0;
  const rEff = effectiveR0(params);
  const h = herdImmunityThreshold(r0);
  const z = finalSize(r0);
  const zEff = finalSize(rEff);
  $('r0-text').innerHTML = `
    <p>R0 is how many people one case infects when nobody is immune. Here it's <strong>${r0.toFixed(1)}</strong>.
    Each case only infects the share of contacts that are still susceptible, so the outbreak shrinks once fewer than 1 in ${r0.toFixed(1)} are.</p>
    <code class="formula">herd threshold = 1 − 1/R0 = ${pct(h)}</code>
    <p>It doesn't stop there. The cases already infectious at that moment keep infecting people, so the epidemic overshoots.
    With permanent immunity, the share ever infected solves:</p>
    <code class="formula">z = 1 − e^(−R0·z)  →  z = ${pct(z)}</code>
    <p>${
      Math.abs(rEff - r0) > 0.01
        ? `Your response brings R0 down to <strong>${rEff.toFixed(2)}</strong>, so ${
            rEff <= 1
              ? 'the outbreak cannot take off at all.'
              : `the model expects ${pct(zEff)} to be infected.`
          }`
        : 'Add some response to see how far it moves R0 down this curve.'
    }${params.vaccination > 0 ? ` Vaccinating ${pct(params.vaccination)} ${params.vaccination >= h ? 'clears' : 'falls short of'} the ${pct(h)} threshold.` : ''}</p>`;
  r0Chart.draw(r0, rEff, palette());
}

function renderTable() {
  const N = params.population;
  const rows: string[] = [];
  for (let d = 0; d <= params.days; d += 5) {
    const a = at(sim.series, d);
    const m = at(ode, d);
    const f = (s: Sample | null, c: (typeof COMPARTMENTS)[number]) => (s ? pct(s[c] / N, 1) : '–');
    rows.push(
      `<tr><th scope="row">${d}</th>${COMPARTMENTS.map((c) => `<td>${f(a, c)}</td>`).join('')}${COMPARTMENTS.map(
        (c) => `<td>${f(m, c)}</td>`,
      ).join('')}</tr>`,
    );
  }
  $('table').innerHTML = `<table><thead><tr><th scope="col">day</th>${COMPARTMENTS.map(
    (c) => `<th scope="col">agents ${c}</th>`,
  ).join(
    '',
  )}${COMPARTMENTS.map((c) => `<th scope="col">ode ${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function renderAll() {
  drawWorld(
    $<HTMLCanvasElement>('world'),
    sim,
    palette(),
    performance.now(),
    reducedMotion() || !playing,
  );
  drawCharts();
  renderStats();
  renderCompare();
  renderExplainer();
  renderTable();
  playBtn.textContent = playing ? 'Pause' : sim.over ? 'Replay' : sim.day > 0 ? 'Resume' : 'Play';
}

// ---------- loop ----------
function frame(now: number) {
  const dtSec = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (playing) {
    carry += dtSec * speed * 10;
    let ticks = Math.floor(carry);
    carry -= ticks;
    ticks = Math.min(ticks, 400);
    for (let i = 0; i < ticks && !sim.over; i++) sim.step();
    if (sim.over) setPlaying(false);
    drawWorld($<HTMLCanvasElement>('world'), sim, palette(), now, reducedMotion());
    if (sim.series.length !== lastRecorded) {
      lastRecorded = sim.series.length;
      drawCharts();
      renderStats();
      if (sim.over) {
        renderTable();
        renderAll();
      }
    }
  }
  requestAnimationFrame(frame);
}

new ResizeObserver(() => renderAll()).observe(document.querySelector('main')!);
syncPresetUi();
history.replaceState(null, '', toHash(params, seed));
renderAll();
// Autoplay unless the visitor asked for less motion.
if (!reducedMotion()) setPlaying(true);
requestAnimationFrame(frame);

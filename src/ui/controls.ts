import { Params } from '../lib/params';

export interface SliderSpec {
  key: keyof Params;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  hint?: string;
}

const pctFmt = (v: number) => `${Math.round(v * 100)}%`;
const days = (v: number) => `${v} d`;

export const DISEASE: SliderSpec[] = [
  {
    key: 'r0',
    label: 'R0',
    min: 0.5,
    max: 8,
    step: 0.1,
    format: (v) => v.toFixed(1),
    hint: 'People one case infects when nobody is immune.',
  },
  { key: 'incubationDays', label: 'Incubation', min: 0.5, max: 14, step: 0.5, format: days },
  { key: 'infectiousDays', label: 'Infectious for', min: 1, max: 21, step: 0.5, format: days },
  {
    key: 'ifr',
    label: 'Fatality rate',
    min: 0,
    max: 0.3,
    step: 0.005,
    format: (v) => `${(v * 100).toFixed(1)}%`,
  },
];

export const RESPONSE: SliderSpec[] = [
  { key: 'distancing', label: 'Stay put', min: 0, max: 0.9, step: 0.05, format: pctFmt },
  { key: 'maskUse', label: 'Wear masks', min: 0, max: 1, step: 0.05, format: pctFmt },
  {
    key: 'maskEfficacy',
    label: 'Mask cuts spread by',
    min: 0.1,
    max: 0.9,
    step: 0.05,
    format: pctFmt,
  },
  { key: 'quarantine', label: 'Cases isolated', min: 0, max: 1, step: 0.05, format: pctFmt },
  { key: 'quarantineDelay', label: 'Isolated after', min: 0, max: 5, step: 0.5, format: days },
  { key: 'vaccination', label: 'Vaccinated', min: 0, max: 0.95, step: 0.05, format: pctFmt },
  {
    key: 'immunityDays',
    label: 'Immunity lasts',
    min: 0,
    max: 180,
    step: 5,
    format: (v) => (v === 0 ? 'forever' : `${v} d`),
  },
];

export const RUN: SliderSpec[] = [
  { key: 'population', label: 'People', min: 100, max: 1500, step: 50, format: String },
  { key: 'initialInfected', label: 'Initial cases', min: 1, max: 20, step: 1, format: String },
  { key: 'days', label: 'Days', min: 30, max: 365, step: 5, format: String },
];

export function slider(
  spec: SliderSpec,
  value: number,
  onInput: (v: number) => void,
): HTMLElement & { set(v: number): void } {
  const id = `f-${spec.key}`;
  const wrap = document.createElement('div');
  wrap.className = 'field';
  wrap.innerHTML = `<label for="${id}"></label><output for="${id}" id="${id}-out"></output>
    <input id="${id}" type="range" min="${spec.min}" max="${spec.max}" step="${spec.step}" />
    ${spec.hint ? `<p class="hint" id="${id}-hint"></p>` : ''}`;
  wrap.querySelector('label')!.textContent = spec.label;
  if (spec.hint) wrap.querySelector('.hint')!.textContent = spec.hint;
  const input = wrap.querySelector('input')!;
  const out = wrap.querySelector('output')!;
  if (spec.hint) input.setAttribute('aria-describedby', `${id}-hint`);
  const show = (v: number) => {
    out.textContent = spec.format(v);
    input.setAttribute('aria-valuetext', spec.format(v));
    input.style.setProperty('--fill', `${((v - spec.min) / (spec.max - spec.min)) * 100}%`);
  };
  input.value = String(value);
  show(value);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    show(v);
    onInput(v);
  });
  return Object.assign(wrap, {
    set(v: number) {
      input.value = String(v);
      show(v);
    },
  });
}

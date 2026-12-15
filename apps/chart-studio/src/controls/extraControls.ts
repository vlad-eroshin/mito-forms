import { readFieldValue, writeFieldValue, type InputField, type InputOption } from '@mito-forms/core';
import type { Spec } from '../spec/spec';
import type { Control } from './controls';

/**
 * A control the agent described for its editor: plain data, kept per dataset. It names a place in the
 * spec and the input to edit it with, and nothing else. The app turns it into a mito-forms field
 * with a `dataPath`, so it reads and writes the spec exactly as the built-in declared controls do.
 */
export type ExtraControl = {
  label: string;
  /** Dotted spec path, such as `encoding.size.scale.rangeMax`. */
  path: string;
  type: 'slider' | 'number' | 'switch' | 'select' | 'text';
  min?: number;
  max?: number;
  step?: number;
  options?: { label: string; value: string | number | boolean }[];
};

export const EXTRA_FIELDSET = 'agent';
export const MAX_EXTRA_CONTROLS = 12;

const PATH = /^(mark|encoding|config)(\.[A-Za-z][A-Za-z0-9]*){1,5}$/;
const TYPES = ['slider', 'number', 'switch', 'select', 'text'];
/** What a chart is made of. These stay with the built-in controls, which know what else must change with them. */
const STRUCTURAL = /^(mark\.type|encoding\.[A-Za-z]+\.(field|type|aggregate|bin|timeUnit))$/;

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isScalar = (value: unknown) => ['string', 'number', 'boolean'].includes(typeof value);

/** Check one control the model proposed. Returns the control, cleaned, or why it cannot be shown. */
export function checkExtraControl(candidate: unknown, builtInPaths: string[]): ExtraControl | string {
  const c = (candidate ?? {}) as Record<string, unknown>;
  const label = typeof c.label === 'string' ? c.label.trim() : '';
  const name = label || String(c.path ?? 'a control');
  if (!label || label.length > 40) return `${name}: needs a label of at most 40 characters.`;
  if (typeof c.path !== 'string' || !PATH.test(c.path)) {
    return `${name}: the path must be a dotted path under mark, encoding or config.`;
  }
  if (STRUCTURAL.test(c.path) || builtInPaths.includes(c.path)) {
    return `${name}: ${c.path} belongs to one of the full editor's controls; refer to that control with "use".`;
  }
  if (typeof c.type !== 'string' || !TYPES.includes(c.type)) return `${name}: the type must be one of ${TYPES.join(', ')}.`;
  const control: ExtraControl = { label, path: c.path, type: c.type as ExtraControl['type'] };
  if (control.type === 'slider') {
    if (!isNumber(c.min) || !isNumber(c.max) || c.min >= c.max) return `${name}: a slider needs min below max.`;
    if (c.step !== undefined && (!isNumber(c.step) || c.step <= 0)) return `${name}: step must be a positive number.`;
  }
  if (control.type === 'slider' || control.type === 'number') {
    if (isNumber(c.min)) control.min = c.min;
    if (isNumber(c.max)) control.max = c.max;
    if (isNumber(c.step) && c.step > 0) control.step = c.step;
  }
  if (control.type === 'select') {
    const options = Array.isArray(c.options) ? c.options : [];
    const clean = options.flatMap(o =>
      o && typeof o.label === 'string' && isScalar(o.value) ? [{ label: o.label, value: o.value as string }] : []
    );
    if (clean.length < 2 || clean.length !== options.length || clean.length > 20) {
      return `${name}: a select needs 2 to 20 options, each with a label and a value.`;
    }
    control.options = clean;
  }
  return control;
}

/**
 * One row of the agent editor. The model either points at a control the full editor already has
 * (`use`, by name, which brings that control's own logic and conditions with it) or describes a
 * new one over a spec path.
 */
export type PanelEntry = { use: string } | ExtraControl;
/** A chart worth looking at next: a short label and the request that makes it. */
export type Suggestion = { label: string; prompt: string };
/** Everything the agent editor shows, kept per dataset. */
export type AgentEditorState = { entries: PanelEntry[]; suggestions: Suggestion[] };
export const EMPTY_AGENT_EDITOR: AgentEditorState = { entries: [], suggestions: [] };

export const isUse = (entry: PanelEntry): entry is { use: string } => 'use' in entry;
export const entryName = (entry: PanelEntry) => (isUse(entry) ? entry.use : extraControlName(entry.path));
export const entryLabel = (entry: PanelEntry, builtIn: Control[]) =>
  isUse(entry) ? String(builtIn.find(c => c.name === entry.use)?.field.label ?? entry.use) : entry.label;

/**
 * Check the panel a turn proposed. The model sends the whole panel each time, so the result
 * replaces what was there. Anything that fails a check is left out and named.
 */
export function resolvePanel(
  proposed: unknown,
  builtIn: Control[],
  spec: Spec
): { entries: PanelEntry[]; rejected: string[] } {
  const entries: PanelEntry[] = [];
  const rejected: string[] = [];
  const add = (entry: PanelEntry, label: string) => {
    if (entries.some(e => entryName(e) === entryName(entry))) return;
    if (entries.length >= MAX_EXTRA_CONTROLS) rejected.push(`${label}: the agent editor holds at most ${MAX_EXTRA_CONTROLS} controls.`);
    else entries.push(entry);
  };
  for (const candidate of Array.isArray(proposed) ? proposed : []) {
    const c = (candidate ?? {}) as Record<string, unknown>;
    if (typeof c.use === 'string') {
      if (builtIn.some(b => b.name === c.use)) add({ use: c.use }, c.use);
      else rejected.push(`${c.use}: the full editor has no control by that name.`);
      continue;
    }
    // A described control over a path the full editor already handles becomes that control.
    const same = builtIn.find(b => b.path(spec) === c.path);
    if (same) {
      add({ use: same.name }, same.name);
      continue;
    }
    const checked = checkExtraControl(candidate, []);
    if (typeof checked === 'string') rejected.push(checked);
    else add(checked, checked.label);
  }
  return { entries, rejected };
}

/** Up to three suggestions, each with a label and a request. Anything else is dropped. */
export function checkSuggestions(proposed: unknown): Suggestion[] {
  return (Array.isArray(proposed) ? proposed : [])
    .flatMap(s =>
      s && typeof s.label === 'string' && typeof s.prompt === 'string' && s.label.trim() && s.prompt.trim()
        ? [{ label: s.label.trim().slice(0, 60), prompt: s.prompt.trim().slice(0, 300) }]
        : []
    )
    .slice(0, 3);
}

/** The agent editor's rows as controls, in the model's order, all in one section. */
export function buildPanelControls(entries: PanelEntry[], builtIn: Control[]): Control[] {
  return entries.flatMap(entry => {
    if (!isUse(entry)) return buildExtraControls([entry]);
    const control = builtIn.find(c => c.name === entry.use);
    return control ? [{ ...control, fieldset: EXTRA_FIELDSET }] : [];
  });
}

export const extraControlName = (path: string) => `extra:${path}`;

/**
 * When an added control applies. One under `encoding.<channel>` shows while that channel is in
 * use; the rest always show. The condition comes from the path, never from the model.
 */
function renderFor(path: string): string | undefined {
  const channel = /^encoding\.([A-Za-z]+)\./.exec(path)?.[1];
  return channel ? `_CONTEXT.encoding.${channel}.field || _CONTEXT.encoding.${channel}.aggregate` : undefined;
}

/** The added controls as panel controls: declared fields, each with its `dataPath` in the spec. */
export function buildExtraControls(extras: ExtraControl[]): Control[] {
  return extras.map(extra => {
    const name = extraControlName(extra.path);
    const field: Control['field'] = {
      type: extra.type,
      label: extra.label,
      dataPath: extra.path,
      ...(extra.min !== undefined ? { minValue: extra.min } : {}),
      ...(extra.max !== undefined ? { maxValue: extra.max } : {}),
      ...(extra.step !== undefined ? { step: extra.step } : {}),
      ...(extra.options ? { options: extra.options as InputOption[] } : {}),
      // A slider needs somewhere to stand while the spec holds no value yet.
      ...(extra.type === 'slider' ? { default: extra.min } : {}),
    };
    const full: InputField = { ...field, name };
    return {
      name,
      fieldset: EXTRA_FIELDSET,
      declared: true,
      field,
      render: renderFor(extra.path),
      path: () => extra.path,
      read: (spec: Spec) => readFieldValue(full, spec) ?? null,
      write: (spec: Spec, value) => writeFieldValue(full, spec, value),
    };
  });
}

import { getDataPath, setDataPath } from '@mito-forms/core';
import type { Spec } from '../spec/spec';
import type { Override } from './protocol';

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export type Enforcement = {
  spec: Spec;
  /** Hand-edited paths the model changed without declaring; their values were put back. */
  restored: string[];
  /** Hand-edited paths the model changed and declared; its values stand. */
  overridden: Override[];
};

/**
 * Hold a model's spec to the rule it was given: a value the person set by hand stays as it is
 * unless the model lists the path in `overrides`. Anything changed silently is put back.
 *
 * `locked` paths are put back even when declared. They are choices the person made in the same
 * gesture that started the turn, such as the mark they just switched to.
 */
export function enforceHandEdits(
  current: Spec,
  proposed: Spec,
  editedPaths: string[],
  overrides: Override[],
  locked: string[] = []
): Enforcement {
  const declared = new Map(overrides.map(override => [override.path, override]));
  const restored: string[] = [];
  const overridden: Override[] = [];
  let spec = proposed;

  for (const path of new Set([...locked, ...editedPaths])) {
    const mine = getDataPath(current, path);
    if (same(mine, getDataPath(proposed, path))) continue;
    const override = declared.get(path);
    if (override && !locked.includes(path)) {
      overridden.push(override);
    } else {
      spec = setDataPath(spec, path, mine);
      restored.push(path);
    }
  }
  return { spec, restored, overridden };
}

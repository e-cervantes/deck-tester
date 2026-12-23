import type { GameObject } from '../engine';

export type Stack = { o: GameObject; n: number; ids: number[] };

/** Only interchangeable basic lands share a tile. Preserve battlefield order and every target id. */
export function landStacks(lands: GameObject[], separate: (id: number) => boolean): Stack[] {
  const result: Stack[] = [];
  const groups = new Map<string, Stack>();
  for (const o of lands) {
    const group = o.def.basic && !o.counters && !o.shield && !separate(o.id);
    const key = o.def.name + (o.tapped ? ':tapped' : ':ready');
    const existing = group && groups.get(key);
    if (existing) {
      existing.ids.push(o.id);
      existing.n++;
    } else {
      const stack = { o, n: 1, ids: [o.id] };
      result.push(stack);
      if (group) groups.set(key, stack);
    }
  }
  return result;
}

/** Limit the arc even when a draw spell gives the player a very large hand. */
export function handOffset(index: number, count: number) {
  const half = (count - 1) / 2;
  const t = (index - half) / Math.max(3, half);
  return { angle: t * 9, drop: t * t * 10 };
}

/** Hidden exile cards must not leak names through preview, keyboard focus or image requests. */
export function visibleExile(o: GameObject, viewer: number, stashController?: number) {
  if (o.foretold !== undefined) return o.owner === viewer;
  if (stashController !== undefined) return stashController === viewer || o.impulse?.by === viewer;
  return o.impulse?.by === undefined || o.owner === viewer || o.impulse.by === viewer;
}

/** Keep copies together in first-seen order, without merging their actions or target IDs. */
export function groupCopies(stacks: Stack[]): Stack[] {
  const groups = new Map<string, Stack[]>();
  for (const stack of stacks) {
    const name = stack.o.def.name;
    const copies = groups.get(name);
    if (copies) copies.push(stack);
    else groups.set(name, [stack]);
  }
  return [...groups.values()].flat();
}

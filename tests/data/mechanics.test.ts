import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MARKER, mechanicNames } from '../../scripts/mechanics';

// docs/MECHANICS.md is the guide to every card mechanic and the choice it gives the player.
// Every keyword, effect, trigger event, static ability and activated-ability option must be listed in its generated part.
const guide = readFileSync('docs/MECHANICS.md', 'utf8');
const generated = guide.slice(guide.indexOf(MARKER));
const SECTION = { keywords: '## 7.', effects: '## 8.', triggers: '## 9.', statics: '## 10.', activated: '## 11.' } as const;

describe('card mechanics guide', () => {
  it('has the hand-written contract and the generated reference', () => {
    expect(guide.indexOf(MARKER)).toBeGreaterThan(0);
    for (const h of Object.values(SECTION)) expect(generated).toContain(h);
  });

  it.each(Object.entries(SECTION))('lists every %s (run `npx tsx scripts/mechanics.ts` after adding one)', (group, heading) => {
    const names = mechanicNames()[group as keyof typeof SECTION];
    expect(names.length).toBeGreaterThan(0);
    const start = generated.indexOf(heading);
    const end = generated.indexOf('\n## ', start + heading.length);
    const section = generated.slice(start, end < 0 ? undefined : end);
    const missing = names.filter((n) => !section.includes(`| \`${n}\` |`));
    expect(missing).toEqual([]);
  });

  it('gives every up-to choice kind a row in the hand-written table', () => {
    const types = readFileSync('src/engine/types.ts', 'utf8');
    const kinds = types.match(/what\?: ((?:'[A-Za-z]+'(?: \| )?)+);/)![1]!.match(/'([A-Za-z]+)'/g)!.map((x) => x.slice(1, -1));
    const missing = kinds.filter((k) => !guide.slice(0, guide.indexOf(MARKER)).includes(`\`${k}\``));
    expect(missing).toEqual([]);
  });
});

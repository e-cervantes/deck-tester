import { describe, expect, it } from 'vitest';
import { compileCard, type RawCard } from '../../src/data/compile';
import { creatureStats } from '../../src/engine';
import { act, blankGame, creature, give } from '../helpers/scenario';

const card = (r: Partial<RawCard> & { name: string; type: string; text: string }) => {
  const { def, issues } = compileCard({ types: [r.type.split(' — ')[0]!.split(' ').pop()!], ...r });
  expect(issues).toEqual([]);
  return def;
};

describe('lords and colour anthems from real card text', () => {
  it('Lord of the Accursed pumps other Zombies, tokens included', () => {
    const s = blankGame();
    const lord = give(s, 0, card({ name: 'Lord of the Accursed', type: 'Creature — Zombie', manaCost: '{2}{B}', power: '2', toughness: '3', text: 'Other Zombies you control get +1/+1.' }), 'battlefield');
    const zombie = give(s, 0, creature('Zombie', 2, 2, { typeLine: 'Token Creature — Zombie', colors: ['B'] }), 'battlefield', { token: true });
    const bear = give(s, 0, creature('Bear', 2, 2, { typeLine: 'Creature — Bear' }), 'battlefield');
    const t = act(s, { type: 'PassMain' });
    expect(creatureStats(t, t.objects[zombie]!)).toEqual([3, 3]);
    expect(creatureStats(t, t.objects[lord]!)).toEqual([2, 3]);
    expect(creatureStats(t, t.objects[bear]!)).toEqual([2, 2]);
  });

  it('Bad Moon pumps every black creature, Forsaken Monument your colourless ones', () => {
    const s = blankGame();
    give(s, 0, card({ name: 'Bad Moon', type: 'Enchantment', manaCost: '{1}{B}', text: 'Black creatures get +1/+1.' }), 'battlefield');
    give(s, 0, card({ name: 'Forsaken Monument', type: 'Legendary Artifact', manaCost: '{5}', text: 'Colorless creatures you control get +2/+2.' }), 'battlefield');
    const theirs = give(s, 1, creature('Ghoul', 2, 2, { cost: { generic: 1, B: 1 } }), 'battlefield');
    const golem = give(s, 0, creature('Golem', 3, 3, { cost: { generic: 3 } }), 'battlefield');
    const elf = give(s, 0, creature('Elf', 1, 1, { cost: { generic: 0, G: 1 } }), 'battlefield');
    const t = act(s, { type: 'PassMain' });
    expect(creatureStats(t, t.objects[theirs]!)).toEqual([3, 3]);
    expect(creatureStats(t, t.objects[golem]!)).toEqual([5, 5]);
    expect(creatureStats(t, t.objects[elf]!)).toEqual([1, 1]);
  });

  it('flags lords whose "type" is really a state or card type instead of matching nothing', () => {
    const { def, issues } = compileCard({ name: 'Onslaught', type: 'Enchantment', types: ['Enchantment'], manaCost: '{3}{R}{R}', text: 'Attacking creatures you control have double strike.' });
    expect(issues.join()).toMatch(/not a creature type|unsupported|Attacking/);
    expect(def.flagged).toBeTruthy();
  });
});

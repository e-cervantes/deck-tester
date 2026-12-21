import { describe, expect, it } from 'vitest';
import { compileCard, parseManaCost, type RawCard } from '../../src/data/compile';

const raw = (r: Partial<RawCard> & { name: string; type: string }): RawCard => ({ types: [], ...r });

describe('parseManaCost', () => {
  it('reads generic, coloured, hybrid and X symbols', () => {
    expect(parseManaCost('{2}{W}{W}').cost).toEqual({ generic: 2, W: 2 });
    expect(parseManaCost('{W/U}').approx).toBe(true);
    expect(parseManaCost('{X}{R}').hasX).toBe(true);
    expect(parseManaCost(undefined).cost).toEqual({ generic: 0 });
  });
});

describe('compileCard', () => {
  it('compiles a burn spell', () => {
    const { def, issues } = compileCard(
      raw({ name: 'Lightning Bolt', type: 'Instant', types: ['Instant'], manaCost: '{R}', text: 'Lightning Bolt deals 3 damage to any target.' }),
    );
    expect(issues).toEqual([]);
    expect(def.spell).toEqual({ target: 'any', effects: [{ k: 'damage', n: 3 }] });
  });

  it('compiles keyword creatures and ignores reminder text', () => {
    const { def, issues } = compileCard(
      raw({
        name: 'Serra Angel',
        type: 'Creature — Angel',
        types: ['Creature'],
        manaCost: '{3}{W}{W}',
        power: '4',
        toughness: '4',
        text: 'Flying, vigilance',
        keywords: ['Flying', 'Vigilance'],
      }),
    );
    expect(issues).toEqual([]);
    expect(def.keywords).toEqual(['flying', 'vigilance']);
    expect([def.power, def.toughness]).toEqual([4, 4]);
  });

  it('compiles triggers, using the card name and "this creature" wording', () => {
    const a = compileCard(
      raw({ name: 'Elvish Visionary', type: 'Creature — Elf', types: ['Creature'], manaCost: '{1}{G}', power: '1', toughness: '1', text: 'When Elvish Visionary enters, draw a card.' }),
    );
    const b = compileCard(
      raw({ name: 'Elvish Visionary', type: 'Creature — Elf', types: ['Creature'], manaCost: '{1}{G}', power: '1', toughness: '1', text: 'When this creature enters, draw a card.' }),
    );
    expect(a.issues).toEqual([]);
    expect(a.def.triggers).toEqual(b.def.triggers);
    expect(a.def.triggers?.[0]).toEqual({ on: 'etb', effects: [{ k: 'draw', n: 1 }] });
  });

  it('compiles mana abilities, tapped lands and basic land types', () => {
    const elf = compileCard(raw({ name: 'Llanowar Elves', type: 'Creature — Elf', types: ['Creature'], manaCost: '{G}', power: '1', toughness: '1', text: '{T}: Add {G}.' }));
    expect(elf.def.mana).toEqual({ colors: ['G'], amount: 1 });
    const gate = compileCard(raw({ name: 'Azorius Guildgate', type: 'Land — Gate', types: ['Land'], text: 'Azorius Guildgate enters tapped.\n{T}: Add {W} or {U}.' }));
    expect(gate.issues).toEqual([]);
    expect(gate.def.entersTapped).toBe(true);
    expect(gate.def.mana?.colors).toEqual(['W', 'U']);
    const forest = compileCard(raw({ name: 'Forest', type: 'Basic Land — Forest', types: ['Land'], supertypes: ['Basic'], subtypes: ['Forest'], text: '({T}: Add {G}.)' }));
    expect(forest.def.mana?.colors).toEqual(['G']);
    expect(forest.def.basic).toBe(true);
  });

  it('compiles tokens, treasure, ramp and sacrifice fetch abilities', () => {
    const tok = compileCard(raw({ name: 'Raise the Alarm', type: 'Instant', types: ['Instant'], manaCost: '{1}{W}', text: 'Create two 1/1 white Soldier creature tokens.' }));
    expect(tok.def.spell?.effects).toEqual([{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Soldier' }]);
    const tre = compileCard(raw({ name: 'Pirate', type: 'Instant', types: ['Instant'], manaCost: '{1}', text: 'Create a Treasure token.' }));
    expect(tre.def.spell?.effects).toEqual([{ k: 'treasure', n: 1 }]);
    const wilds = compileCard(raw({ name: 'Evolving Wilds', type: 'Land', types: ['Land'], text: '{T}, Sacrifice Evolving Wilds: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.' }));
    expect(wilds.issues).toEqual([]);
    expect(wilds.def.activated?.[0]).toMatchObject({ tap: true, sacrifice: true });
    expect(wilds.def.mana).toBeUndefined();
  });

  it('flags unknown text and still returns a playable body (vanilla fallback)', () => {
    const { def, issues } = compileCard(
      raw({
        name: 'Mystery Dragon',
        type: 'Creature — Dragon',
        types: ['Creature'],
        manaCost: '{4}{R}{R}',
        power: '5',
        toughness: '5',
        text: 'Flying\nWhenever Mystery Dragon deals combat damage to a player, banana the quux.',
        keywords: ['Flying'],
      }),
    );
    expect(issues).toHaveLength(1);
    expect(def.flagged).toContain('banana');
    expect(def.keywords).toEqual(['flying']);
    expect([def.power, def.toughness]).toEqual([5, 5]);
  });

  it('flags planeswalkers, auras, X costs and variable power instead of crashing', () => {
    expect(compileCard(raw({ name: 'Jace', type: 'Legendary Planeswalker — Jace', types: ['Planeswalker'], manaCost: '{2}{U}{U}', text: '+1: Scry 1.' })).def.flagged).toBeTruthy();
    expect(compileCard(raw({ name: 'Fireball', type: 'Sorcery', types: ['Sorcery'], manaCost: '{X}{R}', text: 'Fireball deals X damage to any target.' })).def.flagged).toBeTruthy();
    expect(compileCard(raw({ name: 'Tarmogoyf', type: 'Creature', types: ['Creature'], manaCost: '{1}{G}', power: '*', toughness: '1+*', text: '' })).def.flagged).toBeTruthy();
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { cloneState, legalActions, manaActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, blankGame, creature, give, giveLands, resolveAll } from '../helpers/scenario';

// Nonbasic lands on the fully supported precons (docs/MECHANICS.md, section 3, "Lands").
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const activations = (s: GameState, id: number) => legalActions(s).filter((a) => a.type === 'Activate' && a.id === id);
const play = (s: GameState, id: number) => act(s, legalActions(s).find((a) => a.type === 'PlayLand' && a.id === id) as Action);
/** A creature of `subtype` with "{R}: Draw a card." */
const drawer = (name: string, subtype: string): CardDef =>
  ({ ...creature(name, 1, 1), typeLine: `Creature — ${subtype}`, activated: [{ tap: false, mana: { generic: 0, R: 1 }, effects: [{ k: 'draw', n: 1 }] }] }) as CardDef;

describe('lands', () => {
  it('Command Beacon puts the commander from the command zone into its owner\'s hand', () => {
    const cmd = { ...creature('Captain', 3, 3), legendary: true, cost: { generic: 5 } };
    let s = blankGame({ commanders: [cmd] });
    const beacon = give(s, 0, card('Command Beacon'), 'battlefield');
    const c = s.players[0]!.command[0]!;
    s = resolveAll(act(s, activations(s, beacon)[0]!));
    expect(s.players[0]!.hand).toContain(c);
    expect(s.players[0]!.command).not.toContain(c);
    expect(s.players[0]!.graveyard).toContain(beacon);
  });

  it("Avengers Tower's coloured mana pays a Hero's ability, not another creature's", () => {
    const s = blankGame();
    give(s, 0, card('Avengers Tower'), 'battlefield');
    const hero = give(s, 0, drawer('Hero', 'Hero'), 'battlefield');
    const ogre = give(s, 0, drawer('Ogre', 'Ogre'), 'battlefield');
    expect(activations(s, hero)).toHaveLength(1);
    expect(activations(s, ogre)).toHaveLength(0);
    const t = resolveAll(act(cloneState(s), activations(s, hero)[0]!));
    expect(t.players[0]!.hand).toHaveLength(1);
  });

  it("Villainous Hideout pays a Villain's ability", () => {
    const s = blankGame();
    give(s, 0, card('Villainous Hideout'), 'battlefield');
    const villain = give(s, 0, drawer('Villain', 'Villain'), 'battlefield');
    expect(activations(s, villain)).toHaveLength(1);
  });

  it("Secluded Courtyard pays an ability of the chosen type; Unclaimed Territory and Haven pay only spells", () => {
    const s = blankGame();
    const court = give(s, 0, card('Secluded Courtyard'), 'battlefield');
    s.objects[court]!.chosen = 'Elf';
    const elf = give(s, 0, drawer('Elf', 'Elf'), 'battlefield');
    expect(activations(s, elf)).toHaveLength(1);

    const t = blankGame();
    const terr = give(t, 0, card('Unclaimed Territory'), 'battlefield');
    t.objects[terr]!.chosen = 'Elf';
    give(t, 0, card('Haven of the Spirit Dragon'), 'battlefield');
    const elf2 = give(t, 0, drawer('Elf', 'Elf'), 'battlefield');
    const dragon = give(t, 0, drawer('Dragon', 'Dragon'), 'battlefield');
    expect(activations(t, elf2)).toHaveLength(0);
    expect(activations(t, dragon)).toHaveLength(0);
    const spell = give(t, 0, { ...creature('Elf Spell', 1, 1), typeLine: 'Creature — Elf', cost: { generic: 0, R: 1 } });
    expect(legalActions(t).some((a) => a.type === 'Cast' && a.id === spell)).toBe(true);
  });

  it('a pain land taps by hand for {C} without damage, and for a colour with 1 damage', () => {
    const s = blankGame();
    const reef = give(s, 0, card('Shivan Reef'), 'battlefield');
    const options = manaActions(s, 0).filter((a) => a.type === 'TapMana' && a.id === reef).map((a) => (a as { color: string }).color);
    expect(options.sort()).toEqual(['C', 'R', 'U']);
    const c = act(cloneState(s), { type: 'TapMana', id: reef, color: 'C' });
    expect(c.players[0]!.life).toBe(40);
    const r = act(cloneState(s), { type: 'TapMana', id: reef, color: 'R' });
    expect(r.players[0]!.life).toBe(39);
  });

  it('entry conditions: check, battle, fast, slow and snarl lands', () => {
    const entered = (name: string, field: string[], hand: string[] = []) => {
      let s = blankGame();
      for (const b of field) give(s, 0, card(b), 'battlefield');
      for (const b of hand) give(s, 0, card(b));
      const id = give(s, 0, card(name));
      s = play(s, id);
      return s.objects[id]!.tapped ? 'tapped' : 'untapped';
    };
    expect(entered('Clifftop Retreat', ['Island'])).toBe('tapped');
    expect(entered('Clifftop Retreat', ['Mountain'])).toBe('untapped');
    expect(entered('Canopy Vista', ['Forest'])).toBe('tapped');
    expect(entered('Canopy Vista', ['Forest', 'Plains'])).toBe('untapped');
    expect(entered('Razorverge Thicket', ['Forest', 'Forest'])).toBe('untapped');
    expect(entered('Razorverge Thicket', ['Forest', 'Forest', 'Forest'])).toBe('tapped');
    expect(entered('Rockfall Vale', ['Forest'])).toBe('tapped');
    expect(entered('Rockfall Vale', ['Forest', 'Forest'])).toBe('untapped');
    expect(entered('Furycalm Snarl', [], ['Mountain'])).toBe('untapped');
    expect(entered('Furycalm Snarl', [], ['Island'])).toBe('tapped');
    expect(entered('Sea of Clouds', [])).toBe('untapped');
  });

  it('a Landscape finds only its three basic types', () => {
    let s = blankGame();
    for (const b of ['Forest', 'Swamp', 'Island']) give(s, 0, card(b), 'library');
    giveLands(s, 0, []);
    const land = give(s, 0, card('Tranquil Landscape'), 'battlefield');
    s = act(s, activations(s, land)[0]!);
    for (let n = 0; n < 10 && s.stack.length && !s.searchAsks.length; n++) s = act(s, { type: 'PassPriority' });
    const names = legalActions(s).filter((a) => a.type === 'SearchChoice').map((a) => (a as { name?: string }).name);
    expect(names).toContain('Forest');
    expect(names).toContain('Island');
    expect(names).not.toContain('Swamp');
  });
});

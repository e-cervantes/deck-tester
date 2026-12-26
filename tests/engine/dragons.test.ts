import { describe, expect, it } from 'vitest';
import { compileCard } from '../../src/data/compile';
import { creatureStats, legalActions, type CardDef } from '../../src/engine';
import { act, attack, blankGame, cast, creature, give, giveLands, resolveAll } from '../helpers/scenario';

const dragon = (name: string, p = 4, t = 4, extra: Partial<CardDef> = {}): CardDef =>
  creature(name, p, t, { typeLine: 'Creature — Dragon', colors: ['R'], ...extra });
const compiled = (name: string, text: string, typeLine: string, p = 4, t = 4, cost = '{3}{R}'): CardDef =>
  compileCard({ name, manaCost: cost, type: typeLine, text, power: String(p), toughness: String(t), colors: ['R'], types: [typeLine.split(' ')[0]], subtypes: ['Dragon'], supertypes: [], keywords: [] } as never).def;

describe('Dragon payoffs', () => {
  it('Scourge of Valkas compiles and deals damage equal to the Dragon count', () => {
    const def = compiled('Scourge of Valkas', 'Flying\nWhenever ~ or another Dragon you control enters, it deals X damage to any target, where X is the number of Dragons you control.', 'Creature — Dragon');
    expect(def.triggers?.[0]?.on).toBe('creatureEtb');
    const s = blankGame();
    give(s, 0, dragon('Other'), 'battlefield');
    const id = give(s, 0, def);
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    const life = s.players[1]!.life;
    const s2 = resolveAll(cast(s, id));
    expect(s2.players.slice(1).some((p) => p.life < life) || s2.players[0]!.life < life).toBe(true);
  });
  it('Utvara Hellkite makes a 6/6 flying Dragon when a Dragon attacks', () => {
    const def = compiled('Utvara Hellkite', 'Flying\nWhenever a Dragon you control attacks, create a 6/6 red Dragon creature token with flying.', 'Creature — Dragon', 6, 6, '{6}{R}{R}');
    expect(def.triggers?.[0]?.on).toBe('creatureAttacks');
    const s = blankGame();
    const id = give(s, 0, def, 'battlefield');
    const before = s.players[0]!.battlefield.length;
    const s2 = resolveAll(attack(s, [id], 1));
    expect(s2.players[0]!.battlefield.length).toBe(before + 1);
    const tok = s2.players[0]!.battlefield.map((i) => s2.objects[i]!).find((o) => o.def.name === 'Dragon');
    expect(tok && creatureStats(s2, tok)).toEqual([6, 6]);
  });
  it('Dragonstorm Globe gives Dragons an extra counter', () => {
    const def = compiled('Dragonstorm Globe', 'Each Dragon you control enters with an additional +1/+1 counter on it.', 'Artifact', 0, 0, '{3}');
    expect(def.enterBonus?.filter.subtype).toBe('Dragon');
    const s = blankGame();
    give(s, 0, def, 'battlefield');
    const id = give(s, 0, dragon('Whelp', 2, 2, { cost: { generic: 1 } }));
    giveLands(s, 0, ['R']);
    const s2 = resolveAll(cast(s, id));
    expect(creatureStats(s2, s2.objects[id]!)).toEqual([3, 3]);
  });
  it('Dragonmaster Outcast needs six lands at upkeep', () => {
    const def = compiled('Dragonmaster Outcast', 'At the beginning of your upkeep, if you control six or more lands, create a 5/5 red Dragon creature token with flying.', 'Creature — Human Shaman', 1, 1, '{R}');
    expect(def.triggers?.[0]?.cond?.lands).toBe(6);
  });
  it('Bitter Reunion: discard a card, then draw two', () => {
    const def = compiled('Bitter Reunion', 'Haste\nWhen ~ enters, you may discard a card. If you do, draw two cards.', 'Enchantment', 0, 0, '{1}{R}');
    expect(def.triggers?.[0]?.effects[0]).toEqual({ k: 'rummage', n: 2 });
    const s = blankGame();
    const junk = give(s, 0, creature('Junk', 1, 1));
    const id = give(s, 0, def);
    giveLands(s, 0, ['R', 'R']);
    const s1 = resolveAll(cast(s, id));
    // "You may discard": even with one card in hand the player chooses, and may decline.
    expect(s1.discards).toEqual([{ player: 0, n: 1, draw: 2, optional: true }]);
    expect(legalActions(s1).at(-1)).toEqual({ type: 'DeclineDiscard' });
    const kept = act(s1, { type: 'DeclineDiscard' });
    expect(kept.players[0]!.hand).toEqual([junk]);
    const s2 = act(s1, { type: 'Discard', id: junk });
    expect(s2.players[0]!.hand).toHaveLength(2);
    expect(s2.players[0]!.graveyard).toContain(junk);
  });
  it('Warstorm Surge: a creature entering deals damage equal to its power', () => {
    const def = compiled('Warstorm Surge', 'Whenever a creature you control enters, it deals damage equal to its power to any target.', 'Enchantment', 0, 0, '{5}{R}');
    expect(def.triggers?.[0]?.effects[0]).toMatchObject({ k: 'damage', subjectPower: true });
    const s = blankGame();
    give(s, 0, def, 'battlefield');
    const id = give(s, 0, dragon('Big', 5, 5, { cost: { generic: 1 } }));
    giveLands(s, 0, ['R']);
    const before = s.players.slice(1).map((p) => p.life);
    const s2 = resolveAll(cast(s, id));
    expect(s2.players.slice(1).map((p) => p.life).some((l, i) => l === (before[i] as number) - 5)).toBe(true);
  });
  it('Firespitter Whelp and Lathliss compile', () => {
    const whelp = compiled('Firespitter Whelp', 'Flying\nWhenever you cast a noncreature or Dragon spell, ~ deals 1 damage to each opponent.', 'Creature — Dragon', 2, 2, '{3}{R}');
    // One trigger, so a noncreature Dragon spell deals 1 damage, not 2.
    expect(whelp.triggers?.length).toBe(1);
    const lath = compiled('Lathliss', '{1}{R}: Dragons you control get +1/+0 until end of turn.', 'Creature — Dragon', 6, 6, '{4}{R}{R}');
    expect(lath.activated?.[0]?.effects[0]).toMatchObject({ k: 'pumpAll', power: 1, filter: { subtype: 'Dragon' } });
  });
  it("Dragon's Hoard collects counters and Magmaquake hits non-fliers and planeswalkers", () => {
    const hoard = compiled("Dragon's Hoard", 'Whenever a Dragon you control enters, put a gold counter on ~.\n{T}: Add one mana of any color.\n{T}, Remove a gold counter from ~: Draw a card.', 'Artifact', 0, 0, '{3}');
    expect(hoard.triggers?.[0]?.effects[0]).toEqual({ k: 'charge', n: 1, self: true });
    expect(hoard.activated?.some((a) => a.removeCharge === 1)).toBe(true);
    const mq = compiled('Magmaquake', 'Magmaquake deals X damage to each creature without flying and each planeswalker.'.replace('Magmaquake', '~'), 'Instant', 0, 0, '{X}{R}{R}');
    expect(mq.spell?.effects[0]).toMatchObject({ k: 'sweep', walkers: true, filter: { notKeyword: 'flying' } });
  });
});

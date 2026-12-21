import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { legalActions, manaAvailable, type Action, type CardDef } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, resolveAll, withActivated } from '../helpers/scenario';

// Choices the player makes instead of the engine: crew, trigger targets, the creature that bites.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => lib[name] as CardDef;

describe('player choices', () => {
  it('Fleshbag Marauder: each player with more than one creature chooses which to sacrifice', () => {
    let s = blankGame();
    const big = give(s, 0, creature('Big', 5, 5), 'battlefield');
    const small = give(s, 0, creature('Small', 1, 1), 'battlefield');
    const lone = give(s, 1, creature('Lone', 2, 2), 'battlefield');
    const b1 = give(s, 2, creature('Bot A', 4, 4), 'battlefield');
    const b2 = give(s, 2, creature('Bot B', 1, 1), 'battlefield');
    const bag = give(s, 0, card('Fleshbag Marauder'), 'hand');
    giveLands(s, 0, ['B', 'B', 'B']);
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === bag));
    while (!s.sacrifices.length) s = act(s, { type: 'PassPriority' });
    // Seat 1 had no choice: its only creature went at once. Seats 0 and 2 choose.
    expect(s.players[1]!.graveyard).toContain(lone);
    expect(s.sacrifices.map((x) => x.player)).toEqual([0, 2]);
    expect(s.decider).toBe(0);
    const options = legalActions(s).map((x) => (x as { id: number }).id);
    expect(new Set(options)).toEqual(new Set([big, small, bag]));
    s = act(s, { type: 'SacrificeChoice', id: big });
    expect(s.players[0]!.graveyard).toContain(big);
    expect(s.players[0]!.battlefield).toContain(small);
    // The bot takes the engine's pick (its least valuable creature) first in the list.
    expect(s.decider).toBe(2);
    s = act(s, legalActions(s)[0] as Action);
    expect(s.players[2]!.graveyard).toContain(b2);
    expect(s.players[2]!.battlefield).toContain(b1);
    expect(s.sacrifices).toEqual([]);
  });

  it('Crew offers each set of creatures that is enough, and taps the chosen ones', () => {
    let s = blankGame();
    const vehicle = give(s, 0, withActivated({ ...creature('Cart', 4, 4), vehicle: true }, [{ tap: false, crew: 3, effects: [{ k: 'crew' }] }]), 'battlefield');
    const big = give(s, 0, creature('Big', 3, 3), 'battlefield');
    const a = give(s, 0, creature('A', 2, 2), 'battlefield');
    const b = give(s, 0, creature('B', 1, 1), 'battlefield');
    const crews = legalActions(s).filter((x): x is Extract<Action, { type: 'Activate' }> => x.type === 'Activate' && x.id === vehicle).map((x) => [...x.crew!].sort());
    expect(crews).toContainEqual([big]);
    expect(crews).toContainEqual([a, b].sort());
    s = resolveAll(act(s, find(s, (x) => x.type === 'Activate' && x.id === vehicle && x.crew?.length === 2)));
    expect(s.objects[a]!.tapped && s.objects[b]!.tapped).toBe(true);
    expect(s.objects[big]!.tapped).toBe(false);
  });

  it("Scrapshooter's trigger lets its controller pick which opposing artifact or enchantment to destroy", () => {
    let s = blankGame();
    const ring = give(s, 1, card('Sol Ring'), 'battlefield');
    const ench = give(s, 2, { id: 'E', name: 'Ench', type: 'enchantment', cost: { generic: 3 }, power: 0, toughness: 0 }, 'battlefield');
    const mine = give(s, 0, card('Sol Ring'), 'battlefield');
    const shooter = give(s, 0, card('Scrapshooter'), 'hand');
    giveLands(s, 0, ['G', 'G', 'G']);
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === shooter && x.gift === true));
    while (!s.targetAsks.length) s = act(s, { type: 'PassPriority' });
    const options = legalActions(s).filter((x): x is Extract<Action, { type: 'ChooseTarget' }> => x.type === 'ChooseTarget').map((x) => (x.target as { id: number }).id);
    expect(new Set(options)).toEqual(new Set([ring, ench]));
    expect(options).not.toContain(mine);
    s = resolveAll(act(s, find(s, (x) => x.type === 'ChooseTarget' && (x.target as { id: number }).id === ench)));
    expect(s.players[2]!.graveyard).toContain(ench);
    expect(s.players[1]!.battlefield).toContain(ring);
  });

  it('Bite Down: you choose your creature that deals the damage, and a planeswalker can be the target', () => {
    let s = blankGame();
    const small = give(s, 0, creature('Small', 2, 2), 'battlefield');
    const big = give(s, 0, creature('Big', 5, 5), 'battlefield');
    const walker = give(s, 1, { id: 'PW', name: 'Walker', type: 'planeswalker', cost: { generic: 4 }, power: 0, toughness: 0, loyalty: 5 }, 'battlefield');
    const foe = give(s, 1, creature('Foe', 2, 2), 'battlefield');
    const bite = give(s, 0, card('Bite Down'), 'hand');
    giveLands(s, 0, ['G', 'G']);
    const opts = legalActions(s).filter((x): x is Extract<Action, { type: 'Cast' }> => x.type === 'Cast' && x.id === bite);
    expect(opts.some((x) => (x.target as { id: number }).id === walker)).toBe(true);
    expect(new Set(opts.map((x) => x.with))).toEqual(new Set([small, big]));
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === bite && x.with === small && (x.target as { id: number }).id === foe)));
    expect(s.players[1]!.graveyard).toContain(foe);
    let w = blankGame();
    give(w, 0, creature('Big', 5, 5), 'battlefield');
    const pw = give(w, 1, { id: 'PW', name: 'Walker', type: 'planeswalker', cost: { generic: 4 }, power: 0, toughness: 0, loyalty: 5 }, 'battlefield');
    const b2 = give(w, 0, card('Bite Down'), 'hand');
    giveLands(w, 0, ['G', 'G']);
    w = resolveAll(act(w, find(w, (x) => x.type === 'Cast' && x.id === b2 && (x.target as { id: number }).id === pw)));
    expect(w.players[1]!.graveyard).toContain(pw);
  });

  it('manaAvailable counts untapped mana by colour', () => {
    const s = blankGame();
    giveLands(s, 0, ['G', 'G', 'W']);
    give(s, 0, card('Sol Ring'), 'battlefield');
    const m = manaAvailable(s, 0);
    expect(m.total).toBe(5);
    expect(m.colors).toEqual({ G: 2, W: 1, C: 2 });
  });
});

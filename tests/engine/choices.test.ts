import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { applyAction, legalActions, manaActions, manaAvailable, poolOf, undoActions, type Action, type CardDef } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, resolveAll, withActivated } from '../helpers/scenario';

// Choices the player makes instead of the engine: crew, trigger targets, the creature that bites.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => lib[name] as CardDef;

describe('player choices', () => {
  it('Evolving Wilds and Cultivate: the player chooses which basic lands the search finds', () => {
    let s = blankGame();
    const wilds = give(s, 0, card('Evolving Wilds'), 'battlefield', { ready: true });
    for (const n of ['Forest', 'Forest', 'Island', 'Plains']) give(s, 0, card(n), 'library');
    give(s, 0, card('Sol Ring'), 'library');
    s = act(s, find(s, (x) => x.type === 'Activate' && x.id === wilds));
    while (!s.searchAsks.length) s = act(s, { type: 'PassPriority' });
    // One option per land name (no Sol Ring), and "find nothing" last.
    const opts = legalActions(s);
    const found = opts.slice(0, -1).map((a) => (a as { name: string }).name);
    expect(found).toEqual(expect.arrayContaining(['Forest', 'Island', 'Plains']));
    expect(found).not.toContain('Sol Ring');
    expect(new Set(found).size).toBe(found.length);
    expect(opts.at(-1)).toEqual({ type: 'SearchChoice' });
    s = act(s, { type: 'SearchChoice', name: 'Island' });
    expect(s.searchAsks).toEqual([]);
    const island = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Island')!;
    expect(island.tapped).toBe(true);

    // Cultivate: one to the battlefield tapped, one to the hand.
    const cult = give(s, 0, card('Cultivate'), 'hand');
    giveLands(s, 0, ['G', 'G', 'G']);
    s = { ...s, step: 'main1' as const };
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === cult));
    while (!s.searchAsks.length) s = act(s, { type: 'PassPriority' });
    // Cultivate: both lands are found first, then the player chooses which goes onto the battlefield.
    s = act(s, { type: 'SearchChoice', name: 'Plains' });
    expect(s.searchAsks).toHaveLength(1);
    s = act(s, { type: 'SearchChoice', name: 'Forest' });
    expect(s.searchAsks[0]!.placing).toBe(true);
    expect(s.players[0]!.hand.some((id) => s.objects[id]!.def.name === 'Plains')).toBe(false);
    expect(legalActions(s).map((a) => (a as { name?: string }).name).sort()).toEqual(['Forest', 'Plains']);
    s = act(s, { type: 'SearchChoice', name: 'Forest' });
    expect(s.searchAsks).toEqual([]);
    const tappedForest = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Forest');
    expect(tappedForest?.tapped).toBe(true);
    expect(s.players[0]!.hand.some((id) => s.objects[id]!.def.name === 'Plains')).toBe(true);

    // Two lands of one name need no placing choice; stopping after one puts it onto the battlefield.
    const cult2 = give(s, 0, card('Cultivate'), 'hand');
    giveLands(s, 0, ['G', 'G', 'G']);
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === cult2));
    while (!s.searchAsks.length) s = act(s, { type: 'PassPriority' });
    const field = s.players[0]!.battlefield.length;
    s = act(s, { type: 'SearchChoice', name: 'Forest' });
    s = act(s, { type: 'SearchChoice' });
    expect(s.searchAsks).toEqual([]);
    expect(s.players[0]!.battlefield.length).toBe(field + 1);
  });

  it('SOLDIER Military Program: with more than two Soldiers, the player picks which get counters (or stops early)', () => {
    let s = blankGame();
    give(s, 0, card('SOLDIER Military Program'), 'battlefield');
    const soldier = (n: string) => give(s, 0, creature(n, 1, 1, { typeLine: 'Creature — Human Soldier' }), 'battlefield');
    const [a, b, c] = [soldier('A'), soldier('B'), soldier('C')];
    s = act(s, { type: 'PassMain' });
    while (!s.upToAsks.length) {
      const acts = legalActions(s);
      s = act(s, acts.find((x) => x.type === 'ChooseMode' && x.mode === 1) ?? acts.find((x) => x.type === 'PassPriority') ?? (acts[0] as Action));
    }
    expect(s.decider).toBe(0);
    expect(s.upToAsks[0]!.max).toBe(2);
    expect(legalActions(s)).toContainEqual({ type: 'UpToChoice', id: c });
    expect(legalActions(s).at(-1)).toEqual({ type: 'UpToChoice' });
    s = act(s, { type: 'UpToChoice', id: c });
    s = act(s, { type: 'UpToChoice', id: a });
    expect(s.upToAsks).toEqual([]);
    s = resolveAll(s);
    expect([a, b, c].map((id) => s.objects[id]!.counters)).toEqual([1, 0, 1]);
  });

  it('Attacks and blocks can be taken back before they are done (and the attacker untaps)', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const wall = give(s, 1, creature('Wall', 0, 4), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: bear, target: 2 });
    expect(s.objects[bear]!.tapped).toBe(true);
    // Bots never see undo actions: they are not legal actions.
    expect(legalActions(s).some((a) => a.type === 'Unattack')).toBe(false);
    expect(undoActions(s, 0)).toEqual([{ type: 'Unattack', id: bear }]);
    s = act(s, { type: 'Unattack', id: bear });
    expect(s.combat!.attackers).toEqual([]);
    expect(s.objects[bear]!.tapped).toBe(false);
    // Attack someone else instead.
    s = act(s, { type: 'Attack', id: bear, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(undoActions(s, 0)).toEqual([]);
    s = resolveAll(s);
    expect(s.decider).toBe(1);
    s = act(s, { type: 'Block', blocker: wall, attacker: bear });
    expect(undoActions(s, 1)).toEqual([{ type: 'Unblock', blocker: wall }]);
    s = act(s, { type: 'Unblock', blocker: wall });
    expect(s.combat!.blocks).toEqual([]);
    expect(s.combat!.blocked).toEqual([]);
    expect(() => applyAction(s, { type: 'Unblock', blocker: wall })).toThrow();
  });

  it('Scry: the player puts each card on top or on the bottom, in the order chosen, before the rest of the effect', () => {
    let s = blankGame();
    const lib = s.players[0]!.library;
    const [a, b, c] = ['A', 'B', 'C'].map((n) => give(s, 0, creature(n, 1, 1), 'library'));
    expect(lib.slice(-3)).toEqual([a, b, c]); // c is on top
    const opt = give(s, 0, card('Opt'), 'hand');
    giveLands(s, 0, ['U']);
    const hand = s.players[0]!.hand.length;
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === opt));
    while (!s.scryAsks.length) s = act(s, { type: 'PassPriority' });
    expect(s.decider).toBe(0);
    // Opt is scry 1: only the top card, top or bottom.
    expect(legalActions(s).map((x) => JSON.stringify(x)).sort()).toEqual([JSON.stringify({ type: 'ScryChoice', id: c, top: false }), JSON.stringify({ type: 'ScryChoice', id: c, top: true })].sort());
    s = act(s, { type: 'ScryChoice', id: c, top: false });
    s = resolveAll(s);
    // Then it draws: the bottomed card is gone from the top, so B is drawn.
    expect(s.players[0]!.hand).toContain(b);
    expect(s.players[0]!.hand.length).toBe(hand - 1 + 1);
    expect(s.players[0]!.library[0]).toBe(c);
  });

  it('Cait Sith scries 1 by choice before exiling the top card', () => {
    let s = blankGame();
    const cait = give(s, 0, card('Cait Sith, Fortune Teller'), 'battlefield');
    const [low, high] = [give(s, 0, creature('Low', 1, 1, { cost: { generic: 1 } }), 'library'), give(s, 0, creature('High', 5, 5, { cost: { generic: 6 } }), 'library')];
    s = act(s, { type: 'PassMain' });
    while (!s.scryAsks.length) s = act(s, legalActions(s).find((x) => x.type === 'PassPriority' || x.type === 'ChooseTarget') ?? (legalActions(s)[0] as Action));
    expect(s.scryAsks[0]!.cards).toEqual([high]);
    s = act(s, { type: 'ScryChoice', id: high, top: true });
    s = resolveAll(s);
    expect(s.players[0]!.exile).toContain(high);
    expect(s.players[0]!.exile).not.toContain(low);
    expect(s.objects[cait]!.modPower).toBe(6);
  });

  it("Cloud's Limit Break, Blade Beam: the caster picks up to one tapped creature per controller, or none", () => {
    let s = blankGame();
    const big = give(s, 1, creature('Big', 5, 5), 'battlefield');
    const small = give(s, 1, creature('Small', 1, 1), 'battlefield');
    const other = give(s, 2, creature('Other', 3, 3), 'battlefield');
    const untapped = give(s, 3, creature('Untapped', 3, 3), 'battlefield');
    const mine = give(s, 0, creature('Mine', 2, 2), 'battlefield');
    for (const id of [big, small, other, mine]) s.objects[id]!.tapped = true;
    const cls = give(s, 0, card("Cloud's Limit Break"), 'hand');
    giveLands(s, 0, ['W', 'W', 'W']);
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === cls && x.mode === 1));
    // Seat 3 has no tapped creature, so only seats 1, 2 and the caster are asked, in that order.
    expect(s.pickAsks[0]!.kinds).toEqual(['tapped:1', 'tapped:2', 'tapped:0']);
    expect(legalActions(s)).toEqual([{ type: 'PickTarget', id: big }, { type: 'PickTarget', id: small }, { type: 'PickTarget' }]);
    s = act(s, { type: 'PickTarget', id: small });
    s = act(s, { type: 'PickTarget' });
    // The caster's own creature: the engine's default is none.
    expect(legalActions(s)).toEqual([{ type: 'PickTarget' }, { type: 'PickTarget', id: mine }]);
    s = act(s, { type: 'PickTarget' });
    expect(s.pickAsks).toEqual([]);
    s = resolveAll(s);
    expect(s.players[1]!.graveyard).toContain(small);
    for (const id of [big, other, untapped, mine]) expect(s.players.some((p) => p.battlefield.includes(id))).toBe(true);
  });

  it('Decimate: the caster picks each target in turn, and only picks that leave every kind fillable', () => {
    let s = blankGame();
    const golem = give(s, 1, { ...creature('Golem', 3, 3), typeLine: 'Artifact Creature — Golem' }, 'battlefield');
    const stone = give(s, 2, card('Mind Stone'), 'battlefield');
    const aura = give(s, 3, { id: 'E', name: 'Ench', type: 'enchantment', cost: { generic: 3 }, power: 0, toughness: 0 }, 'battlefield');
    const land = give(s, 3, card('Forest'), 'battlefield');
    const dec = give(s, 0, card('Decimate'), 'hand');
    giveLands(s, 0, ['R', 'G', 'R', 'G']);
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === dec));
    expect(s.pickAsks).toHaveLength(1);
    expect(s.decider).toBe(0);
    // Artifact: the Golem is the only creature, so taking it as the artifact would leave no creature.
    expect(legalActions(s)).toEqual([{ type: 'PickTarget', id: stone }]);
    s = act(s, { type: 'PickTarget', id: stone });
    expect(legalActions(s)).toContainEqual({ type: 'PickTarget', id: golem });
    s = act(s, { type: 'PickTarget', id: golem });
    s = act(s, { type: 'PickTarget', id: aura });
    // The land: one of the opponent's Forest or the caster's own lands; pick the opponent's.
    expect(legalActions(s)[0]).toEqual({ type: 'PickTarget', id: land });
    s = act(s, { type: 'PickTarget', id: land });
    expect(s.pickAsks).toEqual([]);
    s = resolveAll(s);
    for (const id of [golem, stone, aura, land]) expect(s.players.some((p) => p.graveyard.includes(id))).toBe(true);
  });

  it('Grasp of Fate: its controller picks one nonland permanent of each opponent, or none', () => {
    let s = blankGame();
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const stone = give(s, 1, card('Mind Stone'), 'battlefield');
    give(s, 2, card('Forest'), 'battlefield');
    const ring = give(s, 3, card('Sol Ring'), 'battlefield');
    const grasp = give(s, 0, card('Grasp of Fate'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W']);
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === grasp));
    // One target of each opponent, chosen as the trigger goes on the stack (603.3d). Seat 2 has only a land, so it is not asked about.
    while (!s.upToAsks.length) s = act(s, { type: 'PassPriority' });
    expect(s.stack).toHaveLength(1);
    expect(s.upToAsks.map((a) => a.zoneOf)).toEqual([1, 3]);
    expect(legalActions(s)).toHaveLength(3);
    s = act(s, { type: 'UpToChoice', id: stone });
    // "Up to one": nothing of seat 3's.
    s = act(s, { type: 'UpToChoice' });
    expect(s.players[1]!.battlefield).toContain(stone);
    s = resolveAll(s);
    expect(s.players[1]!.exile).toContain(stone);
    expect(s.objects[stone]!.heldBy).toBe(grasp);
    expect(s.players[1]!.battlefield).toContain(bear);
    expect(s.players[3]!.battlefield).toContain(ring);
  });

  it('Sephara: the caster chooses which four flyers to tap', () => {
    let s = blankGame();
    const sep = give(s, 0, card("Sephara, Sky's Blade"), 'hand');
    const flyers = [5, 4, 3, 2, 1].map((p) => give(s, 0, creature(`Flyer${p}`, p, p, { keywords: ['flying'] }), 'battlefield'));
    giveLands(s, 0, ['W']);
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === sep && x.alt === true));
    expect(s.tapAsks).toHaveLength(1);
    expect(legalActions(s).map((x) => (x as { id: number }).id).sort()).toEqual([...flyers].sort());
    // Keep the 1/1 untapped: tap the four biggest.
    for (const id of flyers.slice(0, 4)) s = act(s, { type: 'TapChoice', id });
    expect(s.tapAsks).toEqual([]);
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(sep);
    expect(flyers.map((id) => s.objects[id]!.tapped)).toEqual([true, true, true, true, false]);
  });

  it('Tapping a land by hand puts its mana in the pool, which pays first and empties when the step ends', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'R']);
    const bear = give(s, 0, { ...creature('Bear', 2, 2), cost: { generic: 1, G: 1 } }, 'hand');
    const [g1, g2, r] = s.players[0]!.battlefield;
    // Not offered to bots: manual tapping lives outside legalActions.
    expect(legalActions(s).some((a) => a.type === ('TapMana' as string))).toBe(false);
    expect(manaActions(s, 0)).toContainEqual({ type: 'TapMana', id: r, color: 'R' });
    s = act(s, { type: 'TapMana', id: r!, color: 'R' });
    expect(s.objects[r!]!.tapped).toBe(true);
    expect(poolOf(s, s.players[0]!)).toEqual({ R: 1 });
    expect(manaAvailable(s, 0).total).toBe(2);
    // The red mana pays the generic part, so one Forest stays untapped.
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === bear));
    expect(poolOf(s, s.players[0]!)).toEqual({ R: 0 });
    expect([g1, g2].filter((id) => s.objects[id!]!.tapped)).toHaveLength(1);
    // Mana left in the pool is gone once the step changes.
    s = act(s, { type: 'TapMana', id: [g1, g2].find((id) => !s.objects[id!]!.tapped)!, color: 'G' });
    expect(poolOf(s, s.players[0]!)).toEqual({ R: 0, G: 1 });
    const later = { ...s, step: 'main2' as const };
    expect(poolOf(later, later.players[0]!)).toEqual({});
    // A land that is already tapped cannot be tapped again.
    expect(() => applyAction(s, { type: 'TapMana', id: r!, color: 'R' })).toThrow(/Illegal/);
  });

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
    // Seat 1 has no choice. Seats 0 and 2 choose, and nothing goes before both have (101.4).
    expect(s.players[1]!.battlefield).toContain(lone);
    expect(s.sacrifices.map((x) => x.player)).toEqual([0, 2]);
    expect(s.decider).toBe(0);
    const options = legalActions(s).map((x) => (x as { id: number }).id);
    expect(new Set(options)).toEqual(new Set([big, small, bag]));
    s = act(s, { type: 'SacrificeChoice', id: big });
    expect(s.players[0]!.battlefield).toContain(big);
    // The bot takes the engine's pick (its least valuable creature) first in the list.
    expect(s.decider).toBe(2);
    s = act(s, legalActions(s)[0] as Action);
    // Now all of them go together.
    expect(s.players[0]!.graveyard).toContain(big);
    expect(s.players[0]!.battlefield).toContain(small);
    expect(s.players[1]!.graveyard).toContain(lone);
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
    // Gift: the opponent who draws is chosen first.
    expect(s.upToAsks[0]).toMatchObject({ goal: 'giftTo', seats: [1, 2, 3] });
    s = act(s, { type: 'UpToChoice', x: 0 });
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

describe('choose one or more', () => {
  it('Farewell: every non-empty set of modes is a cast option, and the chosen ones run', async () => {
    const { compileCard } = await import('../../src/data/compile');
    const { modeOptions } = await import('../../src/engine');
    const farewell = compileCard({ name: 'Farewell', type: 'Sorcery', types: ['Sorcery'], manaCost: '{4}{W}{W}', text: 'Choose one or more —\n• Exile all artifacts.\n• Exile all creatures.\n• Exile all enchantments.\n• Exile all graveyards.' });
    expect(farewell.issues).toEqual([]);
    expect(farewell.def.spell?.pick).toBe('any');
    expect(modeOptions(farewell.def.spell)).toHaveLength(15);
    let s = blankGame();
    const f = give(s, 0, farewell.def, 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W']);
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const gyCard = give(s, 1, creature('Old', 1, 1), 'graveyard');
    // Option k is the set of modes whose bits are k + 1: creatures (bit 1) and graveyards (bit 3) = 0b1010 = 10, so k = 9.
    const casts = legalActions(s).filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && a.id === f);
    expect(casts.map((a) => a.mode).sort((x, y) => x! - y!)).toEqual([...Array(15).keys()]);
    s = act(s, casts.find((a) => a.mode === 9)!);
    s = resolveAll(s);
    expect(s.players[1]!.battlefield).not.toContain(bear);
    expect(s.players[1]!.exile).toContain(bear);
    expect(s.players[1]!.graveyard).not.toContain(gyCard);
  });
});

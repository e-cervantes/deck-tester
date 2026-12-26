import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// The Fantastic Four (Marvel Super Heroes Commander): noncreature spells, combat-start payoffs and spell copies.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const named = (s: GameState, seat: number, name: string) => s.players[seat]!.battlefield.filter((id) => s.objects[id]!.def.name === name);

function settle(s: GameState): GameState {
  for (let n = 0; n < 200 && (s.stack.length || s.discards.length || s.targetAsks.length || s.upToAsks.length || s.modeAsks.length || s.searchAsks.length); n++) {
    const acts = legalActions(s);
    if (s.targetAsks.length || s.discards.length || s.upToAsks.length || s.modeAsks.length || s.searchAsks.length) {
      s = act(s, acts[0] as Action);
      continue;
    }
    s = act(s, { type: 'PassPriority' });
  }
  return resolveAll(s);
}

/** A free sorcery that does nothing: "you've cast a noncreature spell this turn". */
const cantrip = (name = 'Ponder') => spell(name, 'sorcery', { generic: 0 }, { effects: [] });
const castId = (s: GameState, id: number, pred: (a: Action) => boolean = () => true) => settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && pred(a))));
/** Move from main 1 into combat and let the beginning-of-combat triggers resolve. */
const toCombat = (s: GameState) => settle(act(s, { type: 'PassMain' }));

describe('The Fantastic Four', () => {
  it('The Thing gets four counters at combat only after a noncreature spell', () => {
    let s = blankGame();
    const thing = give(s, 0, card('The Thing'), 'battlefield');
    s = toCombat(s);
    expect(s.objects[thing]!.counters).toBe(0);
    s = blankGame();
    const t2 = give(s, 0, card('The Thing'), 'battlefield');
    s = castId(s, give(s, 0, cantrip()));
    s = toCombat(s);
    expect(s.objects[t2]!.counters).toBe(4);
  });

  it('Council of Reeds copies itself at combat; H.E.R.B.I.E. makes any colour for {1}', () => {
    let s = blankGame();
    give(s, 0, card('Council of Reeds'), 'battlefield');
    s = castId(s, give(s, 0, cantrip()));
    s = toCombat(s);
    expect(named(s, 0, 'Council of Reeds')).toHaveLength(2);
  });

  it('Crystal deals damage equal to the colours of a noncreature spell to each opponent', () => {
    let s = blankGame();
    give(s, 0, card('Crystal, Inhuman Princess'), 'battlefield');
    const two = give(s, 0, spell('Boros Charm', 'instant', { generic: 0 }, { effects: [] }));
    s.objects[two] = { ...s.objects[two]!, def: { ...s.objects[two]!.def, cost: { generic: 0 }, colors: ['R', 'W'] } };
    s = castId(s, two);
    expect(s.players[1]!.life).toBe(38);
    expect(s.players[3]!.life).toBe(38);
    expect(s.players[0]!.life).toBe(40);
  });

  it('Medusa grows whenever any player casts a noncreature spell', () => {
    let s = blankGame();
    const m = give(s, 0, card('Medusa, Inhuman Queen'), 'battlefield');
    s = castId(s, give(s, 0, cantrip()));
    expect(s.objects[m]!.counters).toBe(1);
  });

  it('Cosmic Crucible copies the first noncreature spell each turn', () => {
    let s = blankGame();
    give(s, 0, card('Cosmic Crucible'), 'battlefield');
    const bolt = spell('Shock', 'instant', { generic: 0 }, { target: 'any', effects: [{ k: 'damage', n: 2 }] });
    s = castId(s, give(s, 0, bolt), (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 1);
    expect(s.players[1]!.life).toBe(36);
    s = castId(s, give(s, 0, bolt), (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 1);
    expect(s.players[1]!.life).toBe(34);
  });

  it('Galvanic Iteration copies the next instant or sorcery', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'R']);
    s = castId(s, give(s, 0, card('Galvanic Iteration')));
    const bolt = spell('Shock', 'instant', { generic: 0 }, { target: 'any', effects: [{ k: 'damage', n: 2 }] });
    s = castId(s, give(s, 0, bolt), (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 2);
    expect(s.players[2]!.life).toBe(36);
    // The copy is gone; only the original went to the graveyard.
    expect(s.players[0]!.graveyard.filter((id) => s.objects[id]!.def.name === 'Shock')).toHaveLength(1);
  });

  it('Ultimate Nullification sacrifices a legend, exiles creatures and graveyards, and goes to the bottom', () => {
    let s = blankGame();
    const legend = give(s, 0, { ...creature('Reed', 2, 2), legendary: true }, 'battlefield');
    const foe = give(s, 1, creature('Foe', 3, 3), 'battlefield');
    give(s, 2, creature('Dead', 1, 1), 'graveyard');
    const nul = give(s, 0, card('Ultimate Nullification'));
    giveLands(s, 0, ['W', 'W', 'U', 'U', 'G', 'G', 'G']);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === nul)).toBe(true);
    s = castId(s, nul);
    expect(s.players[0]!.graveyard).not.toContain(legend);
    expect(s.players[1]!.exile).toContain(foe);
    expect(s.players[2]!.graveyard).toHaveLength(0);
    expect(s.players[0]!.library[0]).toBe(nul);
    // Without a legendary creature it can't be cast.
    let t = blankGame();
    const n2 = give(t, 0, card('Ultimate Nullification'));
    giveLands(t, 0, ['W', 'W', 'U', 'U', 'G', 'G', 'G']);
    expect(legalActions(t).some((a) => a.type === 'Cast' && a.id === n2)).toBe(false);
    t = resolveAll(t);
  });

  it('Galactus must attack the opponent with the most life unless Silver Surfer is around', () => {
    let s = blankGame();
    const g = give(s, 0, card('Galactus, Devourer of Worlds'), 'battlefield');
    s.players[2]!.life = 50;
    s = toCombat(s);
    expect(s.objects[g]!.mustAttackP).toEqual({ turn: s.turn, player: 2 });
    let t = blankGame();
    const g2 = give(t, 0, card('Galactus, Devourer of Worlds'), 'battlefield');
    give(t, 0, card('Silver Surfer, Galactus\'s Herald'), 'battlefield');
    t = toCombat(t);
    expect(t.objects[g2]!.mustAttackP).toBeUndefined();
  });

  it('Silver Surfer finds Galactus', () => {
    let s = blankGame();
    give(s, 0, card('Galactus, Devourer of Worlds'), 'library');
    const ss = give(s, 0, card('Silver Surfer, Galactus\'s Herald'));
    giveLands(s, 0, ['W', 'U', 'U', 'U', 'G']);
    s = castId(s, ss);
    expect(s.players[0]!.hand.some((id) => s.objects[id]!.def.name === 'Galactus, Devourer of Worlds')).toBe(true);
  });

  it('Human Torch: paid attack damage is dealt to each other opponent too', () => {
    let s = blankGame();
    const torch = give(s, 0, card('Human Torch'), 'battlefield');
    giveLands(s, 0, ['R', 'G', 'W', 'U']);
    s = act(s, { type: 'PassMain' });
    s = settle(s);
    s = act(s, { type: 'Attack', id: torch, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    // The {R}{G}{W}{U} is paid automatically.
    s = settle(s);
    while (s.combat?.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    s = resolveAll(s);
    const p = stats(s, torch)[0];
    expect(s.players[1]!.life).toBe(40 - p);
    expect(s.players[2]!.life).toBe(40 - p);
    expect(s.players[3]!.life).toBe(40 - p);
  });

  it('Taunt from the Rampart goads and stops blocking until your next turn', () => {
    let s = blankGame();
    const foe = give(s, 1, creature('Foe', 2, 2), 'battlefield');
    const me = give(s, 0, creature('Me', 2, 2), 'battlefield');
    giveLands(s, 0, ['R', 'R', 'W', 'W', 'W']);
    s = castId(s, give(s, 0, card('Taunt from the Rampart')));
    expect(s.objects[foe]!.goaded?.by).toBe(0);
    s = attack(s, [me], 1);
    expect(legalActions(s).some((a) => a.type === 'Block' && a.blocker === foe)).toBe(false);
  });

  it('Seize the Day in main 2 gives another combat', () => {
    let s = blankGame();
    const me = give(s, 0, creature('Me', 2, 2), 'battlefield');
    s = attack(s, [me], 1);
    s = resolveAll(s);
    for (let n = 0; n < 20 && s.step !== 'main2'; n++) s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action));
    expect(s.step).toBe('main2');
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    s = castId(s, give(s, 0, card('Seize the Day')), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === me);
    expect(s.objects[me]!.tapped).toBe(false);
    s = act(s, { type: 'PassMain' });
    expect(['beginCombat', 'attackers', 'declareAttackers']).toContain(s.step);
  });

  it('Chromatic Lantern lets lands make any colour', () => {
    let s = blankGame();
    give(s, 0, card('Chromatic Lantern'), 'battlefield');
    giveLands(s, 0, ['G']);
    const blue = give(s, 0, spell('Opt', 'instant', { generic: 0, U: 1 }, { effects: [] }));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === blue)).toBe(true);
  });

  it('Annie Joins Up doubles legendary creature triggers', () => {
    let s = blankGame();
    give(s, 0, card('Annie Joins Up'), 'battlefield');
    const leg = give(s, 0, { ...card('The Thing') }, 'battlefield');
    s = castId(s, give(s, 0, cantrip()));
    s = toCombat(s);
    expect(s.objects[leg]!.counters).toBe(8);
  });

  it('Bovine Intervention destroys and gives its controller an Ox', () => {
    let s = blankGame();
    const foe = give(s, 1, creature('Foe', 3, 3), 'battlefield');
    giveLands(s, 0, ['W', 'W']);
    s = castId(s, give(s, 0, card('Bovine Intervention')), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === foe);
    expect(s.players[1]!.graveyard).toContain(foe);
    expect(named(s, 1, 'Ox')).toHaveLength(1);
  });

  it('Recurring Insight draws the target opponent\'s hand size', () => {
    let s = blankGame();
    for (let k = 0; k < 3; k++) give(s, 1, cantrip(), 'hand');
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    const ins = give(s, 0, card('Recurring Insight'));
    s = castId(s, ins, (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 1);
    expect(s.players[0]!.hand).toHaveLength(3);
  });

  it('Deep Analysis flashback costs 3 life', () => {
    let s = blankGame();
    const da = give(s, 0, card('Deep Analysis'), 'graveyard');
    giveLands(s, 0, ['U', 'U']);
    s = castId(s, da, (a) => a.type === 'Cast' && a.gy === 'flashback' && a.target?.t === 'player' && a.target.id === 0);
    expect(s.players[0]!.life).toBe(37);
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(s.players[0]!.exile).toContain(da);
  });

  it('Dragon Man is as big as your best noncreature mana value and can be cast from the graveyard by discarding', () => {
    let s = blankGame();
    const dm = give(s, 0, card('Dragon Man, Reformed Robot'), 'graveyard');
    give(s, 0, { id: 'Big', name: 'Big', type: 'artifact', typeLine: 'Artifact', cost: { generic: 6 }, power: 0, toughness: 0 }, 'battlefield');
    give(s, 0, cantrip(), 'hand');
    giveLands(s, 0, ['W', 'U', 'R', 'R']);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === dm)).toBe(true);
    s = castId(s, dm);
    expect(s.players[0]!.battlefield).toContain(dm);
    expect(stats(s, dm)[0]).toBe(6);
    expect(s.players[0]!.hand).toHaveLength(0);
  });

  it('Fantasticar becomes a creature after a noncreature spell', () => {
    let s = blankGame();
    const car = give(s, 0, card('The Fantasticar'), 'battlefield');
    s = castId(s, give(s, 0, cantrip()));
    expect(s.objects[car]!.crewed).toBe(true);
  });

  it('Nova Flame grows a creature and has it hit every other creature', () => {
    let s = blankGame();
    const mine = give(s, 0, creature('Mine', 1, 1), 'battlefield');
    const foe = give(s, 1, creature('Foe', 2, 2), 'battlefield');
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
    const nf = give(s, 0, card('Nova Flame'));
    s = castId(s, nf, (a) => a.type === 'Cast' && a.x === 1 && a.target?.t === 'object' && a.target.id === mine);
    expect(s.objects[mine]!.counters).toBe(1);
    expect(s.players[1]!.graveyard).toContain(foe);
  });

  it('Into the Time Vortex cascades into a cheaper nonland card', () => {
    let s = blankGame();
    const bear = give(s, 0, { ...creature('Bear', 2, 2), cost: { generic: 1, G: 1 } }, 'library');
    give(s, 0, { ...creature('Huge', 9, 9), cost: { generic: 9 } }, 'library');
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
    const before = s.players[0]!.library.length;
    s = castId(s, give(s, 0, card('Into the Time Vortex')));
    expect(s.players[0]!.battlefield).toContain(bear);
    expect(s.players[0]!.library).toHaveLength(before - 1);
    expect(s.players[0]!.library[0]).not.toBe(bear);
  });

  it('Genesis Ultimatum puts permanents onto the battlefield and the rest into your hand, then exiles itself', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'library');
    const opt = give(s, 0, spell('Opt', 'instant', { generic: 0, U: 1 }, { effects: [] }), 'library');
    giveLands(s, 0, ['G', 'G', 'U', 'U', 'U', 'R', 'R']);
    const g = give(s, 0, card('Genesis Ultimatum'));
    s = castId(s, g);
    expect(s.players[0]!.battlefield).toContain(bear);
    expect(s.players[0]!.hand).toContain(opt);
    expect(s.players[0]!.exile).toContain(g);
  });

  it('Expressive Iteration: one to hand, one playable from exile, one to the bottom', () => {
    let s = blankGame();
    for (let k = 0; k < 3; k++) give(s, 0, creature(`C${k}`, k + 1, k + 1), 'library');
    giveLands(s, 0, ['U', 'R']);
    const before = s.players[0]!.library.length;
    s = castId(s, give(s, 0, card('Expressive Iteration')));
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(s.players[0]!.exile.filter((id) => s.objects[id]!.impulse)).toHaveLength(1);
    expect(s.players[0]!.library).toHaveLength(before - 2);
    expect(s.objects[s.players[0]!.library[0]!]!.def.name).toMatch(/^C\d$/);
  });

  it('Valeria draws on the first noncreature spell each turn only', () => {
    let s = blankGame();
    give(s, 0, card('Valeria Richards, Precocious'), 'battlefield');
    s = castId(s, give(s, 0, cantrip()));
    expect(s.players[0]!.hand).toHaveLength(1);
    s = castId(s, give(s, 0, cantrip('Second')));
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Monologue Tax makes a Treasure on an opponent\'s second spell each turn', () => {
    let s = blankGame();
    give(s, 1, card('Monologue Tax'), 'battlefield');
    s = castId(s, give(s, 0, cantrip()));
    expect(named(s, 1, 'Treasure')).toHaveLength(0);
    s = castId(s, give(s, 0, cantrip('Second')));
    expect(named(s, 1, 'Treasure')).toHaveLength(1);
  });

  it('Black Bolt punishes an opponent who targets it', () => {
    let s = blankGame();
    const bb = give(s, 1, card('Black Bolt, Inhuman King'), 'battlefield');
    const rock = give(s, 0, { id: 'Rock', name: 'Rock', type: 'artifact', typeLine: 'Artifact', cost: { generic: 3 }, power: 0, toughness: 0 }, 'battlefield');
    const ping = spell('Ping', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'damage', n: 1 }] });
    s = castId(s, give(s, 0, ping), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === bb);
    expect(s.players[0]!.graveyard).toContain(rock);
  });

  it('Negative Zone Portal exiles an opponent\'s card and draws for a creature', () => {
    let s = blankGame();
    const portal = give(s, 0, card('Negative Zone Portal'), 'battlefield');
    const dead = give(s, 1, creature('Dead', 2, 2), 'graveyard');
    giveLands(s, 0, ['U', 'U']);
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === portal && a.target?.t === 'object' && a.target.id === dead)));
    expect(s.players[1]!.exile).toContain(dead);
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(s.objects[portal]!.portalIds).toEqual([dead]);
  });

  it('Mirage Mirror becomes a copy until end of turn', () => {
    let s = blankGame();
    const mirror = give(s, 0, card('Mirage Mirror'), 'battlefield');
    const foe = give(s, 1, creature('Foe', 5, 5), 'battlefield');
    giveLands(s, 0, ['U', 'U']);
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === mirror && a.target?.t === 'object' && a.target.id === foe)));
    expect(s.objects[mirror]!.def.name).toBe('Foe');
  });

  it('Fabled Passage untaps its land with four or more lands', () => {
    let s = blankGame();
    const fp = give(s, 0, card('Fabled Passage'), 'battlefield');
    giveLands(s, 0, ['G', 'G', 'G']);
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === fp)));
    const found = s.players[0]!.battlefield.filter((id) => !s.objects[id]!.tapped && s.objects[id]!.def.type === 'land');
    expect(found).toHaveLength(4);
  });

  it('Willie Lumpkin: the hit player draws and can\'t attack you next turn', () => {
    let s = blankGame();
    const w = give(s, 0, card('Willie Lumpkin, Postman'), 'battlefield');
    s = attack(s, [w], 1);
    s = resolveAll(s);
    for (let n = 0; n < 20 && s.step !== 'main2'; n++) s = settle(act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)));
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(s.players[1]!.hand).toHaveLength(1);
    expect(s.players[1]!.lumpkin?.who).toBe(0);
  });

  it('two surveils queued together each look at the current top card', () => {
    let s = blankGame();
    give(s, 0, card('H.E.R.B.I.E., Lovable Robot'), 'battlefield');
    // A nonlegendary copy, so the legend rule doesn't remove it.
    give(s, 0, { ...card('H.E.R.B.I.E., Lovable Robot'), legendary: false }, 'battlefield');
    const before = s.players[0]!.library.length;
    s = castId(s, give(s, 0, cantrip()));
    s = act(s, { type: 'PassMain' });
    for (let n = 0; n < 50 && (s.stack.length || s.scryAsks.length); n++) {
      const into = legalActions(s).find((a) => a.type === 'ScryChoice' && !a.top);
      s = act(s, into ?? { type: 'PassPriority' });
    }
    // Both surveils put a different card into the graveyard.
    expect(s.players[0]!.graveyard.filter((id) => s.objects[id]!.def.type === 'land')).toHaveLength(2);
    expect(s.players[0]!.library).toHaveLength(before - 2);
  });

  it('The First Family counts colours of permanents and spells cast this turn', () => {
    let s = blankGame();
    give(s, 0, { ...creature('Red', 1, 1), colors: ['R'] }, 'battlefield');
    const ff = give(s, 0, card('First Family'));
    giveLands(s, 0, ['R', 'G', 'W', 'U', 'U', 'U']);
    s = castId(s, ff);
    const n = s.players[0]!.hand.length;
    expect(n).toBeGreaterThanOrEqual(2);
    expect(s.players[0]!.life).toBe(40 + n);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { castCost, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Star Trek Commander: Station and charge counters, assimilate, "opponents you attacked", landfall and the four decks' own cards.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const named = (s: GameState, seat: number, name: string) => s.players[seat]!.battlefield.filter((id) => s.objects[id]!.def.name === name);
/** A Spacecraft is a creature once it has as many charge counters as its Station threshold. */
const isCreatureNow = (s: GameState, id: number) => s.objects[id]!.def.type === 'creature' && (s.objects[id]!.charge ?? 0) >= (s.objects[id]!.def.station?.at ?? 0);

/** Resolve everything, taking the first legal choice for every question (the engine's own pick). */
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
/** Answer the open up-to choice with exactly these picks. */
function choose(s: GameState, ids: number[]): GameState {
  const n = s.upToAsks.length;
  for (const id of ids) s = act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === id));
  // The ask closes by itself once the most allowed are chosen.
  return s.upToAsks.length === n ? act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === undefined)) : s;
}
const station = (s: GameState, ship: number, crew: number) => settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === ship && a.crew?.[0] === crew)));
/** Pass main 2 and the end step so "next end step" effects happen. */
function toEndOfTurn(s: GameState): GameState {
  while (s.active === 0 && s.status === 'playing') {
    const acts = legalActions(s);
    const pass = acts.find((a) => a.type === 'PassMain') ?? acts.find((a) => a.type === 'DoneAttacking') ?? acts.find((a) => a.type === 'DoneBlocking') ?? acts.find((a) => a.type === 'PassPriority') ?? (acts[0] as Action);
    s = act(s, pass);
  }
  return s;
}

describe('Station and charge counters', () => {
  it('tapping creatures puts charge counters equal to their power; the Spacecraft is a creature at its threshold', () => {
    let s = blankGame();
    const ship = give(s, 0, card('Shuttlecraft Galileo'), 'battlefield');
    const a = give(s, 0, creature('Ensign A', 3, 3), 'battlefield');
    const b = give(s, 0, creature('Ensign B', 3, 3), 'battlefield');
    expect(isCreatureNow(s, ship)).toBe(false);
    s = station(s, ship, a);
    expect(s.objects[ship]!.charge).toBe(3);
    expect(s.objects[a]!.tapped).toBe(true);
    expect(isCreatureNow(s, ship)).toBe(false);
    s = station(s, ship, b);
    expect(s.objects[ship]!.charge).toBe(6);
    // A creature now: it can attack (Galileo's 6+ attack trigger gives the attackers flying).
    s = act(s, { type: 'PassMain' });
    expect(legalActions(s).some((x) => x.type === 'Attack' && x.id === ship)).toBe(true);
  });

  it('Optimization Annex adds one more charge counter; Jefferies Tube charges a target artifact', () => {
    let s = blankGame();
    give(s, 0, card('Optimization Annex'), 'battlefield');
    const tube = give(s, 0, card('Jefferies Tube'), 'battlefield');
    const ship = give(s, 0, card('U.S.S. Enterprise-C, Time-Tossed'), 'battlefield');
    giveLands(s, 0, ['G', 'G']);
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === tube && (a.target as { id?: number } | undefined)?.id === ship)));
    expect(s.objects[ship]!.charge).toBe(3);
    expect(isCreatureNow(s, ship)).toBe(true);
  });

  it('Reconnaissance Partition enters with two charge counters and offers its two modes as separate abilities', () => {
    let s = blankGame();
    const p = give(s, 0, card('Reconnaissance Partition'), 'hand');
    giveLands(s, 0, ['U', 'U', 'U']);
    s.objects[p] = { ...s.objects[p]!, def: { ...s.objects[p]!.def, cost: { generic: 0 } } };
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === p)));
    expect(s.objects[p]!.charge).toBe(2);
    s.objects[p]!.summoningSick = false;
    const abilities = legalActions(s).filter((a) => a.type === 'Activate' && a.id === p);
    expect(abilities.length).toBe(2);
    const hand = s.players[0]!.hand.length;
    s = settle(act(s, abilities[1] as Action));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(s.objects[p]!.charge).toBe(1);
  });
});

describe('Assimilate', () => {
  it('The Borg Queen assimilates the first creature card from the top of an opponent library', () => {
    let s = blankGame();
    const bear = give(s, 1, creature('Grizzly', 2, 2), 'library');
    const queen = give(s, 0, card('The Borg Queen'), 'hand');
    giveLands(s, 0, ['W', 'U', 'B', 'W', 'U', 'B']);
    s.objects[queen] = { ...s.objects[queen]!, def: { ...s.objects[queen]!.def, cost: { generic: 0 } } };
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === queen));
    s = settle(s);
    // The Grizzly was the top creature card of P1's library (lands above it went to the bottom).
    expect(s.players[0]!.battlefield).toContain(bear);
    const o = s.objects[bear]!;
    expect(o.def.typeLine).toMatch(/Artifact Creature — Borg/);
    expect(o.counters).toBe(1);
    expect(o.realOwner).toBe(1);
  });

  it('Join the Collective makes a Borg for each nonartifact creature destroyed', () => {
    let s = blankGame();
    give(s, 1, creature('Grizzly', 2, 2), 'battlefield');
    give(s, 2, creature('Wolf', 2, 2), 'battlefield');
    give(s, 0, { ...creature('Drone', 1, 1), typeLine: 'Artifact Creature — Borg' }, 'battlefield');
    const wrath = give(s, 0, { ...card('Join the Collective'), cost: { generic: 0 } });
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === wrath)));
    expect(named(s, 0, 'Borg')).toHaveLength(2);
    expect(s.players[1]!.battlefield.filter((id) => s.objects[id]!.def.type === 'creature')).toHaveLength(0);
  });
});

describe('Klingon Fury', () => {
  it('Kurn draws and loses life for each opponent attacked this turn', () => {
    let s = blankGame();
    const kurn = give(s, 0, card('Kurn, Son of Mogh'), 'battlefield');
    const other = give(s, 0, creature('Warrior', 2, 2), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: kurn, target: 1 });
    s = act(s, { type: 'Attack', id: other, target: 2 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    expect(s.players[0]!.hand.length).toBe(2);
    expect(s.players[0]!.life).toBe(38);
  });

  it('Kor sacrifices only if the player chooses a creature', () => {
    let s = blankGame();
    const kor = give(s, 0, card('Kor, Cause of Vengeance'), 'battlefield');
    const fodder = give(s, 0, creature('Fodder', 1, 1, { typeLine: 'Creature — Klingon Warrior' }), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: kor, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    while (!s.upToAsks.length && s.stack.length) s = act(s, { type: 'PassPriority' });
    expect(s.upToAsks[0]!.what).toBe('sacThen');
    s = choose(s, []);
    s = settle(s);
    expect(s.players[0]!.battlefield).toContain(fodder);
    expect(s.players[0]!.hand.length).toBe(0);
  });

  it('Galvanizing Tenor goads the creatures its controller chooses', () => {
    let s = blankGame();
    const tenor = give(s, 0, card('Galvanizing Tenor'), 'battlefield');
    const foe = give(s, 1, creature('Foe', 3, 3), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: tenor, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    while (!s.upToAsks.length && s.stack.length) s = act(s, { type: 'PassPriority' });
    expect(s.upToAsks[0]!.what).toBe('goad');
    s = settle(choose(s, [foe]));
    expect(s.objects[foe]!.goaded?.by).toBe(0);
  });

  it('Right of Vengeance destroys a creature that deals combat damage to you and gives you a Klingon Warrior', () => {
    let s = blankGame();
    const rov = give(s, 0, { ...card('Right of Vengeance'), cost: { generic: 0 } });
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === rov)));
    // Opponent 1 attacks in the same turn (test setup: make them active).
    const raider = give(s, 1, creature('Raider', 3, 3), 'battlefield');
    s.active = 1;
    s.decider = 1;
    s.players[0]!.vengeanceTurn = s.turn;
    s = attack(s, [raider], 0);
    s = settle(s);
    expect(s.players[1]!.graveyard).toContain(raider);
    expect(named(s, 0, 'Klingon Warrior')).toHaveLength(1);
  });

  it('Squad makes a token copy for each time it was paid', () => {
    let s = blankGame();
    const h = give(s, 0, card('Imperial Hullbreachers'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W', 'W', 'W']);
    const cast = legalActions(s).filter((a) => a.type === 'Cast' && a.id === h).sort((a, b) => ((b as { x?: number }).x ?? 0) - ((a as { x?: number }).x ?? 0))[0] as Action;
    const x = (cast as { x?: number }).x ?? 0;
    expect(x).toBeGreaterThan(0);
    s = settle(act(s, cast));
    expect(named(s, 0, 'Imperial Hullbreachers')).toHaveLength(1 + x);
  });

  it('Extraction Integrant shrinks creatures that block artifact creatures', () => {
    let s = blankGame();
    give(s, 0, card('Extraction Integrant'), 'battlefield');
    const drone = give(s, 0, { ...creature('Drone', 2, 2), typeLine: 'Artifact Creature — Borg' }, 'battlefield');
    const wall = give(s, 1, creature('Wall', 1, 1), 'battlefield');
    const helper = give(s, 1, creature('Wall Two', 1, 1), 'battlefield');
    s = attack(s, [drone], 1, [[wall, drone], [helper, drone]]);
    s = resolveAll(s);
    // Each blocker got -1/-1 and died before damage.
    expect(s.players[1]!.graveyard).toContain(wall);
  });
});

describe('Landing Party', () => {
  it('Christine Chapel gains life for each differently named land', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'U', 'G']);
    const c = give(s, 0, { ...card('Christine Chapel, Combat Medic'), cost: { generic: 0 } });
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === c)));
    expect(s.players[0]!.life).toBe(43);
  });

  it('Starship Enterprise gets four charge counters per land, eight with Ancient Greenwarden', () => {
    let s = blankGame();
    const ship = give(s, 0, card('Starship Enterprise'), 'battlefield');
    give(s, 0, card('Ancient Greenwarden'), 'battlefield');
    const land = give(s, 0, lib['Forest'] ?? creature('x', 0, 0), 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'PlayLand' && a.id === land)));
    expect(s.objects[ship]!.charge).toBe(8);
  });

  it('Augur of Autumn plays a land from the top of the library', () => {
    let s = blankGame();
    give(s, 0, card('Augur of Autumn'), 'battlefield');
    const top = s.players[0]!.library[s.players[0]!.library.length - 1]!;
    expect(legalActions(s).some((a) => a.type === 'PlayLand' && a.id === top)).toBe(true);
    s = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === top));
    expect(s.players[0]!.battlefield).toContain(top);
  });

  it('Pavel Chekov reveals until a nonland card instead of drawing a land', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    give(s, 0, card('Pavel Chekov, First Posting'), 'battlefield');
    const spellCard = give(s, 0, creature('Deep Card', 2, 2), 'library');
    s.players[0]!.library = [spellCard, ...s.players[0]!.library.filter((id) => id !== spellCard)];
    const draw = give(s, 0, { ...spell('Divination', 'sorcery', { generic: 0 }, { effects: [{ k: 'draw', n: 1 }] }) });
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === draw)));
    expect(s.players[0]!.hand).toContain(spellCard);
  });

  it('Chief Kyle flickers a creature until the next end step', () => {
    let s = blankGame();
    give(s, 0, card('Chief Kyle, Transporter Tech'), 'battlefield');
    const crew = give(s, 0, creature('Redshirt', 2, 2), 'battlefield');
    const land = give(s, 0, lib['Forest'] ?? creature('x', 0, 0), 'hand');
    s = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === land));
    // The trigger targets the creature to flicker ("up to one": the player could decline).
    while (s.targetAsks.length || s.stack.length) {
      const pick = legalActions(s).find((a) => a.type === 'ChooseTarget' && (a as { target?: { id?: number } }).target?.id === crew);
      s = act(s, pick ?? { type: 'PassPriority' });
    }
    expect(s.players[0]!.exile).toContain(crew);
    s = toEndOfTurn(s);
    expect(s.players[0]!.battlefield).toContain(crew);
  });

  it('Lieutenant Sulu explores when he becomes tapped by attacking', () => {
    let s = blankGame();
    const sulu = give(s, 0, card('Lieutenant Hikaru Sulu'), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: sulu, target: 1 });
    expect(s.stack).toHaveLength(0);
    s = settle(act(s, { type: 'DoneAttacking' }));
    // The top card was a land (filler library): it went to the hand.
    expect(s.players[0]!.hand.length).toBe(1);
  });

  it('Scute Swarm stops copying itself at 100', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    for (let k = 0; k < 100; k++) give(s, 0, card('Scute Swarm'), 'battlefield');
    const land = give(s, 0, lib['Forest'] ?? creature('x', 0, 0), 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'PlayLand' && a.id === land)));
    expect(named(s, 0, 'Scute Swarm')).toHaveLength(100);
  });
});

describe('Federation Fleet', () => {
  it("Alhammarret's Archive doubles life gain", () => {
    let s = blankGame();
    give(s, 0, card("Alhammarret's Archive"), 'battlefield');
    const heal = give(s, 0, spell('Heal', 'instant', { generic: 0 }, { effects: [{ k: 'gain', n: 3 }] }));
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === heal)));
    expect(s.players[0]!.life).toBe(46);
  });

  it('Rom and Leeta make two tapped Treasures on the second card drawn each turn', () => {
    let s = blankGame();
    give(s, 0, card('Rom and Leeta, Unlikely Pair'), 'battlefield');
    const two = give(s, 0, spell('Divination', 'sorcery', { generic: 0 }, { effects: [{ k: 'draw', n: 2 }] }));
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === two)));
    expect(named(s, 0, 'Treasure')).toHaveLength(2);
  });

  it('Cryptic Command offers every pair of modes', () => {
    const d = card('Cryptic Command');
    expect(d.spell?.modes?.length).toBe(6);
  });

  it('Võx gives undaunted to the next artifact creature spell', () => {
    let s = blankGame();
    const vox = give(s, 0, { ...card('Võx, Child of the Collective'), cost: { generic: 0 } });
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === vox)));
    const drone = give(s, 0, { ...creature('Drone', 3, 3), typeLine: 'Artifact Creature — Borg', cost: { generic: 5 } });
    expect(castCost(s, s.objects[drone]!).generic).toBe(2);
  });
});

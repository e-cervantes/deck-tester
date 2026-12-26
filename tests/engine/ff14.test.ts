import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Scions & Spellcraft (Final Fantasy XIV Commander): noncreature spells, Job select and the cards that needed new engine pieces.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const artifact = (name: string): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: 2 }, power: 0, toughness: 0 });
const land = (name = 'Swamp'): CardDef => ({ id: name, name, type: 'land', typeLine: `Basic Land — ${name}`, cost: { generic: 0 }, power: 0, toughness: 0, basic: true, landTypes: [name] });
const tokens = (s: GameState, seat: number, name: string) => s.players[seat]!.battlefield.filter((id) => s.objects[id]!.def.name === name);

/** Resolve everything; discards take `pick` (or the engine's pick) and trigger targets aim at `aim` when it is offered. */
function settle(s: GameState, pick?: (s: GameState) => number | undefined, aim?: number): GameState {
  for (let n = 0; n < 200 && (s.stack.length || s.discards.length || s.targetAsks.length || s.upToAsks.length || s.modeAsks.length || s.searchAsks.length); n++) {
    const acts = legalActions(s);
    if (s.discards.length) {
      const id = pick?.(s);
      s = act(s, id !== undefined ? { type: 'Discard', id } : (acts.find((a) => a.type === 'Discard') as Action));
      continue;
    }
    if (s.targetAsks.length) {
      s = act(s, acts.find((a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === aim) ?? (acts[0] as Action));
      continue;
    }
    if (s.searchAsks.length) {
      s = act(s, acts.find((a) => a.type === 'SearchChoice' && a.name !== undefined) ?? (acts[0] as Action));
      continue;
    }
    if (s.upToAsks.length || s.modeAsks.length) {
      s = act(s, acts[0] as Action);
      continue;
    }
    s = act(s, { type: 'PassPriority' });
  }
  return resolveAll(s);
}

/** Pass until it is `seat`'s turn again, in its first main phase (everyone else does nothing). */
function untilTurnOf(s: GameState, seat: number, skipCurrent = true): GameState {
  let left = skipCurrent;
  for (let n = 0; n < 2000; n++) {
    if (s.active === seat && s.step === 'main1' && !left) return s;
    if (s.active !== seat) left = false;
    const acts = legalActions(s);
    const a = acts.find((x) => x.type === 'PassPriority' || x.type === 'PassMain' || x.type === 'DoneAttacking' || x.type === 'DoneBlocking') ?? (acts[0] as Action);
    s = act(s, a);
  }
  throw new Error('never got there');
}

/** Pass through the rest of combat to the active player's second main phase, resolving what comes up. */
function toMain2(s: GameState, aim?: number): GameState {
  for (let n = 0; n < 200 && s.step !== 'main2'; n++) {
    const acts = legalActions(s);
    s = settle(act(s, acts.find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (acts[0] as Action)), undefined, aim);
  }
  return s;
}
const cast = (s: GameState, id: number, extra: (a: Action) => boolean = () => true, aim?: number) => settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && extra(a))), undefined, aim);
const zap = spell('Zap', 'instant', { generic: 0, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 2 }] });
const ponder = (cost = 3) => spell(`Ponder${cost}`, 'sorcery', { generic: cost }, { effects: [{ k: 'draw', n: 1 }] });
const hero = (s: GameState, seat: number) => tokens(s, seat, 'Hero');

describe('Scions & Spellcraft: noncreature spells', () => {
  it("Y'shtola: a noncreature spell of mana value 3+ drains 2 from each opponent; draws at end step after a big loss", () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U']);
    give(s, 0, card("Y'shtola, Night's Blessed"), 'battlefield');
    s = cast(s, give(s, 0, ponder(3), 'hand'));
    expect(s.players[1]!.life).toBe(38);
    expect(s.players[0]!.life).toBe(42);
    s.players[2]!.lostTurn = { turn: s.turn, n: 5 };
    const hand = s.players[0]!.hand.length;
    s = settle(untilTurnOf(s, 1));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it("G'raha Tia: pays life for a Hero with counters equal to the spell's mana value, once a turn", () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    give(s, 0, card("G'raha Tia, Scion Reborn"), 'battlefield');
    s = cast(s, give(s, 0, ponder(3), 'hand'));
    expect(hero(s, 0).length).toBe(1);
    expect(s.objects[hero(s, 0)[0]!]!.counters).toBe(3);
    expect(s.players[0]!.life).toBe(37);
    s = cast(s, give(s, 0, ponder(3), 'hand'));
    expect(hero(s, 0).length).toBe(1);
  });

  it('Alisaie: the second spell each turn costs {2} less; Alphinaud draws on the second spell', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U']);
    give(s, 0, card('Alisaie Leveilleur'), 'battlefield');
    give(s, 0, card('Alphinaud Leveilleur'), 'battlefield');
    s = cast(s, give(s, 0, ponder(1), 'hand'));
    const hand = s.players[0]!.hand.length;
    s = cast(s, give(s, 0, ponder(4), 'hand'));
    // 1 + (4 - 2) = 3 lands; Ponder draws one, Alphinaud one more.
    expect(s.players[0]!.hand.length).toBe(hand + 2);
  });

  it('Partner with: entering puts the partner from the library into your hand', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W']);
    const alph = give(s, 0, card('Alphinaud Leveilleur'), 'library');
    s = cast(s, give(s, 0, card('Alisaie Leveilleur'), 'hand'));
    expect(s.players[0]!.hand).toContain(alph);
  });

  it('Lyse Hext: prowess, noncreature spells cost {1} less, double strike after two noncreature spells', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U']);
    const lyse = give(s, 0, card('Lyse Hext'), 'battlefield');
    s = cast(s, give(s, 0, ponder(2), 'hand'));
    s = cast(s, give(s, 0, ponder(2), 'hand'));
    expect(stats(s, lyse)).toEqual([4, 4]);
    expect(s.objects[lyse]!.grantKw).toContain('doubleStrike');
  });

  it('Ardbert: a white spell puts a counter on each legendary creature and gives vigilance', () => {
    let s = blankGame();
    giveLands(s, 0, ['W']);
    const ard = give(s, 0, card('Ardbert, Warrior of Darkness'), 'battlefield');
    const leg = give(s, 0, creature('Leg', 2, 2, { legendary: true }), 'battlefield');
    s = cast(s, give(s, 0, spell('Light', 'sorcery', { generic: 0, W: 1 }, { effects: [{ k: 'gain', n: 1 }] }), 'hand'));
    expect(s.objects[ard]!.counters).toBe(1);
    expect(s.objects[leg]!.counters).toBe(1);
    expect(s.objects[leg]!.tempKeywords).toContain('vigilance');
  });

  it('Krile: returns a creature card with the same mana value, once a turn', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    give(s, 0, card('Krile Baldesion'), 'battlefield');
    const three = give(s, 0, creature('Three', 3, 3, { cost: { generic: 3 } }), 'graveyard');
    give(s, 0, creature('Three2', 3, 3, { cost: { generic: 3 } }), 'graveyard');
    s = cast(s, give(s, 0, ponder(3), 'hand'));
    expect(s.players[0]!.hand).toContain(three);
    s = cast(s, give(s, 0, ponder(3), 'hand'));
    expect(s.players[0]!.graveyard.filter((id) => s.objects[id]!.def.type === 'creature').length).toBe(1);
  });

  it('Estinien: grows and flies on noncreature spells; second main draws per opponent it hit', () => {
    let s = blankGame();
    giveLands(s, 0, ['W']);
    const est = give(s, 0, card('Estinien Varlineau'), 'battlefield', { ready: true });
    s = cast(s, give(s, 0, ponder(1), 'hand'));
    expect(s.objects[est]!.counters).toBe(1);
    expect(s.objects[est]!.tempKeywords).toContain('flying');
    const hand = s.players[0]!.hand.length;
    s = settle(attack(s, [est], 1));
    s = toMain2(s);
    s = settle(s);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(s.players[0]!.life).toBe(39);
  });

  it('Emet-Selch: an opponent losing life lets you cast an instant from your graveyard for {2} less, then exile it', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R']);
    give(s, 0, card('Emet-Selch of the Third Seat'), 'battlefield');
    const bolt = give(s, 0, spell('Bolt', 'instant', { generic: 2, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] }), 'graveyard');
    const z = give(s, 0, zap, 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === z && a.target?.t === 'player' && a.target.id === 1)), undefined, bolt);
    expect(s.objects[bolt]!.zemoFrom).toBeDefined();
    s = cast(s, bolt, (a) => a.type === 'Cast' && a.target?.t === 'player');
    expect(s.players[0]!.exile).toContain(bolt);
  });

  it('Papalymo: each opponent who lost life sacrifices its strongest creature', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'W']);
    const pap = give(s, 0, card('Papalymo Totolymo'), 'battlefield', { ready: true });
    const big1 = give(s, 1, creature('Big1', 5, 5), 'battlefield');
    const big2 = give(s, 2, creature('Big2', 5, 5), 'battlefield');
    s = cast(s, give(s, 0, spell('Light', 'sorcery', { generic: 0, W: 1 }, { effects: [{ k: 'gain', n: 1 }] }), 'hand'));
    expect(s.players[1]!.life).toBe(39);
    s.players[2]!.lostTurn = undefined;
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === pap)));
    expect(s.players[1]!.battlefield).not.toContain(big1);
    // Player 2 counts as not having lost life this turn: it keeps its creature.
    expect(s.players[2]!.battlefield).toContain(big2);
  });

  it('Transpose: loots and makes a Wizard from hand, then rebounds at the next upkeep', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const tr = give(s, 0, card('Transpose'), 'hand');
    s = cast(s, tr);
    expect(tokens(s, 0, 'Wizard').length).toBe(1);
    expect(s.players[0]!.exile).toContain(tr);
    expect(s.objects[tr]!.rebound).toBe(true);
    s = settle(untilTurnOf(s, 0));
    expect(s.players[0]!.graveyard).toContain(tr);
    expect(tokens(s, 0, 'Wizard').length).toBe(1);
    // The Wizard pings each opponent when a noncreature spell is cast.
    expect(s.players[1]!.life).toBe(39);
  });

  it('Circle of Power: draw two, lose 2, a pinging Wizard, Wizards get +1/+0 and lifelink', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B']);
    const hand = s.players[0]!.hand.length;
    s = cast(s, give(s, 0, card('Circle of Power'), 'hand'));
    expect(s.players[0]!.hand.length).toBe(hand + 2);
    const wiz = tokens(s, 0, 'Wizard')[0]!;
    expect(stats(s, wiz)).toEqual([1, 1]);
    expect(s.objects[wiz]!.tempKeywords).toContain('lifelink');
  });
});

describe('Scions & Spellcraft: Equipment and enchantments', () => {
  it("Job select: Dancer's Chakrams makes a Hero and attaches; other commanders get +2/+2 and lifelink", () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const cmd = give(s, 0, creature('Cmdr', 3, 3), 'battlefield');
    s.objects[cmd]!.isCommander = true;
    const ch = give(s, 0, card("Dancer's Chakrams"), 'hand');
    s = cast(s, ch);
    const h = hero(s, 0)[0]!;
    expect(s.objects[ch]!.attachedTo).toBe(h);
    expect(stats(s, h)).toEqual([3, 3]);
    expect(stats(s, cmd)).toEqual([5, 5]);
    expect(s.objects[cmd]!.grantKw).toContain('lifelink');
  });

  it("Reaper's Scythe: soul counters for each player who lost life; +1/+1 per counter", () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const sc = give(s, 0, card("Reaper's Scythe"), 'hand');
    s = cast(s, sc);
    const h = hero(s, 0)[0]!;
    s.players[1]!.lostTurn = { turn: s.turn, n: 2 };
    s.players[2]!.lostTurn = { turn: s.turn, n: 2 };
    s = settle(untilTurnOf(s, 1));
    expect(s.objects[sc]!.charge).toBe(2);
    expect(stats(s, h)).toEqual([3, 3]);
  });

  it("Astrologian's Planisphere: noncreature spells put a counter on the equipped creature", () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U']);
    s = cast(s, give(s, 0, card("Astrologian's Planisphere"), 'hand'));
    const h = hero(s, 0)[0]!;
    s = cast(s, give(s, 0, ponder(1), 'hand'));
    expect(s.objects[h]!.counters).toBe(1);
  });

  it("Astrologian's Planisphere: with nothing equipped, nothing triggers (113.3c)", () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U']);
    const eq = give(s, 0, card("Astrologian's Planisphere"), 'battlefield');
    const p = give(s, 0, ponder(1), 'hand');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === p));
    expect(s.objects[eq]!.attachedTo).toBeUndefined();
    expect(s.stack.filter((x) => x.kind !== 'spell')).toEqual([]);
  });

  it("Astrologian's Planisphere: the creature has the ability, so moving the Equipment in response doesn't move the counter (113.7a)", () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U']);
    const eq = give(s, 0, card("Astrologian's Planisphere"), 'battlefield');
    const a = give(s, 0, creature('A', 2, 2), 'battlefield');
    const b = give(s, 0, creature('B', 2, 2), 'battlefield');
    s.objects[eq]!.attachedTo = a;
    const p = give(s, 0, ponder(1), 'hand');
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === p));
    expect(s.stack.filter((x) => x.kind !== 'spell').map((x) => x.source)).toEqual([a]);
    s.objects[eq]!.attachedTo = b;
    s = settle(s);
    expect([a, b].map((id) => s.objects[id]!.counters)).toEqual([1, 0]);
  });

  it("Astrologian's Planisphere: the equipped creature grows on the third card drawn in a turn only", () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U']);
    const eq = give(s, 0, card("Astrologian's Planisphere"), 'battlefield');
    const a = give(s, 0, creature('A', 2, 2), 'battlefield');
    s.objects[eq]!.attachedTo = a;
    s.players[0]!.drawsThisTurn = 2;
    // One counter for the noncreature spell, one for the third card.
    const p = give(s, 0, ponder(3), 'hand');
    s = settle(act(s, find(s, (x) => x.type === 'Cast' && x.id === p)));
    expect(s.objects[a]!.counters).toBe(2);
  });

  it("Sage's Nouliths: the equipped attacker untaps an attacking creature", () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U']);
    s = cast(s, give(s, 0, card("Sage's Nouliths"), 'hand'));
    const h = hero(s, 0)[0]!;
    s.objects[h]!.summoningSick = false;
    const ogre = give(s, 0, creature('Ogre', 3, 3), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: h, target: 1 });
    s = act(s, { type: 'Attack', id: ogre, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }), undefined, ogre);
    expect(s.objects[ogre]!.tapped).toBe(false);
  });

  it("Blue Mage's Cane: an attack exiles an instant from the defender's graveyard and casts a copy for {3}", () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'R', 'R', 'R']);
    s = cast(s, give(s, 0, card("Blue Mage's Cane"), 'hand'));
    const h = hero(s, 0)[0]!;
    s.objects[h]!.summoningSick = false;
    const theirs = give(s, 1, spell('Wealth', 'sorcery', { generic: 5 }, { effects: [{ k: 'draw', n: 2 }] }), 'graveyard');
    const hand = s.players[0]!.hand.length;
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: h, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    expect(s.players[1]!.exile).toContain(theirs);
    expect(s.players[0]!.hand.length).toBe(hand + 2);
  });

  it('Observed Stasis: the enchanted creature loses its abilities and cannot attack or block; draw per tapped creature', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U']);
    const flyer = give(s, 1, creature('Flyer', 3, 3, { keywords: ['flying'] }), 'battlefield');
    s.objects[flyer]!.tapped = true;
    const hand = s.players[0]!.hand.length;
    s = cast(s, give(s, 0, card('Observed Stasis'), 'hand'), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === flyer);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(s.objects[flyer]!.noAttack).toBe(true);
    expect(s.objects[flyer]!.blank).toBe(true);
  });

  it("Eye of Nidhogg: a 4/2 flying deathtouch Dragon, goaded; it returns to hand when it goes to the graveyard", () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const ogre = give(s, 1, creature('Ogre', 1, 1), 'battlefield');
    const eye = give(s, 0, card('Eye of Nidhogg'), 'hand');
    s = cast(s, eye, (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === ogre);
    expect(stats(s, ogre)).toEqual([4, 2]);
    expect(s.objects[ogre]!.grantKw).toEqual(expect.arrayContaining(['flying', 'deathtouch']));
    expect(s.objects[ogre]!.goaded?.by).toBe(0);
    s = cast(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), 'hand'), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === ogre);
    expect(s.players[0]!.hand).toContain(eye);
  });

  it('Good King Mog XII: Moogles, then noncreature spells copy a token', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'U']);
    s = cast(s, give(s, 0, card('Summon: Good King Mog XII'), 'hand'));
    expect(tokens(s, 0, 'Moogle').length).toBe(2);
    s = settle(untilTurnOf(s, 0));
    s = cast(s, give(s, 0, ponder(1), 'hand'));
    expect(tokens(s, 0, 'Moogle').length).toBe(3);
  });

  it('Champions from Beyond: attacking with four draws, with eight they get +4/+4', () => {
    let s = blankGame();
    give(s, 0, card('Champions from Beyond'), 'battlefield');
    const team = [0, 1, 2, 3].map((i) => give(s, 0, creature(`C${i}`, 1, 1), 'battlefield', { ready: true }));
    const hand = s.players[0]!.hand.length;
    s = act(s, { type: 'PassMain' });
    for (const id of team) s = act(s, { type: 'Attack', id, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Authority of the Consuls: opposing creatures enter tapped and you gain 1', () => {
    let s = blankGame();
    give(s, 0, card('Authority of the Consuls'), 'battlefield');
    giveLands(s, 1, ['G', 'G']);
    const theirs = give(s, 1, creature('Theirs', 2, 2, { cost: { generic: 2 } }), 'hand');
    s = untilTurnOf(s, 1);
    s = cast(s, theirs);
    expect(s.objects[theirs]!.tapped).toBe(true);
    expect(s.players[0]!.life).toBe(41);
  });

  it('White Auracite: exiles an opposing nonland permanent until it leaves', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const rock = give(s, 1, artifact('Rock'), 'battlefield');
    s = cast(s, give(s, 0, card('White Auracite'), 'hand'));
    expect(s.players[1]!.exile).toContain(rock);
  });

  it('Coveted Jewel: unblocked attackers take it and three cards', () => {
    let s = blankGame();
    const jewel = give(s, 1, card('Coveted Jewel'), 'battlefield');
    const ogre = give(s, 0, creature('Ogre', 3, 3), 'battlefield', { ready: true });
    const hand = s.players[0]!.hand.length;
    s = settle(attack(s, [ogre], 1));
    expect(s.players[0]!.battlefield).toContain(jewel);
    expect(s.players[0]!.hand.length).toBe(hand + 3);
  });

  it('Bastion of Remembrance drains when your creature dies', () => {
    let s = blankGame();
    give(s, 0, card('Bastion of Remembrance'), 'battlefield');
    const c = give(s, 0, creature('C', 1, 1), 'battlefield');
    s = cast(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), 'hand'), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === c);
    expect(s.players[1]!.life).toBe(39);
    expect(s.players[0]!.life).toBe(41);
  });
});

describe('Scions & Spellcraft: other new pieces', () => {
  it('Adventures: Swift End destroys and exiles the card; the Rider is cast from exile later and goes to the bottom when it dies', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B', 'B']);
    const rider = give(s, 0, card('Murderous Rider // Swift End'), 'hand');
    const ogre = give(s, 1, creature('Ogre', 3, 3), 'battlefield');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === rider && a.omen === true && a.target?.t === 'object' && a.target.id === ogre)));
    expect(s.players[1]!.graveyard).toContain(ogre);
    expect(s.players[0]!.life).toBe(38);
    expect(s.players[0]!.exile).toContain(rider);
    expect(s.objects[rider]!.def.name).toBe('Murderous Rider // Swift End');
    s = cast(s, rider);
    expect(s.players[0]!.battlefield).toContain(rider);
    s = cast(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), 'hand'), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === rider);
    expect(s.players[0]!.library[0]).toBe(rider);
  });

  it("Hildibrand: creature tokens get +1/+1; when it dies, its Adventure can be cast from the graveyard", () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const hil = give(s, 0, card("Hildibrand Manderville // Gentleman's Rise"), 'battlefield');
    s = cast(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), 'hand'), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === hil);
    expect(s.objects[hil]!.advGyUntil).toBeDefined();
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === hil && a.omen === true)));
    expect(tokens(s, 0, 'Zombie').length).toBe(1);
    expect(s.players[0]!.exile).toContain(hil);
  });

  it('Tataru Taru: an opponent drawing outside their turn makes a tapped Treasure, once a turn', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W']);
    s = cast(s, give(s, 0, card('Tataru Taru'), 'hand'));
    expect(tokens(s, 0, 'Treasure').length).toBe(1);
    expect(s.objects[tokens(s, 0, 'Treasure')[0]!]!.tapped).toBe(true);
  });

  it('Thancred Waters: another legendary permanent is indestructible while you control Thancred', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    const leg = give(s, 0, creature('Leg', 2, 2, { legendary: true }), 'battlefield');
    s = cast(s, give(s, 0, card('Thancred Waters'), 'hand'), undefined, leg);
    expect(s.objects[leg]!.grantKw).toContain('indestructible');
  });

  it('Hraesvelgr: ward {2}; entering makes a creature unblockable', () => {
    const d = card('Hraesvelgr of the First Brood');
    expect(d.ward).toBe(2);
    expect(d.keywords).toEqual(expect.arrayContaining(['flying', 'vigilance']));
  });

  it('Fandaniel: an opponent without a sacrifice loses 2 life per instant and sorcery in your graveyard', () => {
    let s = blankGame();
    give(s, 0, card('Fandaniel, Telophoroi Ascian'), 'battlefield');
    give(s, 0, ponder(1), 'graveyard');
    give(s, 0, zap, 'graveyard');
    s = settle(untilTurnOf(s, 1));
    expect(s.players[1]!.life).toBe(36);
  });

  it('Urianger: exiles the top card face down, then plays it for {2} less', () => {
    let s = blankGame();
    giveLands(s, 0, ['W']);
    const uri = give(s, 0, card('Urianger Augurelt'), 'battlefield', { ready: true });
    const top = give(s, 0, creature('Top', 3, 3, { cost: { generic: 3 } }), 'library');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === uri && a.ability === 0)));
    expect(s.players[0]!.exile).toContain(top);
    s = settle(untilTurnOf(s, 0));
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === uri && a.ability === 1)));
    s = cast(s, top);
    expect(s.players[0]!.battlefield).toContain(top);
    expect(s.players[0]!.life).toBe(42);
  });

  it("Archaeomancer's Map: two Plains to hand; a land when an opponent with more lands plays one", () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W']);
    give(s, 0, land('Plains'), 'library');
    give(s, 0, land('Plains'), 'library');
    s = cast(s, give(s, 0, card("Archaeomancer's Map"), 'hand'));
    expect(s.players[0]!.hand.filter((id) => s.objects[id]!.def.name === 'Plains').length).toBe(2);
  });

  it('Dig Through Time: delve pays for it; two of the top seven to hand', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U']);
    for (let i = 0; i < 6; i++) give(s, 0, land(), 'graveyard');
    const dig = give(s, 0, card('Dig Through Time'), 'hand');
    const hand = s.players[0]!.hand.length;
    s = cast(s, dig);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(s.players[0]!.exile.length).toBe(6);
  });

  it('Rite of Replication: kicked, five token copies', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U', 'U', 'U', 'U']);
    const ogre = give(s, 0, creature('Ogre', 3, 3), 'battlefield');
    s = cast(s, give(s, 0, card('Rite of Replication'), 'hand'), (a) => a.type === 'Cast' && a.kicked === true && a.target?.t === 'object' && a.target.id === ogre);
    expect(tokens(s, 0, 'Ogre').length).toBe(6);
  });

  it('Sublime Epiphany: the caster chooses its modes, each with its own target', () => {
    // Bits of the mode set: 1 counter a spell, 2 counter an ability, 4 bounce, 8 copy, 16 draw; Cast.mode is the set minus one.
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    const ogre = give(s, 0, creature('Ogre', 3, 3), 'battlefield');
    give(s, 0, creature('Elf', 1, 1), 'battlefield');
    const theirs = give(s, 1, artifact('Rock'), 'battlefield');
    const epiphany = give(s, 0, card('Sublime Epiphany'), 'hand');
    // Bounce, copy and draw: the draw's player goes with the Cast, then the bounce and copy targets are picked.
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === epiphany && a.mode === 4 + 8 + 16 - 1 && a.target?.t === 'player' && a.target.id === 2));
    expect(s.pickAsks.length).toBe(1);
    expect(legalActions(s).some((a) => a.type === 'PickTarget' && a.id === theirs)).toBe(true);
    s = act(s, { type: 'PickTarget', id: theirs });
    expect(legalActions(s).map((a) => (a.type === 'PickTarget' ? a.id : -1))).toContain(ogre);
    s = act(s, { type: 'PickTarget', id: ogre });
    const theirHand = s.players[2]!.hand.length;
    s = settle(s);
    expect(s.players[1]!.hand).toContain(theirs);
    expect(tokens(s, 0, 'Ogre').length).toBe(2);
    expect(tokens(s, 0, 'Elf').length).toBe(1);
    expect(s.players[2]!.hand.length).toBe(theirHand + 1);
    // Just one mode: draw a card yourself, nothing else happens.
    let t = blankGame();
    giveLands(t, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    give(t, 1, artifact('Rock'), 'battlefield');
    const hand = t.players[0]!.hand.length;
    t = cast(t, give(t, 0, card('Sublime Epiphany'), 'hand'), (a) => a.type === 'Cast' && a.mode === 16 - 1 && a.target?.t === 'player' && a.target.id === 0);
    expect(t.players[0]!.hand.length).toBe(hand + 1);
    expect(t.players[1]!.battlefield.length).toBe(1);
  });

  it('Sublime Epiphany counters the top opposing ability only when that mode is chosen', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    const epiphany = give(s, 0, card('Sublime Epiphany'), 'hand');
    s.stack.push({ id: s.nextItemId++, kind: 'trigger', source: 0, sourceName: 'Foe', controller: 1, ability: { effects: [{ k: 'draw', n: 3 }] }, target: null });
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === epiphany && a.mode === 2 - 1)).toBe(true);
    const hand1 = s.players[1]!.hand.length;
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === epiphany && a.mode === 2 - 1));
    s = settle(s);
    expect(s.players[1]!.hand.length).toBe(hand1);
  });

  it('Torrential Gearhulk: casts an instant from the graveyard free, then exiles it', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    const z = give(s, 0, zap, 'graveyard');
    s = cast(s, give(s, 0, card('Torrential Gearhulk'), 'hand'), undefined, z);
    expect(s.players[0]!.exile).toContain(z);
  });

  it('Crux of Fate destroys all non-Dragon creatures (or all Dragons)', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B']);
    const dragon = give(s, 1, creature('Drake', 4, 4, { typeLine: 'Creature — Dragon' }), 'battlefield');
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    s = cast(s, give(s, 0, card('Crux of Fate'), 'hand'), (a) => a.type === 'Cast' && a.mode === 1);
    expect(s.players[1]!.battlefield).toContain(dragon);
    expect(s.players[1]!.battlefield).not.toContain(bear);
  });

  it('Void Rend destroys a nonland permanent; Snuff Out costs 4 life with a Swamp', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'U', 'B']);
    const rock = give(s, 1, artifact('Rock'), 'battlefield');
    s = cast(s, give(s, 0, card('Void Rend'), 'hand'), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === rock);
    expect(s.players[1]!.graveyard).toContain(rock);
    give(s, 0, land('Swamp'), 'battlefield');
    const bear = give(s, 1, creature('Bear', 2, 2, { colors: ['G'] }), 'battlefield');
    const snuff = give(s, 0, card('Snuff Out'), 'hand');
    s = cast(s, snuff, (a) => a.type === 'Cast' && a.alt === true && a.target?.t === 'object' && a.target.id === bear);
    expect(s.players[1]!.graveyard).toContain(bear);
    expect(s.players[0]!.life).toBe(36);
  });

  it('Into the Story costs {3} less when an opponent has seven cards in the graveyard', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U']);
    const its = give(s, 0, card('Into the Story'), 'hand');
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === its)).toBe(false);
    for (let i = 0; i < 7; i++) give(s, 1, land(), 'graveyard');
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === its)).toBe(true);
  });

  it('Hermes: attacking with a Bird scries 2', () => {
    let s = blankGame();
    s.logging = true;
    give(s, 0, card('Hermes, Overseer of Elpis'), 'battlefield');
    const bird = give(s, 0, creature('Bird', 1, 1, { typeLine: 'Creature — Bird' }), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: bird, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    expect(s.log.some((l) => /Hermes/.test(l))).toBe(true);
  });
});

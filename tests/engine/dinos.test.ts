import { describe, expect, it } from 'vitest';
import { compileCard } from '../../src/data/compile';
import { creatureStats, enumTargets, hasKeyword, legalActions, type CardDef } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

const dino = (name: string, p = 2, t = 2, extra: Partial<CardDef> = {}): CardDef =>
  creature(name, p, t, { typeLine: 'Creature — Dinosaur', colors: ['G'], ...extra });
const artifact = (name: string, mv = 1): CardDef => ({ id: name, name, type: 'artifact', cost: { generic: mv }, power: 0, toughness: 0 });
const stats = (s: ReturnType<typeof blankGame>, id: number) => creatureStats(s, s.objects[id]!);
const names = (s: ReturnType<typeof blankGame>, seat: number) => s.players[seat]!.battlefield.map((id) => s.objects[id]!.def.name);
const target = (id: number) => ({ t: 'object' as const, id });
const castable = (s: ReturnType<typeof blankGame>, id?: number) => legalActions(s).some((a) => a.type === 'Cast' && (id === undefined || a.id === id));

function endTurn(s: ReturnType<typeof blankGame>) {
  s = act(s, { type: 'PassMain' });
  s = act(s, { type: 'DoneAttacking' });
  s = act(s, { type: 'PassMain' });
  return resolveAll(s);
}

describe('costs and mana', () => {
  it('Ghalta costs {1} less for each point of power you control', () => {
    const mk = (power: number) => {
      const s = blankGame();
      give(s, 0, creature('Ghalta', 12, 12, { cost: { generic: 10 }, selfReduce: { count: { of: 'totalPower' }, per: 1 } }));
      give(s, 0, creature('Big', power, power), 'battlefield');
      giveLands(s, 0, ['G', 'G', 'G', 'G']);
      return castable(s);
    };
    expect(mk(5)).toBe(false);
    expect(mk(6)).toBe(true);
  });
  it('Hulking Raptor produces mana even while summoning sick', () => {
    const s = blankGame();
    give(s, 0, dino('Raptor', 5, 5, { mana: { colors: ['G'], amount: 2, noSick: true } }), 'battlefield', { ready: false });
    give(s, 0, creature('Two', 2, 2, { cost: { generic: 2 } }));
    expect(castable(s)).toBe(true);
  });
  it('Ilysian Caryatid adds two mana with a power-4 creature', () => {
    const mk = (power: number) => {
      const s = blankGame();
      give(s, 0, creature('Caryatid', 1, 1, { mana: { colors: [], any: true, amount: 1, bonusIf: { power: 4, amount: 2 } } }), 'battlefield');
      give(s, 0, creature('Guy', power, power), 'battlefield');
      give(s, 0, creature('Two', 2, 2, { cost: { generic: 2 } }));
      return castable(s);
    };
    expect(mk(3)).toBe(false);
    expect(mk(4)).toBe(true);
  });
  it('Rishkar: creatures with counters tap for {G}', () => {
    const mk = (counters: number) => {
      const s = blankGame();
      give(s, 0, creature('Rishkar', 2, 2, { counterMana: true }), 'battlefield', { ready: false });
      const c = give(s, 0, creature('Guy', 1, 1), 'battlefield');
      s.objects[c]!.counters = counters;
      give(s, 0, creature('Green', 1, 1, { cost: { generic: 0, G: 1 } }));
      return castable(s);
    };
    expect(mk(0)).toBe(false);
    expect(mk(1)).toBe(true);
  });
  it('Loot: an extra land drop, and it digs for a creature', () => {
    let s = blankGame();
    const loot = give(s, 0, creature('Loot', 3, 3, { extraLand: 1, activated: [{ tap: true, mana: { generic: 0 }, effects: [{ k: 'lootDig', n: 6 }] }] }), 'battlefield');
    const l1 = give(s, 0, { id: 'F', name: 'Forest', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: ['G'], amount: 1 } });
    const l2 = give(s, 0, { id: 'F2', name: 'Forest2', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: ['G'], amount: 1 } });
    s = act(s, { type: 'PlayLand', id: l1 });
    expect(legalActions(s).some((a) => a.type === 'PlayLand' && a.id === l2)).toBe(true);
    s = act(s, { type: 'PlayLand', id: l2 });
    expect(legalActions(s).some((a) => a.type === 'PlayLand')).toBe(false);
    giveLands(s, 0, ['G']);
    const prize = give(s, 0, creature('Prize', 3, 3, { cost: { generic: 3 } }), 'library');
    give(s, 0, creature('TooBig', 9, 9, { cost: { generic: 9 } }), 'library');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === loot)));
    expect(s.players[0]!.battlefield).toContain(prize);
  });
  it('Yeva: green creature spells have flash', () => {
    let s = blankGame();
    give(s, 1, creature('Yeva', 1, 1, { flashFor: { type: 'creature', color: 'G' } }), 'battlefield');
    const flash = give(s, 1, creature('Green', 2, 2, { colors: ['G'] }));
    giveLands(s, 1, ['G']);
    const atk = give(s, 0, creature('Atk', 2, 2), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: atk, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === flash)).toBe(true);
  });
});

describe('triggers', () => {
  it('Elder Gargaroth picks a mode on attacking and blocking', () => {
    let s = blankGame();
    const options = [[{ k: 'token', n: 1, power: 3, toughness: 3, name: 'Beast', colors: ['G' as const] }], [{ k: 'gain', n: 3 }], [{ k: 'draw', n: 1 }]] as never;
    const garg = (): CardDef => creature('Garg', 6, 6, { triggers: [{ on: 'attacks', effects: [{ k: 'pickOne', options }] }, { on: 'blocks', effects: [{ k: 'pickOne', options }] }] });
    const g0 = give(s, 0, garg(), 'battlefield');
    const g1 = give(s, 1, garg(), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: g0, target: 1 });
    s = resolveAll(act(s, { type: 'DoneAttacking' }));
    s = act(s, { type: 'Block', blocker: g1, attacker: g0 });
    // Blocks trigger once blockers are declared (509.1i).
    expect(s.stack).toHaveLength(0);
    s = resolveAll(act(s, { type: 'DoneBlocking' }));
    // each trigger drew (hand under four cards) rather than making a Beast or gaining life
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(s.players[1]!.hand).toHaveLength(1);
  });
  it('Arasta: an opposing instant or sorcery makes a Spider', () => {
    let s = blankGame();
    give(s, 0, creature('Arasta', 1, 3, { triggers: [{ on: 'cast', who: 'opp', filter: { typeAny: ['instant', 'sorcery'] }, effects: [{ k: 'token', n: 1, power: 1, toughness: 2, name: 'Spider', colors: ['G'], keywords: ['reach'] }] }] }), 'battlefield');
    s.active = 1;
    s.decider = 1;
    const bolt = give(s, 1, spell('Spark', 'instant', { generic: 0, R: 1 }, { target: 'player', effects: [{ k: 'damage', n: 1 }] }));
    const bear = give(s, 1, creature('Bear', 2, 2, { cost: { generic: 0, R: 1 } }));
    giveLands(s, 1, ['R', 'R']);
    s = cast(s, bear);
    expect(names(s, 0)).not.toContain('Spider');
    s = cast(s, bolt, { t: 'player', id: 2 });
    expect(names(s, 0)).toContain('Spider');
    expect(hasKeyword(s.objects[s.players[0]!.battlefield[1]!]!, 'reach')).toBe(true);
  });
  it('Hammerskull gets a stun counter unless you control another Dinosaur', () => {
    const run = (other: boolean) => {
      let s = blankGame();
      const h = give(s, 0, dino('Hammerskull', 3, 3, { triggers: [{ on: 'attacks', cond: { noOtherSubtype: 'Dinosaur' }, effects: [{ k: 'stun' }] }] }), 'battlefield');
      if (other) give(s, 0, dino('Friend'), 'battlefield');
      s = attack(s, [h], 1);
      return s.objects[h]!.stun;
    };
    expect(run(false)).toBe(1);
    expect(run(true)).toBe(0);
  });
  it('a stunned creature skips its next untap', () => {
    let s = blankGame();
    const h = give(s, 0, creature('Stunned', 3, 3), 'battlefield');
    s.objects[h]!.tapped = true;
    s.objects[h]!.stun = 1;
    s = endTurn(s);
    s = endTurn(endTurn(endTurn(s)));
    expect(s.active).toBe(0);
    expect(s.objects[h]!.tapped).toBe(true);
    expect(s.objects[h]!.stun).toBe(0);
  });
  it('Surrak and Goreclaw: counter and haste for the creature that entered', () => {
    let s = blankGame();
    give(s, 0, creature('Surrak', 5, 5, { triggers: [{ on: 'creatureEtb', filter: { nontoken: true }, effects: [{ k: 'subjectBoost', counters: 1, haste: true }] }] }), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2));
    giveLands(s, 0, ['G']);
    s = cast(s, bear);
    expect(s.objects[bear]!.counters).toBe(1);
    expect(hasKeyword(s.objects[bear]!, 'haste')).toBe(true);
  });
  it('beginning of combat: Surrak gives haste at total power 8; Unnatural Growth doubles for every combat', () => {
    let s = blankGame();
    give(s, 0, creature('Surrak', 4, 4, { triggers: [{ on: 'combatStart', cond: { totalPower: 8 }, target: 'ownCreature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['haste'] }] }] }), 'battlefield');
    const fresh = give(s, 0, creature('Fresh', 4, 4), 'battlefield', { ready: false });
    give(s, 1, creature('Growth', 1, 1, { triggers: [{ on: 'combatStart', who: 'any', effects: [{ k: 'doubleAll' }] }] }), 'battlefield');
    const mine = give(s, 1, creature('Big', 3, 3), 'battlefield');
    s = resolveAll(act(s, { type: 'PassMain' }));
    expect([...s.players[0]!.battlefield].some((id) => hasKeyword(s.objects[id]!, 'haste'))).toBe(true);
    expect(fresh).toBeGreaterThan(0);
    expect(stats(s, mine)).toEqual([6, 6]);
  });
  it('Thickest in the Thicket: counters equal to power; draws only with the greatest power', () => {
    let s = blankGame();
    const t = give(s, 0, creature('Grower', 3, 3), 'battlefield');
    const spellId = give(s, 0, spell('Thicket', 'sorcery', { generic: 1 }, { target: 'creature', effects: [{ k: 'doubleCounters' }] }));
    giveLands(s, 0, ['G']);
    s = cast(s, spellId, target(t));
    expect(s.objects[t]!.counters).toBe(3);
    const draws = (rival: number) => {
      let g = blankGame();
      give(g, 0, creature('Me', 4, 4, { triggers: [{ on: 'endStep', cond: { greatestPower: true }, effects: [{ k: 'draw', n: 2 }] }] }), 'battlefield');
      give(g, 1, creature('Rival', rival, rival), 'battlefield');
      g = endTurn(g);
      return g.players[0]!.hand.length;
    };
    expect(draws(4)).toBe(2);
    expect(draws(5)).toBe(0);
  });
  it('Whiptongue Hydra: destroys fliers and grows for each', () => {
    let s = blankGame();
    give(s, 1, creature('F1', 1, 1, { keywords: ['flying'] }), 'battlefield');
    give(s, 1, creature('F2', 1, 1, { keywords: ['flying'] }), 'battlefield');
    give(s, 1, creature('Ground', 1, 1), 'battlefield');
    const h = give(s, 0, creature('Hydra', 5, 5, { triggers: [{ on: 'etb', effects: [{ k: 'destroyAll', filter: { type: 'creature', keyword: 'flying' }, countersSelf: true }] }] }));
    giveLands(s, 0, ['G']);
    s = cast(s, h);
    expect(s.objects[h]!.counters).toBe(2);
    expect(names(s, 1).filter((n) => !n.startsWith('Basic'))).toEqual(['Ground']);
  });
  it('Verdant Sun\'s Avatar gains life equal to toughness, including its own', () => {
    let s = blankGame();
    const av = give(s, 0, dino('Avatar', 5, 5, { triggers: [{ on: 'creatureEtb', includeSelf: true, effects: [{ k: 'gainToughness' }] }] }));
    const bear = give(s, 0, creature('Bear', 2, 3));
    giveLands(s, 0, ['G', 'G']);
    s = cast(s, av);
    expect(s.players[0]!.life).toBe(45);
    s = cast(s, bear);
    expect(s.players[0]!.life).toBe(48);
  });
});

describe('combat rules', () => {
  it('Arachnogenesis: Spiders for each attacker, and non-Spiders deal no combat damage', () => {
    let s = blankGame();
    const a = give(s, 0, creature('A', 3, 3), 'battlefield');
    const b = give(s, 0, creature('B', 3, 3), 'battlefield');
    const web = give(s, 1, spell('Web', 'instant', { generic: 0, G: 1 }, { effects: [
      { k: 'token', n: 0, xFrom: { of: 'attackingYou' }, power: 1, toughness: 2, name: 'Spider', colors: ['G'], keywords: ['reach'] },
      { k: 'fogNon', subtype: 'Spider' },
    ] }));
    giveLands(s, 1, ['G']);
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: a, target: 1 });
    s = act(s, { type: 'Attack', id: b, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === web)));
    while (s.step === 'blockers' && s.combat?.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    expect(names(s, 1).filter((n) => n === 'Spider')).toHaveLength(2);
    expect(s.players[1]!.life).toBe(40);
  });
  it('Steel Leaf Champion can only be blocked by power 3 or more', () => {
    const mk = (blockerPower: number) => {
      let s = blankGame();
      const champ = give(s, 0, creature('Champ', 5, 5, { minBlockerPower: 3 }), 'battlefield');
      const blk = give(s, 1, creature('Blocker', blockerPower, 4), 'battlefield');
      s = act(s, { type: 'PassMain' });
      s = act(s, { type: 'Attack', id: champ, target: 1 });
      s = act(s, { type: 'DoneAttacking' });
      return legalActions(s).some((a) => a.type === 'Block' && a.blocker === blk);
    };
    expect(mk(2)).toBe(false);
    expect(mk(3)).toBe(true);
  });
  it('Challenger Troll: big creatures cannot be double-blocked', () => {
    const mk = (power: number) => {
      let s = blankGame();
      give(s, 0, creature('Troll', 6, 5, { singleBlockBig: true }), 'battlefield');
      const atk = give(s, 0, creature('Atk', power, power), 'battlefield');
      const b1 = give(s, 1, creature('B1', 1, 1), 'battlefield');
      const b2 = give(s, 1, creature('B2', 1, 1), 'battlefield');
      s = act(s, { type: 'PassMain' });
      s = act(s, { type: 'Attack', id: atk, target: 1 });
      s = act(s, { type: 'DoneAttacking' });
      s = act(s, { type: 'Block', blocker: b1, attacker: atk });
      return legalActions(s).some((a) => a.type === 'Block' && a.blocker === b2);
    };
    expect(mk(4)).toBe(false);
    expect(mk(3)).toBe(true);
  });
  it("Rhonas can't attack or block without another power-4 creature", () => {
    const mk = (power: number) => {
      const s = blankGame();
      give(s, 0, creature('Rhonas', 5, 5, { needsBigAlly: true }), 'battlefield');
      give(s, 0, creature('Ally', power, power), 'battlefield');
      const t = act(s, { type: 'PassMain' });
      return new Set(legalActions(t).filter((a) => a.type === 'Attack').map((a) => (a as { id: number }).id)).size;
    };
    expect(mk(3)).toBe(1); // only the ally
    expect(mk(4)).toBe(2);
    const s = blankGame();
    const r = give(s, 0, creature('Rhonas', 5, 5), 'battlefield');
    expect(enumTargets(s, 'otherCreature', 0, r).some((t) => t.t === 'object' && t.id === r)).toBe(false);
  });
  it('Paradise Druid has hexproof only while untapped', () => {
    const mk = (tapped: boolean) => {
      const s = blankGame();
      const d = give(s, 1, creature('Druid', 1, 1, { anthems: [{ power: 0, toughness: 0, self: true, keywords: ['hexproof'], cond: { untapped: true } }] }), 'battlefield');
      s.objects[d]!.tapped = tapped;
      const t = act(s, { type: 'PassMain' });
      return enumTargets(t, 'creature', 0).some((x) => x.t === 'object' && x.id === d);
    };
    expect(mk(false)).toBe(false);
    expect(mk(true)).toBe(true);
  });
});

describe('spells', () => {
  it('Ezuri\'s Predation: a Beast fights each opposing creature', () => {
    let s = blankGame();
    give(s, 1, creature('A', 2, 2), 'battlefield');
    give(s, 1, creature('B', 3, 3), 'battlefield');
    const e = give(s, 0, spell('Predation', 'sorcery', { generic: 1 }, { effects: [{ k: 'predation' }] }));
    giveLands(s, 0, ['G']);
    s = cast(s, e);
    expect(names(s, 1).filter((n) => !n.startsWith('Basic'))).toHaveLength(0);
    expect(names(s, 0).filter((n) => n === 'Phyrexian Beast')).toHaveLength(2);
  });
  it('Beast Within gives the target\'s controller a Beast', () => {
    let s = blankGame();
    const v = give(s, 1, creature('Victim', 2, 2), 'battlefield');
    const bw = give(s, 0, spell('Beast Within', 'instant', { generic: 1 }, { target: 'permanent', effects: [{ k: 'destroy' }, { k: 'token', n: 1, power: 3, toughness: 3, name: 'Beast', colors: ['G'], forTarget: true }] }));
    giveLands(s, 0, ['G']);
    s = cast(s, bw, target(v));
    expect(names(s, 1)).toContain('Beast');
    expect(names(s, 0)).not.toContain('Beast');
  });
  it('Monstrous Onslaught splits damage among opposing creatures', () => {
    let s = blankGame();
    give(s, 0, creature('Big', 5, 5), 'battlefield');
    give(s, 1, creature('A', 2, 2), 'battlefield');
    give(s, 1, creature('B', 3, 3), 'battlefield');
    const o = give(s, 0, spell('Onslaught', 'sorcery', { generic: 1 }, { effects: [{ k: 'divideDamage' }] }));
    giveLands(s, 0, ['G']);
    s = cast(s, o);
    expect(names(s, 1).filter((n) => !n.startsWith('Basic'))).toHaveLength(0);
  });
  it('Ram Through tramples over excess damage to the controller', () => {
    let s = blankGame();
    give(s, 0, creature('Rammer', 5, 5, { keywords: ['trample'] }), 'battlefield');
    const v = give(s, 1, creature('Small', 2, 2), 'battlefield');
    const r = give(s, 0, spell('Ram', 'instant', { generic: 1 }, { target: 'opponentCreature', effects: [{ k: 'bite', trampleExcess: true }] }));
    giveLands(s, 0, ['G']);
    s = cast(s, r, target(v));
    expect(s.players[1]!.life).toBe(37);
  });
  it('Rishkar\'s Expertise draws by greatest power and puts a cheap permanent onto the battlefield', () => {
    let s = blankGame();
    give(s, 0, creature('Big', 4, 4), 'battlefield');
    const cheap = give(s, 0, creature('Cheap', 3, 3, { cost: { generic: 3 } }));
    const dear = give(s, 0, creature('Dear', 7, 7, { cost: { generic: 7 } }));
    const x = give(s, 0, spell('Expertise', 'sorcery', { generic: 1 }, { effects: [{ k: 'draw', n: 0, xFrom: { of: 'greatestPower' } }, { k: 'freeCast', maxMv: 5 }] }));
    giveLands(s, 0, ['G']);
    s = cast(s, x);
    expect(s.players[0]!.battlefield).toContain(cheap);
    expect(s.players[0]!.hand).toContain(dear);
    expect(s.players[0]!.hand).toHaveLength(5); // Dear plus four drawn
  });
  it('Shamanic Revelation counts creatures and big creatures', () => {
    let s = blankGame();
    give(s, 0, creature('Big', 4, 4), 'battlefield');
    give(s, 0, creature('Small', 1, 1), 'battlefield');
    const r = give(s, 0, spell('Revelation', 'sorcery', { generic: 1 }, { effects: [
      { k: 'draw', n: 0, xFrom: { of: 'permanents', filter: { type: 'creature' } } },
      { k: 'gain', n: 0, byX: 4, xFrom: { of: 'permanents', filter: { type: 'creature', minPower: 4 } } },
    ] }));
    giveLands(s, 0, ['G']);
    s = cast(s, r);
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(s.players[0]!.life).toBe(44);
  });
  it('Tamiyo\'s Safekeeping targets only your own permanents', () => {
    const s = blankGame();
    const mine = give(s, 0, artifact('Mine'), 'battlefield');
    const theirs = give(s, 1, artifact('Theirs'), 'battlefield');
    const ids = enumTargets(s, 'ownPermanent', 0).map((t) => (t.t === 'object' ? t.id : -1));
    expect(ids).toContain(mine);
    expect(ids).not.toContain(theirs);
  });
  it('Scavenging Ooze eats a graveyard card and grows on creatures', () => {
    let s = blankGame();
    const ooze = give(s, 0, creature('Ooze', 2, 2, { activated: [{ tap: false, mana: { generic: 0, G: 1 }, target: 'graveyardCard', effects: [{ k: 'oozeEat' }] }] }), 'battlefield');
    const dead = give(s, 1, creature('Dead', 1, 1), 'graveyard');
    const land = give(s, 1, artifact('Junk'), 'graveyard');
    giveLands(s, 0, ['G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.target?.t === 'object' && a.target.id === dead)));
    expect(s.objects[ooze]!.counters).toBe(1);
    expect(s.players[0]!.life).toBe(41);
    expect(s.players[1]!.exile).toContain(dead);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.target?.t === 'object' && a.target.id === land)));
    expect(s.objects[ooze]!.counters).toBe(1);
  });
  it('Scrapshooter: promising the gift lets the opponent draw and destroys an artifact', () => {
    const mk = (gift: boolean) => {
      let s = blankGame();
      const rock = give(s, 1, artifact('Rock'), 'battlefield');
      const c = give(s, 0, creature('Scrapshooter', 3, 3, { gift: true, triggers: [{ on: 'etb', cond: { kicked: true }, target: 'artifactOrEnchantment', optional: true, effects: [{ k: 'destroy' }] }] }));
      giveLands(s, 0, ['G']);
      s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === c && !!a.gift === gift)));
      return { gone: !s.players[1]!.battlefield.includes(rock), drew: s.players[1]!.hand.length };
    };
    expect(mk(true)).toEqual({ gone: true, drew: 1 });
    expect(mk(false)).toEqual({ gone: false, drew: 0 });
  });
  it('Collective Resistance offers each mode', () => {
    const c = compileCard({ name: 'Collective Resistance', type: 'Instant', types: ['Instant'], manaCost: '{1}{G}', text: 'Escalate {G}\nChoose one or more —\n• Destroy target artifact.\n• Destroy target enchantment.\n• Target creature gains hexproof and indestructible until end of turn.' });
    expect(c.issues).toEqual([]);
    expect(c.def.spell?.modes).toHaveLength(3);
  });
});

describe('equipment, auras and hidden cards', () => {
  it('Tangleweave Armor: +X/+X where X is the greatest mana value among your commanders', () => {
    const s = blankGame();
    const cmd = give(s, 0, creature('Commander', 2, 2, { cost: { generic: 5 } }), 'battlefield');
    s.objects[cmd]!.isCommander = true;
    const host = give(s, 0, creature('Host', 1, 1), 'battlefield');
    const eq = give(s, 0, { ...artifact('Armor'), grants: { perCount: { count: { of: 'commanderMv' }, power: 1, toughness: 1 } } }, 'battlefield');
    s.objects[eq]!.attachedTo = host;
    const t = act(s, { type: 'PassMain' });
    expect(stats(t, host)).toEqual([6, 6]);
  });
  it("Kenrith's Transformation: a vanilla 3/3 that loses its abilities", () => {
    let s = blankGame();
    const host = give(s, 1, creature('Dragon', 6, 6, { keywords: ['flying'], triggers: [{ on: 'attacks', effects: [{ k: 'draw', n: 1 }] }] }), 'battlefield');
    const aura = give(s, 0, { ...artifact('Transformation'), type: 'enchantment', attach: 'creature', grants: { blank: [3, 3] } });
    giveLands(s, 0, ['G']);
    s = cast(s, aura, target(host));
    expect(stats(s, host)).toEqual([3, 3]);
    expect(hasKeyword(s.objects[host]!, 'flying')).toBe(false);
    expect(s.objects[host]!.blank).toBe(true);
  });
  it('Hideaway: hides the best card, and plays it free at total power 10', () => {
    let s = blankGame();
    const bridge = give(s, 0, { id: 'Bridge', name: 'Bridge', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: ['G'], amount: 1 }, triggers: [{ on: 'etb', effects: [{ k: 'hideaway', n: 4 }] }], activated: [{ tap: true, mana: { generic: 0 }, cond: { totalPower: 10 }, effects: [{ k: 'playHidden' }] }] });
    const prize = give(s, 0, creature('Prize', 4, 4, { cost: { generic: 5 } }), 'library');
    give(s, 0, creature('Dud', 1, 1, { cost: { generic: 1 } }), 'library');
    s = resolveAll(act(s, { type: 'PlayLand', id: bridge }));
    expect(s.objects[bridge]!.hidden).toBe(prize);
    expect(s.players[0]!.exile).toContain(prize);
    give(s, 0, creature('Huge', 10, 10), 'battlefield');
    s.objects[bridge]!.tapped = false;
    s.objects[bridge]!.summoningSick = false;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === bridge)));
    expect(s.players[0]!.battlefield).toContain(prize);
  });
  it('Clifftop Lookout: reveals until a land and puts it onto the battlefield tapped', () => {
    let s = blankGame();
    const frog = give(s, 0, creature('Frog', 1, 1, { triggers: [{ on: 'etb', effects: [{ k: 'landDig' }] }] }));
    const land = give(s, 0, { id: 'Island', name: 'Island', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: ['U'], amount: 1 } }, 'library');
    give(s, 0, creature('Spell1', 1, 1), 'library');
    give(s, 0, creature('Spell2', 1, 1), 'library');
    giveLands(s, 0, ['G']);
    s = cast(s, frog);
    expect(s.players[0]!.battlefield).toContain(land);
    expect(s.objects[land]!.tapped).toBe(true);
  });
});

describe('compiled Tramplesaurus Rex cards', () => {
  const raw = (name: string, text: string, extra: Record<string, unknown> = {}) => ({ name, type: 'Creature — Elf Knight', types: ['Creature'], subtypes: ['Elf', 'Knight'], text, power: '4', toughness: '4', manaCost: '{G}', ...extra });
  it('compiles the statics', () => {
    expect(compileCard(raw('Steel Leaf Champion', "Steel Leaf Champion can't be blocked by creatures with power 2 or less.")).def.minBlockerPower).toBe(3);
    const ghalta = compileCard(raw('Ghalta, Primal Hunger', 'Trample\nGhalta, Primal Hunger costs {X} less to cast, where X is the total power of creatures you control.', { manaCost: '{10}{G}{G}' }));
    expect(ghalta.issues).toEqual([]);
    expect(ghalta.def.selfReduce?.count.of).toBe('totalPower');
    const garg = compileCard(raw('Elder Gargaroth', 'Vigilance, reach, trample\nWhenever Elder Gargaroth attacks or blocks, choose one —\n• Create a 3/3 green Beast creature token.\n• You gain 3 life.\n• Draw a card.'));
    expect(garg.issues).toEqual([]);
    expect(garg.def.triggers?.map((t) => t.on)).toEqual(['attacks', 'blocks']);
  });
});

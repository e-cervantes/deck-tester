import { describe, expect, it } from 'vitest';
import { creatureStats, hasKeyword, legalActions, type Action, type CardDef } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

const art = (name: string, cost = 2, extra: Partial<CardDef> = {}): CardDef => ({
  id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: cost }, power: 0, toughness: 0, ...extra,
});
const artCreature = (name: string, p: number, t: number, extra: Partial<CardDef> = {}): CardDef =>
  creature(name, p, t, { typeLine: 'Artifact Creature — Construct', cost: { generic: 1 }, ...extra });
const stats = (s: ReturnType<typeof blankGame>, id: number) => creatureStats(s, s.objects[id]!);
const toAttackers = (s: ReturnType<typeof blankGame>) => act(s, { type: 'PassMain' });
const attacks = (s: ReturnType<typeof blankGame>) => legalActions(s).filter((a) => a.type === 'Attack');

describe('attack tax (Propaganda)', () => {
  const propaganda = art('Propaganda', 4, { attackTax: 2 });
  it('is not offered without the mana, and is paid per attacker', () => {
    let s = blankGame();
    give(s, 1, propaganda, 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    giveLands(s, 0, ['G']);
    expect(attacks(toAttackers(s)).some((a) => a.type === 'Attack' && a.target === 1)).toBe(false);
    s = blankGame();
    give(s, 1, propaganda, 'battlefield');
    const b2 = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    giveLands(s, 0, ['G', 'G']);
    s = toAttackers(s);
    s = act(s, find(s, (a) => a.type === 'Attack' && a.id === b2 && a.target === 1));
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped && s.objects[id]!.def.type === 'land')).toHaveLength(2);
    void bear;
  });
});

describe('must attack', () => {
  it('removes the option to skip the attack', () => {
    let s = blankGame();
    give(s, 0, creature('Juggernaut', 5, 3, { keywords: ['mustAttack'] }), 'battlefield');
    s = toAttackers(s);
    expect(legalActions(s).some((a) => a.type === 'DoneAttacking')).toBe(false);
    s = act(s, attacks(s)[0]!);
    expect(legalActions(s).some((a) => a.type === 'DoneAttacking')).toBe(true);
  });
  it('can be skipped when nothing is able to attack it (summoning sick)', () => {
    let s = blankGame();
    give(s, 0, creature('Juggernaut', 5, 3, { keywords: ['mustAttack'] }), 'battlefield', { ready: false });
    s = toAttackers(s);
    expect(legalActions(s).some((a) => a.type === 'DoneAttacking')).toBe(true);
  });
});

describe('ward', () => {
  const bolt = spell('Bolt', 'instant', { generic: 0, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] });
  it('is a trigger: the caster pays the extra mana when it resolves', () => {
    let s = blankGame();
    const boss = give(s, 1, creature('Warded', 2, 5, { ward: 4 }), 'battlefield');
    const b = give(s, 0, bolt);
    giveLands(s, 0, ['R', 'R', 'R']);
    // A warded permanent is a legal target even when the ward can't be paid (it is listed last for the engine's pick).
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === boss)).toBe(true);
    giveLands(s, 0, ['R', 'R', 'R']);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === b && a.target?.t === 'object' && a.target.id === boss));
    // The ward trigger goes on the stack above the spell.
    expect(s.stack.length).toBe(2);
    s = resolveAll(s);
    expect(s.objects[boss]!.damage).toBe(3);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped)).toHaveLength(5);
  });
  it('counters the spell when the ward cannot be paid after the spell is paid for', () => {
    let s = blankGame();
    const boss = give(s, 1, creature('Warded', 2, 5, { ward: 2 }), 'battlefield');
    const b = give(s, 0, bolt);
    giveLands(s, 0, ['R', 'R']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === b && a.target?.t === 'object' && a.target.id === boss)));
    expect(s.objects[boss]!.damage).toBe(0);
    expect(s.players[0]!.graveyard).toContain(b);
  });
});

describe('improvise', () => {
  it('artifacts pay the generic part of the cost', () => {
    const s = blankGame();
    const big = give(s, 0, artCreature('Cannoneer', 4, 4, { cost: { generic: 5, U: 1 }, improvise: true }));
    giveLands(s, 0, ['U']);
    give(s, 0, art('Rock1'), 'battlefield');
    give(s, 0, art('Rock2'), 'battlefield');
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === big)).toBe(false);
    for (let i = 0; i < 3; i++) give(s, 0, art(`Rock${i + 3}`), 'battlefield');
    const next = act(s, find(s, (a) => a.type === 'Cast' && a.id === big));
    expect(next.players[0]!.battlefield.filter((id) => next.objects[id]!.tapped)).toHaveLength(6);
  });
});

describe('Kappa Cannoneer style trigger', () => {
  it('grows and becomes unblockable when an artifact enters', () => {
    let s = blankGame();
    const kappa = give(s, 0, artCreature('Kappa', 4, 4, {
      triggers: [{ on: 'permanentEtb', filter: { artifact: true }, includeSelf: true, effects: [{ k: 'counters', n: 1 }, { k: 'pump', power: 0, toughness: 0, keywords: ['unblockable'] }] }],
    }), 'battlefield');
    const rock = give(s, 0, art('Rock', 1));
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === rock)));
    expect(stats(s, kappa)).toEqual([5, 5]);
    expect(s.objects[kappa]!.tempKeywords).toContain('unblockable');
  });
});

describe('Aetherize', () => {
  const aetherize = spell('Aetherize', 'instant', { generic: 3, U: 1 }, { effects: [{ k: 'bounceAttackers' }] });
  it('can be cast by the defender before blocks and sends the attackers home', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const aeth = give(s, 1, aetherize);
    giveLands(s, 1, ['U', 'U', 'U', 'U']);
    s = toAttackers(s);
    s = act(s, { type: 'Attack', id: bear, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    // The declare attackers window: the attacker has nothing to do, so the defender has priority.
    expect(s.window).toBe('attack');
    expect(s.decider).toBe(1);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === aeth)));
    expect(s.players[0]!.hand).toContain(bear);
    expect(s.players[1]!.life).toBe(40);
  });
});

describe('sweepers', () => {
  it('All Is Dust sacrifices every coloured permanent', () => {
    let s = blankGame();
    const red = give(s, 0, creature('Red', 2, 2, { cost: { generic: 0, R: 1 } }), 'battlefield');
    const grey = give(s, 1, artCreature('Grey', 2, 2, { cost: { generic: 2 } }), 'battlefield');
    const dust = give(s, 0, spell('All Is Dust', 'sorcery', { generic: 7 }, { effects: [{ k: 'sacColored' }] }));
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === dust)));
    expect(s.players[0]!.graveyard).toContain(red);
    expect(s.players[1]!.battlefield).toContain(grey);
  });
  it("Nevinyrral's Disk destroys artifacts, creatures and enchantments but not lands", () => {
    let s = blankGame();
    const disk = give(s, 0, art('Disk', 1, { activated: [{ tap: true, mana: { generic: 1 }, effects: [{ k: 'destroyAllTypes', types: ['artifact', 'creature', 'enchantment'] }] }] }), 'battlefield');
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const rock = give(s, 1, art('Rock'), 'battlefield');
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === disk)));
    expect(s.players[1]!.graveyard).toEqual(expect.arrayContaining([bear, rock]));
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.type === 'land')).toHaveLength(1);
    expect(s.players[0]!.graveyard).toContain(disk);
  });
});

describe('Thirst for Knowledge', () => {
  it('draws three and discards an artifact instead of two cards', () => {
    let s = blankGame();
    const t = give(s, 0, spell('Thirst', 'instant', { generic: 2, U: 1 }, { effects: [{ k: 'thirst' }] }));
    const rock = give(s, 0, art('Rock', 2));
    giveLands(s, 0, ['U', 'U', 'U']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === t)));
    // The player chooses the discards; the engine's own pick (listed first) is the cheap artifact alone.
    while (s.discards.length) s = act(s, legalActions(s)[0]!);
    expect(s.players[0]!.hand).toHaveLength(3); // rock discarded: 1 + 3 - 1... the artifact left, three drawn cards stay
    expect(s.players[0]!.graveyard).toContain(rock);
  });
  it('discards two cards without an artifact', () => {
    let s = blankGame();
    const t = give(s, 0, spell('Thirst', 'instant', { generic: 2, U: 1 }, { effects: [{ k: 'thirst' }] }));
    giveLands(s, 0, ['U', 'U', 'U']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === t)));
    while (s.discards.length) s = act(s, legalActions(s)[0]!);
    expect(s.players[0]!.hand).toHaveLength(1);
  });
});

describe('page counters (Mazemind Tome)', () => {
  const tome = art('Tome', 2, {
    counterExile: { at: 4, gain: 4 },
    activated: [{ tap: true, addCharge: 1, effects: [{ k: 'scry', n: 1 }] }, { tap: true, addCharge: 1, mana: { generic: 2 }, effects: [{ k: 'draw', n: 1 }] }],
  });
  it('is exiled with the fourth counter and gains 4 life', () => {
    let s = blankGame();
    const t = give(s, 0, tome, 'battlefield');
    s.objects[t]!.charge = 3;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === t && a.ability === 0)));
    expect(s.players[0]!.exile).toContain(t);
    expect(s.players[0]!.life).toBe(44);
  });
});

describe('Steel Hellkite', () => {
  it('only offers X values that hit something, once each turn', () => {
    let s = blankGame();
    const hk = give(s, 0, creature('Hellkite', 5, 5, {
      activated: [{ tap: false, xCost: true, once: true, effects: [{ k: 'destroyMvDamaged' }] }],
    }), 'battlefield');
    const three = give(s, 1, art('Three', 3), 'battlefield');
    const two = give(s, 1, art('Two', 2), 'battlefield');
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    s.players[1]!.damagedBy.push(hk);
    const xs = legalActions(s).filter((a): a is Extract<Action, { type: 'Activate' }> => a.type === 'Activate').map((a) => a.x);
    expect(xs.sort()).toEqual([2, 3]);
    s = resolveAll(act(s, { type: 'Activate', id: hk, ability: 0, x: 3 }));
    expect(s.players[1]!.graveyard).toContain(three);
    expect(s.players[1]!.battlefield).toContain(two);
    expect(legalActions(s).some((a) => a.type === 'Activate')).toBe(false);
  });
});

describe('Duplicant', () => {
  it('exiles a nontoken creature and copies its stats and types', () => {
    let s = blankGame();
    const dragon = give(s, 1, creature('Dragon', 4, 4, { typeLine: 'Creature — Dragon' }), 'battlefield');
    const dup = give(s, 0, artCreature('Duplicant', 2, 4, { cost: { generic: 1 }, triggers: [{ on: 'etb', target: 'nontokenCreature', effects: [{ k: 'duplicate' }] }] }));
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === dup)));
    expect(s.players[1]!.exile).toContain(dragon);
    expect(stats(s, dup)).toEqual([4, 4]);
    expect(s.objects[dup]!.def.typeLine).toMatch(/Shapeshifter Dragon/);
  });
});

describe('Myr Battlesphere', () => {
  it('taps its untapped Myr for +X/+0 and X damage', () => {
    let s = blankGame();
    const sphere = give(s, 0, artCreature('Sphere', 4, 7, { triggers: [{ on: 'attacks', effects: [{ k: 'tapMyr' }] }] }), 'battlefield');
    const m1 = give(s, 0, creature('Myr', 1, 1, { typeLine: 'Token Artifact Creature — Myr' }), 'battlefield', { token: true });
    const m2 = give(s, 0, creature('Myr', 1, 1, { typeLine: 'Token Artifact Creature — Myr' }), 'battlefield', { token: true });
    s = toAttackers(s);
    s = act(s, { type: 'Attack', id: sphere, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(s);
    expect(s.objects[m1]!.tapped && s.objects[m2]!.tapped).toBe(true);
    expect(stats(s, sphere)[0]).toBe(6);
    expect(s.players[1]!.life).toBe(38);
  });
});

describe('Fall from Favor', () => {
  it('taps the creature, makes you monarch, and it stays tapped while you are the monarch', () => {
    let s = blankGame();
    const victim = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const aura: CardDef = {
      id: 'ffa', name: 'Fall from Favor', type: 'enchantment', typeLine: 'Enchantment — Aura', cost: { generic: 0 }, power: 0, toughness: 0,
      attach: 'creature', grants: { frozenUnlessMonarch: true },
      triggers: [{ on: 'etb', effects: [{ k: 'tapAttached' }, { k: 'monarch' }] }],
    };
    const a = give(s, 0, aura);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === a && x.target?.t === 'object' && x.target.id === victim)));
    expect(s.objects[victim]!.tapped).toBe(true);
    expect(s.players[0]!.monarch).toBe(true);
    // Run through to seat 1's turn: the Bear stays tapped.
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(act(s, { type: 'PassMain' }));
    expect(s.active).toBe(1);
    expect(s.objects[victim]!.tapped).toBe(true);
  });
});

describe('Forsaken Monument', () => {
  it('doubles colourless mana', () => {
    const s = blankGame();
    give(s, 0, art('Monument', 6, { colorlessBonus: 1 }), 'battlefield');
    give(s, 0, { id: 'waste', name: 'Waste', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: [], amount: 1 } }, 'battlefield');
    give(s, 0, art('Two', 2), 'hand');
    expect(legalActions(s).some((a) => a.type === 'Cast')).toBe(true);
  });
  it('gains 2 life when you cast a colourless spell', () => {
    let s = blankGame();
    give(s, 0, art('Monument', 6, { triggers: [{ on: 'cast', filter: { colorless: true }, effects: [{ k: 'gain', n: 2 }] }] }), 'battlefield');
    const rock = give(s, 0, art('Rock', 1));
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === rock)));
    expect(s.players[0]!.life).toBe(42);
  });
});

describe('draw triggers', () => {
  const draw2 = spell('Draw2', 'instant', { generic: 0, U: 1 }, { effects: [{ k: 'draw', n: 2 }] });
  it('"your second card each turn" fires once', () => {
    let s = blankGame();
    const fab = give(s, 0, creature('Fabricator', 1, 3, { triggers: [{ on: 'youDraw', cond: { secondDraw: true }, effects: [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Thopter', keywords: ['flying'], artifact: true }] }] }), 'battlefield');
    const d = give(s, 0, draw2);
    giveLands(s, 0, ['U']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === d)));
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.name === 'Thopter')).toHaveLength(1);
    void fab;
  });
  it("Mind's Eye lets you pay {1} to draw when an opponent draws", () => {
    let s = blankGame();
    give(s, 1, art('Eye', 4, { triggers: [{ on: 'oppDraw', pay: { generic: 1 }, effects: [{ k: 'draw', n: 1 }] }] }), 'battlefield');
    giveLands(s, 1, ['U', 'U', 'U']);
    const d = give(s, 0, draw2);
    giveLands(s, 0, ['U']);
    const before = s.players[1]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === d)));
    expect(s.players[1]!.hand.length).toBe(before + 2); // one per opponent draw
    expect(s.players[1]!.battlefield.filter((id) => s.objects[id]!.tapped)).toHaveLength(2);
  });
});

describe('Padeem upkeep', () => {
  it('draws only when you control the artifact with the greatest mana value', () => {
    const mk = (otherBig: boolean) => {
      const s = blankGame();
      give(s, 1, art('Padeem', 3, { triggers: [{ on: 'upkeep', cond: { greatestArtifact: true }, effects: [{ k: 'draw', n: 1 }] }] }), 'battlefield');
      if (otherBig) give(s, 0, art('Big', 6), 'battlefield');
      let n = act(s, { type: 'PassMain' });
      n = act(n, { type: 'DoneAttacking' });
      n = act(n, { type: 'PassMain' });
      return resolveAll(n).players[1]!.hand.length;
    };
    expect(mk(false)).toBe(2); // the draw step and Padeem
    expect(mk(true)).toBe(1); // another player has a bigger artifact
  });
});

describe('Misleading Signpost', () => {
  it('can be flashed in once attackers are declared to redirect an attacker', () => {
    let s = blankGame();
    s.players[2]!.life = 10;
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const sp = give(s, 0, art('Signpost', 1, { keywords: ['flash'], triggers: [{ on: 'etb', target: 'attackingCreature', effects: [{ k: 'redirect' }] }] }));
    giveLands(s, 0, ['G']);
    s = toAttackers(s);
    // At the beginning of combat it can be cast, but it finds no attacker yet.
    s = act(s, { type: 'Attack', id: bear, target: 1 });
    expect(legalActions(s).some((a) => a.type === 'Cast')).toBe(false);
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === sp)));
    expect(s.combat!.attackers[0]!.target).toBe(2);
  });
});

describe('leaves the battlefield and equipment triggers', () => {
  it('draws when an artifact is put into a graveyard', () => {
    let s = blankGame();
    const well = give(s, 1, art('Wellspring', 2, { triggers: [{ on: 'leavesToGy', effects: [{ k: 'draw', n: 1 }] }] }), 'battlefield');
    const smash = give(s, 0, spell('Smash', 'instant', { generic: 0, R: 1 }, { target: 'artifact', effects: [{ k: 'destroy' }] }));
    giveLands(s, 0, ['R']);
    const before = s.players[1]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === smash && a.target?.t === 'object' && a.target.id === well)));
    expect(s.players[1]!.hand.length).toBe(before + 1);
  });
  it('Adaptive Omnitool style dig takes the artifact and puts the rest on the bottom', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const eq = give(s, 0, art('Omnitool', 3, { triggers: [{ on: 'equippedAttacks', effects: [{ k: 'digArtifact', n: 6 }] }] }), 'battlefield');
    s.objects[eq]!.attachedTo = bear;
    const target = give(s, 0, art('Prize', 5), 'library'); // the top of the library is the end of the array
    const libBefore = s.players[0]!.library.length;
    s = toAttackers(s);
    s = act(s, { type: 'Attack', id: bear, target: 1 });
    s = resolveAll(act(s, { type: 'DoneAttacking' }));
    expect(s.players[0]!.hand).toContain(target);
    expect(s.players[0]!.library).toHaveLength(libBefore - 1);
  });
});

describe('graveyard effects', () => {
  it('Soul-Guide Lantern exiles a card and each opponent graveyard', () => {
    let s = blankGame();
    const g1 = give(s, 1, creature('Dead1', 1, 1), 'graveyard');
    const g2 = give(s, 2, creature('Dead2', 1, 1), 'graveyard');
    const lantern = give(s, 0, art('Lantern', 1, {
      triggers: [{ on: 'etb', target: 'graveyardCard', effects: [{ k: 'exileCard' }] }],
      activated: [{ tap: true, sacrifice: true, effects: [{ k: 'exileOppGraveyards' }] }],
    }));
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === lantern)));
    expect(s.players[1]!.exile.length + s.players[2]!.exile.length).toBe(1);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === lantern)));
    expect(s.players[1]!.exile).toContain(g1);
    expect(s.players[2]!.exile).toContain(g2);
  });
  it('"another target artifact card" never targets the source itself', () => {
    let s = blankGame();
    const retriever = give(s, 0, artCreature('Retriever', 1, 1, { triggers: [{ on: 'dies', target: 'graveyardArtifactOther', effects: [{ k: 'regrow' }] }] }), 'battlefield');
    const rock = give(s, 0, art('Rock'), 'graveyard');
    const kill = give(s, 1, spell('Kill', 'instant', { generic: 0, B: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    giveLands(s, 1, ['B']);
    s.decider = 1;
    s.active = 1;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === kill && a.target?.t === 'object' && a.target.id === retriever)));
    expect(s.players[0]!.hand).toContain(rock);
    expect(s.players[0]!.hand).not.toContain(retriever);
  });
});

describe('Graaz, Shimmer Dragon, Whirler Rogue, Sai, Master Transmuter, Thought Vessel', () => {
  it('Graaz makes your other creatures 5/3 and forces them to attack', () => {
    let s = blankGame();
    give(s, 0, creature('Graaz', 5, 5, { keywords: ['mustAttack', 'noWalls'], anthems: [{ power: 0, toughness: 0, other: true, setPT: [5, 3], keywords: ['mustAttack', 'noWalls'] }] }), 'battlefield');
    const bear = give(s, 0, creature('Bear', 1, 1), 'battlefield');
    const wall = give(s, 1, creature('Wall', 0, 6, { typeLine: 'Creature — Wall' }), 'battlefield');
    s = act(s, { type: 'PassMain' });
    // Recomputed after the next action; force it by attacking.
    s = act(s, { type: 'Attack', id: bear, target: 1 });
    expect(stats(s, bear)).toEqual([5, 3]);
    s = act(s, legalActions(s).find((a) => a.type === 'Attack')!);
    s = act(s, { type: 'DoneAttacking' });
    expect(legalActions(s).some((a) => a.type === 'Block' && a.blocker === wall)).toBe(false);
  });
  it('Shimmer Dragon has hexproof only with four artifacts', () => {
    let s = blankGame();
    const dragon = give(s, 0, creature('Dragon', 4, 4, { anthems: [{ power: 0, toughness: 0, self: true, keywords: ['hexproof'], cond: { artifacts: 4 } }] }), 'battlefield');
    for (let i = 0; i < 3; i++) give(s, 0, art(`R${i}`), 'battlefield');
    s = act(s, { type: 'PassMain' }); // any action recomputes static effects
    expect(hasKeyword(s.objects[dragon]!, 'hexproof')).toBe(false);
    s = blankGame();
    const d2 = give(s, 0, creature('Dragon', 4, 4, { anthems: [{ power: 0, toughness: 0, self: true, keywords: ['hexproof'], cond: { artifacts: 4 } }] }), 'battlefield');
    for (let i = 0; i < 4; i++) give(s, 0, art(`R${i}`), 'battlefield');
    s = act(s, { type: 'PassMain' });
    expect(hasKeyword(s.objects[d2]!, 'hexproof')).toBe(true);
  });
  it('Whirler Rogue taps two artifacts to make a creature unblockable', () => {
    let s = blankGame();
    const rogue = give(s, 0, creature('Rogue', 2, 2, { activated: [{ tap: false, tapArtifacts: 2, target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['unblockable'] }] }] }), 'battlefield');
    give(s, 0, art('A'), 'battlefield');
    give(s, 0, art('B'), 'battlefield');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === rogue && a.target?.t === 'object' && a.target.id === rogue)));
    expect(s.objects[rogue]!.tempKeywords).toContain('unblockable');
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped)).toHaveLength(2);
  });
  it('Sai sacrifices two artifacts to draw', () => {
    let s = blankGame();
    const sai = give(s, 0, creature('Sai', 2, 2, { activated: [{ tap: false, mana: { generic: 1, U: 1 }, sacArtifacts: 2, effects: [{ k: 'draw', n: 1 }] }] }), 'battlefield');
    const a = give(s, 0, art('A'), 'battlefield');
    const b = give(s, 0, art('B'), 'battlefield');
    giveLands(s, 0, ['U', 'U']);
    const before = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (x) => x.type === 'Activate' && x.id === sai)));
    expect(s.players[0]!.graveyard).toEqual(expect.arrayContaining([a, b]));
    expect(s.players[0]!.hand.length).toBe(before + 1);
  });
  it('Master Transmuter returns an artifact and puts the best artifact card from hand onto the battlefield', () => {
    let s = blankGame();
    const mt = give(s, 0, creature('Transmuter', 1, 4, { activated: [{ tap: true, mana: { generic: 0, U: 1 }, returnArtifact: true, effects: [{ k: 'putArtifact' }] }] }), 'battlefield');
    const small = give(s, 0, art('Small', 1), 'battlefield');
    const big = give(s, 0, art('Big', 6), 'hand');
    giveLands(s, 0, ['U']);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Activate' && x.id === mt)));
    expect(s.players[0]!.battlefield).toContain(big);
    expect(s.players[0]!.hand).toContain(small);
  });
  it('Thought Vessel keeps a big hand', () => {
    let s = blankGame();
    give(s, 0, art('Vessel', 2, { noMaxHand: true }), 'battlefield');
    for (let i = 0; i < 10; i++) give(s, 0, art(`C${i}`));
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, { type: 'PassMain' });
    expect(s.players[0]!.hand).toHaveLength(10);
  });
  it('Spy Network style triggers fire once for several artifact creatures', () => {
    let s = blankGame();
    give(s, 0, art('Network', 3, { triggers: [{ on: 'combatDamage', filter: { type: 'creature', artifact: true }, once: true, effects: [{ k: 'draw', n: 1 }] }] }), 'battlefield');
    const a = give(s, 0, artCreature('A', 1, 1), 'battlefield');
    const b = give(s, 0, artCreature('B', 1, 1), 'battlefield');
    const before = s.players[0]!.hand.length;
    s = attackAll(s, [a, b]);
    expect(s.players[0]!.hand.length).toBe(before + 1);
  });
});

function attackAll(s: ReturnType<typeof blankGame>, ids: number[]) {
  s = act(s, { type: 'PassMain' });
  for (const id of ids) s = act(s, { type: 'Attack', id, target: 1 });
  s = act(s, { type: 'DoneAttacking' });
  s = resolveAll(s);
  while (s.step === 'blockers' && s.status === 'playing' && s.combat?.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
  return resolveAll(s);
}

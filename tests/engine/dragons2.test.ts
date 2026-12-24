import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { creatureStats, hasKeyword, legalActions, poolOf, type CardDef } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll } from '../helpers/scenario';

const lib = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as Record<string, CardDef>;
const real = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`no card ${name}`);
  return d;
};
const names = (s: ReturnType<typeof blankGame>, seat: number) => s.players[seat]!.battlefield.map((id) => s.objects[id]!.def.name);
const dragon = (name: string, p = 4, t = 4, extra: Partial<CardDef> = {}): CardDef =>
  creature(name, p, t, { typeLine: 'Creature — Dragon', colors: ['R'], ...extra });
function endTurn(s: ReturnType<typeof blankGame>) {
  s = act(s, { type: 'PassMain' });
  s = act(s, { type: 'DoneAttacking' });
  s = act(s, { type: 'PassMain' });
  return resolveAll(s);
}

describe('exile and play', () => {
  it('Count on Luck exiles the top card; a land can be played from exile', () => {
    let s = blankGame();
    give(s, 1, real('Count on Luck'), 'battlefield');
    s = endTurn(s);
    expect(s.active).toBe(1);
    expect(s.players[1]!.exile.length).toBe(1);
    const id = s.players[1]!.exile[0] as number;
    s = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === id));
    expect(s.players[1]!.exile.length).toBe(0);
    expect(s.players[1]!.battlefield).toContain(id);
  });
  it('an exiled spell can be cast this turn and not later', () => {
    let s = blankGame();
    give(s, 1, real('Count on Luck'), 'battlefield');
    giveLands(s, 1, ['R', 'R']);
    // The upkeep trigger exiles the top card before the draw step.
    give(s, 1, creature('Drawn', 1, 1), 'library');
    const top = give(s, 1, creature('Bear', 2, 2, { cost: { generic: 2 } }), 'library');
    s = endTurn(s);
    expect(s.players[1]!.exile).toContain(top);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === top)).toBe(true);
    s = cast(s, top);
    expect(names(s, 1)).toContain('Bear');
  });
  it('Dragonhawk burns for each exiled card still unplayed at the end step', () => {
    const s0 = blankGame();
    give(s0, 0, creature('Big', 5, 5), 'battlefield');
    give(s0, 0, creature('Filler A', 1, 1), 'library');
    give(s0, 0, creature('Filler B', 1, 1), 'library');
    giveLands(s0, 0, ['R', 'R', 'R', 'R', 'R']);
    const hawk = give(s0, 0, real('Dragonhawk, Fate\'s Tempest'));
    const life = s0.players[1]!.life;
    let s = cast(s0, hawk);
    expect(s.players[0]!.exile.length).toBe(2);
    s = endTurn(s);
    expect(s.players[1]!.life).toBe(life - 4);
  });
});

describe('combat', () => {
  it('Hellkite Charger pays {5}{R}{R} for an additional combat', () => {
    let s = blankGame();
    const id = give(s, 0, real('Hellkite Charger'), 'battlefield');
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R', 'R']);
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(s);
    while (s.step === 'blockers' && s.combat?.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    expect(s.step).toBe('attackers');
    expect(s.combat).not.toBeNull();
    expect(s.objects[id]!.tapped).toBe(false);
    expect(s.players[1]!.life).toBe(35);
    s = act(s, { type: 'Attack', id, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(s);
    while (s.step === 'blockers' && s.combat?.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    expect(s.step).toBe('main2');
    expect(s.players[1]!.life).toBe(30);
  });
  it('Scourge of the Throne: dethrone counter and an extra combat when attacking the life leader', () => {
    let s = blankGame();
    const id = give(s, 0, real('Scourge of the Throne'), 'battlefield');
    s = attack(s, [id], 1);
    expect(s.objects[id]!.counters).toBe(1);
    expect(s.step).toBe('attackers');
    expect(s.objects[id]!.tapped).toBe(false);
  });
  it('Goldlust Triad: Myriad token copies attack the other opponents and vanish', () => {
    let s = blankGame();
    const id = give(s, 0, real('Goldlust Triad'), 'battlefield');
    s = resolveAll(attack(s, [id], 1));
    expect(s.players[2]!.life).toBeLessThan(40);
    expect(s.players[3]!.life).toBeLessThan(40);
    expect(names(s, 0).filter((n) => n === 'Goldlust Triad').length).toBe(1);
  });
  it('Minion of the Mighty puts a Dragon from hand onto the battlefield attacking', () => {
    let s = blankGame();
    const m = give(s, 0, real('Minion of the Mighty'), 'battlefield');
    give(s, 0, creature('Brute', 6, 6), 'battlefield');
    const d = give(s, 0, dragon('Hand Dragon', 5, 5));
    s = attack(s, [m, s.players[0]!.battlefield[1] as number], 1);
    expect(s.players[0]!.battlefield).toContain(d);
    expect(s.players[1]!.life).toBeLessThan(40 - 5);
  });
  it('Nogi becomes a 5/5 flying Dragon with three Dragons', () => {
    let s = blankGame();
    const n = give(s, 0, real('Nogi, Draco-Zealot'), 'battlefield');
    for (const x of ['A', 'B', 'C']) give(s, 0, dragon(x), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: n, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(s);
    expect(creatureStats(s, s.objects[n]!)).toEqual([5, 5]);
    expect(hasKeyword(s.objects[n]!, 'flying')).toBe(true);
  });
  it('Goddric is a 4/4 flying Dragon after two nonland permanents enter', () => {
    const s0 = blankGame();
    const g = give(s0, 0, real('Goddric, Cloaked Reveler'), 'battlefield');
    expect(creatureStats(s0, s0.objects[g]!)).toEqual([3, 3]);
    const a = give(s0, 0, creature('A', 1, 1, { cost: { generic: 1 } }));
    const b = give(s0, 0, creature('B', 1, 1, { cost: { generic: 1 } }));
    giveLands(s0, 0, ['R', 'R']);
    let s = cast(s0, a);
    s = cast(s, b);
    expect(creatureStats(s, s.objects[g]!)).toEqual([4, 4]);
    expect(hasKeyword(s.objects[g]!, 'flying')).toBe(true);
  });
});

describe('spells and permanents', () => {
  it('Chandra\'s Ignition hits every other creature and each opponent', () => {
    const s0 = blankGame();
    const mine = give(s0, 0, creature('Mine', 3, 3), 'battlefield');
    const other = give(s0, 1, creature('Theirs', 2, 2), 'battlefield');
    giveLands(s0, 0, ['R', 'R', 'R', 'R', 'R']);
    const id = give(s0, 0, real("Chandra's Ignition"));
    const s = cast(s0, id, { t: 'object', id: mine });
    expect(s.objects[other]).toBeDefined();
    expect(names(s, 1)).not.toContain('Theirs');
    expect(s.players[1]!.life).toBe(37);
    expect(names(s, 0)).toContain('Mine');
  });
  it('Chaos Warp shuffles a permanent away and may put a new one in', () => {
    const s0 = blankGame();
    const victim = give(s0, 1, creature('Victim', 4, 4), 'battlefield');
    giveLands(s0, 0, ['R', 'R', 'R']);
    const id = give(s0, 0, real('Chaos Warp'));
    const s = cast(s0, id, { t: 'object', id: victim });
    expect(s.players[1]!.library).toContain(victim);
    expect(s.players[1]!.battlefield.length).toBe(1);
  });
  it('Hit the Mother Lode discovers and makes tapped Treasures for the difference', () => {
    const s0 = blankGame();
    giveLands(s0, 0, ['R', 'R', 'R', 'R', 'R', 'R', 'R']);
    const found = give(s0, 0, creature('Found', 3, 3, { cost: { generic: 3 } }), 'library');
    const id = give(s0, 0, real('Hit the Mother Lode'));
    const s = cast(s0, id);
    expect(s.players[0]!.battlefield).toContain(found);
    const treasures = s.players[0]!.battlefield.filter((i) => s.objects[i]!.def.name === 'Treasure');
    expect(treasures.length).toBe(7);
    expect(treasures.every((i) => s.objects[i]!.tapped)).toBe(true);
  });
  it('Drakuseth hits one target for 4 and two others for 3', () => {
    let s = blankGame();
    const id = give(s, 0, real('Drakuseth, Maw of Flames'), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(s);
    const lost = s.players.slice(1).map((p) => 40 - p.life).sort();
    expect(lost.filter((n) => n >= 3).length).toBe(3);
    expect(lost.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(10);
  });
  it('Thunderbreak Regent punishes targeting a Dragon', () => {
    const s0 = blankGame();
    give(s0, 1, real('Thunderbreak Regent'), 'battlefield');
    giveLands(s0, 0, ['R', 'R', 'R']);
    const id = give(s0, 0, real('Spit Flame'));
    const s = cast(s0, id, { t: 'object', id: s0.players[1]!.battlefield[0] as number });
    expect(s.players[0]!.life).toBe(37);
  });
  it('Spit Flame returns from the graveyard when a Dragon enters', () => {
    const s0 = blankGame();
    const sf = give(s0, 0, real('Spit Flame'), 'graveyard');
    giveLands(s0, 0, ['R', 'R']);
    const d = give(s0, 0, dragon('Whelp', 2, 2, { cost: { generic: 1 } }));
    const s = cast(s0, d);
    expect(s.players[0]!.hand).toContain(sf);
  });
  it('The Elder Dragon War: with no foes it starts at chapter III and leaves a 4/4 Dragon', () => {
    let s = blankGame();
    const w = give(s, 0, real('The Elder Dragon War'));
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    s = cast(s, w);
    expect(names(s, 0)).toContain('Dragon');
    expect(s.players[0]!.graveyard).toContain(w);
  });
  it('The Elder Dragon War: facing many creatures it starts at chapter I and sweeps, then advances', () => {
    let s = blankGame();
    for (let i = 0; i < 3; i++) give(s, 1, creature(`Foe ${i}`, 1, 1), 'battlefield');
    const w = give(s, 0, real('The Elder Dragon War'));
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    s = cast(s, w);
    expect(s.players[1]!.battlefield.length).toBe(0);
    expect(s.players[1]!.life).toBe(38);
    for (let i = 0; i < 2 && s.players[0]!.battlefield.includes(w); i++) {
      for (let k = 0; k < 4; k++) s = endTurn(s);
    }
    expect(s.players[0]!.battlefield.includes(w)).toBe(false);
    expect(names(s, 0)).toContain('Dragon');
  });
  it('Cursed Mirror copies the best creature with haste until end of turn', () => {
    let s = blankGame();
    give(s, 1, creature('Giant', 6, 6), 'battlefield');
    giveLands(s, 0, ['R', 'R', 'R']);
    const m = give(s, 0, real('Cursed Mirror'));
    s = cast(s, m);
    expect(creatureStats(s, s.objects[m]!)).toEqual([6, 6]);
    expect(hasKeyword(s.objects[m]!, 'haste')).toBe(true);
    s = endTurn(s);
    expect(s.objects[m]!.def.name).toBe('Cursed Mirror');
  });
  it('Anger gives your creatures haste from the graveyard with a Mountain', () => {
    const s = blankGame();
    give(s, 0, real('Anger'), 'graveyard');
    const c = give(s, 0, creature('Guy', 2, 2), 'battlefield', { ready: false });
    expect(hasKeyword(s.objects[c]!, 'haste')).toBe(false);
    const s2 = blankGame();
    give(s2, 0, real('Anger'), 'graveyard');
    give(s2, 0, { ...creature('Mountain', 0, 0), type: 'land', typeLine: 'Basic Land — Mountain' }, 'battlefield');
    const c2 = give(s2, 0, creature('Guy', 2, 2), 'battlefield', { ready: false });
    s2.stack = [];
    const s3 = act(s2, { type: 'PassMain' });
    expect(hasKeyword(s3.objects[c2]!, 'haste')).toBe(true);
  });
  it('Mana Geyser adds {R} to the pool for each tapped opposing land', () => {
    const s0 = blankGame();
    giveLands(s0, 0, ['R', 'R', 'R', 'R', 'R']);
    for (let i = 0; i < 3; i++) give(s0, 1, { ...creature('Opp Land', 0, 0), type: 'land' }, 'battlefield').valueOf();
    for (const id of s0.players[1]!.battlefield) s0.objects[id]!.tapped = true;
    const id = give(s0, 0, real('Mana Geyser'));
    const s = cast(s0, id);
    expect(poolOf(s, s.players[0]!)).toEqual({ R: 3 });
  });
  it('Orb of Dragonkind digs up a Dragon', () => {
    let s = blankGame();
    const orb = give(s, 0, real('Orb of Dragonkind'), 'battlefield');
    giveLands(s, 0, ['R']);
    const d = give(s, 0, dragon('Buried'), 'library');
    give(s, 0, creature('Top', 1, 1), 'library');
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === orb && a.ability === 0));
    s = resolveAll(s);
    expect(s.players[0]!.hand).toContain(d);
  });
  it('Thundermane Dragon lets you cast a big creature from the top of the library with haste', () => {
    let s = blankGame();
    give(s, 0, real('Thundermane Dragon'), 'battlefield');
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
    const top = give(s, 0, creature('Titan', 5, 5, { cost: { generic: 5 } }), 'library');
    s = cast(s, top);
    expect(s.players[0]!.battlefield).toContain(top);
    expect(hasKeyword(s.objects[top]!, 'haste')).toBe(true);
  });
  it("Tyrant's Familiar is bigger with the commander out", () => {
    const cmd = creature('Boss', 2, 2, { cost: { generic: 2 } });
    const s = blankGame({ commanders: [cmd, undefined, undefined, undefined] });
    const f = give(s, 0, real("Tyrant's Familiar"), 'battlefield');
    expect(creatureStats(s, s.objects[f]!)).toEqual([5, 5]);
    const c = s.players[0]!.command[0] as number;
    s.players[0]!.command = [];
    s.players[0]!.battlefield.push(c);
    expect(creatureStats(s, s.objects[f]!)).toEqual([7, 7]);
  });
  it('Sarkhan grows and becomes a Dragon when a Dragon enters', () => {
    let s = blankGame();
    const sk = give(s, 0, real('Sarkhan, Dragon Ascendant'), 'battlefield');
    giveLands(s, 0, ['R', 'R']);
    const d = give(s, 0, dragon('Whelp', 2, 2, { cost: { generic: 1 } }));
    s = cast(s, d);
    expect(s.objects[sk]!.counters).toBe(1);
    expect(hasKeyword(s.objects[sk]!, 'flying')).toBe(true);
  });
  it('Outpost Siege exiles a card each upkeep when Khans is chosen', () => {
    let s = blankGame();
    give(s, 1, real('Outpost Siege'), 'battlefield').valueOf();
    s.objects[s.players[1]!.battlefield[0] as number]!.chosen = 'Khans';
    s = endTurn(s);
    expect(s.players[1]!.exile.length).toBe(1);
  });
  it('Breaching Dragonstorm casts the top nonland and returns when a Dragon enters', () => {
    const s0 = blankGame();
    const found = give(s0, 0, creature('Found', 4, 4, { cost: { generic: 4 } }), 'library');
    giveLands(s0, 0, ['R', 'R', 'R', 'R', 'R']);
    const bd = give(s0, 0, real('Breaching Dragonstorm'));
    let s = cast(s0, bd);
    expect(s.players[0]!.battlefield).toContain(found);
    giveLands(s, 0, ['R']);
    const d = give(s, 0, dragon('Whelp', 2, 2, { cost: { generic: 1 } }));
    s = cast(s, d);
    expect(s.players[0]!.hand).toContain(bd);
  });
  it('Haven of the Spirit Dragon pays for Dragon creature spells only in colour', () => {
    const s = blankGame();
    give(s, 0, real('Haven of the Spirit Dragon'), 'battlefield');
    const d = give(s, 0, dragon('Whelp', 2, 2, { cost: { generic: 0, R: 1 } }));
    const e = give(s, 0, creature('Elf', 2, 2, { cost: { generic: 0, R: 1 } }));
    const acts = legalActions(s);
    expect(acts.some((a) => a.type === 'Cast' && a.id === d)).toBe(true);
    expect(acts.some((a) => a.type === 'Cast' && a.id === e)).toBe(false);
  });
  it('Atsushi leaves cards or Treasures behind when it dies', () => {
    const s0 = blankGame();
    give(s0, 0, creature('Library A', 1, 1), 'library');
    give(s0, 0, creature('Library B', 1, 1), 'library');
    const a = give(s0, 0, real('Atsushi, the Blazing Sky'), 'battlefield');
    giveLands(s0, 1, ['R', 'R']);
    // A removal spell from the opponent while it is their turn is not needed: kill it with damage directly.
    s0.objects[a]!.damage = 99;
    const s = act(s0, { type: 'PassMain' });
    const s2 = resolveAll(s);
    const ex = s2.players[0]!.exile.length;
    const tr = s2.players[0]!.battlefield.filter((i) => s2.objects[i]!.def.name === 'Treasure').length;
    expect(ex === 2 || tr === 3).toBe(true);
  });
  it('Parapet Thrasher picks a mode when a Dragon connects', () => {
    let s = blankGame();
    const t = give(s, 0, real('Parapet Thrasher'), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: t, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(s);
    while (s.step === 'blockers' && s.combat?.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    s = resolveAll(s);
    const others = s.players.slice(2).map((p) => 40 - p.life);
    expect(others.every((n) => n === 4) || s.players[0]!.exile.length === 1).toBe(true);
  });
  it('Leyline Tyrant burns for the red mana you pay when it dies', () => {
    const s0 = blankGame();
    const t = give(s0, 0, real('Leyline Tyrant'), 'battlefield');
    giveLands(s0, 0, ['R', 'R', 'R']);
    s0.objects[t]!.damage = 99;
    const s = resolveAll(act(s0, { type: 'PassMain' }));
    const lost = s.players.slice(1).map((p) => 40 - p.life);
    expect(Math.max(...lost)).toBe(3);
  });
  it("Herald's Horn finds creatures of the chosen type", () => {
    const s0 = blankGame();
    const horn = give(s0, 1, real("Herald's Horn"), 'battlefield');
    s0.objects[horn]!.chosen = 'Dragon';
    // The upkeep trigger looks at the top card before the draw step.
    give(s0, 1, creature('Drawn', 1, 1), 'library');
    const d = give(s0, 1, dragon('Next'), 'library');
    const s = endTurn(s0);
    expect(s.players[1]!.hand).toContain(d);
  });
  it('Spinerock Knoll plays its hidden card free only after 7 damage', () => {
    let s = blankGame();
    const k = give(s, 0, real('Spinerock Knoll'), 'battlefield');
    giveLands(s, 0, ['R']);
    const hidden = give(s, 0, creature('Secret', 3, 3), 'library');
    s.players[0]!.library = s.players[0]!.library.filter((i) => i !== hidden);
    s.players[0]!.exile.push(hidden);
    s.objects[k]!.hidden = hidden;
    s.objects[hidden]!.faceDown = 0;
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.id === k && a.ability === 0)).toBe(false);
    s.players[1]!.dmgTaken = 7;
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === k));
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(hidden);
  });
  it('Carnelian Orb gives a Dragon haste', () => {
    let s = blankGame();
    give(s, 0, real('Carnelian Orb of Dragonkind'), 'battlefield');
    const d = give(s, 0, dragon('Whelp', 2, 2, { cost: { generic: 0, R: 1 } }));
    s = cast(s, d);
    expect(hasKeyword(s.objects[d]!, 'haste')).toBe(true);
  });
});

describe('player choices', () => {
  it('offers a creature type to name when casting a permanent that asks for one', () => {
    const s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    for (const t of ['Elf', 'Elf', 'Goblin', 'Goblin']) give(s, 0, creature(`${t} x`, 1, 1, { typeLine: `Creature — ${t}` }), 'library');
    const horn = give(s, 0, real("Herald's Horn"));
    const casts = legalActions(s).filter((a) => a.type === 'Cast' && a.id === horn);
    expect(casts.length).toBeGreaterThan(1);
    const goblin = casts.find((a) => a.type === 'Cast' && a.choose === 'Goblin');
    expect(goblin).toBeDefined();
    const s2 = resolveAll(act(s, goblin!));
    expect(s2.objects[horn]!.chosen).toBe('Goblin');
  });
  it('lets you choose which creature to sacrifice', () => {
    const s = blankGame();
    const outlet = give(s, 0, { ...creature('Outlet', 0, 4), type: 'artifact', activated: [{ tap: false, sacCreature: { other: true }, effects: [{ k: 'gain', n: 1 }] }] } as CardDef, 'battlefield');
    const a = give(s, 0, creature('Small', 1, 1), 'battlefield');
    const b = give(s, 0, creature('Big', 5, 5), 'battlefield');
    const acts = legalActions(s).filter((x) => x.type === 'Activate' && x.id === outlet);
    expect(acts.map((x) => (x.type === 'Activate' ? x.sac : -1))).toEqual([a, b]);
    const s2 = resolveAll(act(s, acts[1]!));
    expect(s2.players[0]!.graveyard).toContain(b);
    expect(s2.players[0]!.battlefield).toContain(a);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { modeOptions, type Ability, type CardDef, type GameObject, type GameState } from '../../src/engine';
import { abilityText, rulesSummary } from '../../src/ui/describe';
import { choiceDetails, copyPrompt, freeCastPrompt, groupCopies, groupHeading, handOffset, landStacks, logLine, mayPrompt, mobilePrompt, namePrompt, origin, visibleExile, zoneResults } from '../../src/ui/table';

const land = (id: number, name = 'Island', tapped = false, basic = true) =>
  ({ id, def: { name, basic, type: 'land' }, tapped } as GameObject);

describe('table presentation', () => {
  it('keeps identities, tap states and distinct nonbasics accessible', () => {
    const cards = [land(1), land(2, 'Forest'), land(3), land(4, 'Island', true),
      land(5, 'War Room', false, false), land(6, 'War Room', false, false), land(7), { ...land(8), counters: 1 }];
    const stacks = landStacks(cards, id => id === 7);
    expect(stacks.map(s => s.ids)).toEqual([[1, 3], [2], [4], [5], [6], [7], [8]]);
    expect(stacks.every(s => s.n === s.ids.length)).toBe(true);
  });

  it('groups mobile copies without losing distinct tap states, targets or individual controls', () => {
    const stacks = landStacks([land(1), land(2, 'War Room', false, false), land(3, 'Island', true),
      land(4, 'Forest'), land(5, 'War Room', false, false), land(6), land(7)], id => id === 6);
    expect(groupCopies(stacks).map(s => s.ids)).toEqual([[1, 7], [3], [6], [2], [5], [4]]);
    expect(stacks.map(s => s.o.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(groupCopies([])).toEqual([]);
  });

  it('centres one card and caps both ends of a long hand', () => {
    expect(handOffset(0, 1)).toEqual({ angle: 0, drop: 0 });
    expect(handOffset(0, 27)).toEqual({ angle: -9, drop: 10 });
    expect(handOffset(26, 27)).toEqual({ angle: 9, drop: 10 });
  });
});

it('conceals foretold, stashed and borrowed face-down cards from other seats', () => {
  const card = { ...land(1), owner: 1 };
  const borrowed = { ...card, impulse: { until: 8, by: 2 } };
  expect([0, 1, 2, 3].map(id => visibleExile(borrowed, id))).toEqual([false, true, true, false]);
  expect(visibleExile(card, 0, 1)).toBe(false);
  expect(visibleExile(card, 0, 0)).toBe(true);
  expect(visibleExile({ ...card, foretold: 1 }, 0)).toBe(false);
  expect(visibleExile(card, 0)).toBe(true);
});

describe('mobile choice instructions', () => {
  it.each(['goad', 'exile', 'untap', 'tap', 'assimilate', 'sacThen'] as const)('names the %s effect', what => {
    expect(mobilePrompt({ what }).toLowerCase()).toContain(what === 'sacThen' ? 'sacrifice' : what);
  });

  it('explains the source, entry conditions and delayed effect', () => {
    const text = mobilePrompt({ what: 'toBattlefield', zone: 'graveyard', tapped: true, bonus: 2, farragut: true });
    for (const word of ['graveyard', 'tapped', '2 extra counters', 'haste', 'bottom', 'end step']) expect(text).toContain(word);
    expect(mobilePrompt({ what: 'counters' })).toBe('');
  });

  it('says what each generic card, yes/no and option ask is for', () => {
    expect(mobilePrompt({ what: 'cards', goal: 'dig' })).toContain('bottom of your library');
    expect(mobilePrompt({ what: 'cards', goal: 'ponderOrder' })).toContain('ends on top');
    expect(mobilePrompt({ what: 'cards' })).toBe('Choose the cards.');
    const wheel = mayPrompt({ goal: 'wheel', n: 5, damage: 5 });
    expect(wheel.text).toContain('draw 5');
    expect(wheel.text).toContain('5 damage');
    // Suture Priest: "you may have that player lose 1 life" names the player, as an opponent's creature set it off.
    const priest = { item: { target: { t: 'player', id: 1 }, ability: { effects: [{ k: 'lose', n: 1, who: 'target', may: true }] } }, next: 0 } as never;
    expect(mayPrompt({ goal: 'mayDo', n: 0, resume: priest }, ['You', 'Bot 1'])).toEqual({ text: 'Make Bot 1 lose 1 life?', yes: 'Bot 1 loses 1 life', no: "Don't" });
    expect(mayPrompt({ goal: 'replicate', n: 0 }).yes).toBe('Pay and copy');
    expect(mayPrompt({ goal: 'calamity', n: 9 })).toMatchObject({ yes: 'Exile another', no: 'Stop and cast' });
    expect(mayPrompt({ goal: 'calamity', n: 14 }).no).toBe('Stop');
    expect(freeCastPrompt({ no: 'exile', copy: true }, 'Zap').text).toContain('without paying its mana cost');
    expect(freeCastPrompt({ no: 'graveyard', copy: true, pay: { generic: 3 } }, 'Zap').text).toContain('pay {3}');
    expect(namePrompt('chekov')).toContain('next upkeep');
  });
});

it('searches visible zone names and types newest first without exposing hidden cards', () => {
  const cards = [land(1), { ...land(2, 'Forest'), owner: 1, foretold: 3 }, land(3)];
  const visible = (card: GameObject) => visibleExile(card, 0);
  expect(zoneResults(cards, visible, '')).toEqual([cards[2], null, cards[0]]);
  expect(zoneResults(cards, visible, ' forest ')).toEqual([]);
  expect(zoneResults(cards, visible, ' LAND ')).toEqual([cards[2], cards[0]]);
  expect(cards.map(c => c.id)).toEqual([1, 2, 3]);
});

describe('copies and the legend rule', () => {
  it('says what a copy keeps, with the exceptions of the card', () => {
    expect(copyPrompt({ sourceName: 'Cursed Mirror', copyTemp: true, copyMods: { addKeywords: ['haste'] } })).toBe('Cursed Mirror can become a copy of the one you choose until end of turn. It copies the name too. But it has haste.');
    expect(copyPrompt({ sourceName: 'Altered Ego' })).toContain('It copies the name too');
    expect(copyPrompt({ sourceName: 'Sarkhan', copyTemp: true, copyMods: { name: 'Sarkhan', legendary: true } })).toContain('it keeps its own name and it is legendary');
    expect(copyPrompt({ sourceName: 'Spark Double', copyMods: { nonLegendary: true, plusCounter: true } })).toContain("it isn't legendary");
  });

  it('tells the card, a token and a temporary copy apart', () => {
    const o = (x: object) => origin({ def: { id: 'a', name: 'Hero' }, ...x } as never);
    expect(o({})).toBe('the card');
    expect(o({ isToken: true })).toBe('token');
    expect(o({ isCommander: true })).toBe('your commander');
    expect(o({ isCommander: true, owner: 0, realOwner: 2 })).toBe("another player's commander");
    expect(o({ baseDef: { id: 'm', name: 'Cursed Mirror' }, mirror: true })).toBe('Cursed Mirror as a copy until end of turn');
  });
});

describe('text of every supported card', () => {
  it('can be shown for each ability and trigger (the stack and the sheets use it)', () => {
    const lib = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as Record<string, CardDef>;
    for (const d of Object.values(lib)) {
      if (d.flagged) continue;
      for (const face of [d, d.back, d.omen, d.prepare]) {
        if (!face) continue;
        expect(() => rulesSummary(face), d.name).not.toThrow();
        for (const ab of [...(face.triggers ?? []), ...(face.activated ?? []), ...modeOptions(face.spell)]) expect(typeof abilityText(ab as Ability), d.name).toBe('string');
      }
    }
  });
});

describe('rows of a choice', () => {
  it('tells two Jace tokens apart by their loyalty', () => {
    const jace = (id: number, loyalty: number) => ({ id, owner: 0, loyalty, counters: 0, def: { name: 'Jace', type: 'planeswalker', typeLine: 'Token Planeswalker — Jace' } });
    const objects = { 1: jace(1, 2), 2: jace(2, 5) } as unknown as GameState['objects'];
    const gs = { objects, players: [{ battlefield: [1, 2], graveyard: [], hand: [], command: [], exile: [] }] } as unknown as GameState;
    expect([1, 2].map((id) => choiceDetails(gs, objects[id]!, 0, ['You']))).toEqual(['planeswalker · loyalty 2', 'planeswalker · loyalty 5']);
  });
});

describe("whose cards a proliferate lists (701.34a: opponents' permanents and players too)", () => {
  const gs = { objects: { 1: { owner: 0 }, 2: { owner: 0 }, 3: { owner: 1 }, 4: { owner: 1 }, 5: { owner: 2 } } } as unknown as GameState;
  const heads = (left: number[], goal: 'proliferate' | 'populate' = 'proliferate') => left.map((_, at) => groupHeading(gs, { goal, left }, at, 0, ['You', 'Bot 1', 'Bot 2']));
  it('puts a heading above each owner', () => {
    const more = 'tick only to give them more counters';
    expect(heads([1, 2, 3, 4, 5, -1, -2])).toEqual(['Your cards', undefined, `Bot 1's cards – ${more}`, undefined, `Bot 2's cards – ${more}`, 'Players', undefined]);
  });
  it('has no headings when every card is yours, or for other choices', () => {
    expect(heads([1, 2])).toEqual([undefined, undefined]);
    expect(heads([1, 3], 'populate')).toEqual([undefined, undefined]);
  });
});

describe('game log', () => {
  it('uses the names of the seats', () => {
    const names = ['You', 'Bot 1', 'Bot 2', 'Bot 3'];
    expect(logLine('T32 P3: Zombie Army 2/2 (P0) dies', names)).toEqual({ turn: '32', player: 'Bot 3', text: 'Zombie Army 2/2 (You) dies' });
    expect(logLine('', names)).toEqual({ text: '' });
  });
});

import { Rng } from './rng';
import { COLORS, type CardDef, type Color, type Keyword } from './types';

const KEYWORDS: Keyword[] = [
  'flying',
  'reach',
  'haste',
  'vigilance',
  'trample',
  'deathtouch',
  'lifelink',
  'firstStrike',
  'doubleStrike',
  'defender',
];

function landDef(c: Color): CardDef {
  return {
    id: `land-${c}`,
    name: `Test ${c} Land`,
    type: 'land',
    cost: { generic: 0 },
    power: 0,
    toughness: 0,
    mana: { colors: [c], amount: 1 },
    basic: true,
  };
}

/** A synthetic commander for tests and sims. */
export function makeTestCommander(seed: number, colors: Color[]): CardDef {
  const rng = new Rng(seed);
  const [a, b] = colors;
  return {
    id: `cmdr-${seed}`,
    name: `Test Commander ${seed}`,
    type: 'creature',
    legendary: true,
    cost: { generic: 2, ...(a ? { [a]: 1 } : {}), ...(b ? { [b]: 1 } : {}) },
    power: 3 + rng.int(3),
    toughness: 3 + rng.int(3),
    keywords: [rng.pick(KEYWORDS.filter((k) => k !== 'defender'))],
    identity: [...colors],
  };
}

/**
 * Synthetic deck (lands, keyword creatures, trigger creatures, removal, burn,
 * draw, ramp, tokens, counterspells, a wrath) for engine tests and sims.
 * Cards only use mana in `colors`.
 */
export function makeTestDeck(seed: number, size = 100, colors?: Color[]): CardDef[] {
  const rng = new Rng(seed);
  const cols = colors ?? [rng.pick(COLORS), rng.pick(COLORS)];
  const pickColor = () => rng.pick(cols);
  const lands = Math.round(size * 0.38);
  const deck: CardDef[] = [];

  for (let i = 0; i < lands; i++) deck.push(landDef(cols[i % cols.length] as Color));

  for (let i = 0; deck.length < size; i++) {
    const roll = rng.next();
    const mv = 1 + rng.int(5);
    const c = pickColor();
    const cost = { generic: Math.max(0, mv - 1), [c]: 1 };
    const name = `Test Card ${i}`;
    if (roll < 0.5) {
      const kws = rng.next() < 0.45 ? [rng.pick(KEYWORDS)] : [];
      const def: CardDef = {
        id: `creature-${i}`,
        name,
        type: 'creature',
        cost,
        power: 1 + rng.int(mv + 1),
        toughness: 1 + rng.int(mv + 1),
        keywords: kws,
      };
      const t = rng.next();
      if (t < 0.12) def.triggers = [{ on: 'etb', effects: [{ k: 'draw', n: 1 }] }];
      else if (t < 0.22) def.triggers = [{ on: 'etb', target: 'opponentCreature', effects: [{ k: 'destroy' }] }];
      else if (t < 0.3) def.triggers = [{ on: 'dies', effects: [{ k: 'lose', n: 2, who: 'eachOpp' }] }];
      else if (t < 0.36) def.triggers = [{ on: 'attacks', effects: [{ k: 'pump', power: 1, toughness: 1 }] }];
      else if (t < 0.42) def.triggers = [{ on: 'etb', effects: [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Spirit', keywords: ['flying'] }] }];
      else if (t < 0.47) def.activated = [{ tap: true, target: 'any', effects: [{ k: 'damage', n: 1 }] }];
      else if (t < 0.52) def.mana = { colors: [c], amount: 1 };
      deck.push(def);
    } else if (roll < 0.6) {
      deck.push({ id: `bolt-${i}`, name, type: 'instant', cost: { generic: 0, [c]: 1 }, power: 0, toughness: 0, spell: { target: 'any', effects: [{ k: 'damage', n: 3 }] } });
    } else if (roll < 0.67) {
      deck.push({ id: `kill-${i}`, name, type: 'instant', cost: { generic: 1, [c]: 1 }, power: 0, toughness: 0, spell: { target: 'opponentCreature', effects: [{ k: 'destroy' }] } });
    } else if (roll < 0.73) {
      deck.push({ id: `draw-${i}`, name, type: 'sorcery', cost: { generic: 2, [c]: 1 }, power: 0, toughness: 0, spell: { effects: [{ k: 'draw', n: 2 }] } });
    } else if (roll < 0.79) {
      deck.push({ id: `ramp-${i}`, name, type: 'sorcery', cost: { generic: 1, [c]: 1 }, power: 0, toughness: 0, spell: { effects: [{ k: 'ramp', n: 1, tapped: true }] } });
    } else if (roll < 0.84) {
      deck.push({ id: `rock-${i}`, name, type: 'artifact', cost: { generic: 2 }, power: 0, toughness: 0, mana: { colors: [], any: true, amount: 1 } });
    } else if (roll < 0.88) {
      deck.push({ id: `counter-${i}`, name, type: 'instant', cost: { generic: 1, [c]: 1 }, power: 0, toughness: 0, spell: { target: 'spell', effects: [{ k: 'counter' }] } });
    } else if (roll < 0.91) {
      deck.push({ id: `raise-${i}`, name, type: 'instant', cost: { generic: 1, [c]: 1 }, power: 0, toughness: 0, spell: { effects: [{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Soldier' }] } });
    } else if (roll < 0.94) {
      deck.push({ id: `wrath-${i}`, name, type: 'sorcery', cost: { generic: 2, [c]: 2 }, power: 0, toughness: 0, spell: { effects: [{ k: 'wrath' }] } });
    } else if (roll < 0.97) {
      deck.push({ id: `grow-${i}`, name, type: 'instant', cost: { generic: 0, [c]: 1 }, power: 0, toughness: 0, spell: { target: 'ownCreature', effects: [{ k: 'pump', power: 3, toughness: 3 }] } });
    } else {
      deck.push({ id: `anthem-${i}`, name, type: 'enchantment', cost: { generic: 1, [c]: 2 }, power: 0, toughness: 0, anthem: { power: 1, toughness: 1 } });
    }
  }
  return deck;
}

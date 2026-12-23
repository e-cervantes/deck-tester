/**
 * Practice decks: Commander-shaped 100-card decks made only of fully supported
 * cards, so bots and the simulator can play them with nothing silently ignored.
 * They are NOT legal Commander decks (they repeat spells when the supported
 * pool is small) and the commander is a stand-in creature when no supported
 * legendary creature fits the colours.
 */
import { Rng } from '../engine/rng';
import { COLORS, type CardDef, type Color } from '../engine/types';
import { BASIC_NAMES, type CardLibrary, type DeckEntry } from './library';

const GUILDS: Record<string, string> = {
  W: 'White',
  U: 'Blue',
  B: 'Black',
  R: 'Red',
  G: 'Green',
  WU: 'Azorius',
  UB: 'Dimir',
  BR: 'Rakdos',
  RG: 'Gruul',
  WG: 'Selesnya',
  WB: 'Orzhov',
  UR: 'Izzet',
  BG: 'Golgari',
  WR: 'Boros',
  UG: 'Simic',
};

const subsets = (colors: Color[]): Color[][] => {
  const out: Color[][] = [];
  for (let m = 1; m < 1 << colors.length; m++) out.push(colors.filter((_, i) => m & (1 << i)));
  return out;
};

const inIdentity = (def: CardDef, colors: Color[]) => (def.identity ?? []).every((c) => colors.includes(c));

function strength(def: CardDef): number {
  return def.power * 2 + def.toughness + (def.keywords?.length ?? 0) * 2 + (def.triggers?.length ?? 0) * 2 - def.cost.generic * 0.5;
}

export function generatePracticeDecks(lib: CardLibrary, minSpells = 26): DeckEntry[] {
  const supported = Object.values(lib).filter((d) => !d.flagged && !d.basic && d.id !== undefined);
  const lands = supported.filter((d) => d.type === 'land');
  const spells = supported.filter((d) => d.type !== 'land');
  const out: DeckEntry[] = [];

  const combos = COLORS.flatMap((_, i) => subsets([...COLORS]).filter((c) => c.length <= 2 && c[0] === COLORS[i])).filter(
    (c, i, a) => a.findIndex((x) => x.join('') === c.join('')) === i,
  );
  for (const colors of combos) {
    const key = colors.join('');
    const pool = spells.filter((d) => inIdentity(d, colors));
    const creatures = pool.filter((d) => d.type === 'creature');
    // Commander: a supported legendary creature, else the strongest 3-6 mana creature.
    const legends = creatures.filter((d) => d.legendary && d.cost.generic + COLORS.reduce((n, c) => n + (d.cost[c] ?? 0), 0) <= 7);
    const standIns = creatures
      .filter((d) => {
        const mv = d.cost.generic + COLORS.reduce((n, c) => n + (d.cost[c] ?? 0), 0);
        return mv >= 3 && mv <= 6 && !d.keywords?.includes('defender');
      })
      .sort((a, b) => strength(b) - strength(a) || a.name.localeCompare(b.name));
    // A legend of the deck's colours comes before a colourless one (a colourless 7-drop fits every deck).
    const coloured = legends.filter((d) => (d.identity?.length ?? 0) > 0);
    const cmdPool = coloured.length ? coloured : legends.length ? legends : standIns;
    const commander = cmdPool.sort((a, b) => strength(b) - strength(a) || a.name.localeCompare(b.name))[0];
    if (!commander) continue;
    const rest = pool.filter((d) => d.name !== commander.name);
    if (rest.length < minSpells) continue;

    const rng = new Rng(key.split('').reduce((h, c) => h * 31 + c.charCodeAt(0), 7));
    const ordered = [...rest].sort((a, b) => a.name.localeCompare(b.name));
    for (let i = ordered.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [ordered[i], ordered[j]] = [ordered[j] as CardDef, ordered[i] as CardDef];
    }
    const spellSlots = 62;
    const counts = new Map<string, number>();
    const picked = ordered.slice(0, spellSlots);
    for (const d of picked) counts.set(d.name, 1);
    // Top up with extra copies of the cheapest cards when the pool is small.
    const cheap = [...ordered].sort((a, b) => a.cost.generic - b.cost.generic || a.name.localeCompare(b.name));
    let total = picked.length;
    for (let pass = 0; total < spellSlots && pass < 4; pass++) {
      for (const d of cheap) {
        if (total >= spellSlots) break;
        counts.set(d.name, (counts.get(d.name) ?? 0) + 1);
        total++;
      }
    }

    // Lands: a few supported non-basic lands, then basics weighted by colour pips.
    const pips: Record<string, number> = {};
    for (const [name, n] of counts) {
      const d = lib[name] as CardDef;
      for (const c of colors) pips[c] = (pips[c] ?? 0) + (d.cost[c] ?? 0) * n;
    }
    const extraLands = lands
      .filter((d) => inIdentity(d, colors) && (d.identity?.length ?? 0) > 0)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 5);
    const landSlots = 100 - 1 - total;
    const basics = landSlots - extraLands.length;
    const weight = colors.map((c) => Math.max(1, pips[c] ?? 0));
    const sum = weight.reduce((a, b) => a + b, 0);
    const split = weight.map((w) => Math.floor((basics * w) / sum));
    split[0] = (split[0] as number) + basics - split.reduce((a, b) => a + b, 0);

    const cards: [string, number][] = [...counts.entries()];
    for (const d of extraLands) cards.push([d.name, 1]);
    colors.forEach((c, i) => cards.push([BASIC_NAMES[c], split[i] as number]));

    out.push({
      id: `practice-${key}`,
      name: `Practice: ${GUILDS[key] ?? key} (${colors.join('/')})`,
      code: 'PRC',
      releaseDate: '2026-01-01',
      kind: 'practice',
      commanders: [commander.name],
      cards,
      identity: [...colors],
      note: legends.length
        ? 'Generated from fully supported cards; may repeat spells.'
        : 'Generated from fully supported cards; may repeat spells; the commander is a stand-in creature.',
    });
  }
  return out;
}

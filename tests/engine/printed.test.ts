import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import {
  creatureStats,
  legalActions,
  matches,
  type Action,
  type CardDef,
} from "../../src/engine";
import { makeHeuristicBot } from "../../src/ai";
import {
  act,
  blankGame,
  creature,
  find,
  give,
  giveLands,
  resolveAll,
} from "../helpers/scenario";

// Text that used to be kept as an ignored note on fully supported cards: cycling, landcycling, changeling,
// "the chosen type in addition" and escalate.
const lib: CardLibrary = JSON.parse(
  readFileSync("public/data/cards.json", "utf8"),
);
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  expect(d.notes ?? []).toEqual([]);
  return d;
};
const cycle = (id: number) => (a: Action) =>
  a.type === "Activate" && a.id === id;

describe("cycling", () => {
  it("Coastal Peak: {2}, discard it from your hand: draw a card (an instant-speed discard)", () => {
    let s = blankGame();
    giveLands(s, 0, ["G", "G"]);
    const peak = give(s, 0, card("Coastal Peak"), "hand");
    const top = give(s, 0, creature("Ogre", 3, 3), "library");
    s = act(s, find(s, cycle(peak)));
    expect(s.players[0]!.graveyard).toContain(peak);
    expect(s.players[0]!.discarded?.turn).toBe(s.turn);
    s = resolveAll(s);
    expect(s.players[0]!.hand).toContain(top);
    // The land can still be played instead.
    const peak2 = give(s, 0, card("Coastal Peak"), "hand");
    expect(
      legalActions(s).some((a) => a.type === "PlayLand" && a.id === peak2),
    ).toBe(true);
  });

  it("needs its cost: no cycling without the mana", () => {
    const s = blankGame();
    const peak = give(s, 0, card("Coastal Peak"), "hand");
    expect(legalActions(s).some(cycle(peak))).toBe(false);
  });

  it("Dismantling Wave: cycling draws and destroys all artifacts and enchantments", () => {
    let s = blankGame();
    giveLands(s, 0, ["W", "W", "G", "G", "G", "G", "G", "G"]);
    const wave = give(s, 0, card("Dismantling Wave"), "hand");
    const rock: CardDef = {
      id: "Rock",
      name: "Rock",
      type: "artifact",
      typeLine: "Artifact",
      cost: { generic: 1 },
      power: 0,
      toughness: 0,
    };
    const theirs = give(s, 1, rock, "battlefield");
    give(s, 0, creature("Ogre", 3, 3), "library");
    s = resolveAll(act(s, find(s, cycle(wave))));
    expect(s.players[1]!.graveyard).toContain(theirs);
    expect(s.players[0]!.hand.length).toBe(1);
  });
});

describe("landcycling", () => {
  it("Angel of the Ruins: plainscycling finds a Plains card, chosen by the player, into the hand", () => {
    let s = blankGame();
    giveLands(s, 0, ["G", "G"]);
    const angel = give(s, 0, card("Angel of the Ruins"), "hand");
    const plains = give(s, 0, lib.Plains!, "library");
    give(s, 0, lib.Island!, "library");
    s = act(s, find(s, cycle(angel)));
    s = act(s, { type: "PassPriority" });
    for (let n = 0; n < 8 && !s.searchAsks.length && s.stack.length; n++)
      s = act(s, { type: "PassPriority" });
    expect(s.searchAsks.length).toBe(1);
    const opts = legalActions(s);
    expect(opts).toContainEqual({ type: "SearchChoice", name: "Plains" });
    expect(opts).not.toContainEqual({ type: "SearchChoice", name: "Island" });
    s = act(s, { type: "SearchChoice", name: "Plains" });
    expect(s.players[0]!.hand).toContain(plains);
    expect(s.players[0]!.graveyard).toContain(angel);
  });

  it("Ash Barrens: basic landcycling finds any basic land", () => {
    let s = blankGame();
    giveLands(s, 0, ["G"]);
    const barrens = give(s, 0, card("Ash Barrens"), "hand");
    const island = give(s, 0, lib.Island!, "library");
    s = resolveAll(act(s, find(s, cycle(barrens))));
    if (s.searchAsks.length)
      s = act(s, { type: "SearchChoice", name: "Island" });
    expect(s.players[0]!.hand).toContain(island);
  });

  it("bots landcycle when short of lands", () => {
    let s = blankGame();
    giveLands(s, 1, ["G", "G"]);
    const ruin = give(s, 1, card("Ruin Grinder"), "hand");
    give(s, 1, lib.Mountain!, "library");
    s.active = 1;
    s.decider = 1;
    s.players[1]!.landsPlayed = 1;
    const choice = makeHeuristicBot(1)(s, legalActions(s));
    expect(choice).toMatchObject({ type: "Activate", id: ruin });
  });
});

describe("creature types", () => {
  it("Taurean Mauler: changeling makes it every creature type, but not an Equipment or a land type", () => {
    const s = blankGame();
    const m = s.objects[give(s, 0, card("Taurean Mauler"), "battlefield")]!;
    for (const t of ["Dragon", "Elf", "Zombie", "Borg", "Shapeshifter"])
      expect(matches(s, m, { subtype: t })).toBe(true);
    expect(matches(s, m, { subtype: "Equipment" })).toBe(false);
    expect(matches(s, m, { subtype: "Forest" })).toBe(false);
    expect(matches(s, m, { notSubtype: "Dragon" })).toBe(false);
  });

  it("a Dragon lord pumps a changeling", () => {
    let s = blankGame();
    give(
      s,
      0,
      creature("Lord", 1, 1, {
        anthem: {
          filter: { type: "creature", subtype: "Dragon" },
          power: 1,
          toughness: 1,
          other: true,
        },
      }),
      "battlefield",
    );
    const m = give(s, 0, card("Taurean Mauler"), "battlefield");
    s = act(s, { type: "PassMain" });
    expect(creatureStats(s, s.objects[m]!)).toEqual([3, 3]);
  });

  it("Metallic Mimic and Titan of Littjara are the chosen type too", () => {
    const s = blankGame();
    for (const name of ["Metallic Mimic", "Titan of Littjara"]) {
      const o = s.objects[give(s, 0, card(name), "battlefield")]!;
      expect(matches(s, o, { subtype: "Elf" })).toBe(false);
      o.chosen = "Elf";
      expect(matches(s, o, { subtype: "Elf" })).toBe(true);
    }
  });

  it("Mutavault: an animated Mutavault has every creature type until end of turn", () => {
    let s = blankGame();
    giveLands(s, 0, ["G"]);
    const v = give(s, 0, card("Mutavault"), "battlefield");
    s = act(
      s,
      find(s, (a) => a.type === "Activate" && a.id === v),
    );
    for (let n = 0; n < 4 && s.stack.length; n++)
      s = act(s, { type: "PassPriority" });
    expect(s.objects[v]!.animated).toBe(true);
    expect(matches(s, s.objects[v]!, { subtype: "Sliver" })).toBe(true);
  });
});

describe('escalate and "choose one or more" with several targets', () => {
  const rock: CardDef = {
    id: "Rock",
    name: "Rock",
    type: "artifact",
    typeLine: "Artifact",
    cost: { generic: 1 },
    power: 0,
    toughness: 0,
  };
  const aura: CardDef = {
    id: "Glow",
    name: "Glow",
    type: "enchantment",
    typeLine: "Enchantment",
    cost: { generic: 1 },
    power: 0,
    toughness: 0,
  };
  /** Cast `id` with the set of modes `bits` (mode i is bit i) at the object target `t`. */
  const castModes = (
    s: ReturnType<typeof blankGame>,
    id: number,
    bits: number,
    t?: number,
  ) =>
    find(
      s,
      (a) =>
        a.type === "Cast" &&
        a.id === id &&
        a.mode === bits - 1 &&
        (t === undefined || (a.target?.t === "object" && a.target.id === t)),
    );

  it("Collective Resistance: all three modes cost {G} more for each extra one; each mode has its own target", () => {
    let s = blankGame();
    giveLands(s, 0, ["G", "G", "G", "G"]);
    const cr = give(s, 0, card("Collective Resistance"), "hand");
    const art = give(s, 1, rock, "battlefield");
    const ench = give(s, 2, aura, "battlefield");
    const mine = give(s, 0, creature("Bear", 2, 2), "battlefield");
    s = act(s, castModes(s, cr, 0b111, art));
    // The other modes' targets are chosen right after casting.
    expect(s.pickAsks[0]?.kinds).toEqual([
      "enchantment (mode 2)",
      "creature (mode 3)",
    ]);
    expect(legalActions(s)[0]).toEqual({ type: "PickTarget", id: ench });
    s = act(s, { type: "PickTarget", id: ench });
    // A helping mode offers your own creature first.
    expect(legalActions(s)[0]).toEqual({ type: "PickTarget", id: mine });
    s = act(s, { type: "PickTarget", id: mine });
    s = resolveAll(s);
    expect(s.players[1]!.graveyard).toContain(art);
    expect(s.players[2]!.graveyard).toContain(ench);
    expect(s.objects[mine]!.tempKeywords).toEqual(
      expect.arrayContaining(["hexproof", "indestructible"]),
    );
    expect(
      s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped).length,
    ).toBe(4);
  });

  it("Collective Resistance: no extra modes without the escalate mana", () => {
    const s = blankGame();
    giveLands(s, 0, ["G", "G"]);
    const cr = give(s, 0, card("Collective Resistance"), "hand");
    give(s, 1, rock, "battlefield");
    give(s, 2, aura, "battlefield");
    const casts = legalActions(s).filter(
      (a) => a.type === "Cast" && a.id === cr,
    );
    expect(casts.some((a) => a.type === "Cast" && a.mode === 0)).toBe(true);
    expect(casts.some((a) => a.type === "Cast" && a.mode === 0b011 - 1)).toBe(
      false,
    );
  });

  it("a mode whose target is gone is skipped; the others still happen", () => {
    let s = blankGame();
    giveLands(s, 0, ["G", "G", "G"]);
    const cr = give(s, 0, card("Collective Resistance"), "hand");
    const art = give(s, 1, rock, "battlefield");
    const ench = give(s, 2, aura, "battlefield");
    s = act(s, castModes(s, cr, 0b011, art));
    s = act(s, { type: "PickTarget", id: ench });
    // The artifact leaves before the spell resolves.
    s.players[1]!.battlefield = s.players[1]!.battlefield.filter(
      (id) => id !== art,
    );
    s.players[1]!.exile.push(art);
    s = resolveAll(s);
    expect(s.players[2]!.graveyard).toContain(ench);
  });

  it("Collective Effort: escalate by tapping an untapped creature you choose; the player mode takes the Cast target", () => {
    let s = blankGame();
    giveLands(s, 0, ["W", "W", "G"]);
    const ce = give(s, 0, card("Collective Effort"), "hand");
    const ench = give(s, 1, aura, "battlefield");
    const a = give(s, 0, creature("Ant", 1, 1), "battlefield");
    const b = give(s, 0, creature("Bee", 1, 1), "battlefield");
    // Modes 2 (enchantment) and 3 (counters on target player's creatures): the player is the Cast's target.
    const cast = find(
      s,
      (x) =>
        x.type === "Cast" &&
        x.id === ce &&
        x.mode === 0b110 - 1 &&
        x.target?.t === "player" &&
        x.target.id === 0,
    );
    s = act(s, cast);
    // Targets first, then the escalate cost: the caster picks the creature to tap.
    s = act(s, { type: "PickTarget", id: ench });
    expect(s.tapAsks.length).toBe(1);
    s = act(s, { type: "TapChoice", id: b });
    expect(s.objects[b]!.tapped).toBe(true);
    expect(s.objects[a]!.tapped).toBe(false);
    s = resolveAll(s);
    expect(s.players[1]!.graveyard).toContain(ench);
    expect(s.objects[a]!.counters).toBe(1);
    expect(s.objects[b]!.counters).toBe(1);
  });

  it("Collective Effort: no escalate without an untapped creature to tap", () => {
    const s = blankGame();
    giveLands(s, 0, ["W", "W", "G"]);
    const ce = give(s, 0, card("Collective Effort"), "hand");
    give(s, 1, aura, "battlefield");
    const casts = legalActions(s).filter(
      (x) => x.type === "Cast" && x.id === ce,
    );
    expect(casts.length).toBeGreaterThan(0);
    expect(
      casts.every((x) => x.type === "Cast" && [0, 1, 3].includes(x.mode ?? -1)),
    ).toBe(true);
  });
});

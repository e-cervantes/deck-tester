import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import {
  legalActions,
  type Action,
  type CardDef,
  type GameState,
} from "../../src/engine";
import {
  act,
  blankGame,
  creature,
  find,
  give,
  giveLands,
  resolveAll,
  spell,
} from "../helpers/scenario";

// Ward is a trigger (pay or the spell is countered), and protection stops damage, Auras and blocks of its colour.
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
const bolt = {
  ...spell(
    "Bolt",
    "instant",
    { generic: 0, R: 1 },
    { target: "any", effects: [{ k: "damage", n: 3 }] },
  ),
  colors: ["R"],
} as CardDef;
const castAt = (s: GameState, id: number, target: number) =>
  act(
    s,
    find(
      s,
      (a) =>
        a.type === "Cast" &&
        a.id === id &&
        a.target?.t === "object" &&
        a.target.id === target,
    ),
  );

/** Pass priority until the ward choice comes up (or the stack empties). */
function toWard(s: GameState): GameState {
  for (let n = 0; n < 10 && !s.upToAsks.length && s.stack.length; n++)
    s = act(s, { type: "PassPriority" });
  return s;
}

describe("ward", () => {
  it("the caster may decline to pay: the spell is countered", () => {
    let s = blankGame();
    const boss = give(
      s,
      1,
      creature("Warded", 2, 5, { ward: 2 }),
      "battlefield",
    );
    const b = give(s, 0, bolt);
    giveLands(s, 0, ["R", "R", "R"]);
    s = toWard(castAt(s, b, boss));
    expect(s.upToAsks[0]).toMatchObject({
      player: 0,
      what: "ward",
      xCost: { generic: 2 },
    });
    expect(s.decider).toBe(0);
    expect(legalActions(s)).toEqual([
      { type: "UpToChoice", x: 1 },
      { type: "UpToChoice" },
    ]);
    s = resolveAll(act(s, { type: "UpToChoice" }));
    expect(s.objects[boss]!.damage).toBe(0);
    expect(s.players[0]!.graveyard).toContain(b);
    expect(
      s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped),
    ).toHaveLength(1);
  });

  it("Zul Ashur's ward costs 2 life; it can't be paid with less than 2 life", () => {
    let s = blankGame();
    const zul = give(s, 1, card("Zul Ashur, Lich Lord"), "battlefield");
    const b = give(s, 0, bolt);
    giveLands(s, 0, ["R"]);
    s = toWard(castAt(s, b, zul));
    expect(s.upToAsks[0]).toMatchObject({ what: "ward", wardLife: 2 });
    s = resolveAll(act(s, { type: "UpToChoice", x: 1 }));
    expect(s.players[0]!.life).toBe(38);
    expect(s.players[1]!.graveyard).toContain(zul); // a 2/2: the Bolt resolved

    let t = blankGame();
    const zul2 = give(t, 1, card("Zul Ashur, Lich Lord"), "battlefield");
    const b2 = give(t, 0, bolt);
    giveLands(t, 0, ["R"]);
    t.players[0]!.life = 1;
    t = toWard(castAt(t, b2, zul2));
    expect(legalActions(t)).toEqual([{ type: "UpToChoice" }]);
  });

  it("One, Borg Evolved gives your artifact creatures ward {2}", () => {
    let s = blankGame();
    give(s, 1, card("One, Borg Evolved"), "battlefield");
    const drone = give(
      s,
      1,
      { ...creature("Drone", 1, 1), typeLine: "Artifact Creature — Borg" },
      "battlefield",
    );
    const b = give(s, 0, bolt);
    giveLands(s, 0, ["R", "R", "R"]);
    s = toWard(castAt(s, b, drone));
    expect(s.upToAsks[0]).toMatchObject({
      what: "ward",
      xCost: { generic: 2 },
    });
  });

  it("a spell that can't be countered resolves even if the ward isn't paid", () => {
    let s = blankGame();
    const boss = give(
      s,
      1,
      creature("Warded", 2, 5, { ward: 2 }),
      "battlefield",
    );
    const b = give(s, 0, { ...bolt, uncounterable: true });
    giveLands(s, 0, ["R"]);
    s = resolveAll(toWard(castAt(s, b, boss)));
    expect(s.objects[boss]!.damage).toBe(3);
  });

  it("your own spells don't trigger your ward", () => {
    let s = blankGame();
    const mine = give(
      s,
      0,
      creature("Warded", 2, 5, { ward: 2 }),
      "battlefield",
    );
    const b = give(s, 0, bolt);
    giveLands(s, 0, ["R"]);
    s = castAt(s, b, mine);
    expect(s.stack).toHaveLength(1);
  });

  it("bots don't aim at a warded permanent they can't pay for when they have another play", () => {
    let s = blankGame();
    s.active = 1;
    s.decider = 1;
    give(s, 0, creature("Warded", 5, 5, { ward: 4 }), "battlefield");
    const b = give(s, 1, bolt);
    giveLands(s, 1, ["R"]);
    const acts = legalActions(s);
    expect(
      acts.some(
        (a) => a.type === "Cast" && a.id === b && a.target?.t === "object",
      ),
    ).toBe(true);
  });
});

describe("protection", () => {
  it("Stormbreath Dragon (protection from white) takes no damage from a white source, even untargeted", () => {
    let s = blankGame();
    const dragon = give(s, 1, card("Stormbreath Dragon"), "battlefield");
    const wrath = spell(
      "White Sweep",
      "sorcery",
      { generic: 0, W: 1 },
      { effects: [{ k: "sweep", n: 5 }] },
    );
    const w = give(s, 0, { ...wrath, colors: ["W"] } as CardDef);
    giveLands(s, 0, ["W"]);
    s = resolveAll(
      act(
        s,
        find(s, (a) => a.type === "Cast" && a.id === w),
      ),
    );
    expect(s.objects[dragon]!.damage).toBe(0);
    expect(s.players[1]!.battlefield).toContain(dragon);
  });

  it("an Aura of the protected colour falls off", () => {
    let s = blankGame();
    const dragon = give(s, 1, card("Stormbreath Dragon"), "battlefield");
    const aura = give(
      s,
      1,
      { ...(lib["Bear Umbra"] as CardDef), colors: ["W"] } as CardDef,
      "battlefield",
    );
    s.objects[aura]!.attachedTo = dragon;
    s = act(s, { type: "PassMain" });
    expect(s.players[1]!.graveyard).toContain(aura);
  });

  it("Borg Incursion: choose the colour as it resolves; your artifact creatures gain protection from it until end of turn", () => {
    let s = blankGame();
    const inc = give(s, 0, card("Borg Incursion"));
    giveLands(s, 0, ["W", "W", "W"]);
    s = act(s, find(s, (a) => a.type === "Cast" && a.id === inc));
    while (!s.upToAsks.length) s = act(s, { type: "PassPriority" });
    expect(s.upToAsks[0]!.names).toEqual(["W", "U", "B", "R", "G"]);
    s = resolveAll(act(s, { type: "UpToChoice", x: 3 })); // red
    const borg = s.players[0]!.battlefield.filter(
      (id) => s.objects[id]!.def.name === "Borg",
    );
    expect(borg).toHaveLength(2);
    for (const id of borg) expect(s.objects[id]!.tmpProtection).toEqual(["R"]);
    // A red Bolt can no longer target them.
    const b = give(s, 1, bolt);
    giveLands(s, 1, ["R"]);
    s.active = 1;
    s.decider = 1;
    expect(
      legalActions(s).some(
        (a) =>
          a.type === "Cast" &&
          a.id === b &&
          a.target?.t === "object" &&
          borg.includes(a.target.id),
      ),
    ).toBe(false);
  });

  it("Concerted Effort shares protection from Sword of Light and Shadow at the next upkeep", () => {
    let s = blankGame();
    const a = give(s, 0, creature("A", 2, 2), "battlefield");
    const b = give(s, 0, creature("B", 2, 2), "battlefield");
    const sword = give(s, 0, card("Sword of Light and Shadow"), "battlefield");
    s.objects[sword]!.attachedTo = a;
    give(s, 0, card("Concerted Effort"), "battlefield");
    // Pass to the next player's upkeep: the trigger works at the beginning of each upkeep.
    const turn = s.turn;
    for (
      let n = 0;
      n < 300 && !(s.turn > turn && s.objects[b]!.tmpProtection);
      n++
    ) {
      const acts = legalActions(s);
      s = act(
        s,
        acts.find((x) => x.type === "PassPriority") ??
          acts.find((x) => x.type === "PassMain") ??
          acts.find((x) => x.type === "DoneAttacking") ??
          (acts[0] as Action),
      );
    }
    expect(s.objects[b]!.tmpProtection).toEqual(["W", "B"]);
  });
});

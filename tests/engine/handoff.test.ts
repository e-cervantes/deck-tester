import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import {
  activationQuote,
  cloneState,
  counterKind,
  explainUnavailable,
  legalActions,
  poolOf,
  type Action,
  type CardDef,
} from "../../src/engine";
import {
  act,
  blankGame,
  creature,
  give,
  giveLands,
  resolveAll,
  spell,
} from "../helpers/scenario";

// Engine queries Codex asked for in claude-handoff.md.
const lib: CardLibrary = JSON.parse(
  readFileSync("public/data/cards.json", "utf8"),
);
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const equips = (s: ReturnType<typeof blankGame>, id: number) =>
  legalActions(s).filter(
    (a): a is Extract<Action, { type: "Activate" }> =>
      a.type === "Activate" && a.id === id && a.target?.t === "object",
  );

describe("activationQuote", () => {
  it("quotes the printed equip cost, and paying it taps that much", () => {
    const s = blankGame();
    const eq = give(s, 0, card("Bonesplitter"), "battlefield");
    give(s, 0, creature("Bear", 2, 2), "battlefield", { ready: true });
    giveLands(s, 0, ["R", "R"]);
    const [a] = equips(s, eq);
    const before = JSON.stringify(s);
    expect(activationQuote(s, a!)).toEqual({ mana: { generic: 1 } });
    // The query leaves the state unchanged.
    expect(JSON.stringify(s)).toBe(before);
    const next = act(s, a!);
    expect(
      next.players[0]!.battlefield.filter(
        (id) =>
          next.objects[id]!.def.type === "land" && next.objects[id]!.tapped,
      ),
    ).toHaveLength(1);
  });

  it("quotes two targets at different prices (Helitrooper's equip discount)", () => {
    const s = blankGame();
    const eq = give(s, 0, card("Bonesplitter"), "battlefield");
    const bear = give(s, 0, creature("Bear", 2, 2), "battlefield", {
      ready: true,
    });
    const heli = give(s, 0, card("Helitrooper"), "battlefield", {
      ready: true,
    });
    giveLands(s, 0, ["W"]);
    const byTarget = new Map(
      equips(s, eq).map((a) => [
        a.target!.t === "object" ? a.target!.id : -1,
        activationQuote(s, a),
      ]),
    );
    expect(byTarget.get(bear)).toEqual({ mana: { generic: 1 } });
    expect(byTarget.get(heli)).toEqual({ mana: { generic: 0 } });
  });

  it("quotes reductions: Professor Hojo takes {2} off, Puresteel Paladin makes equip free", () => {
    const s = blankGame();
    const eq = give(
      s,
      0,
      {
        ...card("Bonesplitter"),
        activated: [
          { ...card("Bonesplitter").activated![0]!, mana: { generic: 3 } },
        ],
      },
      "battlefield",
    );
    give(s, 0, creature("Bear", 2, 2), "battlefield", { ready: true });
    give(s, 0, card("Professor Hojo"), "battlefield", { ready: true });
    giveLands(s, 0, ["B", "B", "B"]);
    const hojo = equips(s, eq)[0]!;
    expect(activationQuote(s, hojo)).toEqual({ mana: { generic: 1 } });
    const t = blankGame();
    const eq2 = give(t, 0, card("Bonesplitter"), "battlefield");
    give(t, 0, creature("Bear", 2, 2), "battlefield", { ready: true });
    give(t, 0, card("Puresteel Paladin"), "battlefield", { ready: true });
    give(t, 0, card("Sol Ring"), "battlefield");
    give(t, 0, card("Arcane Signet"), "battlefield");
    expect(activationQuote(t, equips(t, eq2)[0]!)).toEqual({
      mana: { generic: 0 },
    });
    // Free: it can be activated with no mana at all.
    const next = resolveAll(act(cloneState(t), equips(t, eq2)[0]!));
    expect(
      Object.values(next.objects).some((o) => o.attachedTo !== undefined),
    ).toBe(true);
  });

  it("is null for other actions", () => {
    const s = blankGame();
    expect(activationQuote(s, { type: "PassMain" })).toBeNull();
  });
});

describe("Station explanation", () => {
  const ship = () => card("U.S.S. Stargazer, Here and There");
  it("says another untapped creature with power is needed when the ship is alone", () => {
    const s = blankGame();
    const id = give(s, 0, ship(), "battlefield", { ready: true });
    expect(
      explainUnavailable(s, 0, id).find((u) => u.kind === "activate")?.reason,
    ).toMatch(/another untapped creature/);
  });
  it("says the same with only a tapped or a zero-power helper", () => {
    const s = blankGame();
    const id = give(s, 0, ship(), "battlefield", { ready: true });
    const tapped = give(s, 0, creature("Tired", 2, 2), "battlefield", {
      ready: true,
    });
    s.objects[tapped]!.tapped = true;
    give(s, 0, creature("Wall", 0, 4), "battlefield", { ready: true });
    expect(
      explainUnavailable(s, 0, id).find((u) => u.kind === "activate")?.reason,
    ).toMatch(/another untapped creature/);
  });
  it("has no reason with one eligible helper, and keeps the timing reason off turn", () => {
    const s = blankGame();
    const id = give(s, 0, ship(), "battlefield", { ready: true });
    give(s, 0, creature("Pilot", 1, 1), "battlefield", { ready: true });
    expect(explainUnavailable(s, 0, id)).toEqual([]);
    expect(
      legalActions(s).some((a) => a.type === "Activate" && a.id === id),
    ).toBe(true);
    const t = blankGame();
    const id2 = give(t, 0, ship(), "battlefield", { ready: true });
    t.step = "attackers";
    expect(
      explainUnavailable(t, 0, id2).find((u) => u.kind === "activate")?.reason,
    ).toMatch(/main phase/);
  });
});

describe("copies on the stack", () => {
  const pass = (s: ReturnType<typeof blankGame>) =>
    act(s, { type: "PassPriority" });
  const passUntil = (
    s: ReturnType<typeof blankGame>,
    done: (s: ReturnType<typeof blankGame>) => boolean,
  ) => {
    for (let n = 0; n < 50 && !done(s); n++) s = pass(s);
    return s;
  };

  it("marks Galvanic Iteration's copy as a spell copy of the original, which keeps no marker", () => {
    let s = blankGame();
    giveLands(s, 0, ["U", "R"]);
    const gi = give(s, 0, card("Galvanic Iteration"));
    s = resolveAll(
      act(s, legalActions(s).find((a) => a.type === "Cast" && a.id === gi)!),
    );
    const shock = give(
      s,
      0,
      spell(
        "Shock",
        "instant",
        { generic: 0 },
        { target: "any", effects: [{ k: "damage", n: 2 }] },
      ),
    );
    s = act(
      s,
      legalActions(s).find(
        (a) =>
          a.type === "Cast" &&
          a.id === shock &&
          a.target?.t === "player" &&
          a.target.id === 2,
      )!,
    );
    const original = s.stack.find(
      (it) => it.kind === "spell" && it.objectId === shock,
    )!;
    expect(original.copy).toBeUndefined();
    s = passUntil(s, (t) => t.stack.some((it) => it.copy));
    const copy = s.stack.find((it) => it.copy)!;
    expect(copy.copy).toEqual({ of: "spell", from: original.id });
    expect(copy.target).toEqual(original.target);
    // The copy is on top and resolves first; the marker survives the original's resolution order and a save.
    expect(s.stack.at(-1)).toBe(copy);
    expect(JSON.parse(JSON.stringify(cloneState(s))).stack.at(-1).copy).toEqual(
      { of: "spell", from: original.id },
    );
    s = resolveAll(s);
    expect(s.players[2]!.life).toBe(36);
  });

  it("marks Mister Fantastic's two copies as ability copies, and repeated original triggers have no marker", () => {
    let s = blankGame();
    const mf = give(s, 0, card("Mister Fantastic"), "battlefield", {
      ready: true,
    });
    giveLands(s, 0, ["R", "G", "W", "U"]);
    const etb = {
      ...creature("Herald", 1, 1),
      cost: { generic: 0 },
      triggers: [
        { on: "etb" as const, effects: [{ k: "draw" as const, n: 1 }] },
      ],
    };
    const a = give(s, 0, etb);
    const b = give(s, 0, etb);
    s = resolveAll(
      act(s, legalActions(s).find((x) => x.type === "Cast" && x.id === a)!),
    );
    s = act(s, legalActions(s).find((x) => x.type === "Cast" && x.id === b)!);
    s = passUntil(s, (t) => t.stack.some((it) => it.kind === "trigger"));
    const orig = s.stack.find((it) => it.kind === "trigger")!;
    expect(orig.copy).toBeUndefined();
    s = act(
      s,
      legalActions(s).find((x) => x.type === "Activate" && x.id === mf)!,
    );
    s = passUntil(s, (t) => t.stack.filter((it) => it.copy).length === 2);
    expect(s.stack.filter((it) => it.copy).map((it) => it.copy)).toEqual([
      { of: "ability", from: orig.id },
      { of: "ability", from: orig.id },
    ]);
    const hand = s.players[0]!.hand.length;
    s = resolveAll(s);
    expect(s.players[0]!.hand.length).toBe(hand + 3);
  });
});

describe("counterKind", () => {
  it("names the counter a card keeps in charge", () => {
    expect(counterKind(lib["Everflowing Chalice"]!)).toBe("charge");
    expect(counterKind(lib["Trenzalore Clocktower"]!)).toBe("time");
    expect(counterKind(lib["Beastmaster Ascension"]!)).toBe("quest");
    expect(counterKind(lib["U.S.S. Stargazer, Here and There"]!)).toBe(
      "charge",
    );
    expect(counterKind(lib["Mazemind Tome"]!)).toBe("page");
    // +1/+1 counters, keyword counters and player counters are not kept in charge.
    expect(counterKind(lib["Evolution Sage"]!)).toBeUndefined();
    expect(counterKind(lib["Sol Ring"]!)).toBeUndefined();
  });
});

describe("choices that used to be the engine's", () => {
  const untilAsk = (s: ReturnType<typeof blankGame>) => {
    for (
      let n = 0;
      n < 50 && s.stack.length && !s.upToAsks.length && !s.discards.length;
      n++
    )
      s = act(s, { type: "PassPriority" });
    return s;
  };
  const filler = (
    s: ReturnType<typeof blankGame>,
    seat: number,
    names: string[],
  ) => names.map((n) => give(s, seat, creature(n, 1, 1), "library"));

  it("Brainstorm: the player puts back the two cards they choose; the second ends on top", () => {
    let s = blankGame();
    giveLands(s, 0, ["U"]);
    s.players[0]!.hand = [];
    const keep = give(s, 0, creature("Keeper", 5, 5), "hand");
    filler(s, 0, ["A", "B", "C"]);
    const bs = give(s, 0, card("Brainstorm"), "hand");
    s = act(s, legalActions(s).find((a) => a.type === "Cast" && a.id === bs)!);
    s = untilAsk(s);
    const ask = s.upToAsks[0]!;
    expect(ask.what).toBe("putBack");
    expect(ask.max).toBe(2);
    // Exactly two go back: there is no way to stop early.
    expect(
      legalActions(s).every(
        (a) => a.type === "UpToChoice" && a.id !== undefined,
      ),
    ).toBe(true);
    s = act(s, { type: "UpToChoice", id: keep });
    const c = s.players[0]!.hand.find((id) => s.objects[id]!.def.name === "C")!;
    s = act(s, { type: "UpToChoice", id: c });
    expect(s.upToAsks).toHaveLength(0);
    expect(s.players[0]!.library.slice(-2)).toEqual([keep, c]);
    expect(
      s.players[0]!.hand.map((id) => s.objects[id]!.def.name).sort(),
    ).toEqual(["A", "B"]);
  });

  it("Seven of Nine: the player picks the discard; only a nonland card charges an artifact", () => {
    let s = blankGame();
    const seven = give(
      s,
      0,
      card("Seven of Nine, Tertiary Adjunct"),
      "battlefield",
      { ready: true },
    );
    const rock = give(s, 0, card("Arcane Signet"), "battlefield");
    s.players[0]!.hand = [];
    const land = give(s, 0, card("Island"), "hand");
    const bear = give(s, 0, creature("Bear", 2, 2), "hand");
    filler(s, 0, ["Drawn"]);
    s = act(
      s,
      legalActions(s).find((a) => a.type === "Activate" && a.id === seven)!,
    );
    s = untilAsk(s);
    expect(s.discards[0]?.charge).toBe(2);
    const choices = legalActions(s)
      .filter((a) => a.type === "Discard")
      .map((a) => (a.type === "Discard" ? a.id : -1));
    expect(choices).toEqual(expect.arrayContaining([land, bear]));
    const t = act(cloneState(s), { type: "Discard", id: land });
    expect(t.objects[rock]!.charge ?? 0).toBe(0);
    expect(t.objects[seven]!.charge ?? 0).toBe(0);
    let u = act(cloneState(s), { type: "Discard", id: bear });
    // "Up to one target artifact": the player chooses which (here the Signet, not Seven of Nine).
    expect(u.upToAsks[0]).toMatchObject({ what: "cards", goal: "sevenCharge" });
    expect(u.upToAsks[0]!.candidates).toEqual(expect.arrayContaining([rock, seven]));
    u = act(u, { type: "UpToChoice", id: rock });
    expect(u.objects[rock]!.charge).toBe(2);
    expect(u.objects[seven]!.charge ?? 0).toBe(0);
  });

  it("Bitter Triumph: the caster pays 3 life or discards a card of their choice", () => {
    const setup = () => {
      const s = blankGame();
      giveLands(s, 0, ["B", "B"]);
      s.players[0]!.hand = [];
      const foe = give(s, 1, creature("Foe", 3, 3), "battlefield");
      const a = give(s, 0, creature("Spare A", 1, 1), "hand");
      const b = give(s, 0, creature("Spare B", 1, 1), "hand");
      const bt = give(s, 0, card("Bitter Triumph"), "hand");
      return { s, foe, a, b, bt };
    };
    const { s, foe, b, bt } = setup();
    const casts = legalActions(s).filter(
      (a) =>
        a.type === "Cast" &&
        a.id === bt &&
        a.target?.t === "object" &&
        a.target.id === foe,
    );
    expect(casts.map((a) => a.type === "Cast" && !!a.payLife).sort()).toEqual([
      false,
      true,
    ]);
    // Pay life: no discard.
    let t = act(
      cloneState(s),
      casts.find((a) => a.type === "Cast" && a.payLife)!,
    );
    expect(t.players[0]!.life).toBe(37);
    expect(t.discards).toHaveLength(0);
    t = resolveAll(t);
    expect(t.players[1]!.battlefield).not.toContain(foe);
    // Discard: the caster picks which card.
    let u = act(
      cloneState(s),
      casts.find((a) => a.type === "Cast" && !a.payLife)!,
    );
    expect(u.players[0]!.life).toBe(40);
    expect(u.discards[0]?.player).toBe(0);
    u = act(u, { type: "Discard", id: b });
    expect(u.players[0]!.graveyard).toContain(b);
    u = resolveAll(u);
    expect(u.players[1]!.battlefield).not.toContain(foe);
    // With no other card in hand, only the life payment is offered.
    const v = setup();
    v.s.players[0]!.hand = [v.bt];
    expect(
      legalActions(v.s)
        .filter((a) => a.type === "Cast" && a.id === v.bt)
        .every((a) => a.type === "Cast" && a.payLife),
    ).toBe(true);
  });

  it("Heraldic Banner: the caster names its color", () => {
    let s = blankGame();
    giveLands(s, 0, ["W", "W", "W"]);
    const banner = give(s, 0, card("Heraldic Banner"), "hand");
    const casts = legalActions(s).filter(
      (a) => a.type === "Cast" && a.id === banner,
    );
    expect(
      casts.map((a) => (a.type === "Cast" ? a.choose : "")).sort(),
    ).toEqual(["B", "G", "R", "U", "W"]);
    s = resolveAll(
      act(s, casts.find((a) => a.type === "Cast" && a.choose === "G")!),
    );
    expect(s.objects[banner]!.chosen).toBe("G");
  });

  it("Raise the Palisade: the caster names a creature type on the battlefield", () => {
    let s = blankGame();
    giveLands(s, 0, ["U", "U", "U", "U", "U"]);
    const elf = give(
      s,
      0,
      creature("Elf", 1, 1, { typeLine: "Creature — Elf" }),
      "battlefield",
    );
    const goblin = give(
      s,
      1,
      creature("Goblin", 1, 1, { typeLine: "Creature — Goblin" }),
      "battlefield",
    );
    const pal = give(s, 0, card("Raise the Palisade"), "hand");
    const casts = legalActions(s).filter(
      (a) => a.type === "Cast" && a.id === pal,
    );
    // The engine's pick (the caster's own type) comes first.
    expect(casts.map((a) => (a.type === "Cast" ? a.choose : ""))).toEqual([
      "Elf",
      "Goblin",
    ]);
    s = resolveAll(
      act(s, casts.find((a) => a.type === "Cast" && a.choose === "Goblin")!),
    );
    expect(s.players[1]!.battlefield).toContain(goblin);
    expect(s.players[0]!.hand).toContain(elf);
  });

  it("Astral Cornucopia: a manual activation can name the color of its mana", () => {
    const s = blankGame();
    const chair = give(s, 0, card("Astral Cornucopia"), "battlefield");
    s.objects[chair]!.charge = 3;
    const acts = legalActions(s).filter(
      (a) => a.type === "Activate" && a.id === chair && a.ability === 0,
    );
    expect(
      acts.map((a) => (a.type === "Activate" ? (a.color ?? "-") : "")).sort(),
    ).toEqual(["-", "B", "G", "R", "U", "W"]);
    const t = resolveAll(
      act(s, acts.find((a) => a.type === "Activate" && a.color === "B")!),
    );
    expect(poolOf(t, t.players[0]!)).toEqual({ B: 3 });
  });

  it("Captain Kirk: the player chooses a basic land or Starship Enterprise from library or graveyard", () => {
    let s = blankGame();
    const kirk = give(s, 0, card("Captain Kirk, Boldly Going"), "hand");
    giveLands(s, 0, ["G", "W", "U", "U"]);
    const island = give(s, 0, card("Island"), "graveyard");
    const forest = give(s, 0, card("Forest"), "library");
    const forest2 = give(s, 0, card("Forest"), "library");
    s = act(
      s,
      legalActions(s).find((a) => a.type === "Cast" && a.id === kirk)!,
    );
    s = untilAsk(s);
    const ask = s.upToAsks[0]!;
    expect(ask.what).toBe("search");
    // One of each name and zone.
    expect(ask.candidates).toContain(island);
    expect(
      ask.candidates.filter((id) => id === forest || id === forest2),
    ).toHaveLength(1);
    s = act(s, { type: "UpToChoice", id: island });
    expect(s.players[0]!.hand).toContain(island);
    expect(s.players[0]!.graveyard).not.toContain(island);
  });

  it("a copy may keep the original's target or get a new one (Galvanic Iteration)", () => {
    let s = blankGame();
    giveLands(s, 0, ["U", "R"]);
    const gi = give(s, 0, card("Galvanic Iteration"));
    s = resolveAll(
      act(s, legalActions(s).find((a) => a.type === "Cast" && a.id === gi)!),
    );
    const shock = give(
      s,
      0,
      spell(
        "Shock",
        "instant",
        { generic: 0 },
        { target: "any", effects: [{ k: "damage", n: 2 }] },
      ),
    );
    s = act(
      s,
      legalActions(s).find(
        (a) =>
          a.type === "Cast" &&
          a.id === shock &&
          a.target?.t === "player" &&
          a.target.id === 2,
      )!,
    );
    for (let n = 0; n < 20 && !s.targetAsks.length; n++)
      s = act(s, { type: "PassPriority" });
    const choices = legalActions(s);
    // Keeping the original's target comes first.
    expect(choices[0]).toMatchObject({
      type: "ChooseTarget",
      target: { t: "player", id: 2 },
    });
    s = act(
      s,
      choices.find(
        (a) =>
          a.type === "ChooseTarget" &&
          a.target.t === "player" &&
          a.target.id === 3,
      )!,
    );
    s = resolveAll(s);
    expect(s.players[2]!.life).toBe(38);
    expect(s.players[3]!.life).toBe(38);
  });
});

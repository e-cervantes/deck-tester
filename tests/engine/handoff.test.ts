import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import {
  activationQuote,
  cloneState,
  counterKind,
  explainUnavailable,
  legalActions,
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

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import {
  legalActions,
  type Action,
  type CardDef,
  type GameState,
} from "../../src/engine";
import { makeHeuristicBot } from "../../src/ai/heuristic";
import {
  act,
  attack,
  blankGame,
  creature,
  find,
  give,
  giveLands,
  resolveAll,
  spell,
} from "../helpers/scenario";

// Priority windows with an empty stack: upkeep, draw, after attackers, after blockers and the end step.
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
const shock = () =>
  spell(
    "Shock",
    "instant",
    { generic: 0, R: 1 },
    { target: "any", effects: [{ k: "damage", n: 2 }] },
  );
const growth = () =>
  spell(
    "Growth",
    "instant",
    { generic: 0, G: 1 },
    { target: "creature", effects: [{ k: "pump", power: 3, toughness: 3 }] },
  );
const pass = (s: GameState) => act(s, { type: "PassPriority" });

/** Seat 0 ends its turn (no attack). */
function endTurn(s: GameState): GameState {
  s = act(s, { type: "PassMain" });
  s = act(s, { type: "DoneAttacking" });
  s = act(s, { type: "PassMain" });
  // Everyone passes at the end of the main phase.
  while (s.window === "main") s = pass(s);
  return s;
}

describe("priority windows", () => {
  it("with nothing to do, nobody is asked: the turn goes straight to the next main phase", () => {
    let s = blankGame();
    s = endTurn(s);
    expect(s.active).toBe(1);
    expect(s.step).toBe("main1");
    expect(s.window).toBeUndefined();
  });

  it("the end step: a player with an instant gets priority, and its triggers resolve in that turn", () => {
    let s = blankGame();
    give(
      s,
      0,
      creature("Watcher", 1, 1, {
        triggers: [{ on: "endStep", effects: [{ k: "gain", n: 3 }] }],
      }),
      "battlefield",
    );
    const bolt = give(s, 2, shock());
    giveLands(s, 2, ["R"]);
    s = endTurn(s);
    expect(s.stack.map((i) => i.sourceName)).toEqual(["Watcher"]);
    expect(s.turn).toBe(1);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(43);
    // Still seat 0's turn: the end step window, where seat 2 (the only one who could act) decides.
    expect(s.window).toBe("end");
    expect(s.active).toBe(0);
    expect(s.decider).toBe(2);
    s = resolveAll(
      act(
        s,
        find(
          s,
          (a) =>
            a.type === "Cast" &&
            a.id === bolt &&
            a.target?.t === "player" &&
            a.target.id === 0,
        ),
      ),
    );
    expect(s.players[0]!.life).toBe(41);
    // After the spell resolves the window starts over; with its mana spent nobody can act, so the next turn begins.
    expect(s.active).toBe(1);
  });

  it("the upkeep: an instant can be cast in another player's upkeep, before their draw", () => {
    let s = blankGame();
    const bolt = give(s, 2, shock());
    giveLands(s, 2, ["R"]);
    const top = give(s, 1, creature("Next card", 1, 1), "library");
    s = endTurn(s);
    s = pass(s); // seat 2 passes in the end step
    expect(s.active).toBe(1);
    expect(s.window).toBe("upkeep");
    expect(s.decider).toBe(2);
    expect(s.players[1]!.hand).not.toContain(top);
    s = resolveAll(
      act(
        s,
        find(
          s,
          (a) =>
            a.type === "Cast" &&
            a.id === bolt &&
            a.target?.t === "player" &&
            a.target.id === 1,
        ),
      ),
    );
    expect(s.players[1]!.life).toBe(38);
    // The draw step: seat 2 has no mana left, so nobody can act and the first main phase begins.
    expect(s.players[1]!.hand).toContain(top);
    expect(s.window).toBeUndefined();
    expect(s.step).toBe("main1");
  });

  it("after attackers are declared, a player who isn't attacked may act too", () => {
    let s = blankGame();
    const bear = give(s, 0, creature("Bear", 2, 2), "battlefield");
    const bolt = give(s, 2, shock());
    giveLands(s, 2, ["R"]);
    s = act(s, { type: "PassMain" });
    s = act(s, { type: "Attack", id: bear, target: 1 });
    s = act(s, { type: "DoneAttacking" });
    expect(s.window).toBe("attack");
    expect(s.decider).toBe(2);
    s = resolveAll(
      act(
        s,
        find(
          s,
          (a) =>
            a.type === "Cast" &&
            a.id === bolt &&
            a.target?.t === "object" &&
            a.target.id === bear,
        ),
      ),
    );
    expect(s.players[0]!.graveyard).toContain(bear);
    // No attackers are left, so there are no blocks and the combat ends.
    expect(s.step).toBe("main2");
  });

  it("after blockers are declared, players act before combat damage", () => {
    let s = blankGame();
    const bear = give(s, 0, creature("Bear", 2, 2), "battlefield");
    const wall = give(s, 1, creature("Wall", 1, 3), "battlefield");
    const g = give(s, 0, growth());
    giveLands(s, 0, ["G"]);
    s = act(s, { type: "PassMain" });
    s = act(s, { type: "Attack", id: bear, target: 1 });
    s = act(s, { type: "DoneAttacking" });
    // Seat 0 could cast Growth now, but waits for the blocks.
    expect(s.window).toBe("attack");
    s = pass(s);
    expect(s.step).toBe("blockers");
    s = act(s, { type: "Block", blocker: wall, attacker: bear });
    s = act(s, { type: "DoneBlocking" });
    expect(s.window).toBe("block");
    expect(s.decider).toBe(0);
    s = resolveAll(
      act(
        s,
        find(
          s,
          (a) =>
            a.type === "Cast" &&
            a.id === g &&
            a.target?.t === "object" &&
            a.target.id === bear,
        ),
      ),
    );
    expect(s.players[1]!.graveyard).toContain(wall);
    expect(s.players[0]!.battlefield).toContain(bear);
  });

  it("legal actions in a window are only instant-speed plays and passing", () => {
    let s = blankGame();
    give(s, 2, shock());
    give(s, 2, creature("Sorcery-speed", 1, 1), "hand");
    give(s, 2, { ...creature("Land", 0, 0), type: "land" }, "hand");
    giveLands(s, 2, ["R", "R"]);
    s = endTurn(s);
    const types = new Set(legalActions(s).map((a) => a.type));
    expect([...types].sort()).toEqual(["Cast", "PassPriority"]);
    expect(
      legalActions(s)
        .filter((a) => a.type === "Cast")
        .every(
          (a) => a.type === "Cast" && s.objects[a.id]!.def.name === "Shock",
        ),
    ).toBe(true);
  });

  it("a bot casts a flash creature at the end step of the player before it, and passes otherwise", () => {
    let s = blankGame();
    const flash = give(
      s,
      1,
      creature("Ambusher", 3, 3, { cost: { generic: 1 }, keywords: ["flash"] }),
    );
    giveLands(s, 1, ["G"]);
    give(
      s,
      2,
      creature("Other flash", 3, 3, {
        cost: { generic: 1 },
        keywords: ["flash"],
      }),
    );
    giveLands(s, 2, ["G"]);
    s = endTurn(s);
    const bot = makeHeuristicBot(1);
    expect(s.decider).toBe(1);
    s = act(s, bot(s, legalActions(s)));
    expect(s.stack.some((i) => i.objectId === flash)).toBe(true);
    s = resolveAll(s);
    // Seat 2 is not next, so it passes.
    while (s.window === "end" && s.decider !== 2)
      s = act(s, bot(s, legalActions(s)));
    if (s.window === "end")
      expect(bot(s, legalActions(s)).type).toBe("PassPriority");
  });
});

describe("Tuvok and Merciful Mandate", () => {
  it("Tuvok, flashed in after attackers are declared, sends an attacker at another player", () => {
    let s = blankGame();
    const bear = give(s, 0, creature("Bear", 2, 2), "battlefield");
    const tuvok = give(s, 1, card("Tuvok, Chief Tactical Officer"));
    giveLands(s, 1, ["W", "U", "U", "U"]);
    s.players[3]!.life = 10;
    s = act(s, { type: "PassMain" });
    s = act(s, { type: "Attack", id: bear, target: 1 });
    s = act(s, { type: "DoneAttacking" });
    expect(s.window).toBe("attack");
    s = act(
      s,
      find(s, (a) => a.type === "Cast" && a.id === tuvok),
    );
    // The reselect choice: the bear attacking you is the engine's pick.
    while (!s.upToAsks.length && s.stack.length) s = pass(s);
    const ask = s.upToAsks[0]!;
    expect(ask.what).toBe("reselect");
    expect(ask.best).toEqual([bear]);
    s = act(s, { type: "UpToChoice", id: bear });
    // Then the player says what it attacks; the engine's pick is the lowest life.
    if (s.upToAsks[0]?.what === "reselect") s = act(s, { type: "UpToChoice" });
    while (!s.upToAsks.length && s.stack.length) s = pass(s);
    expect(s.upToAsks[0]!.goal).toBe("redirect");
    s = act(s, { type: "UpToChoice", x: s.upToAsks[0]!.best![0]! });
    expect(s.combat!.attackers.find((a) => a.id === bear)!.target).toBe(3);
  });

  it("Tuvok cast in a main phase reselects nothing", () => {
    let s = blankGame();
    give(s, 1, creature("Bear", 2, 2), "battlefield");
    s.active = 1;
    const tuvok = give(s, 1, card("Tuvok, Chief Tactical Officer"));
    giveLands(s, 1, ["W", "U", "U", "U"]);
    s.decider = 1;
    s = resolveAll(
      act(
        s,
        find(s, (a) => a.type === "Cast" && a.id === tuvok),
      ),
    );
    expect(s.upToAsks).toEqual([]);
    expect(s.players[1]!.battlefield).toContain(tuvok);
  });

  it("Merciful Mandate can end the combat phase: the attack deals no damage and the spell is exiled", () => {
    let s = blankGame();
    const bear = give(s, 0, creature("Bear", 2, 2), "battlefield");
    const mandate = give(s, 1, card("Merciful Mandate"));
    giveLands(s, 1, ["W", "W", "W", "W"]);
    s = act(s, { type: "PassMain" });
    s = act(s, { type: "Attack", id: bear, target: 1 });
    s = act(s, { type: "DoneAttacking" });
    s = act(
      s,
      find(s, (a) => a.type === "Cast" && a.id === mandate),
    );
    while (!s.upToAsks.length && s.stack.length) s = pass(s);
    expect(s.upToAsks[0]!.what).toBe("endCombat");
    expect(legalActions(s)[0]).toEqual({ type: "UpToChoice", x: 1 });
    s = act(s, { type: "UpToChoice", x: 1 });
    expect(s.step).toBe("main2");
    expect(s.combat).toBeNull();
    expect(s.players[1]!.life).toBe(40);
    expect(s.players[1]!.exile).toContain(mandate);
  });

  it("Merciful Mandate's controller may keep the combat going", () => {
    let s = blankGame();
    const bear = give(s, 0, creature("Bear", 2, 2), "battlefield");
    const mandate = give(s, 1, card("Merciful Mandate"));
    giveLands(s, 1, ["W", "W", "W", "W"]);
    s = act(s, { type: "PassMain" });
    s = act(s, { type: "Attack", id: bear, target: 1 });
    s = act(s, { type: "DoneAttacking" });
    s = act(
      s,
      find(s, (a) => a.type === "Cast" && a.id === mandate),
    );
    while (!s.upToAsks.length && s.stack.length) s = pass(s);
    s = resolveAll(act(s, { type: "UpToChoice" }));
    expect(s.players[1]!.graveyard).toContain(mandate);
    s = attackRest(s);
    expect(s.players[1]!.life).toBe(38);
  });
});

/** Pass the rest of the combat with no blocks. */
function attackRest(s: GameState): GameState {
  for (let n = 0; n < 50 && s.step !== "main2"; n++) {
    const acts = legalActions(s);
    s = act(
      s,
      acts.find((a) => a.type === "PassPriority") ??
        acts.find((a) => a.type === "DoneBlocking") ??
        (acts[0] as Action),
    );
  }
  return s;
}
void attack;

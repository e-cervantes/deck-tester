import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import {
  legalActions,
  poolOf,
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
} from "../helpers/scenario";

// Mana that effects add, and mana made beyond a cost, goes to the pool.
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
const pool = (s: GameState, p = 0) => poolOf(s, s.players[p]!);

/** Pass until seat 0's next turn reaches its first main phase. */
function nextOwnMain(s: GameState): GameState {
  const start = s.turn;
  for (
    let n = 0;
    n < 500 &&
    !(
      s.turn > start &&
      s.active === 0 &&
      s.step === "main1" &&
      !s.stack.length
    );
    n++
  ) {
    const acts = legalActions(s);
    s = act(
      s,
      acts.find((a) => a.type === "PassPriority") ??
        acts.find((a) => a.type === "PassMain") ??
        acts.find((a) => a.type === "DoneAttacking") ??
        acts.find((a) => a.type === "DoneBlocking") ??
        (acts[0] as Action),
    );
  }
  return s;
}

describe("mana pool", () => {
  it("Sol Ring paying for {1}: the second mana stays in the pool for this step", () => {
    let s = blankGame();
    give(s, 0, card("Sol Ring"), "battlefield");
    const one = give(
      s,
      0,
      creature("One-drop", 1, 1, { cost: { generic: 1 } }),
    );
    const two = give(s, 0, creature("Other", 1, 1, { cost: { generic: 1 } }));
    s = resolveAll(
      act(
        s,
        find(s, (a) => a.type === "Cast" && a.id === one),
      ),
    );
    expect(pool(s)).toEqual({ C: 1 });
    s = resolveAll(
      act(
        s,
        find(s, (a) => a.type === "Cast" && a.id === two),
      ),
    );
    expect(pool(s)).toEqual({ C: 0 });
    expect(s.players[0]!.battlefield).toContain(two);
  });

  it("the spare mana empties when the step changes", () => {
    let s = blankGame();
    give(s, 0, card("Sol Ring"), "battlefield");
    const one = give(
      s,
      0,
      creature("One-drop", 1, 1, { cost: { generic: 1 } }),
    );
    s = resolveAll(
      act(
        s,
        find(s, (a) => a.type === "Cast" && a.id === one),
      ),
    );
    s = act(s, { type: "PassMain" });
    expect(pool(s)).toEqual({});
  });

  it("Mana Geyser adds {R} for each tapped land opponents control", () => {
    let s = blankGame();
    const g = give(s, 0, card("Mana Geyser"));
    giveLands(s, 0, ["R", "R", "R", "R", "R"]);
    giveLands(s, 1, ["G", "G", "G"]);
    giveLands(s, 2, ["G"]);
    for (const q of [1, 2])
      for (const id of s.players[q]!.battlefield) s.objects[id]!.tapped = true;
    s = resolveAll(
      act(
        s,
        find(s, (a) => a.type === "Cast" && a.id === g),
      ),
    );
    expect(pool(s)).toEqual({ R: 4 });
    // Its own lands stay tapped (it no longer untaps them).
    expect(
      s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped),
    ).toHaveLength(5);
  });

  it("Hulking Raptor adds {G}{G} at the beginning of your first main phase", () => {
    let s = blankGame();
    give(s, 0, card("Hulking Raptor"), "battlefield");
    s = nextOwnMain(s);
    expect(pool(s)).toEqual({ G: 2 });
    const bear = give(
      s,
      0,
      creature("Bear", 2, 2, { cost: { generic: 0, G: 2 } }),
    );
    s = resolveAll(
      act(
        s,
        find(s, (a) => a.type === "Cast" && a.id === bear),
      ),
    );
    expect(s.players[0]!.battlefield).toContain(bear);
    // It is no longer a mana creature to tap.
    expect(card("Hulking Raptor").mana).toBeUndefined();
  });

  it("Leyline Tyrant keeps unspent red mana as steps and turns end, but not other colours", () => {
    let s = blankGame();
    give(s, 0, card("Leyline Tyrant"), "battlefield");
    s.players[0]!.pool = { mana: { R: 3, G: 1 }, turn: s.turn, step: s.step };
    s = act(s, { type: "PassMain" });
    expect(pool(s)).toEqual({ R: 3 });
    s = nextOwnMain(s);
    expect(pool(s).R).toBe(3);
  });
});

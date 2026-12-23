import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import {
  legalActions,
  type Action,
  type CardDef,
  type GameState,
} from "../../src/engine";
import { makeHeuristicBot } from "../../src/ai";
import { act, blankGame, creature, give } from "../helpers/scenario";

// Creatures can attack planeswalkers; their combat damage removes loyalty instead of hurting the player.
const lib: CardLibrary = JSON.parse(
  readFileSync("public/data/cards.json", "utf8"),
);
const sarkhan = lib["Sarkhan, the Dragonspeaker"] as CardDef;

/** Seat 0 with a 3/3 (and optionally more); seat 1 with Sarkhan at 4 loyalty. */
function setup(extra: CardDef[] = []) {
  let s = blankGame();
  const bear = give(
    s,
    0,
    creature("Bear", 3, 3, { keywords: ["lifelink"] }),
    "battlefield",
  );
  const more = extra.map((d) => give(s, 0, d, "battlefield"));
  const pw = give(s, 1, sarkhan, "battlefield");
  expect(s.objects[pw]!.loyalty).toBe(4);
  s = act(s, { type: "PassMain" });
  return { s, bear, pw, more };
}

/** Pass and finish blocks until combat damage is done. */
function finishCombat(s: GameState, blocks: Action[] = []): GameState {
  for (
    let n = 0;
    n < 60 &&
    (s.step === "attackers" ||
      s.step === "blockers" ||
      s.step === "damage" ||
      s.stack.length);
    n++
  ) {
    const acts = legalActions(s);
    const b = blocks.find((x) =>
      acts.some((a) => JSON.stringify(a) === JSON.stringify(x)),
    );
    if (b) {
      s = act(s, b);
      blocks = blocks.filter((x) => x !== b);
      continue;
    }
    s = act(
      s,
      acts.find((a) => a.type === "DoneAttacking") ??
        acts.find((a) => a.type === "DoneBlocking") ??
        acts.find((a) => a.type === "PassPriority") ??
        (acts[0] as Action),
    );
  }
  return s;
}

describe("attacking planeswalkers", () => {
  it("offers each opponent's planeswalker as an attack target, after the player", () => {
    const { s, bear, pw } = setup();
    const mine = legalActions(s).filter(
      (a) => a.type === "Attack" && a.id === bear,
    );
    expect(mine).toContainEqual({ type: "Attack", id: bear, target: 1 });
    expect(mine).toContainEqual({ type: "Attack", id: bear, target: 1, pw });
    const i = mine.findIndex((a) => a.type === "Attack" && a.target === 1);
    const j = mine.findIndex(
      (a) => a.type === "Attack" && a.target === 1 && a.pw === pw,
    );
    expect(i).toBeLessThan(j);
  });

  it("an unblocked attacker removes loyalty, not life; lifelink still gains", () => {
    let { s, bear, pw } = setup();
    s = act(s, { type: "Attack", id: bear, target: 1, pw });
    expect(s.combat!.attackers[0]).toMatchObject({ id: bear, target: 1, pw });
    s = finishCombat(s);
    expect(s.objects[pw]!.loyalty).toBe(1);
    expect(s.players[1]!.life).toBe(40);
    expect(s.players[1]!.commanderDamage[bear]).toBeUndefined();
    expect(s.players[0]!.life).toBe(43);
  });

  it("a planeswalker dealt damage equal to its loyalty dies", () => {
    let { s, bear, pw, more } = setup([creature("Cub", 1, 1)]);
    s = act(s, { type: "Attack", id: bear, target: 1, pw });
    s = act(s, { type: "Attack", id: more[0]!, target: 1, pw });
    s = finishCombat(s);
    expect(s.players[1]!.battlefield).not.toContain(pw);
    expect(s.players[1]!.graveyard).toContain(pw);
  });

  it("its controller can block the attacker", () => {
    let { s, bear, pw } = setup();
    const wall = give(s, 1, creature("Wall", 0, 5), "battlefield");
    s = act(s, { type: "Attack", id: bear, target: 1, pw });
    s = finishCombat(s, [{ type: "Block", blocker: wall, attacker: bear }]);
    expect(s.objects[pw]!.loyalty).toBe(4);
    expect(s.objects[wall]!.damage).toBe(3);
  });

  it("trample over a blocker goes to the planeswalker", () => {
    let s = blankGame();
    const rhino = give(
      s,
      0,
      creature("Rhino", 6, 6, { keywords: ["trample"] }),
      "battlefield",
    );
    const pw = give(s, 1, sarkhan, "battlefield");
    const cub = give(s, 1, creature("Cub", 1, 2), "battlefield");
    s = act(s, { type: "PassMain" });
    s = act(s, { type: "Attack", id: rhino, target: 1, pw });
    s = finishCombat(s, [{ type: "Block", blocker: cub, attacker: rhino }]);
    expect(s.players[1]!.graveyard).toContain(pw);
    expect(s.players[1]!.life).toBe(40);
  });

  it("if the planeswalker leaves before damage, the attacker deals no damage", () => {
    let { s, bear, pw } = setup();
    s = act(s, { type: "Attack", id: bear, target: 1, pw });
    s = act(s, { type: "DoneAttacking" });
    // Gone before damage (as if bounced in response).
    s.players[1]!.battlefield = s.players[1]!.battlefield.filter(
      (x) => x !== pw,
    );
    s.players[1]!.hand.push(pw);
    s.objects[pw]!.loyalty = 0;
    s = finishCombat(s);
    expect(s.players[1]!.life).toBe(40);
  });

  it("a bot sends a creature that can finish a planeswalker at it when it can't kill the player", () => {
    let { s, bear, pw } = setup();
    s.objects[pw]!.loyalty = 3;
    const a = makeHeuristicBot(1)(s, legalActions(s));
    expect(a).toEqual({ type: "Attack", id: bear, target: 1, pw });
  });
});

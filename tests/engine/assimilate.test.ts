import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import { legalActions, type CardDef, type GameState } from "../../src/engine";
import {
  act,
  blankGame,
  creature,
  give,
  giveLands,
  resolveAll,
} from "../helpers/scenario";

// Assimilate asks for cards in a graveyard or in exile, never on the battlefield.
const lib: CardLibrary = JSON.parse(
  readFileSync("public/data/cards.json", "utf8"),
);
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  return d;
};

/** A creature card already in that player's exile. */
function exiled(s: GameState, seat: number, name: string, p: number): number {
  const id = give(s, seat, creature(name, p, p), "graveyard");
  s.players[seat]!.graveyard = s.players[seat]!.graveyard.filter(
    (x) => x !== id,
  );
  s.players[seat]!.exile.push(id);
  return id;
}

/** Assimilation Assessor holding exiled creatures of two opponents, attacking: its trigger asks which to assimilate. */
function assessorAttack() {
  let s = blankGame();
  const assessor = give(s, 0, card("Assimilation Assessor"), "battlefield");
  const small = exiled(s, 1, "Small", 2);
  const big = exiled(s, 2, "Big", 5);
  s.objects[assessor]!.linked = [small, big];
  s = act(s, { type: "PassMain" });
  s = act(s, { type: "Attack", id: assessor, target: 1 });
  s = act(s, { type: "DoneAttacking" });
  for (let n = 0; n < 10 && !s.upToAsks.length && s.stack.length; n++)
    s = act(s, { type: "PassPriority" });
  expect(s.upToAsks[0]?.what).toBe("assimilate");
  return { s, assessor, small, big };
}

describe("assimilate from a graveyard or exile", () => {
  it("Assimilation Assessor offers every exiled creature, from both opponents, best first, or none", () => {
    const { s, small, big } = assessorAttack();
    expect(legalActions(s)).toEqual([
      { type: "UpToChoice", id: big },
      { type: "UpToChoice" },
      { type: "UpToChoice", id: small },
    ]);
    expect(s.upToAsks[0]!.zoneOf).toBeUndefined(); // the cards have different owners
  });

  it.each(["small", "big"] as const)(
    "choosing the %s one assimilates it from its owner's exile",
    (which) => {
      let { s, assessor, small, big } = assessorAttack();
      const pick = which === "small" ? small : big;
      const other = pick === small ? big : small;
      const owner = pick === small ? 1 : 2;
      s = act(s, { type: "UpToChoice", id: pick });
      expect(s.upToAsks).toEqual([]); // one card at most: choosing it ends the choice
      expect(s.players[owner]!.exile).not.toContain(pick);
      expect(s.players[0]!.battlefield).toContain(pick);
      expect(s.objects[pick]!.counters).toBe(1);
      expect(s.objects[assessor]!.linked).toEqual([other]);
    },
  );

  it("choosing none leaves both cards in exile", () => {
    let { s, small, big } = assessorAttack();
    s = act(s, { type: "UpToChoice" });
    expect(s.players[1]!.exile).toContain(small);
    expect(s.players[2]!.exile).toContain(big);
    expect(s.upToAsks).toEqual([]);
  });

  it("Assimilate the Wounded offers a creature card that died this turn", () => {
    let s = blankGame();
    const spell = give(s, 0, card("Assimilate the Wounded"), "hand");
    giveLands(s, 0, ["B", "B", "B"]);
    const dead = give(s, 1, creature("Fallen", 3, 3), "graveyard");
    s.players[1]!.diedIds = { turn: s.turn, ids: [dead] };
    s = act(
      s,
      legalActions(s).find((a) => a.type === "Cast" && a.id === spell)!,
    );
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(dead);
    expect(s.players[1]!.graveyard).not.toContain(dead);
  });
});

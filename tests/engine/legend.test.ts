import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import { legalActions, type CardDef, type GameState } from "../../src/engine";
import { makeHeuristicBot } from "../../src/ai";
import {
  act,
  blankGame,
  creature,
  give,
  giveLands,
  resolveAll,
} from "../helpers/scenario";

// The legend rule: two legendary permanents with the same name under one player's control; that player keeps one.
const lib: CardLibrary = JSON.parse(
  readFileSync("public/data/cards.json", "utf8"),
);
const hero = creature("Hero", 2, 2, {
  legendary: true,
  typeLine: "Legendary Creature — Human",
});

/** Seat `seat` has a Hero on the battlefield and casts a second one. */
function secondHero(seat = 0) {
  let s = blankGame();
  s.active = seat;
  s.decider = seat;
  const old = give(s, seat, hero, "battlefield", { ready: true });
  s.objects[old]!.counters = 1;
  const fresh = give(s, seat, hero, "hand");
  giveLands(s, seat, ["G"]);
  s = act(s, legalActions(s).find((a) => a.type === "Cast" && a.id === fresh)!);
  s = act(s, { type: "PassPriority" });
  for (let n = 0; n < 6 && s.stack.length; n++)
    s = act(s, { type: "PassPriority" });
  return { s, old, fresh };
}

describe("legend rule", () => {
  it("asks the controller to keep one of the two, with no option to keep both", () => {
    const { s, old, fresh } = secondHero();
    expect(s.upToAsks).toHaveLength(1);
    expect(s.upToAsks[0]).toMatchObject({ player: 0, what: "legend" });
    expect(s.decider).toBe(0);
    // The engine's pick first: the older one, ready and with a counter.
    expect(legalActions(s)).toEqual([
      { type: "UpToChoice", id: old },
      { type: "UpToChoice", id: fresh },
    ]);
    expect(() => act(s, { type: "UpToChoice" })).toThrow(/Illegal/);
  });

  it.each(["old", "fresh"] as const)(
    "keeping the %s one puts the other into the graveyard",
    (which) => {
      let { s, old, fresh } = secondHero();
      const keep = which === "old" ? old : fresh;
      const gone = keep === old ? fresh : old;
      s = act(s, { type: "UpToChoice", id: keep });
      expect(s.upToAsks).toEqual([]);
      expect(s.players[0]!.battlefield).toContain(keep);
      expect(s.players[0]!.battlefield).not.toContain(gone);
      expect(s.players[0]!.graveyard).toContain(gone);
    },
  );

  it("a bot keeps its engine pick and the game goes on", () => {
    let { s, old } = secondHero(1);
    expect(s.decider).toBe(1);
    s = act(s, makeHeuristicBot(1)(s, legalActions(s)));
    expect(s.players[1]!.battlefield).toContain(old);
    expect(s.upToAsks).toEqual([]);
  });

  it("does not apply to different names, nonlegendary cards, or legends of different players", () => {
    let s = blankGame();
    give(s, 0, hero, "battlefield");
    give(s, 1, hero, "battlefield");
    give(s, 0, creature("Hero Two", 2, 2, { legendary: true }), "battlefield");
    give(s, 0, creature("Grunt", 1, 1), "battlefield");
    give(s, 0, creature("Grunt", 1, 1), "battlefield");
    s = act(s, { type: "PassMain" });
    expect(s.upToAsks).toEqual([]);
  });

  it("Council of Reeds: the legend rule doesn't apply to your creatures, but still to your other legends", () => {
    let s = blankGame();
    const council = lib["Council of Reeds"] as CardDef;
    expect(council.noLegendRule).toEqual({ creature: true });
    expect(council.notes ?? []).toEqual([]);
    give(s, 0, council, "battlefield");
    give(s, 0, council, "battlefield");
    give(s, 0, hero, "battlefield");
    give(s, 0, hero, "battlefield");
    s = act(s, { type: "PassMain" });
    expect(s.upToAsks).toEqual([]);
    const relic = {
      ...creature("Relic", 0, 0, { legendary: true }),
      type: "artifact" as const,
    };
    give(s, 0, relic, "battlefield");
    give(s, 0, relic, "battlefield");
    s = act(s, legalActions(s)[0]!);
    expect(s.upToAsks[0]).toMatchObject({
      what: "legend",
      sourceName: "Relic",
    });
  });

  it("two pairs are asked one after the other", () => {
    let s = blankGame();
    const other = creature("Other", 1, 1, { legendary: true });
    give(s, 0, hero, "battlefield");
    give(s, 0, hero, "battlefield");
    give(s, 0, other, "battlefield");
    give(s, 0, other, "battlefield");
    s = act(s, { type: "PassMain" });
    expect(s.upToAsks).toHaveLength(1);
    s = act(s, legalActions(s)[0]!);
    expect(s.upToAsks).toHaveLength(1);
    s = act(s, legalActions(s)[0]!);
    s = resolveAll(s);
    expect(s.upToAsks).toEqual([]);
    const names = (st: GameState) =>
      st.players[0]!.battlefield.map((id) => st.objects[id]!.def.name);
    expect(names(s).filter((n) => n === "Hero")).toHaveLength(1);
    expect(names(s).filter((n) => n === "Other")).toHaveLength(1);
  });
});

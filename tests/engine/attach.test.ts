import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CardLibrary } from "../../src/data/library";
import {
  isCreature,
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
} from "../helpers/scenario";

// Equipment and Auras follow what is a creature right now (animated artifacts, crewed Vehicles), not the printed type.
const lib: CardLibrary = JSON.parse(
  readFileSync("public/data/cards.json", "utf8"),
);
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  return d;
};

const effect0 = (s: GameState, a: Action) =>
  a.type === "Activate"
    ? s.objects[a.id]!.def.activated![a.ability]!.effects[0]?.k
    : undefined;

/** Pass until the next turn begins (end-of-turn effects wear off). */
function nextTurn(s: GameState): GameState {
  const turn = s.turn;
  for (let n = 0; s.turn === turn && n < 400; n++) {
    const acts = legalActions(s);
    const a =
      acts.find((x) => x.type === "PassPriority") ??
      acts.find((x) => x.type === "PassMain") ??
      acts.find((x) => x.type === "DoneAttacking") ??
      acts.find((x) => x.type === "Keep") ??
      (acts[0] as Action);
    s = act(s, a);
  }
  expect(s.turn).not.toBe(turn);
  return s;
}

function equip(s: GameState, sword: number, host: number): GameState {
  return act(
    s,
    find(
      s,
      (a) =>
        a.type === "Activate" &&
        a.id === sword &&
        effect0(s, a) === "attach" &&
        a.target?.t === "object" &&
        a.target.id === host,
    ),
  );
}

/** Seat 0 with an animated Atarka Monument and Sword of the Animist, and {2} left for Equip. */
function animatedMonument() {
  let s = blankGame();
  const m = give(s, 0, card("Atarka Monument"), "battlefield", { ready: true });
  const sword = give(s, 0, card("Sword of the Animist"), "battlefield");
  giveLands(s, 0, ["R", "G", "G", "G", "G", "G", "G", "G"]);
  s = resolveAll(
    act(
      s,
      find(
        s,
        (a) =>
          a.type === "Activate" && a.id === m && effect0(s, a) === "animate",
      ),
    ),
  );
  expect(isCreature(s.objects[m]!)).toBe(true);
  return { s, m, sword };
}

describe("Equipment on creatures that are creatures only for now", () => {
  it("Equip attaches to an animated Atarka Monument and falls off, unattached, when the animation ends", () => {
    let { s, m, sword } = animatedMonument();
    s = resolveAll(equip(s, sword, m));
    expect(s.stack).toEqual([]);
    expect(s.objects[sword]!.attachedTo).toBe(m);
    s = nextTurn(s);
    expect(isCreature(s.objects[m]!)).toBe(false);
    expect(s.objects[sword]!.attachedTo).toBeUndefined();
    expect(s.players[0]!.battlefield).toContain(sword);
    expect(s.players[0]!.battlefield).toContain(m);
  });

  it("Equip does nothing when its target stopped being a creature before it resolved", () => {
    let { s, m, sword } = animatedMonument();
    s = equip(s, sword, m);
    s.objects[m]!.animated = undefined; // the animation ends with Equip still on the stack
    s = resolveAll(s);
    expect(s.objects[sword]!.attachedTo).toBeUndefined();
    expect(s.players[0]!.battlefield).toContain(sword);
  });

  it("a crewed Vehicle takes Equipment and loses it at the end of the turn; a normal creature keeps it", () => {
    let s = blankGame();
    const caravan = give(s, 0, card("Cultivator's Caravan"), "battlefield");
    const bear = give(s, 0, creature("Bear", 3, 3), "battlefield");
    const sword = give(s, 0, card("Sword of the Animist"), "battlefield");
    // Sword of the Animist is legendary: the creature's own Equipment is another card.
    const sword2 = give(s, 0, card("Bonesplitter"), "battlefield");
    giveLands(s, 0, ["G", "G", "G", "G"]);
    // Not a creature yet: no Equip on the Vehicle.
    expect(
      legalActions(s).some(
        (a) =>
          a.type === "Activate" &&
          a.id === sword &&
          a.target?.t === "object" &&
          a.target.id === caravan,
      ),
    ).toBe(false);
    s = resolveAll(equip(s, sword2, bear));
    s = act(
      s,
      find(
        s,
        (a) =>
          a.type === "Activate" && a.id === caravan && a.crew !== undefined,
      ),
    );
    s = resolveAll(s);
    expect(isCreature(s.objects[caravan]!)).toBe(true);
    s = resolveAll(equip(s, sword, caravan));
    expect(s.objects[sword]!.attachedTo).toBe(caravan);
    s = nextTurn(s);
    expect(isCreature(s.objects[caravan]!)).toBe(false);
    expect(s.objects[sword]!.attachedTo).toBeUndefined();
    expect(s.objects[sword2]!.attachedTo).toBe(bear);
  });

  it("an Aura on an animated artifact goes to the graveyard when the animation ends", () => {
    let { s, m } = animatedMonument();
    const umbra = give(s, 0, card("Bear Umbra"), "battlefield");
    s.objects[umbra]!.attachedTo = m;
    s = act(s, { type: "PassMain" });
    s = nextTurn(s);
    expect(s.players[0]!.graveyard).toContain(umbra);
  });

  it("plays the same way twice from the same state", () => {
    const run = () => {
      let { s, m, sword } = animatedMonument();
      s = resolveAll(equip(s, sword, m));
      return JSON.stringify(nextTurn(s));
    };
    expect(run()).toBe(run());
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  deckCoverage,
  type CardLibrary,
  type DeckEntry,
} from "../../src/data/library";
import {
  BY_NAME_END,
  BY_NAME_START,
  MARKER,
  inventory,
  mechanicNames,
  unknownEngineKeys,
} from "../../scripts/mechanics";
import { CONCEPTS, NOTES } from "../../scripts/mechanic-notes";

// docs/MECHANICS.md is the guide to every card mechanic and the choice it gives the player.
// Run `npx tsx scripts/mechanics.ts` (after `npm run data:fetch`) when one of these fails.
const guide = readFileSync("docs/MECHANICS.md", "utf8");
const generated = guide.slice(guide.indexOf(MARKER));
const byName = guide.slice(
  guide.indexOf(BY_NAME_START),
  guide.indexOf(BY_NAME_END),
);
const SECTION = {
  keywords: "## 8.",
  effects: "## 9.",
  triggers: "## 10.",
  statics: "## 11.",
  activated: "## 12.",
} as const;

describe("card mechanics guide", () => {
  it("has the mechanics by name, the hand-written contract and the generated reference", () => {
    expect(guide.indexOf(BY_NAME_START)).toBeGreaterThan(0);
    expect(guide.indexOf(BY_NAME_END)).toBeGreaterThan(
      guide.indexOf(BY_NAME_START),
    );
    expect(guide.indexOf(MARKER)).toBeGreaterThan(guide.indexOf(BY_NAME_END));
    for (const h of Object.values(SECTION)) expect(generated).toContain(h);
  });

  it("covers exactly the fully supported precons", () => {
    const cards: CardLibrary = JSON.parse(
      readFileSync("public/data/cards.json", "utf8"),
    );
    const decks: DeckEntry[] = JSON.parse(
      readFileSync("public/data/decks.json", "utf8"),
    );
    const full = decks
      .filter((d) => d.kind === "precon" && deckCoverage(d, cards).fully)
      .map((d) => d.id)
      .sort();
    expect(
      inventory()
        .decks.map((d) => d.id)
        .sort(),
    ).toEqual(full);
  });

  it("has a note for every mechanic printed on those decks, and lists it by name", () => {
    const inv = inventory();
    expect(inv.mechanics.length).toBeGreaterThan(50);
    expect(
      inv.mechanics
        .filter((m) => !NOTES[m.name.toLowerCase()])
        .map((m) => m.name),
    ).toEqual([]);
    expect(
      inv.mechanics
        .filter((m) => !byName.includes(`| **${m.name}** |`))
        .map((m) => m.name),
    ).toEqual([]);
    const concepts = CONCEPTS.filter((c) => inv.concepts[c.name]);
    expect(
      concepts
        .filter((c) => !byName.includes(`| **${c.name}** |`))
        .map((c) => c.name),
    ).toEqual([]);
    for (const n of inv.named)
      expect(byName).toContain(
        `| ${n.name.replace(/\|/g, "\\|")} | ${n.card.replace(/\|/g, "\\|")} |`,
      );
  });

  it("names only engine pieces that exist", () => {
    expect(unknownEngineKeys()).toEqual([]);
  });

  it.each(Object.entries(SECTION))(
    "lists every %s (run `npx tsx scripts/mechanics.ts` after adding one)",
    (group, heading) => {
      const names = mechanicNames()[group as keyof typeof SECTION];
      expect(names.length).toBeGreaterThan(0);
      const start = generated.indexOf(heading);
      const end = generated.indexOf("\n## ", start + heading.length);
      const section = generated.slice(start, end < 0 ? undefined : end);
      const missing = names.filter((n) => !section.includes(`| \`${n}\` |`));
      expect(missing).toEqual([]);
    },
  );

  it("gives every up-to choice kind a row in the hand-written table", () => {
    const types = readFileSync("src/engine/types.ts", "utf8");
    const kinds = types
      .match(/what\?: ((?:'[A-Za-z]+'(?: \| )?)+);/)![1]!
      .match(/'([A-Za-z]+)'/g)!
      .map((x) => x.slice(1, -1));
    const contract = guide.slice(
      guide.indexOf(BY_NAME_END),
      guide.indexOf(MARKER),
    );
    expect(kinds.filter((k) => !contract.includes(`\`${k}\``))).toEqual([]);
  });
});

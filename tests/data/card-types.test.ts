import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AUTO, FIELD_CHOICE, PHONE, RULES_GAPS } from "../../scripts/card-type-notes";
import { DOCS, cardsOf, generateType, mechanicsOf, type CardKind } from "../../scripts/card-types";

// docs/instant.md, docs/sorcery.md and docs/artifacts.md. Run `npx tsx scripts/card-types.ts` when one is out of date.
const kinds = Object.keys(DOCS) as CardKind[];
const rows = new Map(kinds.map((k) => [k, mechanicsOf(k)]));
const has = (key: string) => kinds.some((k) => rows.get(k)!.has(key));

describe("card type guides", () => {
  for (const kind of kinds)
    it(`${DOCS[kind].file} is up to date`, () => {
      expect(cardsOf(kind).length).toBeGreaterThan(50);
      expect(readFileSync(DOCS[kind].file, "utf8")).toBe(generateType(kind));
    });

  it("names real cards and mechanics in the auto-pick notes", () => {
    for (const a of AUTO)
      for (const key of a.keys)
        expect(kinds.some((k) => rows.get(k)!.get(key)?.cards.has(a.card)), `${a.card}: ${key}`).toBe(true);
    for (const g of RULES_GAPS) expect(kinds.some((k) => cardsOf(k).includes(g.card)), g.card).toBe(true);
  });

  it("names phone tests that exist and mechanics that are on a card", () => {
    const phone = ["phone", "choices"].map((f) => readFileSync(`tests/e2e/${f}.e2e.ts`, "utf8")).join("\n");
    for (const p of PHONE) {
      expect(phone.includes(p.title), p.title).toBe(true);
      for (const key of p.keys) expect(has(key), `${p.title}: ${key}`).toBe(true);
    }
    for (const key of Object.keys(FIELD_CHOICE)) expect(has(key), key).toBe(true);
  });
});

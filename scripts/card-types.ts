/**
 * Writes docs/instant.md, docs/sorcery.md, docs/artifacts.md, docs/creature.md (nonlegendary), docs/legendary.md, docs/enchantments.md and docs/lands.md
 * (legendary creatures): every unique mechanic on those cards of the fully supported precons, who makes its choice, and the human-like tests that reach it.
 *
 *   npx tsx scripts/card-types.ts
 *
 * Mechanics and cards come from public/data; auto-picks and phone tests from scripts/card-type-notes.ts; soak coverage from
 * data/soak-cards.json (the "cards cast, used or choosing" lines the soak prints).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { deckCoverage, type CardLibrary, type DeckEntry } from "../src/data/library";
import { ACTION_CASES, CHOICE_CASES } from "../tests/e2e/choice-cases";
import { AUTO, FIELD_CHOICE, PHONE as PHONE_TESTS, RULES_GAPS } from "./card-type-notes";

/** The hand-written list for phone.e2e.ts, and every case of choices.e2e.ts. */
const PHONE = [
  ...PHONE_TESTS,
  ...CHOICE_CASES.map((c) => ({ title: c.title, card: c.doc ?? c.card, keys: c.keys, short: `${c.doc ?? c.card} (${c.goal ?? c.what})` })),
  ...ACTION_CASES.map((c) => ({ title: c.title, card: c.card, keys: c.keys, short: `${c.card} (${c.keys[0]!.replace(/^[at]:/, "")})` })),
];
import { DATA_FIELDS, choiceOf, describe, effectKinds, fields, literals } from "./mechanics";

const json = <T>(f: string): T => JSON.parse(readFileSync(f, "utf8")) as T;
const cards = json<CardLibrary>("public/data/cards.json");
const decks = json<DeckEntry[]>("public/data/decks.json");
const soak = json<{ version: string; turns: number; seeds: Record<string, number[]>; cards: string[] }>("data/soak-cards.json");
const soaked = new Set(soak.cards);

const FILES = {
  instant: { file: "docs/instant.md", title: "Instants", one: "instant", is: /\bInstant\b/ },
  sorcery: { file: "docs/sorcery.md", title: "Sorceries", one: "sorcery", is: /\bSorcery\b/ },
  artifact: { file: "docs/artifacts.md", title: "Artifacts", one: "artifact", is: /\bArtifact\b/ },
  creature: { file: "docs/creature.md", title: "Creatures", one: "creature", is: /^(?!.*\bLegendary\b).*\bCreature\b/ },
  legendary: { file: "docs/legendary.md", title: "Legendary creatures", one: "legendary creature", is: /\bLegendary\b.*\bCreature\b/ },
  enchantment: { file: "docs/enchantments.md", title: "Enchantments and planeswalkers", one: "enchantment or planeswalker", is: /^(?!.*\b(?:Creature|Artifact)\b).*\b(?:Enchantment|Planeswalker)\b/ },
  land: { file: "docs/lands.md", title: "Lands", one: "land", is: /^(?!.*\b(?:Creature|Artifact)\b).*\bLand\b/ },
} as const;
export type CardKind = keyof typeof FILES;
export const DOCS = FILES;

/** Every card of a type on the fully supported precons, commanders included. */
export function cardsOf(kind: CardKind): string[] {
  const out = new Set<string>();
  for (const d of decks) {
    if (d.kind !== "precon" || !deckCoverage(d, cards).fully) continue;
    const names = [...d.commanders, ...(d.cards as unknown as [string, number][]).map((c) => c[0])];
    for (const n of names) if (cards[n] && FILES[kind].is.test(cards[n]!.typeLine ?? "")) out.add(n);
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

type Group = "cast" | "effect" | "trigger" | "option" | "keyword";
const GROUPS: [Group, string][] = [
  ["cast", "Casting, costs and card rules"],
  ["effect", "Effects"],
  ["trigger", "Triggers"],
  ["option", "Activated ability costs and options"],
  ["keyword", "Keywords"],
];
interface Row {
  key: string;
  group: Group;
  cards: Set<string>;
  /** Cards on which this effect has a target the player chooses. */
  targeted: Set<string>;
}

/** Fields that only describe how an ability is built (their mechanic is listed under another key). */
const PLAIN = new Set(["effects", "tap", "mana", "target", "targetFilter", "sorcery"]);

/** The mechanics of each card: `modes`, effect kinds and card fields by name, `t:` trigger events and options, `a:` ability options. */
export function mechanicsOf(kind: CardKind): Map<string, Row> {
  const rows = new Map<string, Row>();
  const add = (group: Group, key: string, card: string, targeted = false) => {
    const r = rows.get(key) ?? { key, group, cards: new Set<string>(), targeted: new Set<string>() };
    r.cards.add(card);
    if (targeted) r.targeted.add(card);
    rows.set(key, r);
  };
  for (const name of cardsOf(kind)) {
    const d = cards[name] as unknown as Record<string, unknown>;
    const walk = (v: unknown, targeted: boolean): void => {
      if (Array.isArray(v)) return v.forEach((x) => walk(x, targeted));
      if (!v || typeof v !== "object") return;
      const o = v as Record<string, unknown>;
      const t = Array.isArray(o.effects) ? !!o.target : targeted;
      if (Array.isArray(o.effects) && o.target) add("cast", "target", name);
      if (typeof o.k === "string") add("effect", o.k, name, targeted);
      if (typeof o.k === "string" && o.may) add("trigger", "t:may", name);
      if (typeof o.on === "string" && Array.isArray(o.effects)) {
        add("trigger", `t:${o.on}`, name);
        for (const k of ["mayTarget", "perOpp", "pay"]) if (o[k]) add("trigger", `t:${k}`, name);
      }
      for (const x of Object.values(o)) walk(x, t);
    };
    walk(d, false);
    for (const k of Object.keys(d)) if (!DATA_FIELDS.has(k) && k !== "legendary" && k !== "notes") add("cast", k, name);
    for (const k of (d.keywords as string[] | undefined) ?? []) add("keyword", `k:${k}`, name);
    if (d.mana && kind === "artifact") add("cast", "mana", name);
    const sp = d.spell as Record<string, unknown> | undefined;
    if (sp?.modes) add("cast", "modes", name);
    if (sp?.pick || sp?.escalate || JSON.stringify(sp ?? {}).includes('"extraTargets"')) add("cast", "extraTargets", name);
    if (sp?.escalate) add("cast", "escalate", name);
    for (const a of (d.activated as Record<string, unknown>[] | undefined) ?? [])
      // Options that share a name with an effect or card field (station, suspend, xCost) keep their own row.
      for (const k of Object.keys(a)) if (!PLAIN.has(k)) add("option", OWN.has(k) ? `a:${k}` : k, name);
  }
  return rows;
}
const OWN = new Set(["suspend", "xCost", "discard", "reduce", "cond", "life", "mana"]);

const effects = effectKinds();
const triggers = literals("export type TriggerOn =");
const keywords = literals("export type Keyword =");
const cardFields = fields("export interface CardDef {");
const options = fields("export interface Activated extends Ability {");
const trigFields = fields("export interface Trigger extends Ability {");
const EXTRA: Record<string, string> = {
  draw: "Draw cards.",
  discover: "Discover N: exile cards until a nonland card of mana value N or less; cast it free or put it into your hand.",
  bite: "A creature you choose deals damage equal to its power to the target.",
  counterAbility: "Counter an activated or triggered ability you choose.",
  anthem: "Your creatures that match get a bonus while this is on the battlefield.",
  entersTapped: "Enters tapped.",
  uncounterable: "Can't be countered.",
  noLegendRule: "The legend rule doesn't apply to it.",
  "t:anyDies": "When it or another matching creature dies.",
  "t:leavesToExile": "When it is put into exile from the battlefield.",
  "t:attacks": "When it attacks.",
  "t:cast": "When a matching spell is cast.",
  "t:combatDamage": "When it (or a matching creature) deals combat damage to a player.",
  "t:creatureEtb": "When a matching creature you control enters.",
  "t:dies": "When it dies.",
  "t:endStep": "At the beginning of your end step.",
  "t:etb": "When it enters.",
  "t:landfall": "When a land you control enters.",
  "t:oppDraw": "When an opponent draws a card.",
  "t:upkeep": "At the beginning of your upkeep.",
  "t:youDraw": "When you draw a card.",
  target: "A target chosen by the player.",
  modes: 'Modes: "choose one", "choose two" or "choose one or more".',
  extraTargets: "Spells with several targets, or several modes with a target, ask for each further one after casting.",
  escalate: "Escalate: pay the extra cost for each mode beyond the first.",
  mana: "Taps for mana (mana rocks). Paid automatically, or tapped by hand.",
  "t:mayTarget": '"You may" on a targeted trigger.',
  "t:may": '"You may" on an effect: the player is asked as it resolves.',
  "t:perOpp": '"For each opponent, up to one target".',
  "t:pay": '"You may pay". Asked when you can pay.',
};
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();
/** How a mechanic is shown: options that share a name with a card field or effect say so. */
const label = (k: string) => `\`${bare(k)}\`${k.startsWith("a:") ? " (ability)" : k.startsWith("t:") ? " (trigger)" : ""}`;
const bare = (k: string) => k.replace(/^[atk]:/, "");
function what(r: Row): string {
  const k = bare(r.key);
  if (EXTRA[r.key]) return EXTRA[r.key]!;
  if (r.group === "effect") return [describe(k), effects.get(k)].filter(Boolean).join(". ");
  if (r.group === "trigger") return triggers.get(k) || trigFields.get(k) || "";
  if (r.group === "keyword") return keywords.get(k) || "Keyword ability; automatic.";
  if (r.group === "option") return options.get(k) ?? "";
  return cardFields.get(k) ?? "";
}
/** The choices the player gets: "" when there is none. */
function choice(r: Row): string {
  const out = [FIELD_CHOICE[r.key] ?? ""];
  if (r.group === "effect") {
    if (r.targeted.size && !FIELD_CHOICE[r.key]) out.push("target");
    // Discarding can lead to an up-to choice on one card (Seven of Nine), not on every card that discards.
    out.push(choiceOf(r.key).replace("discard choice; up-to choice", "discard choice"));
  }
  return out.filter(Boolean).join("; ");
}
const autoFor = (r: Row) => AUTO.filter((a) => r.cards.has(a.card) && a.keys.includes(r.key));
const phoneFor = (r: Row) => PHONE.filter((p) => p.keys.includes(r.key));
const list = (names: string[], n: number) => names.slice(0, n).join("; ") + (names.length > n ? ` (+${names.length - n})` : "");

/** Choices of its own: a plain target counts once, as the `target` mechanic, not for every effect that has one. */
const choices = (rows: Row[]) => rows.filter((r) => r.group !== "keyword" && !["", "target"].includes(choice(r)) && r.key !== "vehicle");
/** The ones with no seeded phone test. */
const untested = (rows: Row[]) => choices(rows).filter((r) => !phoneFor(r).length);

const NOTE: Record<CardKind, string> = {
  instant: "",
  sorcery: "",
  artifact: " Artifact creatures, Equipment, Vehicles, Spacecraft and artifact lands are included.",
  creature: " Legendary creatures are in [legendary.md](legendary.md). Artifact creatures are here and in [artifacts.md](artifacts.md).",
  legendary: " Other creatures are in [creature.md](creature.md). Legendary artifact creatures are here and in [artifacts.md](artifacts.md).",
  enchantment: " Enchantments that are creatures or artifacts are in those files.",
  land: " Basic lands are included. Artifact lands are in [artifacts.md](artifacts.md).",
};
/** Creatures also get their one-of-a-kind abilities as a table of their own, and their printed text in the card list. */
const isCreatureDoc = (k: CardKind) => k === "creature" || k === "legendary";
const printed = (n: string) => ((cards[n] as { text?: string }).text ?? "").replace(/ ?\([^)]*\)/g, "").replace(/\n+/g, " / ");
export function generateType(kind: CardKind): string {
  const T = FILES[kind];
  const names = cardsOf(kind);
  const rows = [...mechanicsOf(kind).values()].sort((a, b) => a.key.localeCompare(b.key));
  const auto = AUTO.filter((a) => names.includes(a.card));
  const autoCards = [...new Set(auto.map((a) => a.card))];
  const reached = names.filter((n) => soaked.has(n));
  const tested = names.filter((n) => PHONE.some((p) => p.card === n));
  const own = choices(rows).length;
  const gaps = untested(rows);
  const both = gaps.filter((r) => ![...r.cards].some((c) => soaked.has(c)));
  const out: string[] = [
    `# ${T.title}: mechanics, choices and phone tests`,
    "",
    "<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->",
    "",
    `Every unique mechanic on the ${names.length} ${T.title.toLowerCase()} of the fully supported precons, who makes its choice, and which human-like browser test reaches it.${NOTE[kind]} How the engine and screens work is in [MECHANICS.md](MECHANICS.md).`,
    "",
    "| | |",
    "|---|---|",
    `| Cards | ${names.length} |`,
    `| Unique mechanics | ${rows.length} |`,
    ...(isCreatureDoc(kind) ? [`| … that are on one card only | ${rows.filter((r) => r.cards.size === 1 && (r.group === "effect" || r.group === "cast")).length} |`] : []),
    `| Cards where the app still picks for you | **${autoCards.length}** |`,
    `| Mechanics with a player choice | ${own} |`,
    `| … with a seeded phone test | ${own - gaps.length} |`,
    `| … without one | **${gaps.length}** (${both.length} of them not on any card the soaks reached) |`,
    `| Cards in a seeded phone test | ${tested.length} |`,
    `| Cards reached by the soaks | ${reached.length} |`,
    "",
    "- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts`, or a case of `tests/e2e/choices.e2e.ts`, that taps through the choice and checks the result.",
    `- **Soaks**: whole games played by tapping (\`npm run test:human\`). The runs counted here were on v${soak.version}, ${soak.turns} turns, seeds ${[["Expert", soak.seeds.expert], ["Normal", soak.seeds.normal], ["Smart", soak.seeds.smart]].filter(([, s]) => s?.length).map(([n, s]) => `${(s as number[]).join(", ")} against ${n as string} bots`).join(" and ")}. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.`,
    "",
    "## 1. Still picked for you",
    "",
    "Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a \"may\" or \"up to\" is always taken.",
    "",
    ...(auto.length ? ["| Card | | The card says | What happens now | Mechanic |", "|---|---|---|---|---|"] : ["None."]),
    ...auto.map((a) => `| ${cell(a.card)} | ${a.kind === "auto" ? "Picks" : "Forced"} | ${cell(a.printed)} | ${cell(a.now)} | ${a.keys.map(label).join(", ")} |`),
    "",
  ];
  const rules = RULES_GAPS.filter((g) => names.includes(g.card));
  if (rules.length)
    out.push("Other differences from the printed card found on the way (rules, not choices):", "", ...rules.map((g) => `- **${g.card}**: ${g.gap}`), "");
  out.push(
    "## 2. Choices with no seeded phone test",
    "",
    "You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. \"Soaks\" lists cards with the mechanic that a soak used.",
    "",
    ...(gaps.length ? ["| Mechanic | Choice | Cards | Soaks |", "|---|---|---|---|"] : ["None."]),
    ...gaps.map((r) => `| ${label(r.key)} | ${cell(choice(r))} | ${cell(list([...r.cards], 4))} | ${cell(list([...r.cards].filter((c) => soaked.has(c)), 3)) || "Not reached"} |`),
    "",
    "## 3. All mechanics",
    "",
    "\"Your choice\" is — when the mechanic is automatic. **Picked for you** points to section 1. \"Phone test\" names the test that checks the mechanic, sometimes on a card of another type.",
    "",
  );
  const alone = (r: Row) => isCreatureDoc(kind) && r.cards.size === 1 && (r.group === "effect" || r.group === "cast");
  const parts: [string, Row[]][] = GROUPS.map(([g, title]) => [title, rows.filter((r) => r.group === g && !alone(r))]);
  if (isCreatureDoc(kind)) parts.unshift(["Unique abilities, each on one card in this list", rows.filter(alone)]);
  for (const [title, mine] of parts) {
    if (!mine.length) continue;
    out.push(`### ${title} (${mine.length})`, "", "| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |", "|---|---|---|---|---|---|");
    for (const r of mine) {
      const a = autoFor(r);
      const pick = a.length ? `**Picked for you:** ${[...new Set(a.map((x) => x.card))].join("; ")}` : "";
      const c = [choice(r), pick].filter(Boolean).join(". ") || "—";
      const hit = [...r.cards].filter((x) => soaked.has(x));
      out.push(`| ${label(r.key)} | ${cell(what(r)) || "—"} | ${cell(c)} | ${cell(list([...r.cards], 5))} | ${cell([...new Set(phoneFor(r).map((p) => p.short))].join(", ")) || "—"} | ${hit.length ? `${hit.length} of ${r.cards.size} cards` : "—"} |`);
    }
    out.push("");
  }
  const byCard = new Map(names.map((n) => [n, rows.filter((r) => r.cards.has(n)).map((r) => label(r.key))]));
  out.push(`## 4. Every ${T.one} (${names.length})`, "", isCreatureDoc(kind) ? "| Card | Printed abilities | Mechanics | Picked for you | Phone test | Soaks |" : "| Card | Mechanics | Picked for you | Phone test | Soaks |", isCreatureDoc(kind) ? "|---|---|---|---|---|---|" : "|---|---|---|---|---|");
  for (const n of names) {
    const ks = [...new Set(byCard.get(n))].join(", ");
    const ph = [...new Set(PHONE.filter((p) => p.card === n).map((p) => p.short))].join(", ");
    out.push(`| ${cell(n)} | ${isCreatureDoc(kind) ? `${cell(printed(n)) || "—"} | ` : ""}${ks || "—"} | ${autoCards.includes(n) ? "Yes" : "—"} | ${cell(ph) || "—"} | ${soaked.has(n) ? "Yes" : "—"} |`);
  }
  return out.join("\n") + "\n";
}

if (process.argv[1]?.endsWith("card-types.ts"))
  for (const kind of Object.keys(FILES) as CardKind[]) {
    writeFileSync(FILES[kind].file, generateType(kind));
    console.log(`wrote ${FILES[kind].file}`);
  }

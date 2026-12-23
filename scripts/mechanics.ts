/**
 * Writes the generated reference part of docs/MECHANICS.md: every keyword, effect, trigger event, static card
 * ability and activated-ability option the engine knows, with what it does, the choice the player gets and
 * example cards. The hand-written part above the marker is kept.
 *
 * Run with: npx tsx scripts/mechanics.ts   (after adding a mechanic; tests/data/mechanics.test.ts checks it)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deckCoverage, type CardLibrary, type DeckEntry } from '../src/data/library';
import type { Effect } from '../src/engine/types';
import { abilityText } from '../src/ui/describe';

const FILE = 'docs/MECHANICS.md';
export const MARKER = '<!-- Generated below by scripts/mechanics.ts: do not edit by hand. -->';

const types = readFileSync('src/engine/types.ts', 'utf8');
const game = readFileSync('src/engine/game.ts', 'utf8');
const cards: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const decks: DeckEntry[] = JSON.parse(readFileSync('public/data/decks.json', 'utf8'));

/** The text of a top-level declaration in types.ts (from its first line to the next `export`). */
function decl(start: string): string {
  const i = types.indexOf(start);
  if (i < 0) throw new Error(`not found in types.ts: ${start}`);
  const j = types.indexOf('\nexport ', i + start.length);
  return types.slice(i, j < 0 ? undefined : j);
}

/** Collapse a JSDoc comment to one line. */
const doc = (c: string) => c.replace(/\/\*\*|\*\//g, '').replace(/\n\s*\*/g, ' ').replace(/\s+/g, ' ').trim();

/** Union members of the form `| { k: 'x'; ... }` with the comment just above them. */
function effectKinds(): Map<string, string> {
  const body = decl('export type Effect =');
  const out = new Map<string, string>();
  const re = /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?\|\s*(?:XScaled\s*&\s*)?\{\s*k:\s*'([A-Za-z0-9]+)'/g;
  for (const m of body.matchAll(re)) if (!out.has(m[2]!)) out.set(m[2]!, m[1] ? doc(m[1]) : '');
  return out;
}

/** String-literal union members (`| 'x'`) with the comment just above or after them. */
function literals(start: string): Map<string, string> {
  const body = decl(start);
  const out = new Map<string, string>();
  // A trailing comment counts only on the same line; one on the next line belongs to the next member.
  const re = /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?\|\s*'([A-Za-z0-9]+)'([ \t]*\/\*\*(?:(?!\*\/)[\s\S])*\*\/)?/g;
  for (const m of body.matchAll(re)) if (!out.has(m[2]!)) out.set(m[2]!, doc(m[1] ?? m[3] ?? ''));
  return out;
}

/** Fields of an interface (`name?: type;`) at its top level, with the comment just above them. */
function fields(start: string): Map<string, string> {
  const body = decl(start);
  const out = new Map<string, string>();
  let depth = 0;
  let comment = '';
  for (const line of body.split('\n').slice(1)) {
    const t = line.trim();
    if (depth === 0) {
      const c = t.match(/^\/\*\*([\s\S]*?)\*\/$/);
      if (c) comment = doc(t);
      else if (t.startsWith('/**')) comment = doc(t);
      else if (t.startsWith('*')) comment += ' ' + doc(t);
      const f = t.match(/^(?:readonly\s+)?([A-Za-z0-9]+)\??:/);
      if (f) {
        if (!out.has(f[1]!)) out.set(f[1]!, comment.trim());
        comment = '';
      }
    }
    for (const ch of line) depth += ch === '{' ? 1 : ch === '}' ? -1 : 0;
  }
  return out;
}

// ---- Which choice an effect gives the player, read from the engine. ----

/** Function bodies of game.ts by name. */
const fnBodies = new Map<string, string>();
{
  const re = /^(?:export )?(?:async )?function (\w+)/gm;
  const starts = [...game.matchAll(re)].map((m) => ({ name: m[1]!, at: m.index! }));
  starts.forEach((f, i) => fnBodies.set(f.name, game.slice(f.at, starts[i + 1]?.at ?? game.length)));
}
const ASK: Record<string, string> = {
  upToAsks: 'up-to choice',
  discards: 'discard choice',
  sacrifices: 'sacrifice choice',
  searchAsks: 'library search',
  scryAsks: 'scry / surveil',
  holdAsks: 'hold choice',
};
const pushes = (body: string) => new Set(Object.keys(ASK).filter((q) => body.includes(`${q}.push(`)));
/** Helpers that open a choice, directly or through another helper (not the action loop itself). */
const openers = new Map<string, Set<string>>();
{
  const skip = new Set(['applyAction', 'runAbility', 'resolveTop', 'flushPending']);
  for (const [name, body] of fnBodies) if (!skip.has(name) && pushes(body).size) openers.set(name, pushes(body));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [name, body] of fnBodies) {
      if (skip.has(name)) continue;
      for (const [o, qs] of [...openers]) {
        if (o === name || !new RegExp(`\\b${o}\\(`).test(body)) continue;
        const mine = openers.get(name) ?? new Set<string>();
        const before = mine.size;
        qs.forEach((q) => mine.add(q));
        if (mine.size !== before || !openers.has(name)) {
          openers.set(name, mine);
          changed = true;
        }
      }
    }
  }
}
/** The `case 'x':` blocks of the effect switch in runAbility, by effect kind. */
const caseBlocks = new Map<string, string>();
{
  const body = fnBodies.get('runAbility') ?? '';
  const lines = body.split('\n');
  let names: string[] = [];
  let block: string[] = [];
  let indent = -1;
  const flush = () => {
    for (const n of names) caseBlocks.set(n, (caseBlocks.get(n) ?? '') + block.join('\n'));
    names = [];
    block = [];
  };
  for (const line of lines) {
    const m = line.match(/^(\s*)case '([A-Za-z0-9]+)':/);
    if (m && (indent < 0 || m[1]!.length === indent)) {
      indent = m[1]!.length;
      if (block.some((l) => l.trim() && !/^\s*case '/.test(l))) flush();
      names.push(m[2]!);
      block.push(line);
      continue;
    }
    if (indent >= 0 && new RegExp(`^\\s{${indent}}default:`).test(line)) {
      flush();
      indent = -2;
    }
    if (indent >= 0) block.push(line);
  }
  flush();
}
function choiceOf(kind: string): string {
  const block = caseBlocks.get(kind);
  if (!block) return '';
  const qs = pushes(block);
  for (const [o, oq] of openers) if (new RegExp(`\\b${o}\\(`).test(block)) oq.forEach((q) => qs.add(q));
  const whats = [...new Set([...block.matchAll(/what: '([A-Za-z]+)'/g)].map((m) => m[1]!))];
  return [...qs]
    .map((q) => (q === 'upToAsks' && whats.length ? `up-to choice (${whats.join(', ')})` : ASK[q]!))
    .join('; ');
}

// ---- Example cards: fully supported decks first. ----

const fullCards = new Set<string>();
for (const d of decks) if (d.kind === 'precon' && deckCoverage(d, cards).fully) for (const [name] of d.cards as unknown as [string, number][]) fullCards.add(name);
const byEffect = new Map<string, string[]>();
const byTrigger = new Map<string, string[]>();
const byField = new Map<string, string[]>();
const byActivated = new Map<string, string[]>();
const byKeyword = new Map<string, string[]>();
const sample = new Map<string, Effect>();
const add = (m: Map<string, string[]>, k: string, name: string) => {
  const l = m.get(k) ?? [];
  if (!l.includes(name)) l.push(name);
  m.set(k, l);
};
function walk(v: unknown, name: string, inActivated: boolean) {
  if (Array.isArray(v)) return v.forEach((x) => walk(x, name, inActivated));
  if (!v || typeof v !== 'object') return;
  const o = v as Record<string, unknown>;
  if (typeof o.k === 'string') {
    add(byEffect, o.k, name);
    if (!sample.has(o.k)) sample.set(o.k, o as unknown as Effect);
  }
  if (typeof o.on === 'string' && Array.isArray(o.effects)) add(byTrigger, o.on, name);
  for (const [k, x] of Object.entries(o)) walk(x, name, inActivated || k === 'activated');
}
for (const [name, def] of Object.entries(cards)) {
  if ((def as { flagged?: unknown }).flagged) continue;
  const d = def as unknown as Record<string, unknown>;
  for (const k of Object.keys(d)) add(byField, k, name);
  for (const a of (d.activated as Record<string, unknown>[] | undefined) ?? []) for (const k of Object.keys(a)) add(byActivated, k, name);
  for (const kw of (d.keywords as string[] | undefined) ?? []) add(byKeyword, kw, name);
  walk(d, name, false);
}
const examples = (names: string[] | undefined) => {
  if (!names?.length) return '—';
  const sorted = [...names].sort((a, b) => Number(fullCards.has(b)) - Number(fullCards.has(a)) || a.localeCompare(b));
  return `${sorted.slice(0, 3).join(', ')}${names.length > 3 ? ` (+${names.length - 3})` : ''}`;
};
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
function describe(kind: string): string {
  const e = sample.get(kind);
  if (!e) return '';
  try {
    return abilityText({ effects: [e] });
  } catch {
    return '';
  }
}

// ---- Output. ----

/** Fields that are card data, not abilities. */
const DATA_FIELDS = new Set(['id', 'name', 'type', 'cost', 'power', 'toughness', 'text', 'typeLine', 'colors', 'identity', 'flagged', 'keywords', 'triggers', 'activated', 'spell', 'loyalty', 'mana', 'basic', 'set', 'printings', 'image', 'subtypes', 'supertypes', 'mv', 'rarity', 'scryfallId', 'number']);

export function generate(): string {
  const out: string[] = [MARKER, ''];
  const effects = effectKinds();
  const triggers = literals('export type TriggerOn =');
  const keywords = literals('export type Keyword =');
  const cardFields = fields('export interface CardDef {');
  const actFields = fields('export interface Activated extends Ability {');

  out.push(`## 7. Keywords (${keywords.size})`, '', 'Shown on cards as keywords. The engine applies them; most need no choice. Cards: fully supported decks first.', '');
  out.push('| Keyword | Notes | Example cards |', '|---|---|---|');
  for (const [k, c] of [...keywords].sort()) out.push(`| \`${k}\` | ${cell(c) || '—'} | ${cell(examples(byKeyword.get(k)))} |`);

  out.push('', `## 8. Effects (${effects.size})`, '');
  out.push('What a spell or ability does when it resolves (`Effect.k`). "Player choice" is the choice the engine asks the controller while it resolves; the targets of spells and abilities are chosen earlier (section 3). The text is the one the card sheet and stack show (`src/ui/describe.ts`).', '');
  out.push('| Effect | What it does | Player choice | Example cards |', '|---|---|---|---|');
  for (const [k, c] of [...effects].sort((a, b) => a[0].localeCompare(b[0]))) {
    const what = [describe(k), c].filter(Boolean).join('. ');
    out.push(`| \`${k}\` | ${cell(what) || '—'} | ${choiceOf(k) || '—'} | ${cell(examples(byEffect.get(k)))} |`);
  }

  out.push('', `## 9. Trigger events (${triggers.size})`, '', 'When a triggered ability goes on the stack (`Trigger.on`). A trigger with a target asks its controller for the target as it goes on the stack (`ChooseTarget`), and a "choose one" trigger asks for its mode (`ChooseMode`).', '');
  out.push('| Event | Notes | Example cards |', '|---|---|---|');
  for (const [k, c] of [...triggers].sort((a, b) => a[0].localeCompare(b[0]))) out.push(`| \`${k}\` | ${cell(c) || '—'} | ${cell(examples(byTrigger.get(k)))} |`);

  const statics = [...cardFields].filter(([k]) => !DATA_FIELDS.has(k)).sort((a, b) => a[0].localeCompare(b[0]));
  out.push('', `## 10. Static and card-level abilities (${statics.length})`, '', 'Fields of a card definition (`CardDef`) that give it a rule of its own: costs, replacement effects, restrictions, alternative ways to cast.', '');
  out.push('| Field | What it does | Example cards |', '|---|---|---|');
  for (const [k, c] of statics) out.push(`| \`${k}\` | ${cell(c) || '—'} | ${cell(examples(byField.get(k)))} |`);

  const acts = [...actFields].sort((a, b) => a[0].localeCompare(b[0]));
  out.push('', `## 11. Activated ability options (${acts.length})`, '', 'Fields of an activated ability (`Activated`): costs, timing and limits. Each ability is one `Activate` action, labelled from its cost and effects.', '');
  out.push('| Field | What it does | Example cards |', '|---|---|---|');
  for (const [k, c] of acts) out.push(`| \`${k}\` | ${cell(c) || '—'} | ${cell(examples(byActivated.get(k)))} |`);
  out.push('');
  return out.join('\n');
}

/** All mechanic names the guide must mention. */
export function mechanicNames(): Record<'keywords' | 'effects' | 'triggers' | 'statics' | 'activated', string[]> {
  return {
    keywords: [...literals('export type Keyword =').keys()],
    effects: [...effectKinds().keys()],
    triggers: [...literals('export type TriggerOn =').keys()],
    statics: [...fields('export interface CardDef {').keys()].filter((k) => !DATA_FIELDS.has(k)),
    activated: [...fields('export interface Activated extends Ability {').keys()],
  };
}

if (process.argv[1]?.endsWith('mechanics.ts')) {
  const current = readFileSync(FILE, 'utf8');
  const head = current.includes(MARKER) ? current.slice(0, current.indexOf(MARKER)) : current + '\n';
  writeFileSync(FILE, head + generate());
  console.log(`wrote ${FILE}`);
}

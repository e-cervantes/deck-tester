/**
 * Seeded phone tests for up-to choices, one case per kind of choice (`choice-cases.ts`).
 * Each opens a saved game of a 100% precon at the question, answers it by tapping what a person sees, and checks the app's own save.
 * It picks something other than the engine's own first pick when there is more than one option, then loads the game again and declines where the rules allow it.
 */
import { spawn, execSync, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { makeBot } from '../../src/ai';
import { budgetFits, convokeFits, copyClash, creatureStats, delveFits, manaActions, xActions, type Action, type PendingUpTo } from '../../src/engine';
import { Session } from '../../src/ui/session';
import { ordered } from '../../src/ui/table';
import { ambush } from './ambush';
import { ACTION_CASES, CHOICE_CASES, type ActionCase, type ChoiceCase } from './choice-cases';

/* eslint-disable @typescript-eslint/no-explicit-any */
const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: { launch: () => Promise<any> } };

const PORT = 4175;
const URL = `http://localhost:${PORT}/`;
let server: ChildProcess;
let browser: any;
const read = (name: string) => JSON.parse(readFileSync(`public/data/${name}.json`, 'utf8'));
const cards = read('cards');
const decks = read('decks');

beforeAll(async () => {
  execSync('npx vite build', { stdio: 'ignore' });
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    if (await fetch(URL).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  server?.kill();
});

/** Four copies of the deck, played by bots up to a decision of seat 0. */
function seeded(c: Pick<ChoiceCase, 'seed' | 'deck' | 'actions' | 'play' | 'hold' | 'late' | 'answer' | 'attack'> & Pick<ChoiceCase, 'ambush'>): Session {
  const session = Session.resume({ v: 1, seed: c.seed, level: 1, decks: Array(4).fill(c.deck), actions: [] }, cards, decks);
  const human = makeBot(1, 31);
  while (session.actions.length < c.actions) {
    if (session.state.status !== 'playing') throw new Error(`seed ${c.seed} of ${c.deck} ends before action ${c.actions}`);
    if (session.state.decider === 0) {
      const name = (a: Action) => ('id' in a && a.id !== undefined ? session.state.objects[a.id]?.def.name : undefined);
      let legal = session.legal().filter((a) => !(c.hold && a.type === 'Cast' && name(a) === c.hold));
      let mine = legal.filter((a) => (a.type === 'Cast' || a.type === 'Activate' || (c.attack && a.type === 'Attack')) && !!c.play && name(a) === c.play);
      if (c.answer) {
        const now = session.state;
        const spell = now.stack.some((x) => x.kind === 'spell' && x.controller !== 0 && ['instant', 'sorcery'].includes(now.objects[x.objectId!]?.def.type ?? ''));
        if (!spell) {
          mine = mine.filter((a) => a.type !== 'Cast');
          legal = legal.filter((a) => a.type !== 'Cast' || name(a) !== c.play);
        }
      }
      if (c.late) {
        // Its first ability late in one turn, its last ability in the next.
        const now = session.state;
        const last = Math.max(...mine.map((a) => (a.type === 'Activate' ? a.ability : 0)));
        mine = mine.filter((a) => a.type !== 'Activate' || (now.active === 0 && (a.ability > 0 || now.step === 'main2') && a.ability === (now.turn % 8 < 4 ? 0 : last)));
        legal = legal.filter((a) => a.type !== 'Activate' || name(a) !== c.play);
      }
      if (c.ambush) {
        const plan = ambush(session, c.ambush, legal);
        legal = plan.legal;
        if (plan.act) {
          session.apply(plan.act);
          continue;
        }
      }
      const gifts = mine.filter((a) => a.type === 'Cast' && a.gift);
      const wish = mine.length ? (human(session.state, gifts.length ? gifts : mine) ?? mine[mine.length - 1]) : undefined;
      session.apply(session.autoAction() ?? wish ?? human(session.state, legal));
    } else session.botStep();
  }
  return session;
}

/** The seeded game at an up-to question. */
function question(c: ChoiceCase): { save: string; ask: PendingUpTo; left: number[]; session: Session } {
  const session = seeded(c);
  const ask = session.state.upToAsks[0];
  const legal = session.legal();
  // An engine or data change can move the game: find a new seed and action count for the same question.
  if (!ask || ask.player !== 0 || ask.goal !== c.goal || (c.what && c.what !== (ask.what ?? 'counters')) || ask.sourceName !== c.card || !legal.some((a) => a.type === 'UpToChoice')) throw new Error(`seed ${c.seed}, action ${c.actions} of ${c.deck} is not at ${c.card}'s ${c.goal ?? c.what} question`);
  const left = legal.flatMap((a) => (a.type === 'UpToChoice' && a.id !== undefined ? [a.id] : []));
  return { save: JSON.stringify(session.toShared()), ask, left, session };
}

async function open(save: string) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await ctx.route(/scryfall/, (route: any) => route.abort());
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  await page.addInitScript((game: string) => {
    localStorage.setItem('deck-tester:speed', 'instant');
    localStorage.setItem('deck-tester:images', 'off');
    localStorage.setItem('deck-tester:current-game', game);
  }, save);
  await page.goto(URL);
  await page.getByRole('button', { name: 'Continue', exact: true }).tap();
  await page.getByTestId('game').waitFor();
  const start = JSON.parse(save).actions.length as number;
  /** Exactly these were the next actions the app saved. */
  const saved = (want: Record<string, unknown>[]) =>
    expect
      .poll(
        () =>
          page.evaluate(([from, n]: [number, number]) => {
            document.dispatchEvent(new Event('visibilitychange'));
            return JSON.parse(localStorage.getItem('deck-tester:current-game') ?? '{"actions":[]}').actions.slice(from, from + n);
          }, [start, want.length]),
        { timeout: 8000 },
      )
      .toMatchObject(want);
  const done = async () => {
    expect(await page.locator('.toast').allTextContents()).toEqual([]);
    expect(errors).toEqual([]);
    await ctx.close();
  };
  const first = () =>
    page.evaluate((from: number) => {
      document.dispatchEvent(new Event('visibilitychange'));
      return JSON.parse(localStorage.getItem('deck-tester:current-game')!).actions.slice(from, from + 1);
    }, start);
  return { page, saved, first, done };
}

/** The last options, so a tap that did nothing (or the engine's own pick) can't pass for the player's. */
function wanted(ask: PendingUpTo, left: number[], session: Session, pick?: number): number[] {
  const ids = [...left].reverse();
  const n = pick ?? (ask.exact || ask.what === 'putBack' ? Math.min(ask.max, ids.length) : Math.min(ask.max, 2, ids.length));
  // Delve: as few cards as the mana allows.
  if (ask.goal === 'delve') return ids.slice(0, Math.max(1, ids.findIndex((_, k) => delveFits(session.state, ask, k)), 0));
  // Ao: as many as the total mana value allows.
  if (ask.budget !== undefined) return ids.reduce<number[]>((set, id) => (budgetFits(session.state, ask, [...set, id]) ? [...set, id] : set), []);
  if (ask.goal !== 'convoke') return ids.slice(0, n);
  // The creatures must be able to pay the coloured mana that is left.
  const sets = (from: number[], k: number): number[][] => (k === 0 ? [[]] : from.flatMap((id, i) => sets(from.slice(i + 1), k - 1).map((r) => [id, ...r])));
  return sets(ids, ask.max).find((set) => convokeFits(session.state, ask, set))!;
}

describe('phone: choices the player makes', () => {
  for (const c of CHOICE_CASES) {
    it(c.title, async () => {
      const { save, ask, left, session } = question(c);
      const legal = session.legal();
      const g = await open(save);
      const sheet = g.page.getByRole('dialog');
      await sheet.waitFor();
      expect(await sheet.innerText()).toContain(c.shows ?? c.card);
      const lists = !['may', 'name', 'payX', 'play', 'divide', 'vote', 'endCombat', 'ward'].includes(ask.what ?? 'counters');
      if (lists) {
        const want = wanted(ask, left, session, c.pick);
        const options = g.page.getByTestId('upto-option');
        expect(await options.count()).toBe(left.length);
        if (ask.exact || ask.what === 'putBack' || (ask.goal === 'delve' && !delveFits(session.state, ask, 0))) expect(await g.page.getByTestId('upto-done').isDisabled()).toBe(true);
        for (const id of want) await options.nth(left.indexOf(id)).tap();
        // Where the order matters, the cards are numbered as they are ticked.
        if (ordered(ask)) for (const [k, id] of want.entries()) expect(await options.nth(left.indexOf(id)).locator('.tick').innerText()).toBe(String(k + 1));
        if (ask.goal === 'delve' && !ask.exact) expect(await g.page.getByTestId('delve-mana').innerText()).toBe(`You pay ${ask.max - want.length} more mana.`);
        if (ask.budget !== undefined) {
          // Cards that would go over the total can't be ticked.
          for (const id of left) if (!want.includes(id)) expect(await options.nth(left.indexOf(id)).isDisabled()).toBe(true);
          expect(await g.page.getByTestId('upto-budget').innerText()).toContain(`of ${ask.budget}`);
        }
        await g.page.getByTestId('upto-done').tap();
        // When only one answer is left, the question ends before every tick is sent.
        const sent: number[] = [];
        for (const id of want) {
          const now = session.state.upToAsks[0];
          if (now?.goal !== ask.goal || now.sourceName !== ask.sourceName || now.chosen.length < sent.length) break;
          session.apply({ type: 'UpToChoice', id });
          sent.push(id);
        }
        await g.saved(sent.map((id) => ({ type: 'UpToChoice', id })));
      } else if (ask.what === 'may') {
        await g.page.getByTestId('may-yes').tap();
        await g.saved([{ type: 'UpToChoice', x: 1 }]);
      } else if (ask.goal === 'moveCount') {
        // One fewer than all of them.
        const all = ask.names!.length - 1;
        expect(await g.page.getByTestId('move-value').innerText()).toBe(String(all));
        await g.page.getByTestId('move-minus').tap();
        expect(await g.page.getByTestId('move-value').innerText()).toBe(String(all - 1));
        await g.page.getByTestId('move-done').tap();
        await g.saved([{ type: 'UpToChoice', x: all - 1 }]);
      } else if (ask.what === 'name') {
        const x = ask.names!.length - 1;
        if (ask.attack) expect(await g.page.getByTestId('name-attacker').innerText()).toContain(session.state.objects[ask.attack.id]!.def.name);
        expect(await g.page.getByTestId('name-option').count()).toBe(ask.names!.length);
        await g.page.getByTestId('name-option').nth(x).tap();
        await g.page.getByTestId('name-done').tap();
        await g.saved([{ type: 'UpToChoice', x }]);
      } else if (ask.what === 'payX') {
        await g.page.getByTestId('payx-pay').tap();
        await g.saved([{ type: 'UpToChoice', x: ask.xBest ?? 1 }]);
      } else if (ask.what === 'ward') {
        await g.page.getByTestId('ward-pay').tap();
        await g.saved([{ type: 'UpToChoice', x: 1 }]);
      } else if (ask.what === 'endCombat') {
        await g.page.getByTestId('endcombat-yes').tap();
        await g.saved([{ type: 'UpToChoice', x: 1 }]);
      } else if (ask.what === 'vote') {
        await g.page.getByTestId('vote-free').tap();
        await g.saved([{ type: 'UpToChoice', x: 1 }]);
      } else if (ask.goal === 'combatDamage') {
        // The sheet starts from the engine's division: move all of it to one blocker.
        const rows = ask.candidates.length;
        const values = g.page.getByTestId('divide-value');
        expect(await values.count()).toBe(rows);
        const plus = g.page.getByTestId('divide-plus');
        const minus = g.page.getByTestId('divide-minus');
        const all = async () => (await values.allInnerTexts()).map(Number);
        expect((await all()).reduce((a: number, b: number) => a + b, 0)).toBe(ask.n);
        const to = ask.trampleTo === undefined ? rows - 1 : 0;
        if (ask.trampleTo !== undefined) {
          // One less than lethal on a blocker: nothing may trample over.
          await minus.first().tap();
          expect(await plus.last().isDisabled()).toBe(true);
          expect(await g.page.getByTestId('divide-done').isDisabled()).toBe(true);
          await plus.first().tap();
        }
        for (let k = 0; k < rows; k++) while (k !== to && (await all())[k]! > 0) await minus.nth(k).tap();
        while ((await all())[to]! < ask.n) await plus.nth(to).tap();
        await g.page.getByTestId('divide-done').tap();
        await g.saved([{ type: 'UpToChoice', id: ask.candidates[to], x: ask.n }]);
      } else if (ask.what === 'divide') {
        // All of it on the last target offered.
        const id = left[left.length - 1];
        for (let k = 0; k < ask.n; k++) await g.page.getByTestId('divide-plus').last().tap();
        await g.page.getByTestId('divide-done').tap();
        await g.saved([{ type: 'UpToChoice', id }]);
      } else {
        const ways = legal.filter((a) => a.type === 'Cast');
        const options = g.page.getByTestId('play-option');
        expect(await options.count()).toBe(ways.length);
        await options.nth(ways.length - 1).tap();
        await g.page.getByTestId('play-done').tap();
        await g.saved([{ type: 'Cast', id: ask.candidates[0] }]);
      }
      await g.done();

      const canDecline = legal.some((a) => a.type === 'UpToChoice' && a.id === undefined && a.x === undefined);
      expect(canDecline).toBe(!c.must);
      if (c.must) return;
      const no = await open(save);
      const button = lists ? 'upto-done' : ask.what === 'may' ? 'may-no' : ask.what === 'payX' ? 'payx-decline' : ask.what === 'ward' ? 'ward-decline' : ask.what === 'endCombat' ? 'endcombat-no' : ask.what === 'divide' ? 'divide-done' : 'play-none';
      await no.page.getByTestId(button).tap();
      await no.saved([{ type: 'UpToChoice' }]);
      await no.done();
    });
  }
});

/** Tap the card with this id where a person finds it: hand, playable cards beside it, or the battlefield. */
async function tapCard(page: any, session: Session, id: number) {
  const name = session.state.objects[id]!.def.name;
  const named = `[data-name="${name.replace(/"/g, '\\"')}"]`;
  const spots: [string, object?][] = [
    [`.hand [data-hid="${id}"]`, { position: { x: 12, y: 32 } }],
    [`[data-testid=outside] ${named}`],
    ...(session.state.players[0]!.command.includes(id) ? [[`[data-testid=my-command] ${named}`] as [string]] : []),
    [`.my-half [data-oids~="${id}"] ${named}`],
    [`.my-half [data-peek="${id}"]`],
  ];
  const owner = session.state.objects[id]!.owner;
  if (owner !== 0 && session.state.players[owner]!.battlefield.includes(id)) {
    // An opponent's permanent: show that opponent's half of the table first.
    await page.getByTestId(`opp-${owner}`).tap({ timeout: 5000 });
    spots.splice(0, spots.length, [`.opp-half [data-oids~="${id}"] ${named}`]);
  }
  for (const [selector, how] of spots) {
    if (!(await page.locator(selector).count())) continue;
    await page.locator(selector).last().tap({ timeout: 5000, ...how });
    break;
  }
  if (session.state.players[0]!.graveyard.includes(id) && !(await page.getByRole('dialog').count())) {
    // A card that works from the graveyard: open it from the graveyard list.
    await page.getByTestId('my-graveyard').tap({ timeout: 5000 });
    await page.getByTestId('zone-results').getByRole('button').filter({ hasText: name }).first().tap({ timeout: 5000 });
    await page.getByTestId('zone-results').waitFor({ state: 'detached', timeout: 5000 });
  }
  const sheet = page.getByRole('dialog').first();
  if (await sheet.waitFor({ timeout: 2000 }).then(() => false, () => true)) {
    // Not on the table: a commander is in our seat's sheet.
    await page.locator('.me-avatar').tap({ timeout: 5000 });
    await page.getByRole('dialog').getByRole('button').filter({ hasText: name }).first().tap({ timeout: 5000 });
  }
  if (await page.getByTestId('land-view').count()) await page.getByTestId('land-view').locator(named).first().tap({ timeout: 5000 });
}

/** Do what the case says through the card's sheet or the open question, and return the action that must be saved. */
async function answer(page: any, session: Session, c: ActionCase): Promise<Record<string, unknown>> {
  const legal = session.legal();
  const of = <T extends Action['type']>(type: T) => legal.filter((a): a is Extract<Action, { type: T }> => a.type === type);
  switch (c.want.type) {
    case 'Discard': {
      const a = of('Discard').at(-1)!;
      await tapCard(page, session, a.id);
      await page.getByRole('button', { name: 'Discard this card' }).tap();
      return { type: 'Discard', id: a.id };
    }
    case 'ScryChoice': {
      const top = session.state.scryAsks[0]!.cards;
      await page.getByTestId('scry-bottom').last().tap();
      return { type: 'ScryChoice', id: top[top.length - 1], top: false };
    }
    case 'ChooseTarget': {
      const button = page.getByTestId('target-choice').locator('button.primary').last();
      expect(await page.getByTestId('target-choice').locator('button.primary').count()).toBe(of('ChooseTarget').length);
      await button.tap();
      return { type: 'ChooseTarget' };
    }
    case 'ChooseMode': {
      const a = of('ChooseMode').at(-1)!;
      expect(await page.getByTestId('mode-option').count()).toBe(of('ChooseMode').length);
      await page.getByTestId('mode-option').last().tap();
      await page.getByTestId('confirm-mode').tap();
      return { type: 'ChooseMode', mode: a.mode };
    }
    case 'PickTarget': {
      const a = of('PickTarget').filter((x) => x.id !== undefined).at(-1)!;
      await page.getByTestId('pick-options').locator('button.primary').last().tap();
      return { type: 'PickTarget', id: a.id };
    }
    case 'SearchChoice': {
      const a = of('SearchChoice').filter((x) => x.name !== undefined).at(-1)!;
      await page.getByTestId('search-options').locator('button.primary').filter({ hasText: a.name }).first().tap();
      return { type: 'SearchChoice', name: a.name };
    }
    default: {
      const id = c.want.id as number;
      await tapCard(page, session, id);
      const sheet = page.getByRole('dialog').first();
      if (c.x === 0 && session.state.players[0]!.hand.includes(id)) expect(await page.locator(`.hand .slot.can[data-hid="${id}"]`).count()).toBe(1);
      if (c.x !== undefined && (c.x > 0 || (await sheet.getByTestId('x-value').count()))) {
        // The sheet starts at the largest X: lower it.
        for (let k = 0; k < 30 && Number(await sheet.getByTestId('x-value').innerText()) > c.x; k++) await sheet.getByTestId('x-minus').tap();
        expect(await sheet.getByTestId('x-value').innerText()).toBe(String(c.x));
      }
      if (typeof c.want.mode === 'number' && c.want.gy === undefined && !c.tap && (await sheet.getByTestId('mode-option').count())) {
        await sheet.getByTestId('mode-option').nth(c.want.mode).tap();
      }
      const button = sheet.locator('button.primary:enabled').filter({ hasText: new RegExp(c.tap ?? '.') });
      if (await button.count()) await button.first().tap({ timeout: 5000 });
      else {
        // Something to sacrifice comes first, then the target.
        if (c.want.sac !== undefined && (await sheet.getByTestId('sac-option').count())) {
          expect(await sheet.getByTestId('confirm-target').count()).toBe(0);
          await sheet.getByTestId('sac-option').filter({ hasText: (c.tap ?? '').replace(/^sacrifice /, '') }).first().tap({ timeout: 5000 });
        }
        // An ability with X and a target: X comes first.
        if (c.want.x !== undefined && (await sheet.getByTestId('x-option').count())) {
          expect(await sheet.getByTestId('confirm-target').count()).toBe(0);
          await sheet.getByTestId('x-option').filter({ hasText: `X = ${c.want.x}` }).first().tap({ timeout: 5000 });
        }
        // An ability with several targets: tick one, then confirm.
        // With several such abilities on the sheet, the last target of the one that is wanted.
        const targeted = legal.filter((a): a is Extract<Action, { type: 'Activate' }> => a.type === 'Activate' && a.id === id && !!a.target);
        const lists = [...new Set(targeted.map((a) => a.ability))].filter((k) => targeted.filter((a) => a.ability === k).length > 1);
        const at = c.want.type === 'Activate' && lists.length > 1 ? lists.indexOf(c.want.ability as number) : -1;
        const upTo = targeted.filter((a) => lists.slice(0, at + 1).includes(a.ability)).length;
        await (at < 0 ? sheet.getByTestId('target-option').last() : sheet.getByTestId('target-option').nth(upTo - 1)).tap({ timeout: 5000 });
        await (at < 0 ? sheet.getByTestId('confirm-target') : sheet.getByTestId('confirm-target').nth(at)).tap({ timeout: 5000 });
      }
      return c.want;
    }
  }
}

describe('phone: other choices the player makes', () => {
  for (const c of ACTION_CASES) {
    it(c.title, async () => {
      const session = seeded(c);
      const legal = [...session.legal(), ...manaActions(session.state, 0)];
      const fits = (a: Action) => Object.entries(c.want).every(([k, v]) => JSON.stringify((a as unknown as Record<string, unknown>)[k]) === JSON.stringify(v));
      const smaller = legal.some((a) => a.type === 'Cast' && a.id === c.want.id && a.x !== undefined && c.x !== undefined && a.x > c.x);
      if (session.state.decider !== 0 || (c.x === undefined ? !legal.some(fits) : c.x === 0 ? !xActions(session.state, 0).some(fits) : !smaller)) throw new Error(`seed ${c.seed}, action ${c.actions} of ${c.deck} does not offer ${JSON.stringify(c.want)} (${c.card})`);
      const save = JSON.stringify(session.toShared());
      const g = await open(save);
      await g.saved([await answer(g.page, session, c)]);
      await g.done();

      // Not doing it, where the rules allow that.
      const no = ({ ChooseTarget: ['decline-target', { type: 'DeclineTarget' }], PickTarget: ['pick-none', { type: 'PickTarget' }], Discard: ['decline-discard', { type: 'DeclineDiscard' }], SearchChoice: ['search-none', { type: 'SearchChoice' }] } as Record<string, [string, Record<string, unknown>]>)[c.want.type as string];
      if (c.no && no) {
        const n = await open(save);
        await n.page.getByTestId(no[0]).tap();
        await n.saved([no[1]]);
        await n.done();
      } else if (c.want.type === 'ScryChoice') {
        const n = await open(save);
        await n.page.getByTestId('scry-top').first().tap();
        await n.saved([{ type: 'ScryChoice', top: true }]);
        await n.done();
      } else if (c.plain) {
        // The same card without the extra cost or special way.
        const n = await open(save);
        await tapCard(n.page, session, c.want.id as number);
        await n.page.getByRole('dialog').first().locator('button.primary:enabled').filter({ hasText: new RegExp(c.plain) }).first().tap({ timeout: 5000 });
        await n.saved([{ type: 'Cast', id: c.want.id }]);
        const [first] = await n.first();
        for (const k of Object.keys(c.want)) if (k !== 'type' && k !== 'id') expect(first[k]).toBeUndefined();
        await n.done();
      }
    });
  }
});

describe("phone: proliferate with opponents' cards on the list", () => {
  it("puts opponents' cards under their own headings, unticked, and shows each creature's real size (701.34a)", async () => {
    const c = CHOICE_CASES.find((x) => x.card === "Tidus, Yuna's Guardian" && x.goal === 'proliferate')!;
    const { save, left, session } = question(c);
    const gs = session.state;
    const mine = left.filter((id) => gs.objects[id]!.owner === 0);
    const theirs = left.filter((id) => gs.objects[id]!.owner !== 0);
    expect(theirs.length).toBeGreaterThan(0);
    const g = await open(save);
    const rows = g.page.getByTestId('upto-option');
    await rows.first().waitFor();
    expect(await g.page.getByTestId('upto-heading').allInnerTexts()).toEqual(['Your cards', "Bot 1's cards – tick only to give them more counters", "Bot 2's cards – tick only to give them more counters"]);
    expect(await g.page.getByTestId('upto-others').innerText()).toContain("you don't have to");
    expect(await rows.evaluateAll((all: Element[]) => all.map((r) => r.getAttribute('aria-pressed')))).toEqual(left.map(() => 'false'));
    const tile = g.page.getByTestId('upto-options').locator('.holdrow').first().locator('.tile');
    const [power, toughness] = creatureStats(gs, gs.objects[left[0]!]!);
    expect(await tile.locator('.pt').innerText()).toBe(`${power}/${toughness}`);
    // Layout positions, before a tapped card is turned: the counters end above the size.
    const clear = await tile.evaluate((el: any) => {
      const [counters, size] = [el.querySelector('.badge.counters'), el.querySelector('.pt')];
      return counters.offsetTop + counters.offsetHeight <= size.offsetTop;
    });
    expect(clear).toBe(true);
    // Your own cards are the rows under the first heading.
    for (let k = 0; k < mine.length; k++) await rows.nth(k).tap();
    await g.page.getByTestId('upto-done').tap();
    await g.saved([...mine.map((id) => ({ type: 'UpToChoice', id })), { type: 'UpToChoice' }]);
    await g.done();
  });
});

describe('phone: dividing a lot of damage', () => {
  it('gives a creature all the damage that is left with one tap (Fire Covenant)', async () => {
    const c = CHOICE_CASES.find((x) => x.card === 'Fire Covenant' && x.what === 'divide')!;
    const { save, ask, left } = question(c);
    expect(ask.n).toBeGreaterThanOrEqual(4);
    const g = await open(save);
    const rows = [...new Set(left)];
    await g.page.getByTestId('divide-plus').first().tap();
    await g.page.getByTestId('divide-all').last().tap();
    expect(await g.page.getByTestId('divide-value').last().innerText()).toBe(String(ask.n - 1));
    expect(await g.page.getByTestId('divide-all').first().isDisabled()).toBe(true);
    // The whole row fits on the phone.
    const box = await g.page.getByTestId('divide-all').last().boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await g.page.getByTestId('divide-done').tap();
    const saved = [{ type: 'UpToChoice', id: rows[0], x: 1 }, { type: 'UpToChoice', id: rows.at(-1), x: ask.n - 1 }];
    await g.saved(rows[0]! >= 0 && rows[0]! < rows.at(-1)! ? saved : saved.reverse());
    await g.done();
  });
});

describe('phone: two Jace tokens', () => {
  it('shows their loyalty in the choice, and stacks them on the table only when it is the same (empower Jace)', async () => {
    const c = CHOICE_CASES.find((x) => x.goal === 'empowerPick')!;
    const { save, left, session } = question(c);
    const loyalty = left.map((id) => session.state.objects[id]!.loyalty);
    expect(loyalty).toEqual([2, 1]);
    const g = await open(save);
    const tiles = g.page.locator('.my-half [data-name="Jace"]');
    expect(await g.page.getByTestId('upto-option').allInnerTexts()).toEqual(loyalty.map((n) => expect.stringContaining(`loyalty ${n}`)));
    expect(await tiles.count()).toBe(2);
    // The one with less gets the counter: now they are alike.
    await g.page.getByTestId('upto-option').last().tap();
    await g.page.getByTestId('upto-done').tap();
    await g.saved([{ type: 'UpToChoice', id: left.at(-1) }]);
    await expect.poll(() => tiles.count()).toBe(1);
    await g.done();
  });
});

describe('phone: copying a legendary creature you control', () => {
  it('warns that only one can stay, then lets you choose the copy or the original (Cursed Mirror)', async () => {
    const c = { deck: 'MultiverseReforged_FRC', seed: 3003, actions: 341 };
    const session = seeded(c);
    const ask = session.state.upToAsks[0]!;
    const model = ask.candidates.find((id) => copyClash(session.state, ask, id));
    if (ask.what !== 'copy' || ask.sourceName !== 'Cursed Mirror' || model === undefined) throw new Error(`seed ${c.seed}, action ${c.actions} does not offer a copy of your own legend`);
    const save = JSON.stringify(session.toShared());
    const name = session.state.objects[model]!.def.name;
    const mirror = ask.source!;
    for (const keep of [mirror, model]) {
      const g = await open(save);
      const options = g.page.getByTestId('upto-option');
      const rows = await options.allInnerTexts();
      const own = rows.findIndex((x: string) => x.includes(name));
      expect(rows[own]).toContain("you'll keep only one");
      expect(await g.page.getByTestId('copy-clash').count()).toBe(1);
      expect(await g.page.getByRole('dialog').innerText()).toContain('It copies the name too');
      await options.nth(own).tap();
      await g.page.getByTestId('upto-done').tap();
      // Now both have the name: the legend rule asks, and its two rows can be told apart.
      const sheet = g.page.getByRole('dialog');
      await sheet.getByText('Legend rule').waitFor();
      expect(await sheet.innerText()).toContain('keep one');
      const both: string[] = await options.allInnerTexts();
      expect(both).toHaveLength(2);
      expect(both.filter((x) => x.includes('Cursed Mirror as a copy until end of turn'))).toHaveLength(1);
      expect(both.filter((x) => x.includes('the card'))).toHaveLength(1);
      expect(await g.page.getByTestId('upto-done').isDisabled()).toBe(true);
      await options.nth(both.findIndex((x) => x.includes(keep === mirror ? 'Cursed Mirror' : 'the card'))).tap();
      await g.page.getByTestId('upto-done').tap();
      await g.saved([{ type: 'UpToChoice', id: model }, { type: 'UpToChoice', id: keep }]);
      await g.done();
    }
  });
});

describe('phone: combat steps', () => {
  it('asks for a second blocker for menace, or takes the block back', async () => {
    const c = { deck: 'WretchedRanks_FDC', seed: 10, actions: 264 };
    const session = seeded(c);
    const legal = session.legal();
    const back = legal.find((a) => a.type === 'Unblock');
    const join = legal.find((a) => a.type === 'Block');
    if (!back || !join || legal.some((a) => a.type === 'DoneBlocking')) throw new Error(`seed ${c.seed}, action ${c.actions} has no lone blocker on an attacker with menace`);
    const save = JSON.stringify(session.toShared());
    const g = await open(save);
    expect(await g.page.getByTestId('lone-block').innerText()).toContain('has menace: add a second blocker');
    await g.page.getByTestId('primary-unblock').tap();
    await g.saved([back as unknown as Record<string, unknown>]);
    await g.done();
    const two = await open(save);
    await tapCard(two.page, session, join.type === 'Block' ? join.blocker : -1);
    await two.page.getByRole('dialog').getByRole('button', { name: /^Block / }).first().tap();
    await two.saved([{ type: 'Block', blocker: join.type === 'Block' ? join.blocker : -1 }]);
    await two.page.getByTestId('lone-block').waitFor({ state: 'detached' });
    await two.done();
  });

  it('stops after first-strike damage, before regular damage', async () => {
    const c = { deck: 'CallingAllAngels_FDC', seed: 27, actions: 404 };
    const session = seeded(c);
    if (session.state.window !== 'firstStrike' || session.state.decider !== 0 || session.autoAction()) throw new Error(`seed ${c.seed}, action ${c.actions} is not after first-strike damage`);
    const g = await open(JSON.stringify(session.toShared()));
    expect(await g.page.getByTestId('priority-window').innerText()).toContain('First-strike damage');
    await g.page.getByTestId('primary').tap();
    await g.saved([{ type: 'PassPriority' }]);
    await g.done();
  });
});

describe('phone: a card you play from another player', () => {
  it("asks you, not its owner, when an opponent's creature you cast enters (Tombstone, Career Criminal)", async () => {
    // 608.3a: it enters under your control, so its enters trigger is yours and returns a card from your graveyard.
    const c = { deck: 'DoomPrevails_MSC', seed: 308, actions: 766 };
    const session = seeded(c);
    const s = session.state;
    const legal = session.legal().filter((a) => a.type === 'ChooseTarget');
    const item = s.stack.find((i) => legal[0]?.type === 'ChooseTarget' && i.id === legal[0].item);
    const card = item && s.objects[item.source];
    if (card?.def.name !== 'Tombstone, Career Criminal' || card.owner !== 0 || !card.realOwner) throw new Error(`seed ${c.seed}, action ${c.actions} is not at the target of an opponent's Tombstone that you cast`);
    const g = await open(JSON.stringify(session.toShared()));
    const rows = g.page.getByTestId('target-choice').locator('button.primary');
    expect(await rows.count()).toBe(legal.length);
    const last = legal.at(-1)!;
    const id = last.type === 'ChooseTarget' && last.target.t === 'object' ? last.target.id : -1;
    expect(s.players[0]!.graveyard).toContain(id);
    const name = s.objects[id]!.def.name;
    const before = await g.page.locator(`.hand [data-name="${name}"]`).count();
    await rows.last().tap();
    await g.saved([{ type: 'ChooseTarget', target: { t: 'object', id } }]);
    // The card comes to your hand once the bots pass.
    for (let k = 0; k < 6 && (await g.page.locator(`.hand [data-name="${name}"]`).count()) === before; k++) {
      const pass = g.page.locator('[data-testid=primary]:enabled').filter({ hasText: 'Pass priority' });
      if (await pass.count()) await pass.tap({ timeout: 2000 }).catch(() => {});
      await g.page.waitForTimeout(500);
    }
    expect(await g.page.locator(`.hand [data-name="${name}"]`).count()).toBe(before + 1);
    await g.done();
  });
});

describe('phone: Quandrix Unlimited', () => {
  it('pays life for mana after Channel, 5 at a time (605.1a)', async () => {
    const c = { deck: 'QuandrixUnlimited_SOC', seed: 7334, actions: 407 };
    const session = seeded(c);
    if (session.state.decider !== 0 || !manaActions(session.state, 0).some((a) => a.type === 'ChannelMana' && a.n === 5)) throw new Error(`seed ${c.seed}, action ${c.actions} has no Channel mana`);
    const life = session.state.players[0]!.life;
    const g = await open(JSON.stringify(session.toShared()));
    await g.page.getByTestId('my-mana').tap();
    const row = g.page.getByTestId('channel-mana');
    expect(await row.innerText()).toContain(`life ${life}`);
    await row.getByRole('button', { name: 'Pay 5 life for 5 colorless mana' }).tap();
    await g.saved([{ type: 'ChannelMana', n: 5 }]);
    // The sheet closes after each payment, as it does after tapping a land.
    await g.page.getByTestId('my-mana').tap();
    expect(await row.innerText()).toContain(`life ${life - 5}`);
    expect(await g.page.getByTestId('pool-total').innerText()).toBe('5');
    await g.done();
  });

  it('asks you to pay {2} or have your spell countered (Quandrix Charm)', async () => {
    const c = { deck: 'QuandrixUnlimited_SOC', seed: 7645, actions: 627 };
    const session = seeded(c);
    const ask = session.state.upToAsks[0];
    if (!ask?.unless || ask.player !== 0 || ask.sourceName !== 'Quandrix Charm') throw new Error(`seed ${c.seed}, action ${c.actions} does not ask to pay for Quandrix Charm`);
    const save = JSON.stringify(session.toShared());
    const g = await open(save);
    const sheet = g.page.getByRole('dialog');
    await sheet.waitFor();
    expect(await sheet.innerText()).toContain('is countered');
    expect(await sheet.innerText()).not.toContain('has ward');
    if (session.legal().some((a) => a.type === 'UpToChoice' && a.x === 1)) {
      await g.page.getByTestId('ward-pay').tap();
      await g.saved([{ type: 'UpToChoice', x: 1 }]);
    } else expect(await g.page.getByTestId('ward-short').count()).toBe(1);
    await g.done();
    const no = await open(save);
    await no.page.getByTestId('ward-decline').tap();
    await no.saved([{ type: 'UpToChoice' }]);
    await no.done();
  });

  it('chooses the same mode of Eldrazi Confluence twice (700.2d)', async () => {
    const c = { deck: 'EldraziIncursion_M3C', seed: 200015, actions: 104, hold: 'Eldrazi Confluence' };
    const session = seeded(c);
    const cast = session.legal().find((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && session.state.objects[a.id]?.def.name === 'Eldrazi Confluence' && a.mode === 5);
    if (!cast) throw new Error(`seed ${c.seed}, action ${c.actions} does not offer Eldrazi Confluence`);
    const g = await open(JSON.stringify(session.toShared()));
    await tapCard(g.page, session, cast.id);
    const modes = g.page.getByTestId('mode-option');
    expect(await modes.count()).toBe(3);
    // Two taps on Scions, a third by mistake and taken back, then +3/-3: modes 1, 3 and 3.
    for (let k = 0; k < 3; k++) await modes.nth(2).tap();
    expect(await modes.nth(2).locator('.tick').innerText()).toBe('×3');
    expect(await modes.nth(0).isDisabled()).toBe(true);
    await g.page.getByTestId('mode-less').tap();
    await modes.nth(0).tap();
    await g.page.getByTestId('cast-modes').first().tap();
    await g.saved([{ type: 'Cast', id: cast.id, mode: 5 }]);
    await g.done();
  });

  it('taps Eldrazi Temple by hand for its limited mana', async () => {
    const c = { deck: 'EldraziIncursion_M3C', seed: 200005, actions: 122, hold: 'Eldrazi Confluence' };
    const session = seeded(c);
    const tap = manaActions(session.state, 0).find((a) => a.type === 'TapMana' && a.limited && session.state.objects[a.id]?.def.name === 'Eldrazi Temple') as Extract<Action, { type: 'TapMana' }> | undefined;
    if (!tap) throw new Error(`seed ${c.seed}, action ${c.actions} does not offer Eldrazi Temple's limited mana`);
    const g = await open(JSON.stringify(session.toShared()));
    await tapCard(g.page, session, tap.id);
    await g.page.getByRole('dialog').getByRole('button').filter({ hasText: 'only for' }).first().tap();
    await g.saved([{ type: 'TapMana', id: tap.id, color: 'C', limited: true }]);
    await g.done();
  });
});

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
import { convokeFits, type PendingUpTo } from '../../src/engine';
import { Session } from '../../src/ui/session';
import { CHOICE_CASES, type ChoiceCase } from './choice-cases';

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

/** Four copies of the deck, played by bots up to the question. */
function seeded(c: ChoiceCase): { save: string; ask: PendingUpTo; left: number[]; session: Session } {
  const session = Session.resume({ v: 1, seed: c.seed, level: 1, decks: Array(4).fill(c.deck), actions: [] }, cards, decks);
  const human = makeBot(1, 31);
  while (session.actions.length < c.actions) {
    if (session.state.decider === 0) {
      const legal = session.legal();
      const mine = legal.filter((a) => (a.type === 'Cast' || a.type === 'Activate' || (c.attack && a.type === 'Attack')) && session.state.objects[a.id]?.def.name === c.play);
      const gifts = mine.filter((a) => a.type === 'Cast' && a.gift);
      const wish = mine.length ? (human(session.state, gifts.length ? gifts : mine) ?? mine[mine.length - 1]) : undefined;
      session.apply(session.autoAction() ?? wish ?? human(session.state, legal));
    } else session.botStep();
  }
  const ask = session.state.upToAsks[0];
  // An engine or data change can move the game: find a new seed and action count for the same question.
  const legal = session.legal();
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
  return { page, saved, done };
}

/** The last options, so a tap that did nothing (or the engine's own pick) can't pass for the player's. */
function wanted(ask: PendingUpTo, left: number[], session: Session, pick?: number): number[] {
  const ids = [...left].reverse();
  const n = pick ?? (ask.exact || ask.what === 'putBack' ? Math.min(ask.max, ids.length) : Math.min(ask.max, 2, ids.length));
  if (ask.goal !== 'convoke') return ids.slice(0, n);
  // The creatures must be able to pay the coloured mana that is left.
  const sets = (from: number[], k: number): number[][] => (k === 0 ? [[]] : from.flatMap((id, i) => sets(from.slice(i + 1), k - 1).map((r) => [id, ...r])));
  return sets(ids, ask.max).find((set) => convokeFits(session.state, ask, set))!;
}

describe('phone: choices the player makes', () => {
  for (const c of CHOICE_CASES) {
    it(c.title, async () => {
      const { save, ask, left, session } = seeded(c);
      const legal = session.legal();
      const g = await open(save);
      const sheet = g.page.getByRole('dialog');
      await sheet.waitFor();
      expect(await sheet.innerText()).toContain(c.shows ?? c.card);
      const lists = !['may', 'name', 'payX', 'play'].includes(ask.what ?? 'counters');
      if (lists) {
        const want = wanted(ask, left, session, c.pick);
        const options = g.page.getByTestId('upto-option');
        expect(await options.count()).toBe(left.length);
        if (ask.exact || ask.what === 'putBack') expect(await g.page.getByTestId('upto-done').isDisabled()).toBe(true);
        for (const id of want) await options.nth(left.indexOf(id)).tap();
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
      } else if (ask.what === 'name') {
        const x = ask.names!.length - 1;
        expect(await g.page.getByTestId('name-option').count()).toBe(ask.names!.length);
        await g.page.getByTestId('name-option').nth(x).tap();
        await g.page.getByTestId('name-done').tap();
        await g.saved([{ type: 'UpToChoice', x }]);
      } else if (ask.what === 'payX') {
        await g.page.getByTestId('payx-pay').tap();
        await g.saved([{ type: 'UpToChoice', x: ask.xBest ?? 1 }]);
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
      const button = lists ? 'upto-done' : ask.what === 'may' ? 'may-no' : ask.what === 'payX' ? 'payx-decline' : 'play-none';
      await no.page.getByTestId(button).tap();
      await no.saved([{ type: 'UpToChoice' }]);
      await no.done();
    });
  }
});

/**
 * Human-like mobile browser play: seat 0 is driven only through the real UI in Chromium on a phone-sized touch profile, clicking what a person
 * can see (hand cards, board cards, buttons in open sheets, footer buttons), against three bots (or one).
 *
 * After every click the game is saved (the app's own save) and replayed in Node, so the test knows what the
 * engine is waiting for. It fails when:
 *   - the page throws, or shows an error toast (the UI sent an action the engine rejected);
 *   - the engine waits for the human and no visible control moves the game on (a stall);
 *   - the engine waits for a bot and the bots stop (like the Round 43 bug).
 * Each failure leaves a screenshot, the save and a replay link in $E2E_SHOTS (default test-results/).
 *
 * Run with: npm run build && npm run test:e2e  (one short game)
 *   HUMAN_GAMES=20 HUMAN_TURNS=60 HUMAN_SEED=1 npm run test:human  (a longer soak)
 *   HUMAN_PLAYERS=2 plays Commander 1v1 against one bot (4, a pod, is the default).
 *   HUMAN_LEVEL=3 plays against the Expert bots (1 Normal, the default; 2 Smart).
 * Uses only fully supported (100%) precons.
 */
import { spawn, type ChildProcess, execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deckCoverage, type CardLibrary, type DeckEntry } from '../../src/data/library';
import { Rng } from '../../src/engine';
import { Session } from '../../src/ui/session';
import { encodeGame, type SharedGame } from '../../src/ui/share';

/* eslint-disable @typescript-eslint/no-explicit-any */
const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: { launch: () => Promise<any> } };
type Page = any;

const PORT = 4174;
const URL = `http://localhost:${PORT}/`;
const SHOTS = process.env.E2E_SHOTS ?? 'test-results';
const GAMES = Number(process.env.HUMAN_GAMES ?? 1);
const TURNS = Number(process.env.HUMAN_TURNS ?? 8);
const BASE_SEED = Number(process.env.HUMAN_SEED ?? 1);
const LEVEL = Number(process.env.HUMAN_LEVEL ?? 1) as SharedGame['level'];
const PLAYERS = Number(process.env.HUMAN_PLAYERS ?? 4);
const CURRENT = 'deck-tester:current-game';

const cards: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const decks: DeckEntry[] = JSON.parse(readFileSync('public/data/decks.json', 'utf8'));
const FULL = decks.filter((d) => d.kind === 'precon' && deckCoverage(d, cards).fully).map((d) => d.id);

let server: ChildProcess;
let browser: any;

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(URL)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('preview server did not start');
}

beforeAll(async () => {
  execSync('npx vite build', { stdio: 'ignore' });
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  await waitForServer();
  browser = await chromium.launch();
  mkdirSync(SHOTS, { recursive: true });
});

afterAll(async () => {
  await browser?.close();
  server?.kill();
});

/** Buttons a player would never press while testing play: menus, leaving, sharing, settings. */
const OFF_LIMITS = /menu|leave game|new game|report|share|replay|playmat|sound|speed|images|settings|rules|help|about|feedback|download/i;

/** The app's own save, written now (it listens for visibilitychange), then read back. */
async function readSave(page: Page): Promise<SharedGame | null> {
  const raw = await page.evaluate((key: string) => {
    document.dispatchEvent(new Event('visibilitychange'));
    return localStorage.getItem(key);
  }, CURRENT);
  return raw ? (JSON.parse(raw) as SharedGame) : null;
}

/** Visible, enabled buttons in one area of the table, without the off-limits ones. */
async function buttonsIn(page: Page, selector: string): Promise<any[]> {
  const all = await page.locator(`${selector} button:visible`).all();
  const out: any[] = [];
  for (const b of all) {
    if (!(await b.isEnabled().catch(() => false))) continue;
    const label = `${(await b.getAttribute('aria-label').catch(() => '')) ?? ''} ${(await b.textContent().catch(() => '')) ?? ''}`;
    if (OFF_LIMITS.test(label)) continue;
    out.push(b);
  }
  return out;
}

const isClose = async (b: any) => (await b.getAttribute('aria-label').catch(() => '')) === 'Close';

/** Everything a person could press right now, grouped by where it is. */
async function candidates(page: Page) {
  // An open sheet (not the menu) covers the table: only its buttons count.
  const sheets = await page.locator('.sheet[role=dialog]:visible').all();
  for (const sheet of sheets) {
    const title = (await sheet.getAttribute('aria-label')) ?? '';
    if (/menu/i.test(title)) {
      await sheet.locator('button[aria-label=Close]').first().click().catch(() => {});
      continue;
    }
    const inside = await sheet.locator('button:visible').all();
    const usable: any[] = [];
    for (const b of inside) if ((await b.isEnabled().catch(() => false)) && !OFF_LIMITS.test((await b.textContent().catch(() => '')) ?? '')) usable.push(b);
    const main: any[] = [];
    for (const b of usable) if ((await b.evaluate((n: Element) => n.classList.contains('primary')).catch(() => false)) && !(await isClose(b))) main.push(b);
    return { sheet: true, title, buttons: usable, main, hand: [], playable: [], board: [], footer: [] };
  }
  return {
    sheet: false,
    title: '',
    buttons: [],
    main: [],
    hand: await buttonsIn(page, '[data-testid=hand]'),
    playable: await buttonsIn(page, '[data-testid=hand] .slot.can'),
    board: await buttonsIn(page, '[data-testid=board]'),
    footer: await buttonsIn(page, 'footer'),
  };
}

const describeButton = async (b: any) => ((await b.getAttribute('data-testid').catch(() => '')) || (await b.getAttribute('aria-label').catch(() => '')) || ((await b.textContent().catch(() => '')) ?? '').trim()).slice(0, 60);

/** Close any open sheet (Close button, or Escape). */
async function closeSheets(page: Page) {
  for (let i = 0; i < 3 && (await page.locator('.sheet[role=dialog]:visible').count()); i++) {
    const close = page.locator('.sheet[role=dialog]:visible button[aria-label=Close]').first();
    if (await close.count()) await close.click({ timeout: 2000 }).catch(() => {});
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
  }
}

/**
 * Like a person: a sheet whose main button waits for picks (an exact number of cards, one option) gets its options
 * ticked one by one until that button can be pressed, then it is pressed. True once the game moved on.
 */
async function tickThenConfirm(page: Page, title: string, clicks: string[], moved: () => Promise<boolean>): Promise<boolean> {
  const sheet = page.locator('.sheet[role=dialog]:visible').first();
  const waiting = sheet.locator('button.primary:disabled');
  if (!(await waiting.count())) return false;
  // A handle, not a locator: the locator for disabled buttons stops matching once it enables.
  const done = await waiting.last().elementHandle();
  if (!done) return false;
  for (let k = 0; k < 12 && (await done.isDisabled().catch(() => false)); k++) {
    const tick = sheet.locator('button[aria-pressed=false]:enabled').first();
    if (!(await tick.count())) break;
    clicks.push(`rescue:[${title.slice(0, 30)}] tick ${await describeButton(tick)}`);
    await tick.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(100);
  }
  if (!(await done.isEnabled().catch(() => false))) return false;
  clicks.push(`rescue:[${title.slice(0, 30)}] ${await describeButton(done)}`);
  await done.click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(150);
  return moved();
}

/**
 * Press each button of the open sheet except Close, re-reading the screen each time. A button that opens another
 * sheet (a card's preview) has that sheet tried too, then closed, to get back to the buttons not pressed yet.
 */
async function pressAll(page: Page, clicks: string[], moved: () => Promise<boolean>, trail: string[] = []): Promise<boolean> {
  const first = await candidates(page);
  if (!first.sheet) return false;
  if (await tickThenConfirm(page, first.title, clicks, moved)) return true;
  // The sheets on the way here: never closed while trying the ones opened from them.
  const path = [...trail, first.title];
  for (let i = 0; i < 12; i++) {
    const now = await candidates(page);
    if (!now.sheet || now.title !== first.title) return false;
    const opts = [];
    for (const b of now.buttons) if (!(await isClose(b))) opts.push(b);
    const b = opts[i];
    if (!b) return false;
    clicks.push(`rescue:[${now.title.slice(0, 30)}] ${await describeButton(b)}`);
    await b.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(150);
    if (await moved()) return true;
    const next = await candidates(page);
    if (!next.sheet || next.title === first.title) continue;
    if (path.length < 3 && !path.includes(next.title) && (await pressAll(page, clicks, moved, path))) return true;
    const left = await candidates(page);
    if (left.sheet && !path.includes(left.title)) {
      await page.locator('.sheet[role=dialog]:visible button[aria-label=Close]').first().click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(100);
    }
  }
  return false;
}

/**
 * A methodical player: close sheets, then press each footer button, then open each card and press every
 * button in its sheet except Close (re-reading the screen each time). True once the game moved on.
 */
async function rescue(page: Page, session: Session, sync: () => Promise<boolean>, lastCount: number, clicks: string[]): Promise<boolean> {
  const moved = async () => !(await sync()) || session.actions.length !== lastCount || session.state.decider !== 0;
  // An open choice sheet first: its own buttons, Close last.
  if (await pressAll(page, clicks, moved)) return true;
  await closeSheets(page);
  const table = await candidates(page);
  const total = table.footer.length + table.hand.length + table.board.length;
  for (let i = 0; i < total; i++) {
    await closeSheets(page);
    const c = await candidates(page);
    const b = [...c.footer, ...c.hand, ...c.board][i];
    if (!b) break;
    clicks.push(`rescue:${await describeButton(b)}`);
    await b.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(150);
    if (await moved()) return true;
    // A sheet opened: tick its options if its main button waits for them, else press each of its buttons except Close.
    if (await pressAll(page, clicks, moved)) return true;
  }
  await closeSheets(page);
  return moved();
}

interface Failure {
  kind: 'page error' | 'error toast' | 'stall' | 'bots stopped';
  detail: string;
}

/** What the engine waits for, in words, for failure reports. */
function pending(s: Session): string {
  const st = s.state;
  const queues = ['discards', 'sacrifices', 'tapAsks', 'pickAsks', 'scryAsks', 'upToAsks', 'searchAsks', 'modeAsks', 'targetAsks'] as const;
  const open = queues.filter((q) => (st[q] as unknown[]).length).map((q) => `${q}: ${JSON.stringify((st[q] as unknown[])[0]).slice(0, 200)}`);
  const types = [...new Set(s.legal().map((a) => a.type))];
  return `turn ${st.turn} step ${st.step} decider ${st.decider} stack ${st.stack.length}${st.mulligan ? ' mulligan' : ''}\n  legal: ${types.join(', ')}\n  ${open.join('\n  ') || 'no open choice'}`;
}

async function report(page: Page, name: string, save: SharedGame | null, f: Failure, clicks: string[]) {
  await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {});
  if (save) {
    writeFileSync(`${SHOTS}/${name}.json`, JSON.stringify(save));
    writeFileSync(`${SHOTS}/${name}.link.txt`, `${URL}#${await encodeGame(save)}\n`);
  }
  return `${name}: ${f.kind}\n  ${f.detail}\n  last clicks: ${clicks.slice(-15).join(' → ')}\n  files: ${SHOTS}/${name}.{png,json,link.txt}`;
}

/** Play one game as a careless human. Returns a failure report, or null. */
async function playGame(g: number): Promise<string | null> {
  const seed = BASE_SEED + g;
  const rng = new Rng(seed * 7919);
  const pod = Array.from({ length: PLAYERS }, (_, i) => (i === 0 ? FULL[(seed - 1) % FULL.length]! : rng.pick(FULL)));
  // Mobile browser only: a phone-sized touch profile.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const start: SharedGame = { v: 1, seed, level: LEVEL, decks: pod, actions: [] };
  await ctx.addInitScript((save: string) => {
    localStorage.setItem('deck-tester:speed', 'instant');
    localStorage.setItem('deck-tester:images', 'off');
    if (!sessionStorage.getItem('started')) {
      localStorage.setItem('deck-tester:current-game', save);
      sessionStorage.setItem('started', '1');
    }
  }, JSON.stringify(start));
  await ctx.route('https://api.scryfall.com/**', (route: any) => route.abort());
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  await page.goto(URL);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByTestId('game').waitFor();

  if (process.env.HUMAN_STOPS === '1') {
    await page.getByRole('button', { name: 'Menu', exact: true }).tap();
    await page.locator('summary').filter({ hasText: 'Priority stops' }).tap();
    for (const key of ['upkeep', 'draw', 'attack', 'block', 'end']) await page.getByTestId('stop-' + key).tap();
    await page.getByRole('button', { name: 'Close', exact: true }).tap();
  }
  const name = `human-${PLAYERS === 4 ? '' : `${PLAYERS}p-`}${seed}`;
  const clicks: string[] = [];
  const session = Session.resume(start, cards, decks);
  let save: SharedGame | null = start;
  let idleHuman = 0;
  let botWaitSince = Date.now();
  let lastCount = 0;
  const decided: Record<string, number> = {};
  const humanActs = new Set<number>();
  /** The human's action at this index, by kind, and the cards it was about (read before the action is applied). */
  const kinds = new Map<number, string>();
  const played = new Set<string>();

  const sync = async (): Promise<boolean> => {
    save = await readSave(page);
    if (!save) return false; // the game is over (the save is removed)
    for (let i = session.actions.length; i < save.actions.length; i++) {
      const action = save.actions[i]!;
      if (session.state.decider === 0) {
        humanActs.add(i);
        const st = session.state;
        const ask = st.upToAsks[0];
        if (action.type === 'UpToChoice' && ask) {
          kinds.set(i, `UpTo(${[ask.what ?? 'counters', ask.goal].filter(Boolean).join(':')})`);
          played.add(ask.sourceName);
        } else if (action.type === 'SacrificeChoice' && st.sacrifices[0]?.greatest) kinds.set(i, 'SacrificeChoice(greatest)');
        else if (action.type === 'TapMana') kinds.set(i, `TapMana(${[action.pay !== undefined ? 'filter' : '', action.limited ? 'limited' : '', action.color ?? 'C'].filter(Boolean).join(' ')})`);
        else if ((action.type === 'Cast' || action.type === 'PlayLand') && ask?.what === 'play') {
          kinds.set(i, `${action.type}(hidden)`);
          played.add(ask.sourceName);
        }
        if ((action.type === 'Cast' || action.type === 'Activate') && st.objects[action.id]) played.add(st.objects[action.id]!.def.name);
        if (action.type === 'Activate' && session.state.objects[action.id]?.def.activated?.[action.ability]?.effects.some(e => e.k === 'attach')) {
          decided.Equip = (decided.Equip ?? 0) + 1;
        }
      }
      session.apply(action);
    }
    return true;
  };

  try {
    for (let step = 0; step < 4000; step++) {
      if (errors.length) return await report(page, name, save, { kind: 'page error', detail: errors.join(' | ') }, clicks);
      // During play the only toast is act() catching an error: the UI sent an action the engine rejected.
      const toast = page.locator('.toast[role=status]');
      if (await toast.count()) {
        await sync();
        return await report(page, name, save, { kind: 'error toast', detail: `"${((await toast.first().textContent()) ?? '').trim()}"\n  ${pending(session)}` }, clicks);
      }
      if (!(await sync()) || session.state.status !== 'playing') break;
      const st = session.state;
      if (st.turn > TURNS || st.players[0]!.eliminated) break;
      const progressed = session.actions.length !== lastCount;
      if (progressed && st.decider === 0 && st.window && !st.stack.length && await page.getByTestId('priority-window').isVisible()) {
        const label = 'window-' + st.window;
        decided[label] = (decided[label] ?? 0) + 1;
      }
      if (progressed) {
        // What the human was asked, by kind, for the summary line.
        for (let i = lastCount; i < session.actions.length; i++) {
          const a = session.actions[i]!;
          if (a.type === 'Attack' && a.pw !== undefined && humanActs.has(i)) {
            decided.AttackPlaneswalker = (decided.AttackPlaneswalker ?? 0) + 1;
          }
          if (!['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking'].includes(a.type) && humanActs.has(i)) {
            const kind = kinds.get(i) ?? a.type;
            decided[kind] = (decided[kind] ?? 0) + 1;
          }
        }
        lastCount = session.actions.length;
        idleHuman = 0;
        botWaitSince = Date.now();
      }
      if (st.decider !== 0) {
        // A bot acts next: give it time, but not forever.
        if (Date.now() - botWaitSince > 30_000) return await report(page, name, save, { kind: 'bots stopped', detail: pending(session) }, clicks);
        await page.waitForTimeout(150);
        continue;
      }
      if (progressed && session.autoAction()) {
        // The UI may pass this one for us (it does not always: after "Attack with everything" it waits). Give it a moment.
        await page.waitForTimeout(300);
        continue;
      }

      // The human decides. Pick something a person might press.
      const c = await candidates(page);
      let pick: any;
      if (c.sheet) {
        // Like a person: usually the main action (Cast, Play, Confirm), sometimes another option, sometimes close
        // the sheet (a choice sheet that was closed must be reopenable).
        const close = page.locator('.sheet[role=dialog]:visible button[aria-label=Close]').first();
        const r = rng.next();
        pick = r < 0.7 && c.main.length ? rng.pick(c.main) : r < 0.9 && c.buttons.length ? rng.pick(c.buttons) : (await close.count()) ? close : c.buttons[0];
      } else {
        const r = rng.next();
        // Playable cards first, then a look at the board, then the footer (pass, end turn, prompts).
        const pool = r < 0.55 && c.playable.length ? c.playable : r < 0.65 && c.hand.length ? c.hand : r < 0.8 && c.board.length ? c.board : c.footer.length ? c.footer : [...c.hand, ...c.board];
        pick = pool.length ? rng.pick(pool) : undefined;
      }

      idleHuman++;
      if (idleHuman > 120) {
        // Random clicking has not moved the game: try every visible control methodically before calling it a stall.
        const moved = await rescue(page, session, sync, lastCount, clicks);
        if (!moved) {
          const c2 = await candidates(page);
          const seen = c2.sheet ? `${c2.buttons.length} buttons in sheet "${c2.title}"` : `${c2.footer.length} footer, ${c2.hand.length} hand and ${c2.board.length} board buttons`;
          return await report(page, name, save, { kind: 'stall', detail: `nothing on screen moves the game on\n  ${pending(session)}\n  visible: ${seen}` }, clicks);
        }
        idleHuman = 0;
        continue;
      }
      if (!pick) {
        await page.waitForTimeout(150);
        continue;
      }
      clicks.push(`${c.sheet ? `[${c.title.slice(0, 30)}] ` : ''}${await describeButton(pick)}`);
      await pick.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(60);
    }
    if (errors.length) return await report(page, name, save, { kind: 'page error', detail: errors.join(' | ') }, clicks);
    return null;
  } finally {
    process.stderr.write(`${name}: ${pod.join(', ')}; turn ${session.state.turn}, ${session.actions.length} actions, ${clicks.length} clicks\n  human chose: ${Object.entries(decided).map(([k, v]) => `${k} ${v}`).join(', ')}\n  cards cast, used or choosing: ${[...played].sort().join('; ')}\n`);
    await ctx.close();
  }
}

describe('human-like play in the browser', () => {
  it(`plays ${GAMES} game(s) through the UI without page errors or stalls`, async () => {
    expect(FULL.length).toBeGreaterThan(4);
    const failures: string[] = [];
    for (let g = 0; g < GAMES; g++) {
      const f = await playGame(g);
      if (f) failures.push(f);
    }
    if (failures.length) console.log(failures.join('\n\n'));
    expect(failures).toEqual([]);
  }, 600_000 * Math.max(1, GAMES));
});

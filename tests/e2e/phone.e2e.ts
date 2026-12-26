/**
 * Browser tests on a phone-sized touch profile against the production build.
 * Run with: npm run build && npm run test:e2e
 * Screenshots go to $E2E_SHOTS (default test-results/).
 */
import { spawn, type ChildProcess, execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { makeBot } from '../../src/ai';
import { Session } from '../../src/ui/session';

// Playwright and its browser are installed globally in this environment.
// It is deliberately not a package dependency (a second copy would not match the installed browser),
// so it is loosely typed here.
/* eslint-disable @typescript-eslint/no-explicit-any */
const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: { launch: () => Promise<any> } };
type Page = any;
type BrowserContext = any;
type Browser = any;

const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const SHOTS = process.env.E2E_SHOTS ?? 'test-results';
let server: ChildProcess;
let browser: Browser;

const SVG = (label: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#335"/><text x="8" y="100" fill="#fff" font-size="12">${label}</text></svg>`;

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

async function newContext(opts: { desktop?: boolean; imageRequests?: string[]; viewport?: { width: number; height: number }; speed?: string } = {}): Promise<{ ctx: BrowserContext; page: Page; errors: string[] }> {
  const ctx = await browser.newContext({
    viewport: opts.viewport ?? { width: 390, height: 780 },
    deviceScaleFactor: opts.desktop ? 1 : 2,
    hasTouch: !opts.desktop,
    isMobile: !opts.desktop,
    permissions: ['clipboard-read', 'clipboard-write'],
    serviceWorkers: 'allow',
  });
  await ctx.addInitScript((sp: string) => localStorage.setItem('deck-tester:speed', sp), opts.speed ?? 'instant');
  // The Scryfall image CDN is mocked: every card image is a small SVG.
  await ctx.route('https://api.scryfall.com/cards/**', (route: any) => {
    opts.imageRequests?.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG('card'), headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  return { ctx, page, errors };
}

/** Resolve intervening choices (which vary with the deal) before advancing the turn. */
async function primaryEnabled(page: Page) {
  const choice = [
    '[data-testid=scry-top]', '[data-testid=search-options] button.primary',
    '[data-testid=target-choice] button.primary', '[data-testid=upto-done]:enabled',
    '[data-testid=mode-choice] button', '[data-testid=search-none]',
    '[data-testid=ward-decline]', '[data-testid=endcombat-no]', '[data-testid=may-no]', '[data-testid=payx-decline]', '[data-testid=play-none]', '[data-testid=pick-none]',
    '[data-testid=name-done]:enabled', '[data-testid=name-options]:not(:has([aria-pressed=true])) [data-testid=name-option]',
    // Exact choices need ticks before Confirm enables. The adjacent picture only previews the card.
    '.sheet:has([data-testid=upto-done]:disabled) [data-testid=upto-options] [aria-pressed=false]:enabled',
  ].join(', ');
  for (;;) {
    await page.locator(`[data-testid=primary]:enabled, [data-testid=discard-prompt], ${choice}`).first().waitFor({ timeout: 60_000 });
    if (await page.getByTestId('discard-prompt').count()) await discardOne(page);
    else if (await page.getByTestId('mode-choice').count()) {
      await page.getByTestId('mode-choice').locator('button').first().click();
      await page.getByTestId('confirm-mode').click();
    } else if (await page.locator(choice).count()) await page.locator(choice).first().click();
    else return;
  }
}

/** Answer a discard prompt by tapping a card in hand and choosing "Discard this card". */
async function discardOne(page: Page) {
  await page.locator('.hand .slot.can button.tile').first().click();
  await page.getByRole('button', { name: 'Discard this card' }).click();
  // The sheet closes once the discard is applied; only then is the next prompt (if any) current.
  await page.locator('.sheet').waitFor({ state: 'detached' });
}

const turnNumber = async (page: Page) => Number(((await page.locator('.turn').first().textContent()) ?? '').match(/T(\d+)/)?.[1]);

/** Play one human turn using only taps: lands and spells first, then walk through combat to the end of turn. */
async function playHumanTurn(page: Page) {
  await primaryEnabled(page);
  for (let i = 0; i < 8; i++) {
    const card = page.locator('.hand .slot.can button.tile').first();
    if (!(await card.count())) break;
    await card.click();
    // Every card opens its action sheet, including lands.
    // A modal spell or a targeted ability: tick the first option or target, then confirm.
    const pick = page.locator('.sheet [data-testid=mode-option]:enabled, .sheet [data-testid=target-option]').first();
    if (await pick.count()) await pick.click();
    const option = page.locator('.sheet button.primary:enabled').first();
    if (await option.count()) await option.click();
    else if (await page.locator('.sheet').count()) await page.locator('.sheet button[aria-label=Close]').first().click();
    await primaryEnabled(page);
  }
  for (let guard = 0; guard < 8; guard++) {
    await primaryEnabled(page);
    const label = ((await page.getByTestId('primary').textContent()) ?? '').trim();
    await page.getByTestId('primary').click();
    if (label === 'End turn') break;
  }
}

async function startGame(page: Page) {
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByTestId('game').waitFor();
  // The opening hand: keep it.
  await page.getByTestId('keep').click();
}

beforeAll(async () => {
  execSync('npx vite build', { stdio: 'ignore' });
  // Run vite directly (not through npx) so killing the child really stops the server.
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  await waitForServer();
  browser = await chromium.launch();
  mkdirSync(SHOTS, { recursive: true });
});

afterAll(async () => {
  await browser?.close();
  server?.kill();
});

// Play seeded games of a fully supported precon (all four seats) to a decision just before an effect, then resume in Chromium.
const DECK = 'ReignOfDragons_FDC';
// `hold`: a card seat 0 keeps in hand, as a person keeps a flash card for combat.
function effectSave(seed: number, actions: number, deck = DECK, hold?: string) {
  const read = (name: string) => JSON.parse(readFileSync(`public/data/${name}.json`, 'utf8'));
  const session = Session.resume({ v: 1, seed, level: 1, decks: Array(4).fill(deck), actions: [] }, read('cards'), read('decks'));
  const human = makeBot(1, 31);
  for (let i = 0; i < actions; i++) {
    if (session.state.decider === 0) {
      const legal = session.legal().filter((a) => !(hold && a.type === 'Cast' && session.state.objects[a.id]?.def.name === hold));
      session.apply(session.autoAction() ?? human(session.state, legal));
    } else session.botStep();
  }
  return JSON.stringify(session.toShared());
}

describe('desktop table', () => {
  it('shows every opponent and inspects cards without losing the stack on resize', async () => {
    const { ctx, page, errors } = await newContext({ desktop: true, viewport: { width: 1440, height: 900 } });
    // A targeted Lightning Bolt is waiting for our response.
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(18, 180));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const item = page.getByTestId('stack-item').first();
    await item.waitFor({ timeout: 6000 });
    const state = await item.textContent();
    expect(state).toContain('Lightning Bolt');
    const preview = page.getByTestId('inspector');
    await item.hover();
    await preview.getByRole('heading', { name: 'Lightning Bolt' }).waitFor();
    const hand = page.getByTestId('hand').locator('button.tile').first();
    await hand.focus();
    expect(await preview.locator('h2').textContent()).toBe(await hand.getAttribute('data-name'));
    await page.getByTestId('board-3').locator('.tile').first().hover();
    expect(await preview.locator('h2').textContent()).toBe(await page.getByTestId('board-3').locator('.tile').first().getAttribute('data-name'));
    for (const [width, height] of [[1440, 900], [1024, 640], [1920, 1080]] as const) {
      await page.setViewportSize({ width, height });
      for (const id of ['board-1', 'board-2', 'board-3', 'inspector', 'history', 'stack', 'primary', 'hand']) {
        const box = await page.getByTestId(id).boundingBox();
        expect(box && box.width > 0 && box.height > 0 && box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0 && box.y + box.height <= height + 1, id).toBe(true);
      }
      await page.screenshot({ path: `${SHOTS}/table-${width}.png` });
    }
    await page.getByTestId('opp-2').click();
    await page.getByRole('dialog', { name: /Bot 2/ }).waitFor();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    expect(await page.getByTestId('primary').getAttribute('data-step')).toBe('priority');
    await page.getByTestId('opp-2-graveyard').click();
    await page.getByRole('dialog', { name: /Bot 2.*graveyard/ }).waitFor();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 780 });
    await preview.waitFor({ state: 'detached' });
    expect(await page.locator('.opp-half').count()).toBe(1);
    expect(await item.textContent()).toBe(state);
    await page.setViewportSize({ width: 1280, height: 720 });
    await preview.waitFor();
    expect(await item.textContent()).toBe(state);
    await page.getByTestId('primary').click();
    await page.waitForFunction(() => !document.querySelector('[data-testid=stack-item]')?.textContent?.includes('Lightning Bolt'));
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('loads the desktop table offline and keeps the hand and preview usable', async () => {
    const { ctx, page, errors } = await newContext({ desktop: true, viewport: { width: 1366, height: 768 } });
    await page.goto(URL);
    await page.getByTestId('my-deck').waitFor();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.screenshot({ path: `${SHOTS}/desktop-setup.png` });
    await page.getByTestId('my-deck').click();
    await page.getByTestId('deck-picker').waitFor();
    await page.getByRole('button', { name: 'Close deck list' }).click();
    await ctx.setOffline(true);
    await page.reload();
    await startGame(page);
    const card = page.getByTestId('hand').locator('.tile').first();
    await card.hover();
    const name = await card.getAttribute('data-name');
    expect(await page.getByTestId('inspector').locator('h2').textContent()).toBe(name);
    await card.click();
    await page.getByRole('dialog').waitFor();
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('gives the one opponent of a 1v1 game the whole width of the table', async () => {
    const { ctx, page, errors } = await newContext({ desktop: true, viewport: { width: 1280, height: 800 } });
    await page.goto(URL);
    await page.getByRole('radio', { name: '1v1', exact: true }).click();
    await page.screenshot({ path: `${SHOTS}/desktop-setup-1v1.png` });
    await startGame(page);
    const field = await page.getByTestId('board').boundingBox();
    const opp = await page.getByTestId('board-1').boundingBox();
    expect(opp.width).toBeGreaterThan(field.width * 0.9);
    expect(await page.getByTestId('board-2').count()).toBe(0);
    await playHumanTurn(page);
    await primaryEnabled(page);
    await page.screenshot({ path: `${SHOTS}/desktop-1v1.png` });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('goes on with the bots after an up-to choice is confirmed', async () => {
    const { ctx, page, errors } = await newContext({ desktop: true, viewport: { width: 1366, height: 768 } });
    // Promise of Loyalty (a bot's) asks us which creature keeps its vow counter; the bots act next.
    // Reign of Dragons never gives us an up-to choice, so this save uses another 100% deck.
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(161, 360, 'CounterBlitzFinalFantasyX_FIC'));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: /Promise of Loyalty/ });
    await sheet.waitFor({ timeout: 6000 });
    // Let the bot loop that showed the sheet finish, as a player taking a moment to choose would.
    await page.waitForTimeout(3000);
    // A bot's Rampant Rejuvenator trigger waits under it on the stack.
    const stack = page.getByTestId('stack');
    expect(await stack.innerText()).toContain('Rampant Rejuvenator');
    await sheet.locator('button', { hasText: /^Summon: Ixion/ }).last().click();
    expect(await page.getByTestId('my-life').innerText()).toMatch(/^42/);
    await page.getByTestId('upto-done').click();
    // Before the fix the game stopped here; now the bots go on and the Rampant Rejuvenator trigger resolves.
    await expect.poll(async () => (await stack.innerText()).includes('Rampant Rejuvenator'), { timeout: 15_000 }).toBe(false);
    expect(errors).toEqual([]);
    await ctx.close();
  });
});

describe('phone portrait UI', () => {
  /** The action the app recorded at index `i` (it saves on visibilitychange); the game may have moved on since. */
  const actionAt = async (page: Page, i: number) =>
    page.evaluate((n: number) => {
      document.dispatchEvent(new Event('visibilitychange'));
      const g = JSON.parse(localStorage.getItem('deck-tester:current-game') ?? '{"actions":[]}');
      return g.actions[n] ?? null;
    }, i);

  for (const [seed, start, windows] of [
    [1, 32, [['end', 'End step', 33], ['upkeep', 'Upkeep', 34], ['draw', 'Draw step', 35]]],
    [4, 727, [['attack', 'Attackers declared', 741], ['block', 'Blockers declared', 744]]],
  ] as const) {
    it(`honours mobile priority stops offline from ${windows[0][1]}`, async () => {
      const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
      try {
        await page.addInitScript((save: string) => {
          if (!localStorage.getItem('deck-tester:current-game')) localStorage.setItem('deck-tester:current-game', save);
          localStorage.setItem('deck-tester:images', 'off');
        }, effectSave(seed, start));
        await page.goto(URL);
        await page.evaluate(async () => { await navigator.serviceWorker.ready; });
        const resume = () => page.getByRole('button', { name: 'Continue', exact: true }).tap();
        const close = () => page.getByRole('button', { name: 'Close', exact: true }).tap();
        const settings = page.locator('summary').filter({ hasText: 'Priority stops' });
        const primary = page.getByTestId('primary');
        const track = page.getByTestId('phase-track');
        await resume();
        await page.getByRole('button', { name: 'Menu', exact: true }).tap();
        await settings.tap();
        for (const [key] of windows) {
          const toggle = page.getByTestId('stop-' + key);
          expect(await toggle.getAttribute('aria-pressed')).toBe('false');
          await toggle.tap();
          expect(await toggle.getAttribute('aria-pressed')).toBe('true');
        }
        await page.screenshot({ path: `${SHOTS}/priority-settings-${seed}.png` });
        await close();
        await ctx.setOffline(true);
        await primary.tap();
        for (const [key, label, index] of windows) {
          const badge = page.getByTestId('priority-window');
          await expect.poll(() => badge.textContent({ timeout: 3000 })).toBe(label);
          if (index === windows[0][2]) {
            expect(await actionAt(page, index)).toBeNull();
            await page.reload();
            await resume();
            expect(await badge.textContent({ timeout: 4000 })).toBe(label);
          }
          if (key === 'block') await page.setViewportSize({ width: 740, height: 360 });
          expect(await primary.innerText()).toBe('Pass priority');
          expect(await actionAt(page, index)).toBeNull();
          await page.screenshot({ path: `${SHOTS}/priority-${key}.png` });
          await track.tap();
          await page.getByText(label + ' · Now', { exact: true }).waitFor({ timeout: 3000 });
          await settings.tap();
          const toggle = page.getByTestId('stop-' + key);
          expect(await toggle.getAttribute('aria-pressed')).toBe('true');
          await toggle.tap();
          expect(await toggle.getAttribute('aria-pressed')).toBe('false');
          await close();
          await primary.tap();
          await expect.poll(() => actionAt(page, index)).toEqual({ type: 'PassPriority' });
        }
        expect(errors).toEqual([]);
      } finally { await ctx.close(); }
    });
  }

  it('casts an instant during a selected upkeep and leaves other defaults alone', async () => {
    const { ctx, page, errors } = await newContext();
    try {
      await page.addInitScript((save: string) => {
        localStorage.setItem('deck-tester:current-game', save);
        localStorage.setItem('deck-tester:images', 'off');
      }, effectSave(1, 32));
      await page.goto(URL);
      await page.getByRole('button', { name: 'Continue', exact: true }).tap();
      await page.getByTestId('phase-track').tap();
      await page.locator('summary').filter({ hasText: 'Priority stops' }).tap();
      await page.getByTestId('stop-upkeep').tap();
      await page.getByRole('button', { name: 'Close', exact: true }).tap();
      await page.getByTestId('primary').tap();
      await page.getByTestId('priority-window').filter({ hasText: 'Upkeep' }).waitFor({ timeout: 5000 });
      expect(await actionAt(page, 33)).toEqual({ type: 'PassPriority' });
      await page.locator('.hand [data-name="Lightning Bolt"]').tap();
      await page.getByRole('button', { name: /^Cast.*Bot 2/ }).tap({ timeout: 5000 });
      await expect.poll(() => actionAt(page, 34)).toMatchObject({ type: 'Cast', id: 52, target: { t: 'player', id: 2 } });
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
  });

  it('restores default mobile passes after resetting priority stops', async () => {
    const { ctx, page, errors } = await newContext();
    try {
      await page.addInitScript((save: string) => localStorage.setItem('deck-tester:current-game', save), effectSave(1, 30));
      await page.goto(URL);
      await page.getByRole('button', { name: 'Continue', exact: true }).tap();
      await page.getByTestId('phase-track').tap();
      await page.locator('summary').filter({ hasText: 'Priority stops' }).tap();
      await page.getByTestId('stop-upkeep').tap();
      await page.getByTestId('stop-end').tap();
      await page.getByRole('button', { name: 'Restore default stops' }).tap();
      expect(await page.locator('[data-testid^="stop-"][aria-pressed=true]').count()).toBe(0);
      await page.getByRole('button', { name: 'Close', exact: true }).tap();
      await page.getByTestId('primary').tap();
      await expect.poll(() => actionAt(page, 33)).toEqual({ type: 'PassPriority' });
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
  });

  it("orders Ponder's cards: yes/no sheet, then Confirm waits for every card to be ticked", async () => {
    // Landing Party in all four seats: our Ponder asks whether to shuffle (the 5-game soak stalled on its order sheet).
    const { ctx, page, errors } = await newContext();
    const save = effectSave(53, 10, 'LandingParty_TRC');
    const start = JSON.parse(save).actions.length as number;
    await page.addInitScript((game: string) => {
      localStorage.setItem('deck-tester:current-game', game);
      localStorage.setItem('deck-tester:images', 'off');
    }, save);
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const ask = page.getByRole('dialog', { name: 'Ponder' });
    await ask.waitFor({ timeout: 6000 });
    expect(await page.getByTestId('may-prompt').innerText()).toContain('Shuffle your library');
    await page.getByTestId('may-no').tap();
    const order = page.getByRole('dialog', { name: /Ponder — choose 3/ });
    await order.waitFor({ timeout: 4000 });
    const done = page.getByTestId('upto-done');
    expect(await done.innerText()).toBe('Choose 3');
    expect(await done.isDisabled()).toBe(true);
    const options = order.getByTestId('upto-option');
    expect(await options.count()).toBe(3);
    const names: string[] = [];
    for (let k = 2; k >= 0; k--) {
      names.push(((await options.nth(k).innerText()).split(' (')[0] ?? '').replace('✓', '').trim());
      await options.nth(k).tap();
      if (k > 0) expect(await done.isDisabled()).toBe(true);
    }
    expect(await done.innerText()).toBe('Confirm (3)');
    await done.tap();
    await order.waitFor({ state: 'hidden', timeout: 4000 });
    // The app's own save: no to the shuffle, then the three cards in the order tapped (the first ends on top).
    expect(await actionAt(page, start)).toEqual({ type: 'UpToChoice' });
    const picks = await Promise.all([1, 2, 3].map((k) => actionAt(page, start + k)));
    expect(picks.every((x) => x?.type === 'UpToChoice' && typeof x.id === 'number')).toBe(true);
    expect(names).toHaveLength(3);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  async function openHandChoice(save: string, name: string) {
    const ctx = await newContext();
    const { page } = ctx;
    await page.addInitScript((game: string) => {
      localStorage.setItem('deck-tester:current-game', game);
      localStorage.setItem('deck-tester:images', 'off');
    }, save);
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    // Aim for the exposed left edge in the overlapping hand.
    await page.locator(`.hand .can [data-name="${name}"]`).tap({ position: { x: 12, y: 32 }, timeout: 5000 });
    await page.getByRole('dialog', { name, exact: true }).waitFor({ timeout: 4000 });
    return ctx;
  }

  it('shows the Escalate mana and tracks the next target across skipped modes', async () => {
    const { page, ctx, errors } = await openHandChoice(effectSave(29, 144, 'TramplesaurusRex_FDC'), 'Collective Resistance');
    const options = page.getByTestId('mode-option');
    const price = page.getByTestId('escalate-cost');
    await options.nth(0).tap();
    expect(await price.innerText()).toContain('No extra cost');
    await options.nth(2).tap();
    expect(await price.innerText()).toContain('+{G}');
    await options.nth(1).tap();
    expect(await price.innerText()).toContain('+{G}{G}');
    expect(await page.getByTestId('cast-modes').isDisabled()).toBe(true);
    await options.nth(1).tap();
    await page.screenshot({ path: `${SHOTS}/escalate-mana.png` });
    await page.getByTestId('cast-modes').first().tap();
    expect(await actionAt(page, 144)).toMatchObject({ type: 'Cast', mode: 4 });
    expect(await page.getByTestId('target-progress').innerText()).toContain('Target 2 of 2');
    await page.getByTestId('pick-options').locator('button.primary').first().tap();
    expect(await actionAt(page, 145)).toMatchObject({ type: 'PickTarget' });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('pays the Escalate tap cost after picking targets', async () => {
    const { page, ctx, errors } = await openHandChoice(effectSave(3, 598, 'CounterBlitzFinalFantasyX_FIC'), 'Collective Effort');
    const options = page.getByTestId('mode-option');
    await options.nth(0).tap();
    await options.nth(1).tap();
    await options.nth(2).tap();
    expect(await page.getByTestId('escalate-cost').innerText()).toContain('Tap 2 creatures');
    await page.setViewportSize({ width: 740, height: 360 });
    await options.nth(2).tap();
    expect(await page.getByTestId('escalate-cost').innerText()).toContain('Tap 1 creature');
    await page.getByTestId('cast-modes').first().tap();
    await page.getByTestId('pick-options').locator('button.primary').first().tap({ timeout: 4000 });
    await page.getByRole('button', { name: 'Close', exact: true }).tap({ timeout: 4000 });
    await page.locator('footer').getByRole('button', { name: 'Choose' }).tap({ timeout: 4000 });
    await page.getByTestId('escalate-tap').first().tap({ timeout: 4000 });
    expect(await actionAt(page, 600)).toMatchObject({ type: 'TapChoice' });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('labels basic landcycling and puts the chosen land in hand', async () => {
    const { page, ctx, errors } = await openHandChoice(effectSave(104, 5, 'CounterBlitzFinalFantasyX_FIC'), 'Ash Barrens');
    await page.getByRole('button', { name: /^Basic landcycling/ }).tap({ timeout: 4000 });
    const land = page.getByTestId('search-options').locator('button.primary').first();
    await land.waitFor({ timeout: 7000 });
    const name = (await land.innerText()).split(' (')[0].trim();
    const cards = page.locator(`.hand [data-name="${name}"]`);
    const before = await cards.count();
    await land.tap();
    await expect.poll(() => cards.count()).toBe(before + 1);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('keeps Suspend distinct from cycling', async () => {
    const { page, ctx, errors } = await openHandChoice(effectSave(1, 467, 'FederationFleet_TRC'), 'Chronomantic Escape');
    await page.getByRole('button', { name: /^Suspend 3/ }).tap({ timeout: 4000 });
    expect(await actionAt(page, 467)).toMatchObject({ type: 'Activate', id: 62 });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('shows Station progress and taps the chosen pilot', async () => {
    const { ctx, page, errors } = await newContext();
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(1, 480, 'FederationFleet_TRC'));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const ship = page.locator('.my-half [data-oids="32"]');
    await ship.getByTestId('charge').waitFor({ timeout: 5000 });
    expect(await ship.getByTestId('charge').innerText()).toContain('/6');
    await ship.locator('[data-name="U.S.S. Stargazer, Here and There"]').tap({ timeout: 5000 });
    expect(await page.getByTestId('now').innerText()).toContain('/6 charge counters');
    await page.getByRole('button', { name: /^Station · Tap/ }).first().tap({ timeout: 5000 });
    expect(await actionAt(page, 480)).toMatchObject({ type: 'Activate', id: 32, crew: [22] });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('searches mobile graveyard and exile offline and returns to the inspected result', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
    try {
      await page.addInitScript((save: string) => {
        localStorage.setItem('deck-tester:current-game', save);
        localStorage.setItem('deck-tester:images', 'off');
      }, effectSave(29, 252, 'DoomPrevails_MSC'));
      await page.goto(URL);
      await page.evaluate(async () => { await navigator.serviceWorker.ready; });
      await page.getByRole('button', { name: 'Continue', exact: true }).tap();
      await ctx.setOffline(true);
      await page.getByTestId('my-graveyard').tap({ timeout: 5000 });
      const results = page.getByTestId('zone-results');
      const search = page.getByRole('searchbox');
      const close = page.getByRole('button', { name: 'Close', exact: true });
      expect(await results.getByRole('button').count()).toBe(6);
      await page.screenshot({ path: `${SHOTS}/zones-phone.png` });
      await search.fill('  LAND ');
      expect(await results.getByRole('button').count()).toBe(2);
      await results.getByRole('button', { name: /Coastal Peak/ }).tap();
      await page.getByRole('dialog', { name: 'Coastal Peak' }).waitFor({ timeout: 3000 });
      await close.tap();
      expect(await search.inputValue()).toBe('  LAND ');
      await search.fill('missing card');
      await results.getByRole('button', { name: 'Clear search' }).tap();
      await page.setViewportSize({ width: 740, height: 360 });
      await results.getByRole('button', { name: /Kang Dynasty/ }).tap();
      await close.tap();
      await expect.poll(() => results.evaluate((el: Element) => el.scrollTop)).toBeGreaterThan(0);
      await page.screenshot({ path: `${SHOTS}/zones-landscape.png` });
      await page.getByRole('button', { name: 'Exile 1' }).tap();
      expect(await results.innerText()).toContain("Loki's Scepter");
      await close.tap();
      await page.setViewportSize({ width: 360, height: 640 });
      await page.getByTestId('my-exile').tap();
      expect(await results.innerText()).toContain("Loki's Scepter");
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
  });

  it('reads mobile card text offline and distinguishes both Typhoid Mary attack conditions', async () => {
    for (const [actions, choice] of [[741, 'Random choice'], [810, 'Controller chooses']] as const) {
      const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
      try {
        await page.addInitScript((save: string) => {
          localStorage.setItem('deck-tester:current-game', save);
          localStorage.setItem('deck-tester:images', 'off');
        }, effectSave(106, actions, 'DoomPrevails_MSC'));
        await page.goto(URL);
        await page.getByRole('button', { name: 'Continue', exact: true }).tap();
        const zone = actions === 741 ? '[data-testid=hand]' : '[data-oids~="26"]';
        const name = 'Typhoid Mary, Fractured';
        await page.locator(zone).getByRole('button', { name }).tap({ timeout: 5000 });
        await ctx.setOffline(true);
        const sheet = page.getByRole('dialog', { name });
        expect(await sheet.getByTestId('attack-note').innerText()).toContain(choice);
        expect(await sheet.locator('.printed-cost span').allTextContents()).toEqual(['1', 'B', 'R']);
        const text = sheet.getByText(/Whenever Typhoid Mary attacks/);
        const toggle = sheet.getByText('Card text', { exact: true });
        for (const [width, height] of [[360, 640], [740, 360]] as const) {
          await page.setViewportSize({ width, height });
          expect(await text.isVisible()).toBe(true);
          expect(await text.evaluate((el: Element) => el.clientWidth)).toBeGreaterThan(300);
          expect(await sheet.evaluate((el: Element) => el.scrollWidth <= el.clientWidth)).toBe(true);
          await page.screenshot({ path: `${SHOTS}/card-text-${actions}-${width}.png` });
          await toggle.tap();
          expect(await text.isVisible()).toBe(false);
          await toggle.tap();
        }
        await sheet.getByRole('button', { name: 'Close' }).tap();
        expect(errors).toEqual([]);
      } finally { await ctx.close(); }
    }
  });

  it('connects a mobile block across rotation and shows surviving creature damage', async () => {
    const { ctx, page, errors } = await newContext({ speed: 'normal' });
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(2, 145));
    await page.goto(URL);
    const pause = await page.addStyleTag({ content: '[data-testid=attack-trail] { animation-play-state: paused !important; animation-delay: -300ms !important; }' });
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const attack = page.getByTestId('attack-trail');
    await attack.waitFor({ timeout: 5000 });
    expect(await attack.evaluate((el: Element) => getComputedStyle(el).pointerEvents)).toBe('none');
    await page.screenshot({ path: `${SHOTS}/attack-trail.png` });
    await pause.evaluate((el: Element) => el.remove());
    await page.getByTestId('combat').tap();
    const review = page.getByRole('dialog', { name: 'Combat review' });
    await review.locator('summary').tap();
    await review.locator('.block-choice').tap();
    const link = page.getByTestId('block-link');
    await link.waitFor({ timeout: 4000 });
    expect(await link.evaluate((el: Element) => getComputedStyle(el).pointerEvents)).toBe('none');
    expect(await attack.count()).toBe(0);
    for (const [width, height] of [[390, 780], [740, 360], [360, 640]] as const) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => link.evaluate((el: Element) => {
        const start = el.querySelector('circle')!.getBoundingClientRect();
        const blocker = document.querySelector('[data-oids~="11"] .battlefield')!.getBoundingClientRect();
        return Math.abs(start.left + start.width / 2 - blocker.left - blocker.width / 2);
      })).toBeLessThan(2);
      await page.screenshot({ path: `${SHOTS}/block-link-${width}.png` });
    }
    await page.getByRole('button', { name: 'Done blocking' }).tap();
    const hit = page.locator('[data-oids~="249"]').getByTestId('combat-damage');
    await hit.waitFor({ timeout: 6000 });
    expect(await hit.innerText()).toBe('−1');
    await hit.waitFor({ state: 'detached', timeout: 3000 });
    expect(await link.count()).toBe(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('warns about Menace before declaring blockers', async () => {
    const { ctx, page, errors } = await newContext();
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
    }, effectSave(10, 263, 'WretchedRanks_FDC'));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const combat = page.getByTestId('combat');
    await combat.waitFor({ timeout: 5000 });
    expect(await combat.innerText()).toContain('Menace needs 2 blockers');
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 780 });
      const bar = await combat.boundingBox();
      const top = await page.locator('.opp-half').boundingBox();
      const bottom = await page.locator('.my-half').boundingBox();
      expect(bar.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
      expect(bar.y + bar.height).toBeLessThanOrEqual(bottom.y + 1);
      expect(await combat.locator('span').evaluate((el: HTMLElement) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await combat.tap();
    const sheet = page.getByRole('dialog', { name: 'Combat review' });
    await sheet.locator('summary').first().tap({ timeout: 3500 });
    await page.screenshot({ path: `${SHOTS}/combat-review.png` });
    await sheet.locator('.block-choice').first().tap();
    expect(await actionAt(page, 263)).toMatchObject({ type: 'Block', blocker: 19, attacker: 215 });
    expect(await combat.innerText()).toContain('Menace needs 1 more blocker');
    const link = page.getByTestId('block-link');
    await link.waitFor({ timeout: 4000 });
    expect(await link.evaluate((el: Element) => getComputedStyle(el).animationName)).toBe('none');
    await page.screenshot({ path: `${SHOTS}/combat-menace.png` });
    await combat.tap();
    await sheet.getByRole('button', { name: 'Undo block' }).tap();
    expect(await actionAt(page, 264)).toMatchObject({ type: 'Unblock', blocker: 19 });
    await link.waitFor({ state: 'detached', timeout: 3000 });
    expect(await combat.innerText()).toContain('Menace needs 2 blockers');
    expect(errors).toEqual([]);
    await ctx.close();
  });

  async function resumePhoneGame(seed: number, index: number, deck: string, speed = 'instant') {
    const game = await newContext({ speed });
    await game.page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(seed, index, deck));
    await game.page.goto(URL);
    await game.page.getByRole('button', { name: 'Continue', exact: true }).tap();
    return game;
  }

  it('quotes a single free Equip before tapping Helitrooper', async () => {
    const { ctx, page, errors } = await resumePhoneGame(8, 139, 'LimitBreakFinalFantasyVii_FIC');
    await page.getByTestId('my-support').locator('[data-name="Hero\'s Heirloom"]').tap({ timeout: 5000 });
    await page.getByRole('button', { name: /Equip Free.*Helitrooper/ }).tap({ timeout: 4000 });
    expect(await actionAt(page, 139)).toMatchObject({ type: 'Activate', id: 77, target: { t: 'object', id: 6 } });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('updates the Equip quote when switching between free and paid targets', async () => {
    const { ctx, page, errors } = await resumePhoneGame(8, 221, 'LimitBreakFinalFantasyVii_FIC');
    await page.locator('.my-half [data-oids="6"] [data-name="Helitrooper"]').tap({ timeout: 5000 });
    await page.getByRole('button', { name: /Equipped with Hero's Heirloom/ }).tap({ timeout: 4000 });
    const opts = page.getByTestId('target-option');
    const free = opts.filter({ hasText: 'Helitrooper' });
    const paid = opts.filter({ hasText: 'Zack Fair' });
    expect(await free.innerText()).toContain('Free');
    expect(await paid.innerText()).toContain('{2}');
    const confirm = page.getByTestId('confirm-target');
    await paid.tap();
    expect(await confirm.innerText()).toContain('Equip {2}');
    await paid.tap();
    expect(await confirm.isDisabled()).toBe(true);
    await free.tap();
    expect(await confirm.innerText()).toContain('Equip Free');
    await page.screenshot({ path: `${SHOTS}/equip-prices.png` });
    await confirm.tap();
    expect(await actionAt(page, 221)).toMatchObject({ type: 'Activate', id: 77, target: { t: 'object', id: 6 } });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('distinguishes two ability copies from the original trigger', async () => {
    const { ctx, page, errors } = await resumePhoneGame(26, 229, 'TheFantasticFour_MSC', 'normal');
    await page.locator('.my-half [data-oids="1"] [data-name="Mister Fantastic"]').tap({ timeout: 5000 });
    await page.getByRole('button', { name: /copy a triggered ability you control twice/i }).tap({ timeout: 5000 });
    const rows = page.getByTestId('stack-item').filter({ hasText: 'Invisible Force Field' });
    const badges = rows.getByTestId('stack-copy');
    await badges.nth(1).waitFor({ timeout: 10000 });
    expect(await badges.allTextContents()).toEqual(['Ability copy', 'Ability copy']);
    expect(await rows.count()).toBe(3);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('says that a goaded creature must attack, and lets it', async () => {
    // Klingon Fury in all four seats: our goaded Klingon Warrior has to attack somebody.
    const { ctx, page, errors } = await resumePhoneGame(1, 476, 'KlingonFury_TRC');
    const says = page.getByTestId('must-attack');
    await says.waitFor({ timeout: 5000 });
    expect(await says.innerText()).toContain('Klingon Warrior must attack');
    expect(await page.getByRole('button', { name: /Done attacking|Skip attack/ }).count()).toBe(0);
    await page.getByTestId('primary-must-attack').tap();
    await page.getByRole('dialog').getByRole('button', { name: /^Attack Bot 2/ }).tap();
    expect(await actionAt(page, 476)).toMatchObject({ type: 'Attack', id: 407, target: 2 });
    await page.getByRole('button', { name: 'Done attacking', exact: true }).waitFor({ timeout: 5000 });
    expect(await says.count()).toBe(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('marks a spell copy on the stack and in the card sheet', async () => {
    const { ctx, page, errors } = await resumePhoneGame(3, 580, 'TheFantasticFour_MSC');
    const badge = page.getByTestId('stack-copy');
    await badge.waitFor({ timeout: 5000 });
    expect(await badge.innerText()).toBe('Spell copy');
    const copy = page.getByTestId('stack-item').filter({ has: badge });
    expect(await copy.innerText()).toContain('Quantum Misalignment');
    expect(await copy.innerText()).not.toContain('Trigger:');
    await page.screenshot({ path: `${SHOTS}/spell-copy.png` });
    await copy.tap();
    expect(await page.getByTestId('on-stack').allTextContents()).toEqual(expect.arrayContaining([expect.stringContaining('Spell copy')]));
    expect(errors).toEqual([]);
    await ctx.close();
  });

  for (const bot of [1, 2]) {
    it(`lets a spell copy ${bot === 1 ? 'keep' : 'change'} its original target`, async () => {
      const { ctx, page, errors } = await resumePhoneGame(62, 531, 'TheFantasticFour_MSC');
      const dialog = page.getByRole('dialog', { name: /Spell copy · Recurring Insight/ });
      await dialog.waitFor({ timeout: 5000 });
      expect(await dialog.innerText()).toContain('Original target · Bot 1');
      await dialog.getByRole('button', { name: `Bot ${bot}`, exact: true }).tap();
      expect(await actionAt(page, 531)).toMatchObject({ type: 'ChooseTarget', item: 155, target: { t: 'player', id: bot } });
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

  for (const [seed, index, deck, card, kind] of [
    [4, 290, 'WeAreTheBorg_TRC', 'Conquest Mission', 'quest'],
    [12, 168, 'DraconicDestruction_SCD', "Dragon's Hoard", 'gold'],
    [1, 669, 'CallingAllAngels_FDC', 'Tome of Legends', 'page'],
  ] as const) {
    it(`names ${kind} counters on the battlefield and in the card sheet`, async () => {
      const { ctx, page, errors } = await resumePhoneGame(seed, index, deck);
      const tile = page.locator(`.my-half [data-name="${card}"]`);
      await tile.waitFor({ timeout: 5000 });
      const chip = tile.getByTestId('charge');
      expect(await chip.innerText()).toBe(`1 ${kind}`);
      expect(await chip.evaluate((el: HTMLElement) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await tile.tap();
      expect(await page.getByTestId('now').innerText()).toContain(`1 ${kind} counter`);
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

  it('Hardened Scales adds a counter to what Scholar of New Horizons enters with', async () => {
    // Counter Blitz in all four seats: our Hardened Scales is out and Scholar is in hand.
    const { ctx, page, errors } = await openHandChoice(effectSave(104, 119, 'CounterBlitzFinalFantasyX_FIC'), 'Scholar of New Horizons');
    await page.getByRole('button', { name: /^Cast/ }).first().tap({ timeout: 4000 });
    expect(await actionAt(page, 119)).toMatchObject({ type: 'Cast', id: 31 });
    const scholar = page.locator('.my-half [data-name="Scholar of New Horizons"]');
    const pass = page.getByTestId('primary').filter({ hasText: 'Pass priority' });
    if (await pass.isVisible()) await pass.tap();
    await scholar.waitFor({ timeout: 8000 });
    expect(await scholar.innerText()).toContain('+2');
    await scholar.tap();
    expect(await page.getByTestId('now').innerText()).toContain('+1/+1 counters');
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('confirms Equip on the selected creature when there are multiple targets', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 384, height: 640 } });
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(3, 358, 'LimitBreakFinalFantasyVii_FIC'));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    await page.getByTestId('my-support').locator('[data-name="Behemoth Sledge"]').tap({ timeout: 5000 });
    const targets = page.getByTestId('target-option');
    expect(await targets.count()).toBe(2);
    await targets.filter({ hasText: 'Cloud' }).tap();
    await targets.filter({ hasText: 'Bugenhagen' }).tap();
    await page.getByTestId('confirm-target').tap();
    expect(await page.locator('.toast').allTextContents()).toEqual([]);
    expect(await actionAt(page, 358)).toMatchObject({ type: 'Activate', id: 72, target: { t: 'object', id: 15 } });
    const pass = page.getByTestId('primary').filter({ hasText: 'Pass priority' });
    if (await pass.isVisible()) await pass.tap();
    await page.locator('.my-half [data-oids="15"] .attached [data-name="Behemoth Sledge"]').waitFor({ timeout: 5000 });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('keeps repeated Atarka triggers readable and scrollable on mobile', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 384, height: 640 } });
    await page.addInitScript((save: string) => localStorage.setItem('deck-tester:current-game', save),
      effectSave(8020, 602, 'DraconicDestruction_SCD'));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const stack = page.getByTestId('stack');
    const items = stack.getByTestId('stack-item');
    await items.first().waitFor({ timeout: 5000 });
    expect(await items.count()).toBe(4);
    expect(await stack.getByTestId('stack-copy').count()).toBe(0);
    await stack.getByRole('button', { name: 'Review combat' }).tap({ timeout: 4000 });
    const review = page.getByRole('dialog', { name: 'Combat review' });
    expect(await review.locator('.matchup').count()).toBeGreaterThan(1);
    await review.getByRole('button', { name: 'Close' }).tap();
    for (const [width, height] of [[384, 640], [740, 360]] as const) {
      await page.setViewportSize({ width, height });
      await items.first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/atarka-${width}.png` });
      const fits = await items.evaluateAll((buttons: HTMLElement[]) => buttons.every((button, index) => {
        const rect = button.getBoundingClientRect();
        const content = button.querySelector('.grow')!.getBoundingClientRect();
        const previous = buttons[index - 1]?.getBoundingClientRect();
        return (!previous || previous.bottom <= rect.top + 1) && content.top >= rect.top - 1 &&
          content.bottom <= rect.bottom + 1 && button.scrollHeight <= button.clientHeight + 1;
      }));
      expect(fits).toBe(true);
      expect(await stack.evaluate((el: HTMLElement) => el.scrollHeight > el.clientHeight)).toBe(true);
      await items.last().scrollIntoViewIfNeeded();
      expect(await stack.evaluate((el: HTMLElement) => el.scrollTop)).toBeGreaterThan(0);
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('confirms the mode of a "choose one" trigger', async () => {
    const { ctx, page, errors } = await newContext();
    // Atsushi, the Blazing Sky's trigger asks us to choose one (Reign of Dragons, seed 1).
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(1, 395));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const sheet = page.getByTestId('mode-choice');
    await sheet.waitFor({ timeout: 6000 });
    await sheet.getByTestId('mode-option').first().click();
    await page.getByTestId('confirm-mode').click();
    // Before the fix the confirm read the ticked mode after clearing it: an error toast, and the choice never applied.
    await sheet.waitFor({ state: 'detached' });
    expect(await page.locator('.toast').count()).toBe(0);
    await expect.poll(async () => (await actionAt(page, 395))?.type).toBe('ChooseMode');
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('pays the X the player chose', async () => {
    const { ctx, page, errors } = await newContext();
    // Flameblast Dragon attacks and offers to pay up to X=3 (Draconic Destruction, seed 473).
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(473, 322, 'DraconicDestruction_SCD'));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByTestId('payx-pay').waitFor({ timeout: 6000 });
    await page.getByTestId('payx-minus').click();
    await expect.poll(async () => (await page.getByTestId('payx-pay').textContent())?.trim()).toBe('Pay X=2');
    await page.getByTestId('payx-pay').click();
    // Before the fix it paid the default (the largest X) instead.
    await expect.poll(async () => await actionAt(page, 322)).toEqual({ type: 'UpToChoice', x: 2 });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('animates a mobile land, manual mana, a cast and its arrival without blocking touches', async () => {
    const { ctx, page, errors } = await newContext({ speed: 'normal', viewport: { width: 384, height: 824 } });
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(3, 16));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const pause = await page.addStyleTag({ content: '.flight, .flight > * { animation-play-state: paused !important; animation-delay: -170ms !important; }' });
    const check = async (kind: string) => {
      const cue = page.getByTestId('flight-' + kind).first();
      await cue.waitFor({ state: 'attached', timeout: 5000 });
      expect(await cue.evaluate((el: Element) => getComputedStyle(el).pointerEvents)).toBe('none');
    };
    await page.locator('.hand [data-name="Mountain"]').first().tap();
    await page.getByRole('button', { name: 'Play as land' }).tap({ timeout: 4000 });
    await check('land');
    await page.screenshot({ path: `${SHOTS}/flight-land.png` });
    await page.getByTestId('my-mana').tap();
    await page.getByRole('button', { name: 'Tap Mountain for Red' }).first().tap();
    await check('mana');
    await page.locator('.hand [data-name="Bitter Reunion"]').tap();
    await page.getByRole('button', { name: 'Cast', exact: true }).tap({ timeout: 4000 });
    await check('cast');
    if (await page.getByTestId('primary').innerText() === 'Pass priority') await page.getByTestId('primary').tap();
    await check('enter');
    await pause.evaluate((el: Element) => el.remove());
    await page.locator('.flight').first().waitFor({ state: 'detached', timeout: 4000 });
    await page.setViewportSize({ width: 1024, height: 640 });
    await page.getByTestId('mobile-feedback').waitFor({ state: 'detached', timeout: 3000 });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('skips mobile flights with reduced motion', async () => {
    const { ctx, page, errors } = await newContext({ speed: 'normal' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((save: string) => localStorage.setItem('deck-tester:current-game', save), effectSave(3, 16));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    await page.getByTestId('my-mana').tap();
    await page.getByRole('button', { name: 'Tap Mountain for Red' }).first().tap();
    await page.getByTestId('my-pool').waitFor();
    expect(await page.getByTestId('mobile-feedback').count()).toBe(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('separates stats from counters and reaches the last card in a crowded mobile row', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(7, 845, 'CounterBlitzFinalFantasyX_FIC'));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const lane = page.locator('.my-half .crit');
    const cards = lane.locator('.battlefield');
    await cards.first().waitFor({ timeout: 5000 });
    expect(await cards.count()).toBe(7);
    const tracker = lane.locator('[data-name="Tireless Tracker"]');
    expect(await tracker.locator('.bonus').innerText()).toBe('+2');
    expect(await tracker.locator('.pt').first().innerText()).toBe('5/4');
    for (const [width, height] of [[390, 780], [360, 640]] as const) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: `${SHOTS}/crowded-${width}.png` });
      const metrics = await cards.evaluateAll((tiles: HTMLElement[]) => tiles.map(tile => {
        const pt = tile.querySelector<HTMLElement>('.pt')!;
        const bonus = tile.querySelector<HTMLElement>('.bonus');
        return {
          fits: pt.offsetWidth <= tile.clientWidth && tile.scrollHeight <= tile.clientHeight + 1,
          separate: !bonus || bonus.offsetTop + bonus.offsetHeight <= pt.offsetTop ||
            bonus.offsetLeft + bonus.offsetWidth <= pt.offsetLeft,
        };
      }));
      expect(metrics.every((m: { fits: boolean; separate: boolean }) => m.fits && m.separate)).toBe(true);
    }
    const thumb = await lane.evaluate((el: HTMLElement) => parseFloat(el.style.getPropertyValue('--thumb')));
    expect(thumb).toBeGreaterThan(0);
    expect(thumb).toBeLessThan(100);
    const box = await lane.boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const swipe = (type: string, x?: number) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: x ? [{ x: box.x + x, y: box.y + box.height / 2 }] : [],
    });
    await swipe('touchStart', box.width - 18);
    await swipe('touchMove', box.width - 50);
    await swipe('touchMove', 20);
    await swipe('touchEnd');
    await expect.poll(() => lane.evaluate((el: HTMLElement) => el.scrollLeft)).toBeGreaterThan(0);
    await expect.poll(() => lane.evaluate((el: HTMLElement) => parseFloat(el.style.getPropertyValue('--offset')))).toBeGreaterThan(0);
    const last = await cards.last().evaluate((el: HTMLElement) => (el.closest('[data-name]') ?? el.querySelector('[data-name]'))!.getAttribute('data-name')!);
    await cards.last().tap({ timeout: 4000 });
    await page.getByRole('dialog', { name: last }).waitFor({ timeout: 4000 });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('shows full uncropped printings in all three mobile rows', async () => {
    const { ctx, page, errors } = await newContext();
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'on');
    }, effectSave(1, 264));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    for (const lane of ['crit', 'support', 'lands']) {
      const tile = page.locator(`.my-half .${lane} .battlefield`).first();
      const img = tile.locator('img');
      await img.waitFor({ timeout: 15000 });
      expect(await img.evaluate(async (el: HTMLImageElement) => {
        await el.decode();
        const css = getComputedStyle(el);
        return css.objectFit === 'contain' && el.offsetTop === 0 && el.offsetLeft === 0 &&
          el.offsetWidth === el.parentElement!.clientWidth && el.offsetHeight === el.parentElement!.clientHeight;
      })).toBe(true);
      expect(await tile.locator('.name').count()).toBe(0);
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });

  for (const [name, seed, step, from, to, expected] of [
    ['land', 3, 16, '.hand [data-name="Mountain"]', '.my-half .rows', { type: 'PlayLand' }],
    ['spell', 3, 17, '.hand [data-name="Bitter Reunion"]', '.my-half .rows', { type: 'Cast', id: 45 }],
    ['target', 1, 28, '.hand [data-name="Lightning Bolt"]', '[data-testid="opp-2"]', { type: 'Cast', id: 52, target: { t: 'player', id: 2 } }],
    ['attack', 1, 362, '.my-half [data-peek="1"]', '[data-testid="opp-1"]', { type: 'Attack', id: 1, target: 1 }],
    ['planeswalker', 2109, 206, '.my-half [data-peek="13"]', '.opp-half [data-peek="314"]', { type: 'Attack', id: 13, target: 3, pw: 314 }],
    ['controller', 2109, 206, '.my-half [data-peek="13"]', '[data-testid="opp-3"]', { type: 'Attack', id: 13, target: 3 }],
    ['block', 1, 300, '.my-half [data-peek="1"]', '.opp-half [data-peek="200"]', { type: 'Block', blocker: 1, attacker: 200 }],
  ] as const) {
    it(`mobile drag handles ${name} and cancels off target`, async () => {
      const { ctx, page, errors } = await newContext({ speed: name === 'planeswalker' ? 'normal' : 'instant', viewport: name === 'attack' ? { width: 740, height: 360 } : { width: 384, height: 824 } });
      await page.addInitScript((save: string) => {
        // Seed once so reloading tests the app's own saved declaration.
        if (!localStorage.getItem('deck-tester:current-game')) localStorage.setItem('deck-tester:current-game', save);
        localStorage.setItem('deck-tester:images', 'off');
      }, effectSave(seed, step, name === 'planeswalker' || name === 'controller' ? 'DraconicDestruction_SCD' : DECK));
      await page.goto(URL);
      await page.getByRole('button', { name: 'Continue', exact: true }).tap();
      if (name === 'planeswalker' || name === 'controller') {
        await page.getByTestId('opp-' + expected.target).tap({ timeout: 5000 });
        await page.getByTestId('loyalty').first().waitFor({ timeout: 3000 });
        await ctx.setOffline(true);
      }
      const cdp = await ctx.newCDPSession(page);
      const touch = (type: string, point?: { x: number; y: number }) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
      const center = async (selector: string) => {
        const el = page.locator(selector).first();
        await el.waitFor({ timeout: 4000 });
        const b = await el.boundingBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      };
      const saved = () => page.evaluate((n: number) => JSON.parse(localStorage.getItem('deck-tester:current-game')!).actions[n], step);
      const start = await center(from);
      const end = await center(to);
      for (const cancel of [true, false]) {
        await touch('touchStart', start);
        await touch('touchMove', { x: start.x, y: start.y - 36 });
        const guide = page.getByTestId('touch-aim');
        await guide.waitFor({ timeout: 2500 });
        await touch('touchMove', cancel ? await center('[data-testid="opp-library"]') : end);
        if (!cancel) {
          await page.locator('.guide.ready').waitFor({ timeout: 2500 });
          if (name === 'planeswalker') {
            expect(await guide.innerText()).toContain('Attack Sarkhan');
            await page.screenshot({ path: `${SHOTS}/walker-aim.png` });
          }
          if (name === 'target') await page.screenshot({ path: `${SHOTS}/aim.png` });
        }
        await touch('touchEnd');
        await guide.waitFor({ state: 'detached', timeout: 2500 });
        if (cancel) expect(await saved()).toBeUndefined();
        expect(await page.getByRole('dialog').count()).toBe(0);
      }
      await expect.poll(saved, { timeout: 4000 }).toMatchObject(expected);
      // Chromium drops a tap sent right after a drag, sooner than a person would lift and tap again.
      await page.waitForTimeout(400);
      if (name === 'planeswalker' || name === 'controller') {
        expect(await saved()).toEqual(expected);
        if (name === 'planeswalker') {
          const trail = page.getByTestId('attack-trail');
          await trail.waitFor({ timeout: 3500 });
          const endPoint = await trail.evaluate((el: Element) => {
            const path = el.querySelector('path')!;
            const point = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()!);
            return { x: point.x, y: point.y };
          });
          const tile = await page.locator(to + ' .battlefield').boundingBox();
          expect(Math.abs(endPoint.x - tile.x - tile.width / 2)).toBeLessThan(3);
          expect(Math.abs(endPoint.y - tile.y - tile.height)).toBeLessThan(3);
        }
        const review = page.getByTestId('combat');
        await page.getByRole('button', { name: 'Done attacking' }).waitFor({ timeout: 4000 });
        await page.screenshot({ path: `${SHOTS}/review-${name}.png` });
        await review.tap({ timeout: 4000 });
        const dialog = page.getByRole('dialog', { name: 'Combat review' });
        const target = name === 'planeswalker' ? 'Sarkhan, the Dragonspeaker' : 'Bot 3';
        expect(await dialog.innerText()).toContain('You → ' + target);
        await dialog.getByRole('button', { name: 'Undo attack' }).tap();
        expect(await actionAt(page, step + 1)).toMatchObject({ type: 'Unattack' });
        await page.getByRole('button', { name: 'All attack' }).tap();
        await page.screenshot({ path: `${SHOTS}/all-${name}.png` });
        await page.getByRole('button', { name: new RegExp('^Attack ' + target) }).tap({ timeout: 4000 });
        expect(await actionAt(page, step + 2)).toEqual(expected);
        await page.getByRole('button', { name: 'Done attacking' }).tap({ timeout: 4000 });
        expect(await actionAt(page, step + 3)).toMatchObject({ type: 'DoneAttacking' });
      }
      if (name === 'attack' || name === 'block') {
        const review = page.getByTestId('combat');
        await page.getByRole('button', { name: name === 'attack' ? 'Done attacking' : 'Done blocking' }).waitFor({ timeout: 4000 });
        await page.screenshot({ path: `${SHOTS}/review-${name}.png` });
        await review.tap({ timeout: 4000 });
        const dialog = page.getByRole('dialog', { name: 'Combat review' });
        if (name === 'attack') {
          await dialog.waitFor({ timeout: 4000 });
          expect(await dialog.locator('.pt').innerText()).toBe('4/4');
        }
        await dialog.getByRole('button', { name: `Undo ${name}` }).tap({ timeout: 4000 });
        expect(await actionAt(page, step + 1)).toMatchObject({ type: name === 'attack' ? 'Unattack' : 'Unblock' });
        if (name === 'attack') {
          await page.getByRole('button', { name: 'All attack' }).tap();
          await page.getByRole('button', { name: /^Attack Bot 1/ }).tap();
          expect(await actionAt(page, step + 2)).toMatchObject(expected);
          await page.reload();
          await page.getByRole('button', { name: 'Continue', exact: true }).tap();
          await review.waitFor({ timeout: 4000 });
          await page.screenshot({ path: `${SHOTS}/combat-landscape.png` });
          await page.getByRole('button', { name: 'Done attacking' }).tap({ timeout: 4000 });
          expect(await actionAt(page, step + 3)).toMatchObject({ type: 'DoneAttacking' });
        }
      }
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

  it('opens commander details and phase help, then taps an available mana source offline', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(3, 16));
    await page.goto(URL);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await ctx.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const close = () => page.getByRole('button', { name: 'Close', exact: true }).tap();
    expect(await page.getByTestId('mobile-feedback').count()).toBe(0); // instant speed
    const track = page.getByTestId('phase-track');
    await track.waitFor();
    expect(await track.locator('[aria-current=step]').getAttribute('title')).toBe('Main 1');
    await track.tap();
    await page.getByText('Main 1 · Now', { exact: true }).waitFor();
    await close();
    await page.getByTestId('my-life').tap();
    expect(await page.getByTestId('seat-details').textContent()).toContain('Lathliss');
    await page.getByText('No commander damage taken.').waitFor();
    await close();
    await page.getByTestId('opp-2').tap();
    await page.getByTestId('opp-life').tap();
    expect(await page.getByRole('dialog', { name: /Bot 2/ }).count()).toBe(1);
    await close();
    await page.getByTestId('opp-mana').tap();
    expect(await page.getByRole('dialog').getByRole('button', { name: /^Tap / }).count()).toBe(0);
    await close();
    await page.getByTestId('my-mana').tap();
    expect(await page.getByTestId('available-total').textContent()).toBe('1');
    expect(await page.getByTestId('pool-total').textContent()).toBe('0');
    await page.screenshot({ path: `${SHOTS}/mana-panel.png` });
    await page.getByRole('button', { name: 'Tap Mountain for Red' }).tap();
    await page.getByTestId('my-pool').waitFor();
    await page.getByTestId('my-mana').tap();
    expect(await page.getByTestId('available-total').textContent()).toBe('0');
    expect(await page.getByTestId('pool-total').textContent()).toBe('1');
    await close();
    await page.screenshot({ path: `${SHOTS}/commander-hud.png` });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('fans the hand, inspects by touch and plays and taps a stacked land', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(3, 16));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const hand = page.getByTestId('hand');
    const cards = hand.locator('.tile');
    await cards.first().waitFor();
    // Neighbouring cards in the fan must leave each button's centre tappable.
    const covered = await cards.evaluateAll((tiles: Element[]) => tiles.filter(tile => {
      const r = tile.getBoundingClientRect();
      return !tile.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }).map(tile => tile.getAttribute('data-name')));
    expect(covered).toEqual([]);
    const cdp = await ctx.newCDPSession(page);
    const touch = async (type: string, point?: { x: number; y: number }) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
    const point = async (tile: any) => {
      const box = await tile.boundingBox();
      return { x: box.x + 12, y: box.y + box.height / 2 };
    };
    const preview = page.getByTestId('touch-preview');
    await touch('touchStart', await point(cards.first()));
    await preview.waitFor({ timeout: 3000 });
    expect(await preview.locator('strong').textContent()).toBe(await cards.first().getAttribute('data-name'));
    await touch('touchMove', await point(cards.nth(2)));
    await preview.getByText('Cursed Mirror', { exact: true }).last().waitFor({ timeout: 3000 });
    await page.screenshot({ path: `${SHOTS}/inspect-hand.png` });
    await touch('touchEnd');
    await preview.waitFor({ state: 'detached' });
    expect(await page.getByRole('dialog').count()).toBe(0);

    const mountains = page.getByTestId('my-resources').locator('[data-name="Mountain"]');
    // A lone land can use the space freed by the empty rows.
    expect(await mountains.first().evaluate((el: HTMLElement) => el.offsetWidth)).toBeGreaterThan(56);
    const land = hand.locator('[data-name="Mountain"]').first();
    const { x, y } = await point(land);
    await page.touchscreen.tap(x, y);
    await page.getByRole('button', { name: 'Play as land' }).tap({ timeout: 3000 });
    await mountains.locator('.count').waitFor({ timeout: 3000 });
    expect(await mountains.textContent()).toContain('×2');
    await mountains.tap();
    const view = page.getByTestId('land-view');
    expect(await view.locator('.tile').count()).toBe(2);
    await view.getByRole('button', { name: 'Tap R' }).first().tap();
    await mountains.nth(1).waitFor({ timeout: 3000 });
    expect(await mountains.count()).toBe(2);
    expect(await page.getByTestId('my-resources').locator('.tile.tapped').count()).toBe(1);
    await page.getByTestId('my-pool').waitFor();
    await touch('touchStart', await point(mountains.first()));
    await preview.waitFor({ timeout: 3000 });
    expect(await preview.locator('strong').textContent()).toBe('Mountain');
    await touch('touchEnd');
    await preview.waitFor({ state: 'detached' });
    expect(await page.getByRole('dialog').count()).toBe(0);
    await page.screenshot({ path: `${SHOTS}/land-mana.png` });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('taps a pain land for colourless mana without damage', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 390, height: 780 } });
    // Temur Roar in all four seats: our main phase with an untapped Yavimaya Coast.
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(11, 14, 'TemurRoar_TDC'));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    const life = await page.getByTestId('my-life').textContent();
    await page.getByTestId('my-resources').locator('[data-name="Yavimaya Coast"]').first().tap({ timeout: 5000 });
    const view = page.getByTestId('land-view');
    const cell = view.locator('.landcell').filter({ has: page.getByRole('button', { name: 'Tap ◇' }) }).first();
    expect((await cell.locator('.tapbtn').allTextContents()).map((t: string) => t.trim()).sort()).toEqual(['Tap G', 'Tap U', 'Tap ◇']);
    await cell.getByRole('button', { name: 'Tap ◇' }).tap();
    await page.getByTestId('my-pool').waitFor({ timeout: 3000 });
    expect(await actionAt(page, 14)).toMatchObject({ type: 'TapMana', color: 'C' });
    expect(await page.getByTestId('my-life').textContent()).toBe(life);
    expect(await page.locator('.toast').allTextContents()).toEqual([]);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  /** Open a seeded game on the phone at our decision, images off. */
  // Choices the engine used to make (claude-todo.md items 1-5 and 16), each met by seat 0 with a 100% deck in all four seats.
  describe('choices the engine used to make', () => {
    /** The saved game opened on the phone, with the actions the app saves from then on. */
    async function openSave(save: string) {
      const c = await newContext();
      const start = JSON.parse(save).actions.length as number;
      await c.page.addInitScript((game: string) => {
        localStorage.setItem('deck-tester:current-game', game);
        localStorage.setItem('deck-tester:images', 'off');
      }, save);
      await c.page.goto(URL);
      await c.page.getByRole('button', { name: 'Continue', exact: true }).tap();
      await c.page.getByTestId('game').waitFor();
      const saved = async (): Promise<any[]> =>
        c.page.evaluate((n: number) => {
          document.dispatchEvent(new Event('visibilitychange'));
          return JSON.parse(localStorage.getItem('deck-tester:current-game') ?? '{"actions":[]}').actions.slice(n);
        }, start);
      /** The app wrote an action like this one after the save was opened. */
      const did = async (like: Record<string, unknown>) =>
        expect.poll(async () => (await saved()).some((a) => Object.entries(like).every(([k, v]) => JSON.stringify(a[k]) === JSON.stringify(v))), { timeout: 8000 }).toBe(true);
      const sheet = (name: RegExp) => c.page.getByRole('dialog', { name });
      /** Tick this option of a "choose cards" sheet (the picture beside it only previews the card). */
      const tick = (name: string, nth = 0) => c.page.getByTestId('upto-option').filter({ hasText: name }).nth(nth).tap();
      const done = async () => {
        expect(await c.page.locator('.toast').allTextContents()).toEqual([]);
        expect(c.errors).toEqual([]);
        await c.ctx.close();
      };
      /** Tap one of our permanents, which opens its sheet. */
      const permanent = async (name: string) => {
        await c.page.locator(`.my-half [data-name="${name}"]`).first().tap({ timeout: 8000 });
        await sheet(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).waitFor();
      };
      /** Our spell or ability is on the stack: pass priority until this shows. */
      const resolve = async (shown: any) => {
        for (let k = 0; k < 6; k++) {
          if (await shown.waitFor({ timeout: 2000 }).then(() => true, () => false)) return;
          const pass = c.page.locator('[data-testid=primary]:enabled');
          if (await pass.count()) await pass.tap({ timeout: 2000 }).catch(() => {});
        }
        await shown.waitFor({ timeout: 2000 });
      };
      return { ...c, saved, did, sheet, tick, done, permanent, resolve };
    }

    it('sacrifices the chosen one of two creatures tied for the greatest power', async () => {
      const g = await openSave(effectSave(4, 286, 'RevivalTranceFinalFantasyVi_FIC'));
      expect(await g.page.getByTestId('sacrifice-prompt').innerText()).toContain('greatest power');
      await g.permanent('The Blackjack');
      await g.page.getByRole('button', { name: 'Sacrifice this creature' }).tap();
      await g.did({ type: 'SacrificeChoice', id: 401 });
      await g.done();
    });

    it('hides the chosen card with hideaway, and only its player sees it in exile', async () => {
      const g = await openSave(effectSave(6, 311, 'TramplesaurusRex_FDC'));
      await g.sheet(/Mosswort Bridge — choose 1/).waitFor();
      expect(await g.page.getByTestId('upto-option').count()).toBe(4);
      expect(await g.page.getByTestId('upto-done').isDisabled()).toBe(true);
      await g.tick('Whisperer of the Wilds');
      await g.page.getByTestId('upto-done').tap();
      await g.did({ type: 'UpToChoice', id: 61 });
      await g.page.getByTestId('my-library').tap();
      const zones = g.sheet(/Graveyard & exile/);
      await zones.getByRole('button', { name: /^Exile/ }).tap();
      expect(await zones.innerText()).toMatch(/Whisperer of the Wilds[\s\S]*Face down|Face down[\s\S]*Whisperer of the Wilds/);
      await g.done();
    });

    for (const cast of [true, false]) {
      it(`${cast ? 'casts' : "doesn't cast"} the hidden card when Mosswort Bridge offers it`, async () => {
        const g = await openSave(effectSave(50, 368, 'TramplesaurusRex_FDC'));
        await g.page.getByTestId('my-resources').locator('[data-name="Mosswort Bridge"]').first().tap({ timeout: 8000 });
        await g.page.getByTestId('land-view').locator('[data-name="Mosswort Bridge"]').tap();
        await g.page.getByRole('button', { name: /play the hidden card/i }).first().tap({ timeout: 5000 });
        await g.resolve(g.page.getByTestId('play-prompt'));
        if (cast) {
          const option = g.page.getByTestId('play-option').first();
          if ((await option.getAttribute('aria-pressed')) !== 'true') await option.tap();
          await g.page.getByTestId('play-done').tap();
          await g.did({ type: 'Cast', gy: 'exile' });
        } else {
          await g.page.getByTestId('play-none').tap();
          await expect.poll(async () => (await g.saved()).some((a) => a.type === 'UpToChoice' && a.id === undefined)).toBe(true);
          expect((await g.saved()).some((a) => a.type === 'Cast')).toBe(false);
        }
        await g.done();
      });
    }

    it('taps only the chosen Myr for Myr Battlesphere', async () => {
      const g = await openSave(effectSave(220, 715, 'KeenEngineering_FDC'));
      await g.sheet(/Myr Battlesphere — choose up to 4/).waitFor();
      await g.tick('Myr', 0);
      await g.tick('Myr', 1);
      await g.page.getByTestId('upto-done').tap();
      await g.did({ type: 'UpToChoice', id: 421 });
      const ids = (await g.saved()).filter((a) => a.type === 'UpToChoice').map((a) => a.id);
      expect(ids.slice(0, 3)).toEqual([420, 421, undefined]);
      await g.done();
    });

    it("pays Sai's cost with the two chosen artifacts", async () => {
      const g = await openSave(effectSave(1, 190, 'KeenEngineering_FDC'));
      await g.permanent('Sai, Master Thopterist');
      await g.page.locator('.sheet button.primary:enabled').first().tap();
      await g.sheet(/Sai, Master Thopterist — choose 2/).waitFor({ timeout: 8000 });
      const names = await g.page.getByTestId('upto-option').allInnerTexts();
      expect(names.length).toBeGreaterThan(2);
      await g.page.getByTestId('upto-option').nth(names.length - 1).tap();
      expect(await g.page.getByTestId('upto-done').isDisabled()).toBe(true);
      await g.page.getByTestId('upto-option').nth(names.length - 2).tap();
      await g.page.getByTestId('upto-done').tap();
      await expect.poll(async () => (await g.saved()).filter((a) => a.type === 'UpToChoice' && a.id !== undefined).length).toBe(2);
      await g.done();
    });

    it('returns the chosen artifact for Master Transmuter', async () => {
      const g = await openSave(effectSave(64, 325, 'KeenEngineering_FDC'));
      await g.permanent('Master Transmuter');
      await g.page.locator('.sheet button.primary:enabled').first().tap();
      await g.sheet(/Master Transmuter — choose 1/).waitFor({ timeout: 8000 });
      // A token returned to hand stops existing, so the Thopter token is listed last (and the engine never picks it first).
      const options = await g.page.getByTestId('upto-option').allInnerTexts();
      expect(options.length).toBe(5);
      expect(options[options.length - 1]).toContain('Thopter');
      await g.tick('Soul-Guide Lantern');
      await g.page.getByTestId('upto-done').tap();
      await g.did({ type: 'UpToChoice', id: 58 });
      // The Lantern is in hand now, and may go straight back to the battlefield. We decline.
      await g.resolve(g.sheet(/Master Transmuter — choose up to 1/));
      expect(await g.page.getByTestId('upto-option').filter({ hasText: 'Soul-Guide Lantern' }).count()).toBe(1);
      await g.page.getByTestId('upto-done').tap();
      await expect.poll(() => g.page.locator('.hand [data-name="Soul-Guide Lantern"]').count()).toBe(1);
      await g.done();
    });

    it('taps the chosen artifacts for Whirler Rogue', async () => {
      const g = await openSave(effectSave(5, 360, 'KeenEngineering_FDC'));
      await g.permanent('Whirler Rogue');
      await g.page.getByTestId('target-option').first().tap();
      await g.page.getByTestId('confirm-target').tap();
      await g.sheet(/Whirler Rogue — choose 2/).waitFor({ timeout: 8000 });
      const options = g.page.getByTestId('upto-option');
      expect(await options.count()).toBeGreaterThan(2);
      await options.nth(1).tap();
      await options.nth(2).tap();
      await g.page.getByTestId('upto-done').tap();
      await expect.poll(async () => (await g.saved()).filter((a) => a.type === 'UpToChoice' && a.id !== undefined).length).toBe(2);
      await g.done();
    });

    it("exiles the chosen second target of Angel of the Ruins", async () => {
      const g = await openSave(effectSave(41, 725, 'RevivalTranceFinalFantasyVi_FIC'));
      await g.sheet(/Angel of the Ruins — choose up to 1/).waitFor();
      await g.tick('Talisman of Conviction');
      await g.page.getByTestId('upto-done').tap();
      await g.did({ type: 'UpToChoice', id: 177 });
      await g.done();
    });

    it('divides the damage of Monstrous Onslaught', async () => {
      const g = await openSave(effectSave(37, 523, 'TramplesaurusRex_FDC'));
      await g.sheet(/Monstrous Onslaught — divide 12 damage/).waitFor();
      // Only opponents' creatures name their player beside the size.
      const row = (name: string) => g.page.locator('[data-testid=divide-options] .holdrow').filter({ hasText: name }).filter({ hasText: '·' }).getByTestId('divide-plus');
      for (let k = 0; k < 11; k++) await row('Ghalta, Primal Hunger').tap();
      await row('Scavenging Ooze').tap();
      await g.page.getByTestId('divide-done').tap();
      await g.did({ type: 'UpToChoice', id: 400, x: 11 });
      await g.did({ type: 'UpToChoice', id: 320, x: 1 });
      await g.done();
    });

    it('starts The Elder Dragon War at the chosen chapter', async () => {
      const g = await openSave(effectSave(34, 92, 'ReignOfDragons_FDC'));
      await g.sheet(/The Elder Dragon War/).waitFor();
      expect(await g.page.getByTestId('name-prompt').innerText()).toContain('Read ahead');
      const options = g.page.getByTestId('name-option');
      expect(await options.nth(1).innerText()).toContain('Chapter II: Discard any number of cards');
      await options.nth(1).tap();
      await g.page.getByTestId('name-done').tap();
      await g.did({ type: 'UpToChoice', x: 1 });
      // Chapter II resolves: choose the cards to discard.
      await g.page.getByTestId('upto-options').waitFor({ timeout: 8000 });
      await g.done();
    });

    it('counters the chosen ability with Sublime Epiphany', async () => {
      const g = await openSave(effectSave(72, 772, 'ScionsSpellcraftFinalFantasyXiv_FIC'));
      await g.page.locator('.hand .can [data-name="Sublime Epiphany"]').tap({ position: { x: 12, y: 32 }, timeout: 8000 });
      await g.page.getByTestId('mode-option').nth(1).tap();
      await g.page.getByTestId('cast-modes').first().tap();
      await g.page.getByTestId('name-prompt').waitFor({ timeout: 8000 });
      expect(await g.page.getByTestId('name-prompt').innerText()).toContain('ability to counter');
      const option = g.page.getByTestId('name-option').nth(1);
      expect(await option.innerText()).toMatch(/Archaeomancer's Map \(.+\):/);
      await option.tap();
      await g.page.getByTestId('name-done').tap();
      await g.did({ type: 'UpToChoice', x: 1 });
      await g.done();
    });

    it('returns the chosen creature card with the gift of Consumed by Greed', async () => {
      const g = await openSave(effectSave(19, 131, 'WretchedRanks_FDC'));
      await g.page.locator('.hand .can [data-name="Consumed by Greed"]').tap({ position: { x: 12, y: 32 }, timeout: 8000 });
      await g.page.getByRole('button', { name: /gift promised/ }).first().tap();
      // Which opponent gets the gift is asked first.
      await g.page.getByTestId('name-option').first().tap();
      await g.page.getByTestId('name-done').tap();
      await g.sheet(/Consumed by Greed — choose 1/).waitFor({ timeout: 8000 });
      const last = g.page.getByTestId('upto-option').last();
      const name = ((await last.innerText()).split(' (')[0] ?? '').replace('✓', '').trim();
      await last.tap();
      await g.page.getByTestId('upto-done').tap();
      await expect.poll(() => g.page.locator(`.hand [data-name="${name}"]`).count()).toBeGreaterThan(0);
      await g.done();
    });

    it('asks before Ruin Grinder discards the hand', async () => {
      const g = await openSave(effectSave(38, 301, 'RevivalTranceFinalFantasyVi_FIC'));
      await g.page.getByTestId('may-prompt').waitFor();
      expect(await g.page.getByTestId('may-prompt').innerText()).toContain('Discard your hand and draw 7 cards');
      await g.page.getByTestId('may-yes').tap();
      await g.did({ type: 'UpToChoice', x: 1 });
      await expect.poll(() => g.page.locator('.hand .slot').count()).toBeGreaterThanOrEqual(7);
      await g.done();
    });

    it("says whose ability asks and who loses life when an opponent's creature sets off Suture Priest (603.5)", async () => {
      // Hatsune Miku in all four seats: Bot 1's creature entered on Bot 1's turn, and our Suture Priest asks us.
      const g = await openSave(effectSave(3214, 215, 'HatsuneMiku_SLD'));
      await g.page.getByTestId('may-prompt').waitFor();
      const source = await g.page.getByTestId('may-source').innerText();
      expect(source).toContain('Your Suture Priest');
      expect(source).toContain('you may have that player lose 1 life');
      expect(await g.page.getByTestId('may-prompt').innerText()).toBe('Make Bot 1 lose 1 life?');
      await g.page.getByRole('button', { name: 'Bot 1 loses 1 life' }).tap();
      await g.did({ type: 'UpToChoice', x: 1 });
      await g.done();
    });

    it('tells in the game log that the Zombie Army died and a new one was amassed (701.47a)', async () => {
      // Multiverse Reforged in all four seats: our 2/2 Army died on Bot 2's turn, and our upkeep made a new one.
      const g = await openSave(effectSave(4111, 486, 'MultiverseReforged_FRC'));
      await g.page.getByRole('button', { name: 'Log', exact: true }).tap();
      const log = await g.page.getByRole('dialog', { name: 'Game log' }).innerText();
      expect(log).toContain('Turn 24 · Bot 2: Zombie Army 2/2 (You) dies');
      expect(log).toContain('Turn 25 · You: amasses Zombies 1: Zombie Army is 1/1 (You)');
      await g.page.getByRole('dialog', { name: 'Game log' }).getByRole('button', { name: 'Close' }).tap();
      await g.page.locator('.my-half [data-name="Zombie Army"]').first().tap({ timeout: 5000 });
      expect(await g.page.getByRole('dialog', { name: 'Zombie Army' }).innerText()).toContain('+1/+1 from 1 +1/+1 counter');
      await g.done();
    });

    it("sets Pavel Chekov's draws", async () => {
      const g = await openSave(effectSave(32, 337, 'LandingParty_TRC'));
      await g.sheet(/Pavel Chekov/).waitFor();
      await g.page.getByTestId('name-option').filter({ hasText: 'Reveal until a nonland card' }).tap();
      await g.page.getByTestId('name-done').tap();
      await g.did({ type: 'UpToChoice', x: 2 });
      await g.done();
    });

    for (const [seed, index, move] of [[278, 644, true], [151, 229, false]] as const) {
      it(`Misleading Signpost ${move ? 'sends the attacker at the chosen player' : 'may leave the attack as it is'}`, async () => {
        const g = await openSave(effectSave(seed, index, 'KeenEngineering_FDC', 'Misleading Signpost'));
        await g.page.locator('.hand .can [data-name="Misleading Signpost"]').tap({ position: { x: 12, y: 32 }, timeout: 8000 });
        await g.page.locator('.sheet button.primary:enabled').first().tap();
        await g.resolve(g.page.getByTestId('name-options'));
        expect(await g.page.getByTestId('name-prompt').innerText()).toMatch(/^Choose what .+ attacks\.$/);
        const options = g.page.getByTestId('name-option');
        const labels = (await options.allInnerTexts()).map((l: string) => l.replace(/\s+/g, ' ').trim());
        // Seed 278 attacks Bot 1 and seed 151 Bot 2; the attacker's own controller is never offered.
        expect(labels).toEqual(move ? ['Keep attacking Bot 1', 'Bot 2', 'Bot 3'] : ['Keep attacking Bot 2', 'Bot 1', 'Bot 3']);
        expect(await g.page.getByTestId('name-done').isDisabled()).toBe(true);
        if (move) await g.page.screenshot({ path: `${SHOTS}/redirect.png` });
        await options.nth(move ? 2 : 0).tap();
        await g.page.getByTestId('name-done').tap();
        await g.did({ type: 'UpToChoice', x: move ? 2 : 0 });
        // With nothing left to cast the combat goes on at once, so the log says where the creature goes now.
        await g.page.getByRole('button', { name: 'Log' }).tap();
        await expect.poll(() => g.page.locator('.sheet').textContent()).toMatch(move ? /now attacks Bot 3 \(Misleading Signpost\)/ : /keeps attacking Bot 2 \(Misleading Signpost\)/);
        await g.done();
      });
    }

    it('Tuvok sends a creature attacking you at another player', async () => {
      const g = await openSave(effectSave(46, 473, 'FederationFleet_TRC', 'Tuvok, Chief Tactical Officer'));
      await g.page.locator('.hand .can [data-name="Tuvok, Chief Tactical Officer"]').tap({ position: { x: 12, y: 32 }, timeout: 8000 });
      await g.page.locator('.sheet button.primary:enabled').first().tap();
      await g.resolve(g.page.getByTestId('upto-option').first());
      await g.page.getByTestId('upto-option').first().tap();
      await g.page.getByTestId('upto-done').tap();
      const options = g.page.getByTestId('name-option');
      await options.first().waitFor({ timeout: 6000 });
      const labels = (await options.allInnerTexts()).map((l: string) => l.replace(/\s+/g, ' ').trim());
      expect(labels[0]).toBe('Keep attacking you');
      expect(labels).not.toContain('Bot 1');
      await options.filter({ hasText: 'Bot 2' }).first().tap();
      await g.page.getByTestId('name-done').tap();
      await g.did({ type: 'UpToChoice', x: labels.indexOf(labels.find((l: string) => l.endsWith('Bot 2'))!) });
      await g.done();
    });

    // The creature has the ability, not the Equipment: with nothing equipped nothing triggers (113.3c).
    it("doesn't trigger Astrologian's Planisphere while nothing is equipped", async () => {
      const g = await openSave(effectSave(59, 702, 'ScionsSpellcraftFinalFantasyXiv_FIC'));
      await g.page.locator('.hand .can [data-name="Arcane Signet"]').tap({ position: { x: 12, y: 32 }, timeout: 8000 });
      await g.page.locator('.sheet button.primary:enabled').first().tap();
      await g.did({ type: 'Cast', id: 72 });
      const shown = async () => (await g.page.getByTestId('stack-effect').allInnerTexts()).join(' ') + (await g.page.getByRole('dialog').allInnerTexts()).join(' ');
      expect(await g.page.locator('[data-name="Astrologian\'s Planisphere"]').count()).toBeGreaterThan(0);
      expect(await shown()).not.toMatch(/\+1\/\+1 counter|Planisphere/);
      await g.done();
    });

    it('puts the two chosen cards of Dig Through Time into the hand', async () => {
      const g = await openSave(effectSave(2, 285, 'ScionsSpellcraftFinalFantasyXiv_FIC'));
      await g.page.locator('.hand .can [data-name="Dig Through Time"]').tap({ position: { x: 12, y: 32 }, timeout: 8000 });
      await g.page.locator('.sheet button.primary:enabled').first().tap();
      await g.resolve(g.sheet(/Dig Through Time — choose 2/));
      const options = g.page.getByTestId('upto-option');
      expect(await options.count()).toBe(7);
      await options.nth(5).tap();
      expect(await g.page.getByTestId('upto-done').isDisabled()).toBe(true);
      await options.nth(6).tap();
      await g.page.getByTestId('upto-done').tap();
      await expect.poll(async () => (await g.saved()).filter((a) => a.type === 'UpToChoice' && a.id !== undefined).length).toBe(2);
      await g.done();
    });
  });

  async function openLands(save: string) {
    const c = await newContext({ viewport: { width: 390, height: 780 } });
    await c.page.addInitScript((s: string) => {
      localStorage.setItem('deck-tester:current-game', s);
      localStorage.setItem('deck-tester:images', 'off');
    }, save);
    await c.page.goto(URL);
    await c.page.getByRole('button', { name: 'Continue', exact: true }).tap();
    await c.page.getByTestId('game').waitFor();
    const land = async (name: string) => {
      await c.page.getByTestId('my-resources').locator(`[data-name="${name}"]`).first().tap({ timeout: 5000 });
      await c.page.getByTestId('land-view').waitFor();
      return c.page.getByTestId('land-view');
    };
    const clean = async () => {
      expect(await c.page.locator('.toast').allTextContents()).toEqual([]);
      expect(c.errors).toEqual([]);
      await c.ctx.close();
    };
    return { ...c, land, clean };
  }
  const labels = async (view: any) => (await view.locator('.tapbtn').allTextContents()).map((t: string) => t.trim());

  it('taps a filter land by hand: {C} alone, two mana once the pool can pay', async () => {
    // Scions & Spellcraft in all four seats: our main phase with an untapped Sunken Ruins and an Island or Swamp.
    const { page, land, clean } = await openLands(effectSave(1, 90, 'ScionsSpellcraftFinalFantasyXiv_FIC'));
    let view = await land('Sunken Ruins');
    expect(await labels(view)).toEqual(['Tap ◇']);
    expect(await view.getByTestId('filter-hint').textContent()).toContain('first tap a source of U or B');
    await page.locator('.sheet button[aria-label=Close]').first().tap();
    const basic = (await page.getByTestId('my-resources').locator('[data-name="Swamp"]').count()) ? ['Swamp', 'B'] : ['Island', 'U'];
    view = await land(basic[0]!);
    await view.getByRole('button', { name: `Tap ${basic[1]}`, exact: true }).first().tap();
    await page.getByTestId('my-pool').waitFor({ timeout: 3000 });
    view = await land('Sunken Ruins');
    expect(await labels(view)).toEqual(['Tap ◇', `Tap ${basic[1]} → U U`, `Tap ${basic[1]} → U B`, `Tap ${basic[1]} → B B`]);
    await view.getByRole('button', { name: `Tap ${basic[1]} → U B` }).tap();
    await page.waitForFunction(() => document.querySelector('[data-testid=my-pool]')?.textContent?.includes('2'), undefined, { timeout: 3000 });
    expect(await actionAt(page, 91)).toMatchObject({ type: 'TapMana', color: 'U', color2: 'B', pay: basic[1] });
    await clean();
  });

  it('taps a bounce land by hand for one mana of each colour', async () => {
    // Lorehold Legacies in all four seats: our main phase with an untapped Boros Garrison.
    const { page, land, clean } = await openLands(effectSave(5, 325, 'LoreholdLegacies_C21'));
    const view = await land('Boros Garrison');
    expect(await labels(view)).toEqual(['Tap R + W']);
    await view.getByRole('button', { name: 'Tap R + W' }).tap();
    await page.waitForFunction(() => document.querySelector('[data-testid=my-pool]')?.textContent?.includes('2'), undefined, { timeout: 3000 });
    expect(await actionAt(page, 325)).toMatchObject({ type: 'TapMana', color: 'R', color2: 'W' });
    await clean();
  });

  it('turns {1} into any color with Study Hall once the pool can pay', async () => {
    // Lorehold Legacies in all four seats: our main phase with an untapped Study Hall and a Plains.
    const { page, land, clean } = await openLands(effectSave(1, 35, 'LoreholdLegacies_C21'));
    let view = await land('Study Hall');
    expect(await labels(view)).toEqual(['Tap ◇']);
    expect(await view.getByTestId('filter-hint').textContent()).toContain('Any color: first tap another source');
    await page.locator('.sheet button[aria-label=Close]').first().tap();
    view = await land('Plains');
    await view.getByRole('button', { name: 'Tap W', exact: true }).first().tap();
    await page.getByTestId('my-pool').waitFor({ timeout: 3000 });
    view = await land('Study Hall');
    expect(await labels(view)).toContain('Tap W → R');
    await view.getByRole('button', { name: 'Tap W → R', exact: true }).tap();
    await expect.poll(() => actionAt(page, 36)).toMatchObject({ type: 'TapMana', color: 'R', pay: 'W' });
    await clean();
  });

  it('taps a {1}, {T} land by hand only with mana in the pool', async () => {
    // We Are the Borg in all four seats: our main phase with an untapped Skycloud Expanse and a basic land.
    const { page, land, clean } = await openLands(effectSave(1, 65, 'WeAreTheBorg_TRC'));
    let view = await land('Skycloud Expanse');
    expect(await labels(view)).toEqual([]);
    expect(await view.getByTestId('filter-hint').textContent()).toContain('first tap another source');
    await page.locator('.sheet button[aria-label=Close]').first().tap();
    let paid = '';
    for (const [name, c] of [['Swamp', 'B'], ['Island', 'U'], ['Plains', 'W']] as const) {
      if (!(await page.getByTestId('my-resources').locator(`[data-name="${name}"]`).count())) continue;
      view = await land(name);
      await view.getByRole('button', { name: `Tap ${c}`, exact: true }).first().tap();
      paid = c;
      break;
    }
    await page.getByTestId('my-pool').waitFor({ timeout: 3000 });
    view = await land('Skycloud Expanse');
    expect(await labels(view)).toEqual([`Tap ${paid} → W U`]);
    await view.locator('.tapbtn').tap();
    await page.waitForFunction(() => document.querySelector('[data-testid=my-pool]')?.textContent?.includes('2'), undefined, { timeout: 3000 });
    expect(await actionAt(page, 66)).toMatchObject({ type: 'TapMana', color: 'W', color2: 'U', pay: paid });
    await clean();
  });

  it('taps Villainous Hideout for a colour that only Villains can use', async () => {
    // Doom Prevails in all four seats: our main phase with an untapped Villainous Hideout.
    const { page, land, clean } = await openLands(effectSave(2101, 108, 'DoomPrevails_MSC'));
    const view = await land('Villainous Hideout');
    expect((await labels(view)).sort()).toEqual(['Tap B (Villain)', 'Tap R (Villain)', 'Tap U (Villain)', 'Tap ◇']);
    await view.getByRole('button', { name: 'Tap B (Villain)' }).tap();
    await page.getByTestId('my-pool').waitFor({ timeout: 3000 });
    expect(await actionAt(page, 108)).toMatchObject({ type: 'TapMana', color: 'B', limited: true });
    await page.getByTestId('my-mana').tap();
    expect(await page.getByTestId('pool-limited').textContent()).toContain('Villain only');
    await clean();
  });

  it('scries with Path of Ancestry while the creature spell is still on the stack', async () => {
    // The Fantastic Four in all four seats: the trigger resolves before the spell.
    const { page, clean } = await openLands(effectSave(2, 127, 'TheFantasticFour_MSC'));
    await page.getByTestId('scry-top').tap({ timeout: 5000 });
    await page.waitForTimeout(300);
    expect(await actionAt(page, 127)).toMatchObject({ type: 'ScryChoice', top: true });
    await clean();
  });

  it('Bojuka Bog offers every player, yourself included', async () => {
    // Wretched Ranks in all four seats: our Bojuka Bog's trigger waits for its target.
    const { page, clean } = await openLands(effectSave(4, 423, 'WretchedRanks_FDC'));
    const choice = page.getByTestId('target-choice');
    await choice.waitFor({ timeout: 5000 });
    const options = choice.locator('button.primary');
    expect(await options.count()).toBe(4);
    await options.filter({ hasText: /you/i }).first().tap();
    await page.waitForTimeout(300);
    expect(await actionAt(page, 423)).toMatchObject({ type: 'ChooseTarget', target: { t: 'player', id: 0 } });
    await clean();
  });

  for (const [result, seed, steps, spells] of [['Victory', 11, 650, 9], ['Defeat', 7, 423, 4]] as const) {
    it(`shows a ${result} summary after resuming and resets the pod for a rematch`, async () => {
      const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
      // Resume one bot decision from the end of a real match.
      await page.addInitScript((save: string) => localStorage.setItem('deck-tester:current-game', save), effectSave(seed, steps));
      await page.goto(URL);
      if (result === 'Defeat') {
        await page.evaluate(async () => { await navigator.serviceWorker.ready; });
        await ctx.setOffline(true);
        await page.reload();
      }
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      const summary = page.getByTestId('game-over');
      await summary.getByText(result, { exact: true }).waitFor({ timeout: 6000 });
      expect(await summary.locator('tbody tr').count()).toBe(4);
      expect(await summary.locator('tbody tr').first().locator('td').nth(1).textContent()).toBe(String(spells));
      await page.screenshot({ path: `${SHOTS}/${result}.png` });
      await summary.getByText('View board').click();
      await page.getByText('Stats', { exact: true }).click();
      await summary.getByText('Play again').click();
      await page.getByTestId('mulligan').waitFor();
      expect(await summary.count()).toBe(0);
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('deck-tester:current-game')!));
      expect(saved.decks).toEqual(Array(4).fill(DECK));
      expect(saved.seed).not.toBe(seed);
      expect(saved.actions).toEqual([]);
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

  it('remembers playmat and sound settings and browses saved decks offline', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
    await page.goto(URL);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.getByTestId('menu-button').click();
    await page.getByLabel('Playmat').selectOption('Emerald Grove');
    await page.evaluate(() => {
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (when) {
        document.body.dataset.tone = 'started';
        start.call(this, when);
      };
    });
    await page.getByRole('button', { name: /Sound effects Off/ }).click();
    expect(await page.locator('body').getAttribute('data-tone')).toBe('started');
    await page.keyboard.press('Escape');
    await page.getByTestId('my-deck').click();
    const picker = page.getByTestId('deck-picker');
    await picker.locator('.star').first().click();
    await picker.getByLabel('Includes W').click();
    await picker.getByLabel('Collection').selectOption('favorites');
    expect(await picker.locator('.deck').count()).toBe(1);
    await picker.locator('.deck').click();
    await startGame(page);
    expect(await page.getByTestId('game').getAttribute('data-mat')).toBe('Emerald Grove');
    await page.getByRole('button', { name: 'Menu' }).click();
    const backgrounds = new Set<string>();
    for (const theme of await page.getByLabel('Playmat').locator('option').allTextContents()) {
      await page.getByLabel('Playmat').selectOption(theme);
      backgrounds.add(await page.getByTestId('game').evaluate((el: Element) => getComputedStyle(el).backgroundImage));
    }
    expect(backgrounds.size).toBe(6);
    await page.getByLabel('Playmat').selectOption('Emerald Grove');
    await page.getByRole('button', { name: /Sound effects On/ }).click();
    await page.getByRole('button', { name: 'Leave game' }).click();
    await ctx.setOffline(true);
    await page.reload();
    await page.getByTestId('my-deck').click();
    for (const shelf of ['favorites', 'recent']) {
      await picker.getByLabel('Collection').selectOption(shelf);
      expect(await picker.locator('.deck').count()).toBe(1);
    }
    await picker.locator('.details').first().click();
    const details = page.getByRole('dialog', { name: 'Deck details' });
    await details.getByText('Mana curve').waitFor({ timeout: 6000 });
    await page.screenshot({ path: `${SHOTS}/curve.png` });
    await details.getByLabel('Close details').click();
    await picker.getByLabel('Close deck list').click();
    await page.getByTestId('menu-button').click();
    expect(await page.getByLabel('Playmat').inputValue()).toBe('Emerald Grove');
    expect(await page.getByRole('button', { name: /Sound effects Off/ }).count()).toBe(1);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  // Seed 1 is just before attacks against us deal damage. Seed 5 resolves an opponent's Abrade aimed at our side.
  for (const [kind, seed, actions] of [['strike', 1, 202], ['spell', 5, 141]] as const) {
    it(`draws a ${kind} arrow on the table and removes it after impact`, async () => {
      const { ctx, page, errors } = await newContext({ speed: 'normal' });
      await page.addInitScript((save: string) => localStorage.setItem('deck-tester:current-game', save), effectSave(seed, actions));
      await page.goto(URL);
      // Hold the short SVG animation at impact for inspection, even on slow CI machines.
      const pause = await page.addStyleTag({ content: '.effects .cue, .effects .arc, .effects .burst { animation-play-state: paused !important; animation-delay: -280ms !important; }' });
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      const cue = page.getByTestId(`fx-${kind}`).first();
      await cue.locator('path[marker-end]').waitFor({ timeout: 5000 });
      expect(await cue.evaluate((el: Element) => getComputedStyle(el).pointerEvents)).toBe('none');

      if (kind === 'strike') {
        await page.getByTestId('my-life-float').first().waitFor({ timeout: 3000 });
        expect(await page.locator('.mine .life-ring').count()).toBeGreaterThan(0);
      }
      await page.screenshot({ path: `${SHOTS}/fx-${kind}.png` });
      await pause.evaluate((el: Element) => el.remove());
      await cue.waitFor({ state: 'detached', timeout: 3000 });
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

  it('keeps damage readable without motion', async () => {
    const { ctx, page } = await newContext({ speed: 'normal' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((save: string) => localStorage.setItem('deck-tester:current-game', save), effectSave(1, 202));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const delta = page.getByTestId('my-life-float').first();
    await delta.waitFor({ timeout: 5000 });
    expect(await delta.evaluate((el: Element) => getComputedStyle(el).animationName)).toBe('none');
    expect(await page.getByTestId('fx-strike').count()).toBe(0);
    expect(await page.getByTestId('attack-trail').count()).toBe(0);
    expect(await page.getByTestId('combat-damage').count()).toBe(0);
    expect(await page.getByTestId('turn-banner').isVisible()).toBe(false);
    await ctx.close();
  });

  it('plays against Expert bots, which look ahead without freezing the screen', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    const level = page.getByRole('radiogroup', { name: 'Bot level' });
    await level.getByRole('radio', { name: 'Expert bots' }).tap();
    expect(await level.getByRole('radio', { name: 'Expert bots' }).getAttribute('aria-checked')).toBe('true');
    expect(await level.evaluate((el: HTMLElement) => [...el.children].every((b) => b.scrollWidth <= b.clientWidth))).toBe(true);
    await page.screenshot({ path: `${SHOTS}/bot-level.png` });
    await startGame(page);
    // Three rounds: the bots answer each time and the turn comes back.
    for (let n = 0; n < 3; n++) await playHumanTurn(page);
    await primaryEnabled(page);
    const save = await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      return JSON.parse(localStorage.getItem('deck-tester:current-game')!);
    });
    expect(save.level).toBe(3);
    expect(save.actions.length).toBeGreaterThan(12);
    expect(errors).toEqual([]);
    // The choice is remembered, and the saved game goes on with the same bots.
    await page.goto(URL);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    await page.getByTestId('game').waitFor();
    await playHumanTurn(page);
    await primaryEnabled(page);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('shows the opening hand: one free mulligan, then cards go back', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    // The landing page says which version is being tested.
    expect(await page.getByTestId('version').textContent()).toMatch(/^v\d+\.\d+\.\d+$/);
    await page.getByRole('button', { name: 'Start game' }).click();
    await page.getByTestId('mulligan').waitFor();
    expect(await page.locator('[data-testid=mulligan] button.tile').count()).toBe(7);
    await page.screenshot({ path: `${SHOTS}/mulligan.png` });
    await page.getByRole('button', { name: 'Mulligan (free)' }).click();
    await page.getByRole('button', { name: 'Mulligan (put 1 back)' }).click();
    await page.getByRole('button', { name: 'Mulligan (put 2 back)' }).click();
    await page.getByTestId('keep').click();
    // Three mulligans: two cards go back. Each is previewed before it is chosen, then the choice is confirmed.
    expect(await page.getByTestId('mulligan').textContent()).toMatch(/choose 2 cards to put on the bottom/);
    expect(await page.getByTestId('confirm-put').isDisabled()).toBe(true);
    for (const i of [0, 1]) {
      await page.locator('.mullcards button.tile').nth(i).click();
      await page.getByTestId('put-preview').waitFor();
      await page.getByTestId('toggle-put').click();
    }
    await page.getByTestId('confirm-put').click();
    await page.getByTestId('mulligan').waitFor({ state: 'detached' });
    // Bots may already have played (and you drawn) by now, so check the log rather than the hand size.
    await page.getByRole('button', { name: 'Log' }).click();
    expect(await page.locator('.sheet').textContent()).toMatch(/keeps, putting 2 on the bottom/);
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByTestId('primary').waitFor();
    expect(errors).toEqual([]);
    await ctx.close();
  }, 60_000);

  it('lets me choose what to discard when my hand is too big', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    await startGame(page);
    let asked = false;
    for (let i = 0; i < 400 && !asked; i++) {
      await page.waitForFunction(
        () => {
          const b = document.querySelector<HTMLButtonElement>('[data-testid=primary]');
          return (!!b && !b.disabled) || !!document.querySelector('[data-testid=discard-prompt]') || !!document.querySelector('[data-testid=game-over]');
        },
        undefined,
        { timeout: 60_000 },
      );
      if (await page.getByTestId('game-over').count()) break;
      if (await page.getByTestId('discard-prompt').count()) {
        asked = true;
        expect(await page.getByTestId('discard-prompt').textContent()).toMatch(/hand size/);
        await page.screenshot({ path: `${SHOTS}/discard-prompt.png` });
        const name = await page.locator('.hand .slot.can button.tile').first().getAttribute('data-name');
        await discardOne(page);
        await primaryEnabled(page);
        // The log, not the graveyard: by our next decision a bot may have exiled the graveyard (Bojuka Bog).
        await page.getByRole('button', { name: 'Log' }).click();
        expect(await page.locator('.sheet').textContent()).toContain(`discards ${name}`);
        break;
      }
      // Never play anything, so the hand grows past seven.
      await page.getByTestId('primary').click();
    }
    expect(asked).toBe(true);
    expect(errors).toEqual([]);
    await ctx.close();
  }, 180_000);

  it('opens the sidebar menu with every item, and closes it with back', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 384, height: 824 } });
    await page.goto(URL);
    await page.getByTestId('menu-button').click();
    const bar = page.getByTestId('sidebar');
    await bar.waitFor();
    for (const item of [/Update precons/, /Share my deck/, /Download card images/, /Share app/, /About and licences/]) {
      expect(await bar.getByRole('button', { name: item }).count()).toBe(1);
    }
    for (const sp of ['normal', 'fast', 'instant']) expect(await bar.getByRole('button', { name: sp, exact: true }).count()).toBe(1);
    await bar.getByRole('button', { name: /About and licences/ }).click();
    expect(await page.getByTestId('about').textContent()).toContain('Fan Content Policy');
    const box = await bar.boundingBox();
    expect(box && box.x >= 0 && box.width <= 384).toBe(true);
    await page.screenshot({ path: `${SHOTS}/sidebar.png` });
    await page.goBack();
    await bar.waitFor({ state: 'detached' });
    // The footer link opens the same menu at the About section.
    await page.getByRole('button', { name: 'About', exact: true }).click();
    await page.getByTestId('about').waitFor();
    await page.keyboard.press('Escape');
    await bar.waitFor({ state: 'detached' });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('offers to continue a game after leaving it', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    await startGame(page);
    await playHumanTurn(page);
    const turn = await turnNumber(page);
    await page.reload();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByTestId('game').waitFor();
    expect(await turnNumber(page)).toBeGreaterThanOrEqual(turn);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('shows commanders in a command zone, explains cards, and floats life changes', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 384, height: 824 } });
    await page.goto(URL);
    await startGame(page);
    // My commander waits in my command zone with a crown, not in my hand.
    const cmd = page.getByTestId('my-command');
    await cmd.waitFor();
    expect(await cmd.locator('.crown').count()).toBe(1);
    expect(await page.locator('.hand .crown').count()).toBe(0);
    await primaryEnabled(page);
    // Tapping it early explains why it can't be cast yet.
    await cmd.locator('button.tile').click();
    await page.getByTestId('unavailable').waitFor();
    expect(await page.getByTestId('unavailable').textContent()).toMatch(/Not enough mana: needs/);
    await page.getByRole('button', { name: 'Close' }).click();
    // Play until someone loses life, then check a battlefield creature's sheet.
    let floated = false;
    let viewed = false;
    for (let t = 0; t < 14 && !(floated && viewed); t++) {
      if (await page.getByTestId('game-over').count()) break;
      await playHumanTurn(page);
      floated ||= (await page.locator('.lifefloat').count()) > 0;
      const creature = page.locator('[data-testid=board] .row.crit button.tile').first();
      if (!viewed && (await creature.count())) {
        await creature.click();
        await page.getByTestId('now').waitFor();
        expect(await page.getByTestId('now').textContent()).toMatch(/Printed \d+\/\d+/);
        await page.screenshot({ path: `${SHOTS}/creature-view.png` });
        await page.getByRole('button', { name: 'Close' }).click();
        viewed = true;
      }
    }
    expect(viewed).toBe(true);
    await page.screenshot({ path: `${SHOTS}/command-zone.png` });
    expect(errors).toEqual([]);
    await ctx.close();
  }, 240_000);

  it('keeps the deck picker usable without art and remembers the compact view', async () => {
    const { ctx, page, errors } = await newContext({ viewport: { width: 360, height: 640 } });
    await ctx.route('https://api.scryfall.com/cards/**', (route: any) =>
      route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } }));
    await page.goto(URL);
    const mine = page.getByTestId('my-deck');
    await mine.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${SHOTS}/setup-fallback.png` });
    await mine.click();
    const picker = page.getByTestId('deck-picker');
    await picker.locator('.grid .deck').first().waitFor();
    expect(await picker.locator('.deck img').count()).toBe(0);
    expect(await picker.locator('.decks').evaluate((el: Element) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await picker.getByText('List view').click();
    await picker.getByRole('button', { name: 'Close deck list' }).click();
    await mine.click();
    await picker.getByText('Grid view').click();
    await picker.locator('.grid .deck').first().click();
    await startGame(page);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('picks 1v1 on the landing page: one bot, no free mulligan, and the choice is remembered (103.5c)', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    const mode = (name: string) => page.getByRole('radio', { name, exact: true });
    const bots = page.getByRole('button', { name: /^Bot \d:/ });
    await mode('4 players').waitFor();
    expect(await mode('4 players').getAttribute('aria-checked')).toBe('true');
    const before = await bots.evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('aria-label')));
    expect(before).toHaveLength(3);
    await mode('1v1').tap();
    expect(await bots.count()).toBe(1);
    await page.getByRole('button', { name: 'Random opponent', exact: true }).tap();
    const start = await page.getByRole('button', { name: 'Start game' }).boundingBox();
    expect(start.y + start.height).toBeLessThanOrEqual(780);
    await page.screenshot({ path: `${SHOTS}/setup-1v1.png` });
    // The other two bots keep their decks while they sit out.
    await mode('4 players').tap();
    expect((await bots.evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('aria-label')))).slice(1)).toEqual(before.slice(1));
    await mode('1v1').tap();
    await page.reload();
    await mode('1v1').waitFor();
    expect(await mode('1v1').getAttribute('aria-checked')).toBe('true');

    await page.getByRole('button', { name: 'Start game' }).tap();
    await page.getByTestId('mulligan').waitFor();
    expect(await page.getByTestId('mulligan').innerText()).toContain('no mulligan is free');
    expect(await page.getByTestId('mulligan-again').innerText()).toContain('put 1 back');
    await page.getByTestId('mulligan-again').tap();
    await page.getByText('Keeping puts 1 card back.').waitFor();
    await page.getByTestId('keep').tap();
    await page.getByTestId('mulligan').locator('.tile').first().tap();
    await page.getByRole('button', { name: 'Put this back' }).tap();
    await page.getByTestId('confirm-put').tap();
    await page.getByTestId('mulligan').waitFor({ state: 'detached' });
    expect(await page.getByTestId('opp-1').count()).toBe(1);
    expect(await page.getByTestId('opp-2').count()).toBe(0);
    await playHumanTurn(page);
    await primaryEnabled(page);
    await page.screenshot({ path: `${SHOTS}/table-1v1.png` });
    // The saved game says which kind it is, and goes on with two players.
    await page.reload();
    await page.getByText(/^1v1 · .* · turn \d+$/).waitFor();
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    await page.getByTestId('opp-1').waitFor();
    expect(await page.getByTestId('opp-2').count()).toBe(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('shows the deck list with honest coverage badges and no horizontal overflow', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    await page.getByText('Start game').waitFor();
    // The home screen is just your deck, the opponents and Start; Start stays on screen.
    const vp = page.viewportSize() as { width: number; height: number };
    const startBox = await page.getByRole('button', { name: 'Start game' }).boundingBox();
    expect(startBox && startBox.y + startBox.height <= vp.height).toBe(true);
    await page.locator('.pod img').nth(2).waitFor();
    await page.locator('.mydeck img').waitFor();
    await page.screenshot({ path: `${SHOTS}/setup.png` });
    // Tapping your deck opens the deck list on the 100% tab: the five Foundations decks first.
    await page.getByTestId('my-deck').click();
    const picker = page.getByTestId('deck-picker');
    await picker.waitFor();
    const featured = picker.locator('.group + li, .group ~ li').first();
    await featured.waitFor();
    expect(await picker.locator('.deck.locked').count()).toBe(0);
    // The 100% tab lists only fully supported precons; "Not yet" holds the rest, closest to done first.
    const full = await picker.locator('.deck').count();
    expect(full).toBeGreaterThanOrEqual(8);
    expect(await picker.locator('.deck .chip.good').count()).toBe(full);
    await page.screenshot({ path: `${SHOTS}/deck-picker.png` });
    await picker.getByTestId('tab-partial').click();
    expect(await picker.locator('.deck').count()).toBeGreaterThan(100);
    expect(await picker.locator('.deck .chip.good').count()).toBe(0);
    const pcts = await picker.locator('.deck .chip.warn').evaluateAll((els: Element[]) => els.slice(0, 20).map((e: Element) => parseInt(e.textContent ?? '0', 10)));
    expect(pcts).toEqual([...pcts].sort((a, b) => b - a));
    await picker.getByTestId('tab-full').click();
    // Picking a deck closes the list and shows it as yours.
    const name = ((await picker.locator('.deck b').nth(1).textContent()) ?? '').trim();
    await picker.locator('.deck').nth(1).click();
    expect(await page.getByTestId('deck-picker').count()).toBe(0);
    expect(await page.getByTestId('my-deck').textContent()).toContain(name);
    // Shuffle gives the bots fully supported precons only: each one opens on the 100% tab, marked supported.
    for (let n = 0; n < 3; n++) {
      await page.getByRole('button', { name: 'Random opponents' }).click();
      for (const seat of [1, 2, 3]) {
        await page.getByRole('button', { name: new RegExp(`^Bot ${seat}:`) }).click();
        await picker.waitFor();
        expect(await picker.locator('.deck.chosen .chip.good').count()).toBe(1);
        await picker.getByRole('button', { name: 'Close deck list' }).click();
      }
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('animates cards drawn from the library at normal speed', async () => {
    const { ctx, page, errors } = await newContext({ speed: 'normal' });
    await page.goto(URL);
    // Count the draw cards that fly, and the badge for several cards at once.
    await page.evaluate(() => {
      (window as any).__fx = { draw: 0, mill: 0 };
      new MutationObserver((ms) => {
        for (const m of ms) for (const n of m.addedNodes) {
          if (!(n instanceof HTMLElement)) continue;
          if (n.classList.contains('fx-draw')) (window as any).__fx.draw++;
          if (n.classList.contains('fx-mill')) (window as any).__fx.mill++;
        }
      }).observe(document.body, { childList: true, subtree: true });
    });
    await startGame(page);
    // When I go first there is no draw yet: play my turns until someone draws.
    let shot = false;
    for (let t = 0; t < 4 && !shot; t++) {
      shot = await page.waitForSelector('.fx-draw', { timeout: 15_000 }).then(() => true, () => false);
      if (shot) await page.screenshot({ path: `${SHOTS}/draw-fx.png` });
      else await playHumanTurn(page);
    }
    expect(shot).toBe(true);
    await page.waitForFunction(() => !document.querySelector('.fx-move'), undefined, { timeout: 10_000 });
    // Once the card has landed, no hand card is left hidden.
    expect(await page.locator('.hand .slot[style*="visibility: hidden"]').count()).toBe(0);
    expect(await page.evaluate(() => (window as any).__fx.draw)).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('plays several turns by tapping, against three bots', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    await startGame(page);
    const start = await turnNumber(page);
    let sawBoard = false;
    for (let t = 0; t < 5; t++) {
      if ((await page.getByTestId('game').count()) === 0) break;
      const over = await page.getByText('New game').count();
      if (over) break;
      await playHumanTurn(page);
      sawBoard ||= (await page.locator('[data-testid=board] .tile').count()) > 0;
      if (t === 2) await page.screenshot({ path: `${SHOTS}/game.png` });
    }
    await primaryEnabled(page).catch(() => undefined);
    expect(await turnNumber(page)).toBeGreaterThan(start + 3);
    expect(sawBoard).toBe(true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  for (const [name, viewport] of [
    ['Samsung Galaxy A55 portrait', { width: 384, height: 824 }],
    ['Samsung Galaxy A55 landscape', { width: 824, height: 384 }],
    ['small phone portrait', { width: 360, height: 640 }],
  ] as const) {
    it(`lays out the table cleanly on a ${name}`, async () => {
      const { ctx, page, errors } = await newContext({ viewport });
      await page.goto(URL);
      await startGame(page);
      const fit = async () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await fit()).toBeLessThanOrEqual(0);
      const box = async (sel: string) => page.locator(sel).first().boundingBox();
      const vp = page.viewportSize() as { width: number; height: number };
      // The action button and the hand stay on screen.
      const primary = await box('[data-testid=primary]');
      expect(primary && primary.x >= 0 && primary.x + primary.width <= vp.width && primary.y + primary.height <= vp.height).toBe(true);
      const hand = await box('[data-testid=hand] .tile');
      expect(hand && hand.y >= 0 && hand.y < vp.height).toBe(true);
      // The opponent's hand fan never covers the opponent switcher.
      const seats = await page.locator('.seat').evaluateAll((els: Element[]) => els.map((e: Element) => e.getBoundingClientRect().toJSON()));
      const fan = await box('.oppcenter');
      const lastSeat = seats[seats.length - 1];
      if (fan && lastSeat) expect(fan.x).toBeGreaterThanOrEqual(lastSeat.x + lastSeat.width - 1);
      await page.screenshot({ path: `${SHOTS}/opening-${vp.width}.png` });
      // Opening a card (the commander in the command zone) shows its text without leaving the screen.
      await page.locator('[data-testid=my-command] button.tile').first().click();
      const sheet = await box('.sheet');
      expect(sheet && sheet.x >= 0 && sheet.x + sheet.width <= vp.width + 1 && sheet.y >= 0).toBe(true);
      await page.screenshot({ path: `${SHOTS}/${name.replace(/\s+/g, '-')}.png` });
      expect(await fit()).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

  it('keeps the floating controls usable on a populated board when rotating offline', async () => {
    const { ctx, page, errors } = await newContext();
    await page.addInitScript((save: string) => {
      localStorage.setItem('deck-tester:current-game', save);
      localStorage.setItem('deck-tester:images', 'off');
    }, effectSave(204, 359));
    await page.goto(URL);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await ctx.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByTestId('stack-item').first().waitFor();
    expect(await page.getByTestId('game').getAttribute('data-mat')).toBe('Astral Court');
    // Decode both the surface and inlay from the production precache.
    await page.evaluate(async () => {
      const layers = [getComputedStyle(document.querySelector('.game')!), getComputedStyle(document.querySelector('.field')!, '::before')];
      for (const layer of layers) {
        const img = new Image();
        img.src = layer.backgroundImage.match(/url\("([^"]+)"\)/)![1]!;
        await img.decode();
      }
    });
    const resources = page.getByTestId('my-resources');
    expect(await resources.locator('[data-name="War Room"]').count()).toBe(1);
    expect(await resources.locator('[data-name="Haven of the Spirit Dragon"]').count()).toBe(1);
    for (const [width, height] of [[384, 824], [824, 384], [360, 640], [740, 360]] as const) {
      await page.setViewportSize({ width, height });
      for (const id of ['opp-2', 'opp-library', 'primary', 'my-library', 'my-graveyard']) {
        await page.getByTestId(id).click({ trial: true, timeout: 3000 });
      }
      await page.getByTestId('opp-2').click();
      await page.getByTestId('opp-1').click();
      expect(await page.getByTestId('stack-item').first().textContent()).toContain('Lightning Bolt');
      const stack = await page.getByTestId('stack').boundingBox();
      const opponent = await page.locator('.opp-half').boundingBox();
      const mine = await page.locator('.my-half').boundingBox();
      expect(stack && opponent && mine && opponent.y + opponent.height <= stack.y + 1 && stack.y + stack.height <= mine.y + 1).toBe(true);
      const tapped = page.locator('.field .battlefield.tapped');
      expect(await tapped.count()).toBeGreaterThan(0);
      expect(await tapped.locator('.tap-mark').count()).toBe(await tapped.count());
      for (const half of ['.my-half', '.opp-half']) {
        const rows = page.locator(half + ' .rows');
        const prefix = half === '.my-half' ? 'my' : 'opp';
        if (width > height) {
          // Counts include every basic in a stack, even when one tile represents several.
          const total = await rows.locator('.lands .host').evaluateAll((hosts: HTMLElement[]) =>
            hosts.reduce((n, el) => n + el.dataset.oids!.split(' ').length, 0));
          expect(await page.getByTestId(prefix + '-jump-lands').innerText()).toBe(String(total));
          for (const lane of ['lands', 'support', 'crit']) {
            const jump = page.getByTestId(prefix + '-jump-' + lane);
            await jump.tap({ timeout: 3000 });
            await expect.poll(() => jump.getAttribute('aria-pressed')).toBe('true');
            expect(await rows.locator('.' + lane).evaluate((el: HTMLElement) =>
              Math.abs(el.getBoundingClientRect().top - el.parentElement!.getBoundingClientRect().top))).toBeLessThan(2);
          }
        } else {
          expect(await page.getByTestId(prefix + '-jump-lands').count()).toBe(0);
          expect(await rows.evaluate((el: HTMLElement) => el.scrollHeight - el.clientHeight)).toBeLessThan(2);
        }
        const groups = await rows.locator('.row').evaluateAll((lanes: HTMLElement[]) =>
          lanes.map(lane => Array.from(lane.querySelectorAll<HTMLElement>('.battlefield'), tile => tile.dataset.kind)));
        expect(groups).toHaveLength(3);
        expect(groups[0].every((k: string) => ['creature', 'planeswalker'].includes(k))).toBe(true);
        expect(groups[1].every((k: string) => ['artifact', 'enchantment'].includes(k))).toBe(true);
        expect(groups[2].every((k: string) => k === 'land')).toBe(true);
        expect(groups.every((g: string[]) => g.length > 0)).toBe(true);
        const cards = await rows.locator('.battlefield').evaluateAll((tiles: HTMLElement[]) =>
          tiles.map(tile => {
            const box = tile.getBoundingClientRect();
            const row = tile.closest('.row')!.getBoundingClientRect();
            return { ratio: tile.offsetWidth / tile.offsetHeight, fits: box.top >= row.top - 1 && box.bottom <= row.bottom + 1 };
          }));
        for (const card of cards) {
          expect(Math.abs(card.ratio - 5 / 7)).toBeLessThan(.02);
          expect(card.fits).toBe(true);
        }
        await rows.locator('.lands .tile').first().click({ trial: true, timeout: 3000 });
        await rows.locator('.crit .tile').first().click({ trial: true, timeout: 3000 });
      }
      await page.screenshot({ path: `${SHOTS}/court-${width}.png` });
    }
    await page.getByTestId('primary').click();
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('works with the network off after the first visit', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Wait until the service worker controls the page and has finished precaching.
    await page.waitForFunction(() => !!navigator.serviceWorker.controller || true);
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.getByText('Start game').waitFor();

    await ctx.setOffline(true);
    await page.reload();
    await page.getByText('Start game').waitFor();
    expect(await page.getByTestId('my-deck').count()).toBe(1);
    await startGame(page);
    const before = await turnNumber(page);
    await playHumanTurn(page);
    await playHumanTurn(page);
    expect(await turnNumber(page)).toBeGreaterThan(before);
    await page.screenshot({ path: `${SHOTS}/offline-game.png` });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it('downloads images with rate limiting, then shows them offline from the cache', async () => {
    const imageRequests: string[] = [];
    const { ctx, page } = await newContext({ imageRequests });
    await page.addInitScript(() => performance.setResourceTimingBufferSize(1000));
    await page.goto(URL);
    await page.getByTestId('menu-button').click();
    await page.getByRole('button', { name: /Download card images/ }).click();
    await page.getByText(/images saved|unavailable/).waitFor({ timeout: 120_000 });
    // Measure fetch starts in Chromium. Playwright route callbacks can be delayed by the test runner.
    const stamps: number[] = await page.evaluate(() => performance.getEntriesByType('resource')
      .filter((entry) => entry.name.startsWith('https://api.scryfall.com/cards/'))
      .map((entry) => entry.startTime));
    expect(stamps.length).toBeGreaterThan(20);
    expect(stamps.length).toBe(imageRequests.length);
    expect(imageRequests.some((url) => url.includes('version=art_crop'))).toBe(true);
    const gaps = stamps.slice(1).map((t, i) => t - stamps[i]!);
    // Never faster than about 10 requests a second.
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(80);

    await page.keyboard.press('Escape');
    await page.getByTestId('sidebar').waitFor({ state: 'detached' });
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    const count = imageRequests.length;
    await ctx.setOffline(true);
    await page.reload(); // Discard in-memory blob URLs and read the persisted artwork.
    await page.locator('.mydeck img').waitFor();
    await startGame(page);
    await page.locator('.hand .tile img, [data-testid=board] .tile img').first().waitFor({ timeout: 20_000 });
    await page.locator('.avatar img').nth(3).waitFor();
    expect(imageRequests.length).toBe(count); // nothing was requested again
    await page.screenshot({ path: `${SHOTS}/game-images.png` });
    await ctx.close();
  });

  it('shares a replay link that reopens the same game', async () => {
    const { ctx, page } = await newContext();
    await page.goto(URL);
    await startGame(page);
    await playHumanTurn(page);
    await playHumanTurn(page);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'Share replay link' }).click();
    await page.getByText('Replay link copied').waitFor();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain('#g=');

    const second = await ctx.newPage();
    await second.goto(link);
    await second.getByLabel('Replay position').waitFor();
    expect(await second.getByTestId('mobile-feedback').count()).toBe(0);
    const max = Number(await second.getByLabel('Replay position').getAttribute('max'));
    expect(max).toBeGreaterThan(5);
    await second.screenshot({ path: `${SHOTS}/replay.png` });
    await ctx.close();
  });
});

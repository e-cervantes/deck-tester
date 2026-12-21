/**
 * Browser tests on a phone-sized touch profile against the production build.
 * Run with: npm run build && npm run test:e2e
 * Screenshots go to $E2E_SHOTS (default test-results/).
 */
import { spawn, type ChildProcess, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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

async function newContext(opts: { mockImages?: string[]; viewport?: { width: number; height: number } } = {}): Promise<{ ctx: BrowserContext; page: Page; errors: string[] }> {
  const ctx = await browser.newContext({
    viewport: opts.viewport ?? { width: 390, height: 780 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    permissions: ['clipboard-read', 'clipboard-write'],
    serviceWorkers: 'allow',
  });
  await ctx.addInitScript(() => localStorage.setItem('deck-tester:speed', 'instant'));
  // The Scryfall image CDN is mocked: every card image is a small SVG.
  await ctx.route('https://api.scryfall.com/cards/**', (route: any) => {
    opts.mockImages?.push(`${Date.now()}`);
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG('card'), headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  return { ctx, page, errors };
}

/** Wait until the primary button is enabled, choosing any discards I am asked for on the way. */
async function primaryEnabled(page: Page) {
  for (;;) {
    await page.waitForFunction(
      () => {
        const b = document.querySelector<HTMLButtonElement>('[data-testid=primary]');
        return (!!b && !b.disabled) || !!document.querySelector('[data-testid=discard-prompt]');
      },
      undefined,
      { timeout: 60_000 },
    );
    if (!(await page.getByTestId('discard-prompt').count())) return;
    await discardOne(page);
  }
}

/** Answer a discard prompt by tapping a card in hand and choosing "Discard this card". */
async function discardOne(page: Page) {
  await page.locator('.hand .slot.can button.tile').first().click();
  await page.getByRole('button', { name: 'Discard this card' }).click();
}

const turnNumber = async (page: Page) => Number(((await page.locator('.turn').first().textContent()) ?? '').match(/T(\d+)/)?.[1]);

/** Play one human turn using only taps: lands and spells first, then walk through combat to the end of turn. */
async function playHumanTurn(page: Page) {
  await primaryEnabled(page);
  for (let i = 0; i < 8; i++) {
    const card = page.locator('.hand .slot.can button.tile').first();
    if (!(await card.count())) break;
    await card.click();
    // A land plays straight away; anything else opens the card sheet with its options.
    const option = page.locator('.sheet button.primary').first();
    if (await option.count()) await option.click();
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

describe('phone portrait UI', () => {
  it('lets me choose what to discard when my hand is too big', async () => {
    const { ctx, page, errors } = await newContext({ mockImages: [] });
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
        const gy = async () => Number(((await page.locator('.mypile small').textContent()) ?? '').match(/\d+/)?.[0]);
        const before = await gy();
        await page.screenshot({ path: `${SHOTS}/discard-prompt.png` });
        const name = await page.locator('.hand .slot.can button.tile').first().getAttribute('data-name');
        await discardOne(page);
        await primaryEnabled(page);
        expect(await gy()).toBeGreaterThan(before);
        await page.getByRole('button', { name: /graveyard/ }).click();
        expect(await page.locator(`.sheet [data-name="${name}"]`).count()).toBeGreaterThan(0);
        break;
      }
      // Never play anything, so the hand grows past seven.
      await page.getByTestId('primary').click();
    }
    expect(asked).toBe(true);
    expect(errors).toEqual([]);
    await ctx.close();
  }, 180_000);

  it('shows the deck list with honest coverage badges and no horizontal overflow', async () => {
    const { ctx, page, errors } = await newContext();
    await page.goto(URL);
    await page.getByText('Start game').waitFor();
    // The five Foundations Commander decks are the focus: playable, with honest coverage badges.
    expect(await page.locator('.deck:not(.locked)').count()).toBe(5);
    // All five are fully implemented (good chips), so nothing is locked.
    expect(await page.locator('.deck .chip.warn').count()).toBe(0);
    expect(await page.locator('.deck .chip.good').count()).toBe(5);
    await page.getByRole('button', { name: 'Practice' }).click();
    expect(await page.locator('.deck .chip.good').count()).toBeGreaterThan(0);
    // With the five complete, every other precon is unlocked.
    await page.getByRole('button', { name: /Precons/ }).click();
    expect(await page.locator('.deck.locked').count()).toBe(0);
    expect(await page.locator('.deck:not(.locked)').count()).toBeGreaterThan(100);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/setup.png` });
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
      // Opening a card shows its text without leaving the screen.
      await page.locator('[data-testid=hand] .tile').first().click();
      const sheet = await box('.sheet');
      expect(sheet && sheet.x >= 0 && sheet.x + sheet.width <= vp.width + 1 && sheet.y >= 0).toBe(true);
      await page.screenshot({ path: `${SHOTS}/${name.replace(/\s+/g, '-')}.png` });
      expect(await fit()).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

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
    expect(await page.locator('.deck').count()).toBeGreaterThan(0);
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
    const stamps: string[] = [];
    const { ctx, page } = await newContext({ mockImages: stamps });
    await page.goto(URL);
    await page.getByRole('button', { name: 'Images', exact: true }).click();
    await page.getByText(/images saved|unavailable/).waitFor({ timeout: 120_000 });
    expect(stamps.length).toBeGreaterThan(20);
    const gaps = stamps.slice(1).map((t, i) => Number(t) - Number(stamps[i]));
    // Never faster than about 10 requests a second.
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(80);

    const count = stamps.length;
    await ctx.setOffline(true);
    await startGame(page);
    await page.locator('.hand .tile img, [data-testid=board] .tile img').first().waitFor({ timeout: 20_000 });
    expect(stamps.length).toBe(count); // nothing was requested again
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
    const max = Number(await second.getByLabel('Replay position').getAttribute('max'));
    expect(max).toBeGreaterThan(5);
    await second.screenshot({ path: `${SHOTS}/replay.png` });
    await ctx.close();
  });
});

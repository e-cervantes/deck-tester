/**
 * Two phones play each other in the browser. Each has its own Chromium, as on two devices. The camera of one films
 * the screen of the other: the picture it gets is a screenshot of the other page, so the real QR code is really read.
 *
 *   FRIEND_TURNS=30 plays longer before the connection is cut (5 is the default);
 *   FRIEND_DECKS=TemurRoar_TDC,HatsuneMiku_SLD picks the host's and the guest's deck.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { SharedGame } from '../../src/ui/share';

/* eslint-disable @typescript-eslint/no-explicit-any */
const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: { launch: (o?: any) => Promise<any> } };
const PORT = 4175;
const URL = `http://localhost:${PORT}/`;
const SHOTS = process.env.E2E_SHOTS ?? 'test-results';
const TURNS = Number(process.env.FRIEND_TURNS ?? 5);
const DECKS = process.env.FRIEND_DECKS?.split(',');
const CURRENT = 'deck-tester:current-game';
let server: ChildProcess;
let browsers: any[] = [];

beforeAll(async () => {
  execSync('npx vite build', { stdio: 'ignore' });
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; ; i++) {
    if (await fetch(URL).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error('preview server did not start');
    await new Promise((r) => setTimeout(r, 250));
  }
  browsers = await Promise.all([chromium.launch(), chromium.launch()]);
  mkdirSync(SHOTS, { recursive: true });
});
afterAll(async () => {
  await Promise.all(browsers.map((b) => b.close()));
  server?.kill();
});

interface Phone { page: any; ctx: any; errors: string[] }

/** `camera: false`: the browser has no camera, so codes are copied and pasted. */
async function phone(k: 0 | 1, camera = true): Promise<Phone> {
  const ctx = await browsers[k].newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route(/scryfall/, (r: any) => r.abort());
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  await page.addInitScript(({ on, deck }: { on: boolean; deck?: string }) => {
    if (deck && !localStorage.getItem('deck-tester:setup')) localStorage.setItem('deck-tester:setup', JSON.stringify({ slots: Array(4).fill(deck) }));
    localStorage.setItem('deck-tester:images', 'off');
    localStorage.setItem('deck-tester:speed', 'fast');
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1280;
    const ctx2 = canvas.getContext('2d') as CanvasRenderingContext2D;
    navigator.mediaDevices.getUserMedia = async () => {
      if (!on) throw new DOMException('No camera', 'NotFoundError');
      const paint = () => {
        ctx2.fillStyle = '#334';
        ctx2.fillRect(0, 0, 720, 1280);
        const seen = (window as any).seen as HTMLImageElement | undefined;
        // Held a little askew, as a person holds a phone.
        if (seen) {
          ctx2.save();
          ctx2.translate(360, 640);
          ctx2.rotate(0.05);
          ctx2.drawImage(seen, -330, -330 * (seen.height / seen.width), 660, 660 * (seen.height / seen.width));
          ctx2.restore();
        }
      };
      setInterval(paint, 100);
      return canvas.captureStream(10);
    };
  }, { on: camera, deck: DECKS?.[k] });
  await page.goto(URL);
  return { page, ctx, errors };
}

/** Point the camera of one phone at the screen of the other. */
async function film(from: Phone, at: Phone) {
  await at.page.getByTestId('qr').waitFor();
  // Aim at the code, with some of the screen around it.
  const box = await at.page.getByTestId('qr').boundingBox();
  const shot = (await at.page.screenshot({ clip: { x: 0, y: Math.max(0, box.y - 60), width: 390, height: box.height + 120 } })).toString('base64');
  await from.page.getByTestId('camera').waitFor();
  await from.page.evaluate(async (src: string) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    (window as any).seen = img;
  }, shot);
}

async function setup(p: Phone, name: string) {
  await p.page.getByRole('radio', { name: '1v1', exact: true }).tap();
  await p.page.getByRole('radio', { name: 'Friend', exact: true }).tap();
  await p.page.getByLabel('Your name').fill(name);
}

/** The two scans, as two people do them. */
async function scan(host: Phone, guest: Phone) {
  await film(guest, host);
  await guest.page.getByTestId('qr').waitFor();
  await host.page.getByRole('button', { name: 'Next: scan the reply' }).tap();
  await film(host, guest);
}

async function start(camera = true): Promise<[Phone, Phone]> {
  const [host, guest] = await Promise.all([phone(0, camera), phone(1, camera)]);
  await setup(host, 'Ana');
  await host.page.screenshot({ path: `${SHOTS}/friend-setup.png` });
  await setup(guest, 'Ben');
  await host.page.getByRole('button', { name: 'Host', exact: true }).tap();
  await guest.page.getByRole('button', { name: 'Join', exact: true }).tap();
  return [host, guest];
}

/** What a person does next on this phone, or false when it is not their move. */
async function move(p: Phone): Promise<boolean> {
  const { page } = p;
  if (await page.getByTestId('game-over').count()) return false;
  const tap = async (loc: any) => {
    await loc.first().tap({ timeout: 3000 }).catch(() => {});
    return true;
  };
  for (const id of ['keep', 'confirm-mode', 'scry-top', 'search-none', 'ward-decline', 'may-no', 'payx-decline', 'play-none', 'pick-none', 'endcombat-no', 'decline-discard']) {
    const b = page.locator(`[data-testid=${id}]:enabled`);
    if (await b.count()) return tap(b);
  }
  const done = page.locator('[data-testid=upto-done]:enabled, [data-testid=name-done]:enabled, .sheet button.primary:enabled');
  if (await page.locator('.sheet').count()) {
    if (await done.count()) return tap(done);
    const option = page.locator('.sheet [aria-pressed=false]:enabled, .sheet [data-testid=mode-option]:enabled, .sheet [data-testid=name-option]:enabled');
    if (await option.count()) return tap(option);
    return tap(page.locator('.sheet button[aria-label=Close]'));
  }
  if (await page.getByTestId('discard-prompt').count()) return tap(page.locator('.hand .slot.can button.tile'));
  const primary = page.locator('[data-testid=primary]:enabled, button.primary.orb:enabled');
  if (!(await primary.count())) return false;
  const land = page.locator('.hand .slot.can button.tile');
  if ((await land.count()) && /To combat/.test(await primary.first().innerText())) return tap(land);
  return tap(primary);
}

const saved = async (p: Phone) => {
  await p.page.evaluate(() => dispatchEvent(new Event('pagehide')));
  return JSON.parse(await p.page.evaluate((k: string) => localStorage.getItem(k), CURRENT)) as SharedGame;
};

/** Both play until `enough` says so. Fails when nobody can move for a while. */
async function play(a: Phone, b: Phone, enough: () => Promise<boolean>) {
  let idle = 0;
  for (let i = 0; i < 200 * TURNS; i++) {
    if (await enough()) return;
    const moved = (await move(a)) || (await move(b));
    idle = moved ? 0 : idle + 1;
    if (idle > 40) throw new Error(`nobody can move:\n${await a.page.locator('.actions').innerText()}\n${await b.page.locator('.actions').innerText()}`);
    await a.page.waitForTimeout(moved ? 60 : 150);
  }
  throw new Error('too many moves');
}
const turn = async (p: Phone) => Number(((await p.page.locator('.turn').first().textContent()) ?? '').match(/T(\d+)/)?.[1] ?? 0);

/** Nobody is in the middle of a move, so both phones have the same actions. */
async function settled(a: Phone, b: Phone) {
  for (let i = 0; i < 40; i++) {
    const [x, y] = [await saved(a), await saved(b)];
    if (x.actions.length === y.actions.length) {
      expect(y.actions).toEqual(x.actions);
      return [x, y] as const;
    }
    await a.page.waitForTimeout(100);
  }
  throw new Error('the phones did not settle');
}

describe('playing a friend by QR code', () => {
  it('makes two scans, shows both decks, plays, connects again, concedes and starts a rematch', async () => {
    const [host, guest] = await start();
    await host.page.getByTestId('qr').waitFor();
    await host.page.screenshot({ path: `${SHOTS}/friend-host.png` });
    await scan(host, guest);
    await Promise.all([host, guest].map((p) => p.page.getByTestId('lobby-friend').waitFor()));
    expect(await host.page.getByTestId('lobby-friend').innerText()).toMatch(/Ben/i);
    expect(await guest.page.getByTestId('lobby-friend').innerText()).toMatch(/Ana/i);

    // The guest changes their deck, and the host sees it.
    if (!DECKS) {
      await guest.page.getByRole('button', { name: 'Change ›' }).tap();
      await guest.page.getByTestId('deck-picker').locator('.deck').nth(2).tap();
    }
    const deck = await guest.page.getByTestId('lobby-me').locator('b').first().innerText();
    await host.page.getByTestId('lobby-friend').getByText(deck, { exact: true }).waitFor();
    await host.page.screenshot({ path: `${SHOTS}/friend-lobby.png` });
    await host.page.getByRole('button', { name: 'Start game' }).tap();
    await Promise.all([host, guest].map((p) => p.page.getByTestId('game').waitFor()));

    await play(host, guest, async () => (await turn(host)) >= TURNS && (await turn(guest)) >= TURNS);
    const [mine, theirs] = await settled(host, guest);
    expect([mine.friend?.seat, theirs.friend?.seat]).toEqual([0, 1]);
    // Each sees their own hand from below and the other's name on top.
    expect(await host.page.getByTestId('opp-1').innerText()).toContain('Ben');
    expect(await guest.page.getByTestId('opp-0').innerText()).toContain('Ana');
    await guest.page.screenshot({ path: `${SHOTS}/friend-table.png` });

    // While playing, no link that shows both hands can be made.
    await host.page.getByRole('button', { name: 'Menu' }).tap();
    expect(await host.page.getByRole('button', { name: 'Share replay link' }).count()).toBe(0);
    await host.page.locator('.sheet button[aria-label=Close]').tap();

    // The guest's app is closed and opened again: both connect again and go on.
    await guest.page.reload();
    await host.page.getByTestId('link-lost').waitFor();
    await host.page.screenshot({ path: `${SHOTS}/friend-lost.png` });
    await guest.page.getByText(/^1v1 · .* vs Ana · turn \d+$/).waitFor();
    await guest.page.getByRole('button', { name: 'Continue', exact: true }).tap();
    await host.page.getByTestId('link-lost').getByRole('button', { name: 'Connect again' }).tap();
    await scan(host, guest);
    await Promise.all([host, guest].map((p) => p.page.getByTestId('connect').waitFor({ state: 'detached' })));
    await host.page.getByTestId('link-lost').waitFor({ state: 'detached' });
    const before = (await settled(host, guest))[0].actions.length;
    const now = await turn(host);
    await play(host, guest, async () => (await turn(host)) >= now + 2 && (await turn(guest)) >= now + 2);
    expect((await settled(host, guest))[0].actions.length).toBeGreaterThan(before);

    // 104.3a: the guest concedes, whoever's turn it is.
    await guest.page.getByRole('button', { name: 'Menu' }).tap();
    await guest.page.getByTestId('concede').tap();
    await guest.page.getByRole('button', { name: 'Tap again to concede' }).tap();
    await host.page.getByTestId('game-over').getByText('Victory').waitFor();
    await guest.page.getByTestId('game-over').getByText('Defeat').waitFor();
    expect(await host.page.getByTestId('conceded').innerText()).toBe('Ben conceded');

    // Play again: back in the lobby without scanning.
    await host.page.getByRole('button', { name: 'Play again' }).tap();
    await host.page.getByRole('button', { name: 'Waiting for Ben' }).waitFor();
    await guest.page.getByRole('button', { name: 'Play again' }).tap();
    await host.page.getByRole('button', { name: 'Start game' }).tap();
    await Promise.all([host, guest].map((p) => p.page.getByTestId('game').waitFor()));
    await play(host, guest, async () => (await turn(host)) >= 2);

    // Leaving says so on the other phone.
    await host.page.getByRole('button', { name: 'Menu' }).tap();
    await host.page.getByRole('button', { name: 'Leave game' }).tap();
    await guest.page.getByText('Ana left the game').waitFor();
    expect([...host.errors, ...guest.errors]).toEqual([]);
    await Promise.all([host.ctx.close(), guest.ctx.close()]);
  }, 180_000 + 15_000 * TURNS);

  it('connects without a camera by copying the codes, and explains a wrong code', async () => {
    const [host, guest] = await start(false);
    const code = async (p: Phone) => (await p.page.getByTestId('qr').getAttribute('data-code')) as string;
    const paste = async (p: Phone, text: string) => {
      await p.page.getByLabel('Code from your friend').fill(text);
      await p.page.getByRole('button', { name: 'Use this code' }).tap();
    };
    const offer = await code(host);
    await paste(guest, 'hello');
    await guest.page.getByText('That is not a Deck Tester code.').waitFor();
    await paste(guest, offer.replace(/~[\d.]+~/, '~0.1.0~'));
    await guest.page.getByText('Your friend has version 0.1.0').waitFor();
    await paste(guest, offer);
    const reply = await code(guest);
    await host.page.getByRole('button', { name: 'Next: scan the reply' }).tap();
    await paste(host, offer);
    await host.page.getByText('That is a host code.').waitFor();
    await paste(host, reply.replace(/~[^~]+$/, '~old1'));
    await host.page.getByText('That reply is for an older code.').waitFor();
    await paste(host, reply);
    await Promise.all([host, guest].map((p) => p.page.getByTestId('lobby-friend').waitFor()));
    await guest.page.getByRole('button', { name: 'Leave the lobby' }).tap();
    await host.page.getByText('Ben left.').waitFor();
    await guest.page.getByRole('button', { name: 'Host', exact: true }).waitFor();
    expect([...host.errors, ...guest.errors]).toEqual([]);
    await Promise.all([host.ctx.close(), guest.ctx.close()]);
  });
});

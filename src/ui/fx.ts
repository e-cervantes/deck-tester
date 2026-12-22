/**
 * Visual effects for permanents leaving the battlefield: destroyed ones shatter, exiled ones dissolve into light,
 * and three or more leaving at once (a board wipe or a multi-target spell) get a sweep across the table first.
 * Display only: which permanents left and where they went is read from two game states, never decided here.
 */
import type { GameState } from '../engine';

export type LeaveKind = 'destroy' | 'exile';
export interface Leave {
  id: number;
  owner: number;
  kind: LeaveKind;
}

/** At least this many permanents leaving in one step is shown as a wipe. */
export const WIPE_AT = 3;

/**
 * Permanents on the battlefield in `prev` that are gone in `next`: to a graveyard, the command zone or
 * out of existence (tokens) counts as destroyed; to exile as exiled. Bounces to hand or library and control
 * changes are not shown.
 */
export function leavingPermanents(prev: GameState, next: GameState): Leave[] {
  const out: Leave[] = [];
  for (const q of prev.players) {
    for (const id of q.battlefield) {
      if (next.players.some((p) => p.battlefield.includes(id) || p.hand.includes(id) || p.library.includes(id))) continue;
      const kind: LeaveKind = next.players.some((p) => p.exile.includes(id)) ? 'exile' : 'destroy';
      out.push({ id, owner: q.id, kind });
    }
  }
  return out;
}

export function isWipe(leaves: Leave[]): boolean {
  return leaves.length >= WIPE_AT;
}

/** The colour of a wipe's sweep: red when most went to the graveyard, pale blue when most were exiled. */
export function wipeColor(leaves: Leave[]): string {
  const exiled = leaves.filter((l) => l.kind === 'exile').length;
  return exiled * 2 > leaves.length ? '#cfe9ff' : '#ff5b4a';
}

/** A copy of an on-screen element, fixed over it, that can be animated after the real one is gone. */
function ghost(el: HTMLElement, host: HTMLElement): HTMLElement {
  const r = el.getBoundingClientRect();
  const g = el.cloneNode(true) as HTMLElement;
  g.removeAttribute('data-oids');
  g.removeAttribute('data-testid');
  g.setAttribute('aria-hidden', 'true');
  g.classList.add('fx-ghost');
  Object.assign(g.style, {
    position: 'fixed',
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: '0',
    pointerEvents: 'none',
    zIndex: '90',
  });
  host.appendChild(g);
  return g;
}

const done = (a: Animation) => a.finished.then(() => undefined, () => undefined);

/** Four jagged shards of the card, which flash red, shake, then fly apart and fade. */
function shatter(el: HTMLElement, host: HTMLElement, ms: number, delay: number): Promise<void> {
  const shards = [
    'polygon(0 0, 100% 0, 58% 44%, 0 38%)',
    'polygon(100% 0, 100% 100%, 62% 61%, 58% 44%)',
    'polygon(100% 100%, 0 100%, 41% 57%, 62% 61%)',
    'polygon(0 100%, 0 38%, 58% 44%, 41% 57%)',
  ];
  const dirs = [
    [-0.15, -1],
    [1, -0.2],
    [0.2, 1],
    [-1, 0.25],
  ];
  return Promise.all(
    shards.map((clip, i) => {
      const g = ghost(el, host);
      g.style.clipPath = clip;
      const [dx, dy] = dirs[i] as [number, number];
      const rot = (i % 2 ? 1 : -1) * (18 + i * 7);
      const a = g.animate(
        [
          { transform: 'none', filter: 'none', opacity: 1 },
          { transform: 'translateX(-2px)', filter: 'brightness(1.5) sepia(1) hue-rotate(-35deg) saturate(5)', opacity: 1, offset: 0.18 },
          { transform: 'translateX(2px)', filter: 'brightness(1.5) sepia(1) hue-rotate(-35deg) saturate(5)', opacity: 1, offset: 0.32 },
          { transform: `translate(${dx * 46}px, ${dy * 46 + 18}px) rotate(${rot}deg) scale(0.85)`, filter: 'brightness(0.7) grayscale(0.6)', opacity: 0 },
        ],
        { duration: ms, delay, easing: 'cubic-bezier(.4,0,.7,1)', fill: 'both' },
      );
      return done(a).then(() => g.remove());
    }),
  ).then(() => undefined);
}

/** The card glows white, rises and blurs away into light. */
function dissolve(el: HTMLElement, host: HTMLElement, ms: number, delay: number): Promise<void> {
  const g = ghost(el, host);
  const a = g.animate(
    [
      { transform: 'none', filter: 'none', opacity: 1 },
      { transform: 'scale(1.06)', filter: 'brightness(2.2) drop-shadow(0 0 10px #bfe6ff)', opacity: 1, offset: 0.35 },
      { transform: 'translateY(-26px) scale(1.15)', filter: 'brightness(3) blur(6px) drop-shadow(0 0 16px #e8f6ff)', opacity: 0 },
    ],
    { duration: ms * 1.15, delay, easing: 'ease-out', fill: 'both' },
  );
  return done(a).then(() => g.remove());
}

/** A band of light that crosses the table from top to bottom. */
function sweep(host: HTMLElement, color: string, ms: number): Promise<void> {
  const r = host.getBoundingClientRect();
  const band = document.createElement('div');
  band.className = 'fx-sweep';
  band.setAttribute('aria-hidden', 'true');
  Object.assign(band.style, {
    position: 'fixed',
    left: `${r.left}px`,
    width: `${r.width}px`,
    top: `${r.top}px`,
    height: '90px',
    pointerEvents: 'none',
    zIndex: '89',
    background: `linear-gradient(180deg, transparent, ${color}55 45%, ${color} 50%, ${color}55 55%, transparent)`,
    boxShadow: `0 0 40px ${color}88`,
  });
  host.appendChild(band);
  const a = band.animate(
    [
      { transform: 'translateY(-90px)', opacity: 0 },
      { opacity: 1, offset: 0.1 },
      { opacity: 1, offset: 0.85 },
      { transform: `translateY(${r.height}px)`, opacity: 0 },
    ],
    { duration: ms, easing: 'ease-in-out' },
  );
  return done(a).then(() => band.remove());
}

/** A seat tab flashes when one of that player's unseen permanents leaves. */
function pulseSeat(el: HTMLElement, kind: LeaveKind, ms: number): Promise<void> {
  const c = kind === 'exile' ? '#cfe9ff' : '#ff5b4a';
  return done(el.animate([{ boxShadow: `0 0 0 0 ${c}00` }, { boxShadow: `0 0 0 3px ${c}`, offset: 0.4 }, { boxShadow: `0 0 0 0 ${c}00` }], { duration: ms }));
}

/**
 * Plays the effects for the permanents that left, over the old board: each card is hidden under its ghost.
 * Resolves, once every effect has finished, with the hidden elements; show them again (`showAgain`)
 * after the new board is on screen, since a stacked group that lost only some cards stays.
 */
export function playLeaves(leaves: Leave[], opts: { ms: number; find: (id: number) => HTMLElement | null; seat: (owner: number) => HTMLElement | null }): Promise<HTMLElement[]> {
  const host = document.querySelector<HTMLElement>('[data-testid="game"]');
  if (!host || !leaves.length || opts.ms <= 0) return Promise.resolve([]);
  const hostRect = host.getBoundingClientRect();
  const wipe = isWipe(leaves);
  const sweepMs = opts.ms * 1.2;
  const jobs: Promise<void>[] = [];
  if (wipe) jobs.push(sweep(host, wipeColor(leaves), sweepMs));
  const seen = new Set<HTMLElement>();
  const pulsed = new Set<number>();
  leaves.forEach((l, i) => {
    const el = opts.find(l.id);
    if (el && !seen.has(el)) {
      seen.add(el);
      // In a wipe each card breaks as the sweep reaches it; otherwise several targets go one shortly after another.
      const r = el.getBoundingClientRect();
      const delay = wipe ? Math.max(0, ((r.top + r.height / 2 - hostRect.top) / Math.max(1, hostRect.height)) * sweepMs * 0.9) : i * opts.ms * 0.18;
      jobs.push(l.kind === 'exile' ? dissolve(el, host, opts.ms, delay) : shatter(el, host, opts.ms, delay));
      el.style.visibility = 'hidden';
      return;
    }
    if (el || pulsed.has(l.owner)) return;
    const seat = opts.seat(l.owner);
    if (seat) {
      pulsed.add(l.owner);
      jobs.push(pulseSeat(seat, l.kind, opts.ms * 1.2));
    }
  });
  // Never hold the game up: past the longest effect, clear whatever is left and go on.
  const limit = new Promise<void>((r) => setTimeout(r, sweepMs * 2 + opts.ms * 2 + 1000));
  return Promise.race([Promise.all(jobs).then(() => undefined), limit]).then(() => {
    for (const g of host.querySelectorAll('.fx-ghost, .fx-sweep')) g.remove();
    return [...seen];
  });
}

export function showAgain(els: HTMLElement[]): void {
  for (const el of els) el.style.visibility = '';
}

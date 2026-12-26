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

// ---------------------------------------------------------------------------
// Draws and mills
// ---------------------------------------------------------------------------

export interface LibraryMove {
  player: number;
  ids: number[];
}

/** At most this many flying cards per player and move; the rest are counted on the badge. */
export const MOVE_CARDS_SHOWN = 5;

/**
 * Cards that left a library between two states: drawn (into a hand) and milled (into a graveyard), per player
 * whose library they left. Nothing is shown while the opening hands are dealt or mulliganed.
 */
export function libraryMoves(prev: GameState, next: GameState): { draws: LibraryMove[]; mills: LibraryMove[] } {
  const draws: LibraryMove[] = [];
  const mills: LibraryMove[] = [];
  if (prev.mulligan || next.mulligan) return { draws, mills };
  for (const q of prev.players) {
    if (!q.library.length) continue;
    const lib = new Set(q.library);
    const drawn: number[] = [];
    const milled: number[] = [];
    for (const p of next.players) {
      for (const id of p.hand) if (lib.has(id)) drawn.push(id);
      for (const id of p.graveyard) if (lib.has(id)) milled.push(id);
    }
    if (drawn.length) draws.push({ player: q.id, ids: drawn });
    if (milled.length) mills.push({ player: q.id, ids: milled });
  }
  return { draws, mills };
}

/** A small fixed element over the page, centred on a point. */
function floater(host: HTMLElement, cls: string, x: number, y: number, w: number, h: number): HTMLElement {
  const el = document.createElement('div');
  el.className = `fx-move ${cls}`;
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { position: 'fixed', left: `${x - w / 2}px`, top: `${y - h / 2}px`, width: `${w}px`, height: `${h}px`, pointerEvents: 'none', zIndex: '91' });
  host.appendChild(el);
  return el;
}

const centre = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** "+3" / "Mill 4" over a pile, rising and fading. */
function badge(host: HTMLElement, at: HTMLElement, text: string, color: string, ms: number): Promise<void> {
  const { x, y } = centre(at);
  const b = floater(host, 'fx-badge', x, y - 18, 64, 20);
  b.textContent = text;
  Object.assign(b.style, { color, font: '900 14px system-ui, sans-serif', textAlign: 'center', textShadow: '0 1px 3px #000, 0 0 6px #000' });
  return done(b.animate([{ transform: 'translateY(6px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.2 }, { transform: 'translateY(-14px)', opacity: 0 }], { duration: ms * 2.2, easing: 'ease-out', fill: 'both' })).then(() => b.remove());
}

/**
 * One card flies from `from` to `to` on a shallow arc. A drawn card stays face down; a milled card turns face up
 * on the way (showing its name) and sinks into the graveyard darkened.
 */
function fly(host: HTMLElement, from: HTMLElement, to: HTMLElement, kind: 'draw' | 'mill', ms: number, delay: number, name = ''): Promise<void> {
  const a = centre(from);
  const b = centre(to);
  const card = floater(host, `fx-card fx-${kind}`, a.x, a.y, 30, 42);
  Object.assign(card.style, {
    borderRadius: '4px',
    border: '1px solid #0008',
    boxShadow: '0 3px 8px #000a',
    background: 'repeating-linear-gradient(45deg, #5a3d8a 0 4px, #3f2a66 4px 8px)',
    color: '#111',
    font: '700 7px/1.1 system-ui, sans-serif',
    padding: '2px',
    overflow: 'hidden',
    boxSizing: 'border-box',
  });
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lift = -Math.min(60, 20 + Math.abs(dx) * 0.15);
  const frames: Keyframe[] =
    kind === 'draw'
      ? [
          { transform: 'translate(0, 0) scale(0.9)', opacity: 0 },
          { transform: `translate(${dx * 0.1}px, ${dy * 0.1 + lift * 0.5}px) scale(1.15)`, opacity: 1, offset: 0.15 },
          { transform: `translate(${dx * 0.6}px, ${dy * 0.6 + lift}px) scale(1.2) rotate(${dx > 0 ? 8 : -8}deg)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 0.2 },
        ]
      : [
          { transform: 'translate(0, 0) rotateY(0deg)', opacity: 0, filter: 'none' },
          { transform: `translate(${dx * 0.15}px, ${dy * 0.15 + lift}px) rotateY(90deg) scale(1.2)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5 + lift}px) rotateY(0deg) scale(1.3)`, opacity: 1, offset: 0.55, filter: 'none' },
          { transform: `translate(${dx}px, ${dy}px) scale(0.6) rotate(${dx > 0 ? 25 : -25}deg)`, opacity: 0, filter: 'grayscale(1) brightness(0.5)' },
        ];
  const anim = card.animate(frames, { duration: kind === 'mill' ? ms * 1.5 : ms, delay, easing: 'ease-in-out', fill: 'both' });
  if (kind === 'mill') {
    // Turn face up at the halfway point of the flip.
    const flip = setTimeout(() => {
      card.style.background = 'linear-gradient(#e8e0cc, #b9ae94)';
      card.textContent = name;
    }, delay + ms * 1.5 * 0.3);
    return done(anim).then(() => {
      clearTimeout(flip);
      card.remove();
    });
  }
  return done(anim).then(() => card.remove());
}

export interface MoveTargets {
  ms: number;
  /** A player's library on screen (their pile, or their seat tab when their side isn't shown). */
  library: (player: number) => HTMLElement | null;
  /** Where a drawn card lands: the card in your hand, the shown opponent's hand of backs, or their seat tab. */
  hand: (player: number, id: number) => HTMLElement | null;
  /** A player's graveyard on screen (the graveyard pill, or their seat tab). */
  graveyard: (player: number) => HTMLElement | null;
  name: (id: number) => string;
}

/**
 * Plays draw and mill effects over the new board. Cards drawn into your hand stay hidden until their card lands,
 * then pop in. Never holds the game up: the returned promise is only for tests and cleanup.
 */
export function playLibraryMoves(moves: { draws: LibraryMove[]; mills: LibraryMove[] }, t: MoveTargets): Promise<void> {
  const host = document.querySelector<HTMLElement>('[data-testid="game"]');
  if (!host || t.ms <= 0 || (!moves.draws.length && !moves.mills.length)) return Promise.resolve();
  const jobs: Promise<void>[] = [];
  const gap = t.ms * 0.22;
  for (const d of moves.draws) {
    const from = t.library(d.player);
    if (!from) continue;
    d.ids.slice(0, MOVE_CARDS_SHOWN).forEach((id, i) => {
      const to = t.hand(d.player, id);
      if (!to) return;
      const real = to.matches('[data-hid]') ? to : null;
      if (real) real.style.visibility = 'hidden';
      jobs.push(
        fly(host, from, to, 'draw', t.ms, i * gap).then(() => {
          if (!real) return;
          real.style.visibility = '';
          real.animate([{ transform: 'translateY(-10px) scale(1.12)', filter: 'brightness(1.6)' }, { transform: 'none', filter: 'none' }], { duration: t.ms * 0.6, easing: 'ease-out' });
        }),
      );
    });
    // Cards past the shown ones appear at once.
    for (const id of d.ids.slice(MOVE_CARDS_SHOWN)) {
      const el = t.hand(d.player, id);
      if (el?.matches('[data-hid]')) el.style.visibility = '';
    }
    if (d.ids.length > 1) jobs.push(badge(host, from, `+${d.ids.length}`, '#9fd7ff', t.ms));
  }
  for (const m of moves.mills) {
    const from = t.library(m.player);
    const to = t.graveyard(m.player);
    if (!from || !to) continue;
    m.ids.slice(0, MOVE_CARDS_SHOWN).forEach((id, i) => jobs.push(fly(host, from, to, 'mill', t.ms, i * gap, t.name(id))));
    jobs.push(badge(host, from, `Mill ${m.ids.length}`, '#d9b3ff', t.ms));
    jobs.push(done(to.animate([{ boxShadow: '0 0 0 0 #b07cff00' }, { boxShadow: '0 0 0 3px #b07cff', offset: 0.5 }, { boxShadow: '0 0 0 0 #b07cff00' }], { duration: t.ms * 1.5, delay: t.ms * 0.8 })));
  }
  const limit = new Promise<void>((r) => setTimeout(r, t.ms * 4 + MOVE_CARDS_SHOWN * gap + 500));
  return Promise.race([Promise.all(jobs).then(() => undefined), limit]).then(() => {
    for (const g of host.querySelectorAll('.fx-move')) g.remove();
    for (const el of host.querySelectorAll<HTMLElement>('[data-hid]')) if (el.style.visibility === 'hidden') el.style.visibility = '';
  });
}

/** Show a resolution only when the spell entered play or the engine recorded its effect. */
export function resolvedSpell(prev: GameState, next: GameState) {
  const top = prev.stack.at(-1);
  if (top?.kind !== 'spell' || top.fizzle || next.stack.some((item) => item.id === top.id)) return null;
  const entered = next.players.some((p) => p.battlefield.includes(top.source));
  const resolved = next.log.slice(prev.log.length).some((line) => line.endsWith(`: ${top.sourceName} resolves`));
  return entered || resolved ? top : null;
}

/** Which combat damage step was dealt between two states: the first-strike one, the regular one (also when combat is over by now), or none. */
export function damageDealt(prev: GameState, next: GameState): 'first' | 'regular' | null {
  if (!prev.combat || prev.combat.damageDone) return null;
  if (!next.combat || next.combat.damageDone) return 'regular';
  return !prev.combat.struck?.length && next.combat.struck?.length ? 'first' : null;
}

/** New damage marks on surviving combatants. No estimates from power or life loss. */
export function combatMarks(prev: GameState, next: GameState): Map<number, number> {
  const marks = new Map<number, number>();
  const c = prev.combat;
  if (!c || prev.step !== 'blockers' || !damageDealt(prev, next)) return marks;
  const survivors = new Set(next.players.flatMap(p => p.battlefield));
  for (const id of [...c.attackers.map(a => a.id), ...c.blocks.map(b => b.blocker)]) {
    if (!survivors.has(id)) continue;
    const added = next.objects[id]!.damage - prev.objects[id]!.damage;
    if (added > 0) marks.set(id, added);
  }
  return marks;
}

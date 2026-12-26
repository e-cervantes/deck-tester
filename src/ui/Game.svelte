<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import RowNav from './RowNav.svelte';
  import TouchAim from './TouchAim.svelte';
  import { destination, hit, type Aim, type Gesture } from './mobileDrag';
  import { inspectTouch } from './inspectTouch';
  import { chapterText, choiceDetails, freeCastPrompt, groupCopies, groupHeading, handOffset, landStacks, logLine, mayPrompt, copyPrompt, mobilePrompt, commandersOf, namePrompt, optionColor, ordered, origin, visibleExile, type Stack } from './table';
  import { setInspector } from './inspection';
  import CardInspector from './CardInspector.svelte';
  import TableHistory from './TableHistory.svelte';
  import PriorityStops from './PriorityStops.svelte';
  import { loadStops, saveStops, windows, type PriorityWindow } from './priority';
  import TableSettings from './TableSettings.svelte';
  import { mat, chime } from './preferences';
  import MobileZones, { type ZoneView } from './MobileZones.svelte';
  import MobileFeedback from './MobileFeedback.svelte';
  import CombatLinks from './CombatLinks.svelte';
  import TableEffects from './TableEffects.svelte';
  import { combatMarks, damageDealt, resolvedSpell, leavingPermanents, libraryMoves, playLeaves, playLibraryMoves, showAgain, type Leave } from './fx';
  import {
    creatureStats,
    isCreature,
    legalActions,
    mulliganCost,
    canConcede,
    activationQuote,
    counterKind,
    modeOptions,
    modeTriples,
    mayCards,
    budgetFits, convokeFits, copyClash, delveFits,
    pickOneOf,
    explainUnavailable,
    hasKeyword,
    lethalDamage,
    sameAction,
    suggestDivision,
    mustAttackNow,
    manaActions,
    xActions,
    usefulZeroCasts,
    undoActions,
    replayGame,
    type Action,
    type GameObject,
    type CardDef,
    type GameState,
    type Player,
    manaValue,
  } from '../engine';
  import CommanderSeal from './CommanderSeal.svelte';
  import ManaDisplay from './ManaDisplay.svelte';
  import CardTile from './CardTile.svelte';
  import type { Library } from './data';
  import { abilityText, costText, cyclingText, escalateText, rulesSummary, tapLong, tapShort, targetLabel } from './describe';
  import { objectStatus } from './status';
  import { deckOf, type Session } from './session';
  import type { FriendLink } from './friend/link';
  import Sheet from './Sheet.svelte';
  import { encodeGame, linkFor } from './share';
  const COLOR_WORDS: Record<string, string> = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };

  interface Props {
    session: Session;
    lib: Library;
    replay?: boolean;
    onExit: () => void;
    onRematch: () => void;
    /** A game against a friend: the connection, a number that goes up when it changes, and how to connect again. */
    link?: FriendLink | null;
    linkTick?: number;
    onReconnect?: () => void;
  }
  let { session, lib, replay = false, onExit, onRematch, link = null, linkTick = 0, onReconnect }: Props = $props();

  /** The seat this screen shows from below: 0, or 1 for the player who joined a friend's game. */
  const mySeat = session.me;
  const friend = session.game.friend;
  const friendName = friend?.names[mySeat === 0 ? 1 : 0] ?? '';
  /** A friend's game waits while the phones are not connected and in step. */
  const inStep = () => !friend || !!(link && link.connected && link.synced && !link.problem);
  const linked = $derived((void linkTick, inStep()));
  const tie = $derived((void linkTick, { problem: link?.problem ?? null, connected: !!link?.connected, left: !!link?.left, quiet: !!link?.quiet }));
  const live = $derived(!replay && linked);
  type Speed = 'normal' | 'fast' | 'instant';
  const SPEED_MS: Record<Speed, number> = { normal: 450, fast: 80, instant: 0 };

  let gs = $state.raw<GameState>(session.state);
  const wide = new MediaQuery('(min-width: 1024px) and (min-height: 640px)');
  const desktop = $derived(wide.current);
  const shortScreen = new MediaQuery('(orientation: landscape) and (max-height: 520px)');
  let inspected = $state.raw<CardDef>();
  setInspector((card) => { if (desktop) inspected = card; });
  const firstOpp = mySeat === 0 ? 1 : 0;
  let focus = $state(mySeat);
  let speed = $state<Speed>((localStorage.getItem('deck-tester:speed') as Speed) || 'normal');
  let showImages = $state(localStorage.getItem('deck-tester:images') !== 'off');
  // `stack` lists the cards of the pile the card was opened from, shown as a strip so each can be previewed.
  let sheet = $state<null | { kind: 'card' | 'menu' | 'log' | 'zone' | 'combat' | 'attackAll' | 'lands' | 'mana' | 'seat' | 'phases'; id?: number; zone?: number; stack?: number[]; part?: 'graveyard' | 'exile'; browser?: ZoneView }>(null);
  let toast = $state('');
  let step = $state(session.actions.length); // replay position
  let busy = false;
  let dead = false;

  const names = session.cfg.decks.map((_, i) => (i === mySeat ? 'You' : (session.game.friend?.names[i] || `Bot ${i}`)));
  const deckNames = session.cfg.decks.map((_, i) => deckOf(session.game, i, lib.decks)?.name.replace(/^Practice: /, '') ?? '');

  const obj = (id: number): GameObject => gs.objects[id] as GameObject;
  const me = $derived(gs.players[mySeat] as Player);
  const legal = $derived<Action[]>(live && gs.status === 'playing' && gs.decider === mySeat ? legalActions(gs) : []);
  const myTurn = $derived((live || replay) && gs.decider === mySeat && gs.status === 'playing');
  /** Cards I still have to choose to discard (hand size, rummage, discard effects). */
  /** A "choose one" trigger of mine waiting for its mode. */
  const myModeAsk = $derived.by(() => {
    if (!myTurn || !gs.modeAsks.length) return null;
    const item = gs.stack.find((i) => i.id === gs.modeAsks[0]);
    const e = item && pickOneOf(item.ability);
    if (!item || !e) return null;
    // Label the options with the card's own bullet lines when they line up.
    const src = gs.objects[item.source];
    const bullets = (src?.def.text ?? '').split('\n').filter((l) => l.startsWith('•')).map((l) => l.replace(/^•\s*/, ''));
    const labels = e.options.map((fx, i) => (bullets.length === e.options.length ? bullets[i] : abilityText({ effects: fx })) as string);
    const multi = item.sourceName === 'Black Market Connections' && bullets.length === 3 && e.options.length === 7;
    return { item, labels, checks: multi ? bullets : [], actions: legal.filter((a): a is Extract<Action, { type: 'ChooseMode' }> => a.type === 'ChooseMode') };
  });
  let conceding = $state(false);
  let modeHidden = $state<number | null>(null);
  /** My opening hand, waiting for Keep or Mulligan (or for cards to put back). */
  /** Creatures I must choose to tap for a cost (Sephara). */
  const myTapAsk = $derived(myTurn && gs.tapAsks.length ? gs.tapAsks[0]! : null);
  const tapPayment = $derived.by(() => {
    if (desktop || !myTapAsk) return null;
    const item = gs.stack.at(-1);
    const choices = legal.filter(a => a.type === 'TapChoice');
    return item?.ability.tapCost && choices.length ? { item, choices, remaining: myTapAsk.n } : null;
  });
  let tapHidden = $state<number | null>(null);
  /** Mana sources I can tap by hand (kept out of `legal`, so they never block auto-passing). */
  const manual = $derived(!live || gs.status !== 'playing' ? [] : manaActions(gs, mySeat));
  const isCreatureObj = (o: GameObject) => o.def.type === 'creature' || o.mirror || !!o.tmpBase || !!o.animated;
  /** Smaller values of X for my X spells (legal lists only the largest). */
  /** Cards castable now with X = 0 or unkicked only: marked as playable too. */
  const zeroIds = $derived(!live || gs.status !== 'playing' ? [] : usefulZeroCasts(gs, mySeat).map((a) => (a.type === 'Cast' ? a.id : -1)));
  const xOpts = $derived(!live || gs.status !== 'playing' ? [] : xActions(gs, mySeat));
  /** Double-faced card whose other face the card sheet shows. */
  let otherFace = $state<number | null>(null);
  /** The X chosen in the card sheet (null: the largest I can pay). */
  let xChoice = $state<number | null>(null);
  /** Attacks and blocks I can still take back. */
  const undo = $derived(!live || gs.status !== 'playing' ? [] : undoActions(gs, mySeat));
  /** Targets of a spell or ability that its own question chose (up-to and second targets). */
  const aimedAt = (i: { aimed?: Record<string, number[]> }) => Object.values(i.aimed ?? {}).flat();
  /** Objects targeted by something on the stack: highlighted on the battlefield. */
  const stackTargets = $derived(new Set(gs.stack.flatMap((i) => [...(i.target?.t === 'object' ? [i.target.id] : []), ...[...(i.picks ?? []), ...aimedAt(i)].filter((id) => id >= 0)])));
  const myMulligan = $derived(myTurn && gs.mulligan ? gs.mulligan : null);
  const firstFree = $derived(mulliganCost(gs, 1) === 0);
  /** Putting cards back: tap a card to preview it, mark the ones to put back, then confirm. */
  let putPick = $state<number[]>([]);
  let peek = $state<number | null>(null);
  function mulliganTap(id: number) {
    if (myMulligan && myMulligan.putBack > 0) peek = id;
    else tapCard(id);
  }
  function togglePut(id: number) {
    putPick = putPick.includes(id) ? putPick.filter((x) => x !== id) : [...putPick, id];
    peek = null;
  }
  async function confirmPutBack() {
    const ids = putPick;
    putPick = [];
    peek = null;
    for (const id of ids) await act({ type: 'PutBack', id });
  }
  /** A trigger of mine waiting for me to pick its target. */
  const myTargetAsk = $derived.by(() => {
    if (!myTurn || !gs.targetAsks.length || gs.modeAsks.length) return null;
    const item = gs.stack.find((i) => i.id === gs.targetAsks[0]);
    if (!item) return null;
    return { item, actions: legal.filter((a): a is Extract<Action, { type: 'ChooseTarget' }> => a.type === 'ChooseTarget'), decline: legal.find((a) => a.type === 'DeclineTarget') };
  });
  let targetHidden = $state<number | null>(null);
  /** My spell with several kinds of targets (Decimate) waiting for its next target. */
  const myPickAsk = $derived.by(() => {
    if (!myTurn || !gs.pickAsks.length) return null;
    const a = gs.pickAsks[0]!;
    const item = gs.stack.find((i) => i.id === a.item);
    if (!item) return null;
    const k = a.kinds[0]!;
    const seat = k.startsWith('tapped:') ? Number(k.slice(7)) : null;
    const picks = legal.filter((x): x is Extract<Action, { type: 'PickTarget' }> => x.type === 'PickTarget');
    return {
      item,
      kind: seat === null ? k.replace(/^target /, '').replace(/\bof P(\d)$/, (_, n) => `${names[Number(n)]} controls`) : `tapped creature ${seat === me.id ? 'you control' : `${names[seat]} controls`}`,
      optional: picks.some((x) => x.id === undefined),
      left: a.kinds.length,
      actions: picks.filter((x): x is { type: 'PickTarget'; id: number } => x.id !== undefined),
    };
  });
  /** A target chosen after casting: a permanent, or a player as -(seat + 1). */
  const pickName = (id: number) => (id < 0 ? names[-id - 1]! : (gs.objects[id]?.def.name ?? '?'));
  let pickHidden = $state<string | null>(null);
  /** My library search for lands (Evolving Wilds): one option per land name, with how many copies are left. */
  const mySearch = $derived.by(() => {
    if (!myTurn || !gs.searchAsks.length) return null;
    const a = gs.searchAsks[0]!;
    const lib = me.library.map(obj);
    const found = (a.found ?? []).map(obj);
    // While placing, the choice is among the lands found; otherwise among the library's (minus those found).
    const pool = a.placing ? found : lib.filter((o) => !a.found?.includes(o.id));
    const options = legal
      .filter((x): x is Extract<Action, { type: 'SearchChoice' }> => x.type === 'SearchChoice' && x.name !== undefined)
      .map((x) => {
        const same = pool.filter((o) => o.def.name === x.name);
        return { action: x, id: same[0]!.id, def: same[0]!.def, copies: same.length };
      });
    return { ...a, options, found };
  });
  let searchHidden = $state<string | null>(null);
  /** My scry or surveil: each card goes on top or to the bottom (graveyard). */
  const myScry = $derived.by(() => {
    if (!myTurn || !gs.scryAsks.length) return null;
    const a = gs.scryAsks[0]!;
    return { ...a, left: a.cards.filter((id) => !a.top.includes(id) && !a.bottom.includes(id)) };
  });
  let scryHidden = $state<string | null>(null);
  /** My "up to N creatures" choice (SOLDIER Military Program). */
  const myUpTo = $derived.by(() => {
    if (!myTurn || !gs.upToAsks.length) return null;
    const a = gs.upToAsks[0]!;
    return { ...a, left: legal.flatMap((x) => (x.type === 'UpToChoice' && x.id !== undefined ? [x.id] : [])) };
  });
  /** The rules leave no "none": this many must be chosen. */
  const upToMust = $derived(!myUpTo ? 0 : myUpTo.what === 'legend' ? 1 : myUpTo.exact ? Math.min(myUpTo.max, myUpTo.left.length) : 0);
  const choicePrompt = $derived(myUpTo?.what === 'copy' ? copyPrompt(myUpTo) : myUpTo && (!desktop || myUpTo.what === 'legend' || myUpTo.what === 'cards') ? mobilePrompt(myUpTo) : '');
  let upToHidden = $state<string | null>(null);
  const upToKey = (a: { sourceName: string; chosen: number[] }) => `${a.sourceName}:${a.chosen.length}:${gs.log.length}`;
  const scryKey = (a: { sourceName: string; top: number[]; bottom: number[] }) => `${a.sourceName}:${a.top.length}:${a.bottom.length}:${gs.log.length}`;
  /** Reopens the choice sheet a card preview was opened from, when the preview closes. */
  let returnTo: (() => void) | null = null;
  function preview(id: number, hide: () => void, back: () => void) {
    hide();
    tapCard(id);
    returnTo = back;
  }
  function closeCard() {
    const view = sheet?.browser;
    sheet = view && sheet?.zone !== undefined && !desktop
      ? { kind: 'zone', zone: sheet.zone, part: view.part, browser: view } : null;
    returnTo?.();
    returnTo = null;
  }
  const searchKey = (a: { sourceName: string; field: number; hand: number }) => `${a.sourceName}:${a.field}:${a.hand}:${gs.log.length}`;
  const pickKey = (p: { item: { id: number }; left: number }) => `${p.item.id}:${p.left}`;
  /** Creatures I must choose to sacrifice ("each player sacrifices a creature of their choice"). */
  const mySacrifice = $derived(myTurn && gs.sacrifices.length ? gs.sacrifices[0]! : null);
  const sacrificeIds = $derived(new Set(mySacrifice || myTapAsk ? legal.flatMap((a) => (a.type === 'SacrificeChoice' || a.type === 'TapChoice' ? [a.id] : [])) : []));
  const myDiscard = $derived(myTurn && gs.discards.length ? (gs.discards[0] as { n: number; endTurn?: boolean; optional?: boolean; draw?: number; artifactEnds?: boolean }) : null);

  /** Lands just played, shown in the stack box for a moment (lands do not use the stack; this is display only). */
  let landShow = $state<{ id: number; owner: number; key: number }[]>([]);
  let landKey = 0;
  const LAND_MS: Record<Speed, number> = { normal: 2000, fast: 1400, instant: 1000 };
  function showLandPlays(prev: GameState, next: GameState) {
    if (replay) return;
    for (const q of next.players) {
      const before = prev.players[q.id]?.hand ?? [];
      for (const id of q.battlefield) {
        if (!before.includes(id) || next.objects[id]?.def.type !== 'land') continue;
        const key = ++landKey;
        landShow = [...landShow, { id, owner: q.id, key }];
        setTimeout(() => (landShow = landShow.filter((l) => l.key !== key)), LAND_MS[speed]);
      }
    }
  }

  // A resumed game may be mid-combat. Wait for the next turn to announce it.
  const resumedTurn = untrack(() => session.actions.length ? session.state.turn : null);
  let effects: TableEffects;
  let marks = $state.raw(new Map<number, number>());
  let impactTimer: ReturnType<typeof setTimeout>;
  let feedback = $state<MobileFeedback>();
  const reduced = new MediaQuery('(prefers-reduced-motion: reduce)');
  const motion = $derived(!replay && speed !== 'instant');

  // Mobile has one visible opponent board. Desktop has a separate anchor for every seat.
  function anchor(seat: number, zone: string) {
    const key = seat === mySeat ? `my-${zone}` : desktop ? `opp-${seat}-${zone}` : seat === oppId ? `opp-${zone}` : `opp-${seat}`;
    return document.querySelector<HTMLElement>(`[data-testid="${key}"]`);
  }

  function showResolution(prev: GameState, next: GameState) {
    if (!motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const spell = resolvedSpell(prev, next);
    if (!spell) return;
    const row = document.querySelector(`[data-item="${spell.id}"]`);
    if (!row) return;
    const t = spell.target;
    const targets = new Set<Element>();
    if (t?.t === 'player') {
      const badge = anchor(t.id, 'life');
      if (badge) targets.add(badge);
    }
    for (const id of [...(spell.picks ?? []), ...aimedAt(spell)].filter((x) => x < 0)) {
      const badge = anchor(-id - 1, 'life');
      if (badge) targets.add(badge);
    }
    for (const id of [...(t?.t === 'object' ? [t.id] : []), ...(spell.picks ?? []), ...aimedAt(spell)]) {
      const card = document.querySelector(`[data-oids~="${id}"]`);
      if (card) targets.add(card);
    }
    // Hidden targets and untargeted spells get a flare where the stack row was.
    if (!targets.size) targets.add(row);
    for (const target of targets) effects.play('spell', row, target, speed === 'fast' ? 310 : 600);
  }

  /** Shows the session's latest state. When that state dealt combat damage, the attackers lunge first, one at a time. */
  let refreshing = 0;
  async function refresh() {
    refreshing++;
    try {
      await show();
    } finally {
      refreshing--;
    }
  }
  async function show() {
    const next = session.state;
    if (!replay) {
      const life = next.players[mySeat]!.life - gs.players[mySeat]!.life;
      if (next.status !== 'playing') chime(next.status === 'draw' ? 'draw' : next.winner === mySeat ? 'victory' : 'defeat');
      else if (life) chime(life > 0 ? 'heal' : 'hit');
      else if (next.active === mySeat && gs.turn !== next.turn) chime('turn');
      else if (next.stack.length > gs.stack.length && next.stack.at(-1)?.kind === 'spell') chime('spell');
    }
    feedback?.play(gs, next, session.actions.at(-1), speed === 'fast');
    showLandPlays(gs, next);
    const hits = !desktop && motion && !reduced.current ? combatMarks(gs, next) : null;
    const lunges = combatLunges(gs, next);
    const counter = counteredSpell(gs, next);
    if (!counter) showResolution(gs, next);
    const leaves = leaveEffects(gs, next);
    const moves = moveEffects(gs, next);
    if (lunges.length || counter || leaves.length) {
      animating = true;
      try {
        for (const l of lunges) {
          if (dead || speed === 'instant') break;
          effects.play('strike', l.from, l.to, LUNGE_MS[speed]);
          await lunge(l.from, l.to);
        }
        if (counter) await counterAnim(counter.from, counter.to);
        // The leaving permanents shatter or dissolve over the old board (the spell that did it still on the stack);
        // then the new board, with whatever triggered, is shown.
        const hidden = await playLeaves(leaves, {
          ms: LEAVE_MS[speed],
          find: (id) => document.querySelector<HTMLElement>(`[data-oids~="${id}"]`),
          seat: (owner) => document.querySelector<HTMLElement>(owner === mySeat ? '[data-testid="my-life"]' : `[data-testid="opp-${owner}"]`),
        });
        gs = next;
        await tick();
        showAgain(hidden);
      } finally {
        animating = false;
      }
    }
    gs = next;
    if (hits?.size && !dead) {
      clearTimeout(impactTimer);
      marks = hits;
      impactTimer = setTimeout(() => marks = new Map(), speed === 'fast' ? 620 : 1000);
    }
    if (moves) {
      await tick();
      void playLibraryMoves(moves, {
        ms: MOVE_MS[speed],
        library: (pl) => anchor(pl, 'library'),
        hand: (pl, id) => document.querySelector<HTMLElement>(`[data-hid="${id}"]`) ?? anchor(pl, 'hand'),
        graveyard: (pl) => anchor(pl, 'graveyard'),
        name: (id) => next.objects[id]?.def.name ?? '',
      });
    }
  }

  const MOVE_MS: Record<Speed, number> = { normal: 560, fast: 340, instant: 0 };
  /** Draws and mills to animate (none in replays, at instant speed or with reduced motion). */
  function moveEffects(prev: GameState, next: GameState): ReturnType<typeof libraryMoves> | null {
    if (replay || MOVE_MS[speed] === 0) return null;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
    const m = libraryMoves(prev, next);
    return m.draws.length || m.mills.length ? m : null;
  }

  const LEAVE_MS: Record<Speed, number> = { normal: 650, fast: 380, instant: 0 };
  /** Destroyed and exiled permanents to animate (none in replays, at instant speed or with reduced motion). */
  function leaveEffects(prev: GameState, next: GameState): Leave[] {
    if (replay || LEAVE_MS[speed] === 0) return [];
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return [];
    return leavingPermanents(prev, next);
  }

  let animating = false;
  const LUNGE_MS: Record<Speed, number> = { normal: 520, fast: 260, instant: 0 };
  /** Each attacker and what it hits (its first blocker, else the player it attacks), as on-screen elements. */
  function combatLunges(prev: GameState, next: GameState): { from: HTMLElement; to: HTMLElement }[] {
    const c = prev.combat;
    const step = damageDealt(prev, next);
    if (replay || !c || !step || !c.attackers.length || LUNGE_MS[speed] === 0) return [];
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return [];
    const out: { from: HTMLElement; to: HTMLElement }[] = [];
    for (const a of c.attackers) {
      // Only those that deal damage in this step strike.
      if (step === 'first' ? !next.combat?.struck?.includes(a.id) : c.struck?.includes(a.id) && prev.objects[a.id] && !hasKeyword(prev.objects[a.id]!, 'doubleStrike')) continue;
      const from = document.querySelector<HTMLElement>(`[data-oids~="${a.id}"]`);
      const blocker = c.blocks.find((b) => b.attacker === a.id)?.blocker;
      const guard = blocker !== undefined ? document.querySelector<HTMLElement>(`[data-oids~="${blocker}"]`) : null;
      // A hidden blocker is never a reason to show a strike against the player.
      if (!desktop && !guard && (blocker !== undefined || c.blocked.includes(a.id))) continue;
      const to = guard ?? (!desktop && a.pw !== undefined
        ? document.querySelector<HTMLElement>(`[data-oids~="${a.pw}"]`)
        : anchor(a.target, 'life'));
      if (from && to) out.push({ from, to });
    }
    return out;
  }
  /** A counterspell on top of the stack resolved and took its target spell with it: the stack rows to animate. */
  function counteredSpell(prev: GameState, next: GameState): { from: HTMLElement; to: HTMLElement } | null {
    const top = prev.stack[prev.stack.length - 1];
    const t = top?.target;
    if (replay || !top || t?.t !== 'item' || LUNGE_MS[speed] === 0) return null;
    if (next.stack.some((i) => i.id === top.id || i.id === t.id) || !prev.stack.some((i) => i.id === t.id)) return null;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
    const from = document.querySelector<HTMLElement>(`[data-item="${top.id}"]`);
    const to = document.querySelector<HTMLElement>(`[data-item="${t.id}"]`);
    return from && to ? { from, to } : null;
  }
  /** The counterspell strikes its target, which flashes red, shrinks and fades away. */
  async function counterAnim(from: HTMLElement, to: HTMLElement) {
    await lunge(from, to);
    to.classList.add('countered');
    try {
      await to.animate(
        [
          { transform: 'none', opacity: 1, background: 'transparent' },
          { transform: 'scale(1.05)', opacity: 1, background: '#c0392b88', offset: 0.3 },
          { transform: 'scale(0.6) rotate(-6deg)', opacity: 0, background: '#c0392b00' },
        ],
        { duration: LUNGE_MS[speed] * 1.4, easing: 'ease-in', fill: 'forwards' },
      ).finished;
    } catch {
      /* cancelled when the view is torn down */
    }
  }
  async function lunge(from: HTMLElement, to: HTMLElement) {
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const dx = (b.left + b.width / 2 - (a.left + a.width / 2)) * 0.8;
    const dy = (b.top + b.height / 2 - (a.top + a.height / 2)) * 0.8;
    from.classList.add('lunging');
    try {
      await from.animate(
        [{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(1.12)`, offset: 0.55 }, { transform: 'none' }],
        { duration: LUNGE_MS[speed], easing: 'ease-in-out' },
      ).finished;
    } catch {
      /* cancelled when the view is torn down */
    } finally {
      from.classList.remove('lunging');
    }
  }

  let stops = $state.raw(loadStops());
  function changeStops(next: PriorityWindow[]) {
    stops = next;
    if (!saveStops(next)) flash('Priority stops apply to this game only. Storage is unavailable.');
  }

  /** Let the screen draw and answer taps while a bot thinks: once a frame is enough, as every timer costs a few ms. */
  let breathed = 0;
  async function breathe() {
    if (performance.now() - breathed < 12) return;
    await new Promise((r) => setTimeout(r));
    breathed = performance.now();
  }

  async function advance() {
    // Whoever shows a new state goes on from there afterwards.
    if (busy || refreshing || replay) return;
    busy = true;
    try {
      let n = 0;
      // Actions caught up with after a lost connection.
      if (session.state !== gs) await refresh();
      while (!dead && session.state.status === 'playing') {
        if (link?.waiting) {
          link.next();
          await refresh();
          continue;
        }
        if (!inStep()) break;
        const auto = session.autoAction();
        // Only override a suggested pass. Legal actions, stack responses and bots stay unchanged.
        const state = session.state;
        if (!desktop && auto?.type === 'PassPriority' && !state.stack.length &&
            state.window && stops.includes(state.window)) break;
        // On mobile let the player review the last reversible declaration,
        // including after reloading. Empty combat steps still pass automatically.
        if (!desktop && (auto?.type === 'DoneAttacking' || auto?.type === 'DoneBlocking') &&
            undoActions(session.state, mySeat).length) break;
        if (auto) {
          session.apply(auto);
          await refresh();
          continue;
        }
        if (session.state.decider === mySeat || friend) break;
        const ms = SPEED_MS[speed];
        if (ms > 0 || ++n % 20 === 0) await new Promise((r) => setTimeout(r, ms));
        await session.botThink(breathe, () => dead);
        if (dead) break;
        await refresh();
      }
    } finally {
      busy = false;
    }
  }

  async function act(a: Action) {
    if (animating) return;
    sheet = null;
    try {
      session.apply(a);
    } catch (e) {
      flash((e as Error).message);
      return;
    }
    await refresh();
    void advance();
  }

  // Something came from the friend's phone, or the connection changed.
  $effect(() => {
    if (friend && linkTick) untrack(() => void advance());
  });

  function flash(msg: string) {
    toast = msg;
    setTimeout(() => (toast = ''), 2500);
  }

  onMount(() => {
    void advance();
    return () => {
      clearTimeout(impactTimer);
      dead = true;
    };
  });

  // ---- replay ----
  function seek(n: number) {
    inspected = undefined;
    step = n;
    gs = replayGame(session.cfg, session.actions.slice(0, n));
  }
  if (replay) seek(session.actions.length);

  const FACE_DOWN = { id: 'face-down', name: 'Face-down card', type: 'sorcery', cost: { generic: 0 }, power: 0, toughness: 0 } as const;

  // ---- describing things ----
  function equipPrice(a: Action) {
    if (desktop || a.type !== 'Activate' || !a.target) return '';
    const ab = gs.objects[a.id]?.def.activated?.[a.ability];
    if (!ab?.effects.some(e => e.k === 'attach')) return '';
    const quote = activationQuote(gs, a);
    if (!quote) return '';
    const mana = costText(quote.mana);
    return [mana !== '0' && `{${mana.replace(/ /g, '}{')}}`, quote.life && `${quote.life} life`].filter(Boolean).join(' + ') || 'Free';
  }

  function copyLabel(item: GameState['stack'][number]) {
    return desktop || !item.copy ? '' : item.copy.of === 'spell' ? 'Spell copy' : 'Ability copy';
  }

  function stackName(item: GameState['stack'][number]) {
    return copyLabel(item) ? item.sourceName.replace(/ \(copy\)$/i, '') : item.sourceName;
  }

  function targetPromptName(item: GameState['stack'][number]) {
    return [copyLabel(item), stackName(item)].filter(Boolean).join(' · ');
  }

  function optionLabel(a: Action): string {
    const t = (a.type === 'Cast' || a.type === 'Activate') && a.target ? ` → ${targetLabel(gs, names, a.target)}` : '';
    switch (a.type) {
      case 'PlayLand': return a.back ? `Play its back face, ${obj(a.id).def.back?.name}, as land` : 'Play as land';
      case 'Foretell': return `Foretell: pay 2, exile it face down (cast later for ${costText(obj(a.id).def.foretell ?? { generic: 0 })})`;
      case 'Cast': {
        const o = obj(a.id);
        const tax = o.isCommander && o.castCount ? ` (tax +${2 * o.castCount})` : '';
        const paidWord = o.def.paidTimes ? (o.def.paidTimes.kind === 'squad' ? 'Squad' : 'Replicate') : '';
        const x = a.x === undefined ? '' : paidWord ? (a.x ? ` · ${paidWord} paid ${a.x === 1 ? 'once' : `${a.x} times`}` : ` · without ${paidWord}`) : o.def.kickX ? (a.x ? ` · Kick ${a.x === 1 ? 'once' : `${a.x} times`}` : ' · without kicking') : o.def.strive ? ` · ${a.x} target${a.x === 1 ? '' : 's'}` : ` X=${a.x}`;
        const face = a.omen && o.def.omen?.split ? o.def.omen : a.back && o.def.back ? o.def.back : o.def;
        const modeAb = a.mode !== undefined ? modeOptions(face.spell)[a.mode] : undefined;
        // Name the mode with the card's own bullet line when the bullets line up with the modes.
        const bullets = (o.def.text ?? '').split('\n').filter((l) => l.startsWith('•')).map((l) => l.replace(/^•\s*/, '').replace(/\s*\(.*\)\s*$/, ''));
        // "Choose two": the options are the pairs of bullets in order (1+2, 1+3, ..., 3+4), named with the card's own lines.
        const pairs = o.def.spell?.pick === 2 && bullets.length === (o.def.spell.modes?.length ?? 0)
          ? bullets.flatMap((x, i) => bullets.slice(i + 1).map((y) => `${x.replace(/\.$/, '')} + ${y.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase())}`))
          : o.def.spell?.pick === 3 && bullets.length === (o.def.spell.modes?.length ?? 0)
          ? modeTriples(bullets.length).map((t) => t.map((i) => bullets[i]!.replace(/\.$/, '')).join(' + '))
          : null;
        const modeName = modeAb && a.mode !== undefined && pairs ? (pairs[a.mode] ?? abilityText(modeAb))
          : modeAb && a.mode !== undefined && bullets.length === modeOptions(o.def.spell).length ? bullets[a.mode] : modeAb ? abilityText(modeAb) : '';
        const mode = modeAb ? `: ${modeName}${modeAb.extraCost ? ` (+${costText(modeAb.extraCost)})` : ''}` : '';
        const named = a.choose ? ` · name ${COLOR_WORDS[a.choose] ?? a.choose}` : '';
        const paid = a.payLife ? ` · pay ${o.def.discardOrLife} life` : o.def.discardOrLife ? ' · discard a card' : '';
        const phy = a.phy ? ` · pay ${2 * a.phy} life for Phyrexian mana` : '';
        const how =
          a.omen && o.def.adventure && o.def.omen ? ` ${o.def.omen.name} (${costText(o.def.omen.cost)})` :
          a.fuse && o.def.fuse ? ` both halves, fused (${costText(o.def.fuse.cost)})` :
          a.back && o.def.back ? ` its back face, ${o.def.back.name} (${costText(o.def.back.cost)})` :
          a.omen && o.def.omen?.split ? ` ${o.def.omen.name} (${costText(o.def.omen.cost)})${a.gy ? ' from your graveyard' : ''}` :
          a.omen ? ` its omen, ${o.def.omen?.name ?? 'omen'} (${costText(o.def.omen?.cost ?? o.def.cost)})` :
          a.harmonize !== undefined ? ` with harmonize, tapping ${short(obj(a.harmonize))} (−${creatureStats(gs, obj(a.harmonize))[0]})` :
          a.gy === 'flashback' && o.def.harmonize ? ' with harmonize' :
          a.gy === 'flashback' ? ` with flashback (${costText(o.def.flashback ?? o.def.cost)}${!desktop && o.def.flashbackLife ? ' + ' + o.def.flashbackLife + ' life' : ''})` :
          a.gy === 'mayhem' ? ` with mayhem (${costText(o.def.mayhem ?? o.def.cost)})` :
          a.gy === 'blitz' || a.gy === 'blitzGy' ? ` with blitz${a.gy === 'blitzGy' ? ' from graveyard' : ''} (${costText(o.def.blitz?.cost ?? o.def.cost)})` :
          a.gy === 'exile' && o.preparedBy !== undefined ? ` a copy (${costText(o.def.cost)})` :
          a.gy === 'exile' ? ` from exile${o.impulse?.free ? ' without paying its mana cost' : ''}${o.impulse?.anyMana ? ' (any mana)' : ''}` :
          a.gy === 'foretell' ? ` foretold (${costText(o.def.foretell ?? o.def.cost)})` :
          a.gy === 'top' ? ' from the top of your library' :
          a.gy === 'static' ? (o.owner === mySeat ? ' from your graveyard' : ` from ${names[o.owner]}'s graveyard`) :
          a.flash && o.def.flashExtra ? ` as though it had flash (${costText(o.def.flashExtra)} more)` :
          a.kicked && o.def.kickers ? ` kicked (${o.def.kickers.filter((_, i) => (a.kicks ?? 0) & (1 << i)).map((k) => `+${costText(k)}`).join(' and ')})` :
          a.emerge ? ` with emerge (${costText(o.def.emerge ?? o.def.cost)}, less ${manaValue(obj(a.sac!).def.cost)})` :
          a.kicked ? ` kicked (+${costText(o.def.kicker ?? { generic: 0 })})` :
          a.gift ? ' with the gift promised' :
          a.morph ? ' face down, as a 2/2 creature ({3})' :
          a.alt && o.def.altCost?.impending ? ` with impending (${costText(o.def.altCost.mana)}, not a creature until its ${o.def.altCost.impending} time counters are gone)` :
          a.alt && o.def.altCost?.commander ? ' without paying its mana cost' :
          a.alt && o.def.altCost?.evoke ? ` with evoke (${costText(o.def.altCost.mana)}, then sacrifice it)` :
          a.alt && o.def.altCost?.overload ? ` with overload (${costText(o.def.altCost.mana)}): each instead of target` :
          a.alt ? ' for its alternate cost' : '';
        const biter = a.with !== undefined ? ` · ${short(obj(a.with))} (${creatureStats(gs, obj(a.with))[0]} power) deals the damage` : '';
        const given = a.sac !== undefined ? ` · sacrifice ${obj(a.sac).def.name} (${creatureStats(gs, obj(a.sac)).join('/')})` : '';
        return `Cast${how}${x}${tax}${mode}${named}${paid}${phy}${given}${t}${biter}`;
      }
      case 'Activate': {
        const ab = (obj(a.id).def.activated ?? [])[a.ability];
        if (!desktop && ab?.station && a.crew?.length) {
          const pilot = obj(a.crew[0]!);
          return `Station · Tap ${pilot.def.name} (${creatureStats(gs, pilot)[0]} power)`;
        }
        if (!desktop && ab?.fromHand) {
          const cost = costText(ab.mana ?? { generic: 0 });
          if (ab.suspend) return `Suspend ${ab.suspend} · ${cost} · Exile this card`;
          if (ab.cycling) return cyclingText(ab, a.x);
          if (ab.target) return `Discard this card · ${cost} · ${abilityText(ab)}${t}`;
          return `Discard this card · ${cost} · ${abilityText(ab)}${a.x !== undefined ? ` · X=${a.x}` : ''}`;
        }
        const loy = ab?.loyalty !== undefined ? `${ab.loyalty > 0 ? '+' : ''}${ab.loyalty}: ` : '';
        // Group headings have no target. Quote only real actions on mobile.
        const price = desktop ? `{${ab?.mana ? costText(ab.mana).replace(/ /g, '}{') : '0'}}` : equipPrice(a);
        const equip = ab?.effects.some(e => e.k === 'attach')
          ? `Equip${ab.targetFilter?.legendary ? ' legendary creature' : ''}${price ? ' ' + price : ''}` : '';
        // Zack Fair: name the creature in the sentence instead of a trailing arrow.
        if (ab?.effects.some((e) => e.k === 'zackPass')) {
          return `${ab.mana ? `Pay ${costText(ab.mana)}, sacrifice ${short(obj(a.id))}: ` : ''}${a.target ? targetLabel(gs, names, a.target) : 'target creature'} gains indestructible this turn and gets ${short(obj(a.id))}'s counters and Equipment`;
        }
        if (ab?.levelTo !== undefined) return `Level ${ab.levelTo} · ${costText(ab.mana ?? { generic: 0 })}`;
        if (ab?.levelUp) return `Level up · ${costText(ab.mana ?? { generic: 0 })} · puts a level counter on it (now ${obj(a.id).charge ?? 0})`;
        const sac = a.from !== undefined && ab?.exileGyX ? ` · exile ${obj(a.from).def.name}` : a.sac !== undefined ? ` · sacrifice ${sacLabel(a)}` : a.from !== undefined ? ` · ${(gs.objects[a.id]?.def.activated?.[a.ability]?.effects ?? []).some((e) => e.k === 'addMovedCounter') ? 'move a counter from' : 'remove a counter from'} ${a.from === a.id ? 'it' : obj(a.from).def.name}` : '';
        const crew = a.crew ? `Crew with ${a.crew.map((id) => `${short(obj(id))} (${creatureStats(gs, obj(id))[0]})`).join(' + ')}` : '';
        const color = a.color ? ` · ${COLOR_WORDS[a.color]} mana` : '';
        const x = a.x !== undefined ? ` · X=${a.x}${ab?.xTimes ? ` (${ab.xTimes * a.x} mana, and ${costText(ab.mana ?? { generic: 0 })})` : ''}` : '';
        return `${loy}${crew || equip || (ab ? abilityText(ab) || 'Activate' : 'Activate')}${x}${color}${sac}${t}`;
      }
      case 'ChooseTarget': return targetLabel(gs, names, a.target);
      case 'DeclineTarget': return 'Choose no target';
      case 'Attack': return a.pw !== undefined && gs.objects[a.pw] ? `Attack ${obj(a.pw).def.name} (${names[a.target]}'s planeswalker)` : `Attack ${names[a.target]}`;
      case 'Discard': return 'Discard this card';
      case 'SacrificeChoice': return 'Sacrifice this creature';
      case 'TapChoice': return 'Tap this creature';
      case 'TapMana': return tapLong(gs, a);
      case 'ChannelMana': return `Channel: pay ${a.n} life for ${a.n} colourless mana`;
      case 'Ninjutsu': {
        const att = gs.combat?.attackers.find((x) => x.id === a.attacker);
        return `Ninjutsu ${costText(obj(a.id).def.ninjutsu ?? { generic: 0 })}: return ${short(obj(a.attacker))} to your hand; ${short(obj(a.id))} enters tapped and attacking ${att ? names[att.target] : ''}`.trim();
      }
      case 'Unattack': return 'Cancel attack';
      case 'Unblock': return 'Cancel block';
      case 'Block': return `Block ${obj(a.attacker).def.name} (${creatureStats(gs, obj(a.attacker)).join('/')})${!desktop && hasKeyword(obj(a.attacker), 'menace') ? ' · Menace needs 2 blockers' : ''}`;
      default: return a.type;
    }
  }

  /** Spell and ability options with a target, grouped by who controls it and what it is. */
  const CATEGORIES: [string, (o: GameObject) => boolean][] = [
    ['Creatures', (o) => o.def.type === 'creature'],
    ['Planeswalkers', (o) => o.def.type === 'planeswalker'],
    ['Enchantments', (o) => o.def.type === 'enchantment'],
    ['Artifacts', (o) => o.def.type === 'artifact'],
    ['Lands', (o) => o.def.type === 'land'],
  ];
  function groupTargets(opts: Action[]) {
    const plain: Action[] = [];
    const groups = new Map<string, { rank: number; head: string; items: Action[] }>();
    for (const a of opts) {
      const t = (a.type === 'Cast' || a.type === 'Activate' || a.type === 'ChooseTarget') && a.target ? a.target : null;
      if (!t) { plain.push(a); continue; }
      let rank = 0;
      let head = 'Other';
      if (t.t === 'player') head = 'Players';
      else if (t.t === 'item') { rank = 1; head = 'On the stack'; }
      else {
        const o = obj(t.id);
        const c = CATEGORIES.findIndex(([, f]) => f(o));
        const who = o.owner === mySeat ? 'Yours' : names[o.owner];
        // Opponents first (in seat order), yours last; then by category.
        rank = 10 + (o.owner === mySeat ? 900 : o.owner * 10) + (c < 0 ? 9 : c);
        head = `${who} · ${c < 0 ? 'Other' : CATEGORIES[c]![0]}`;
      }
      const g = groups.get(head) ?? { rank, head, items: [] };
      g.items.push(a);
      groups.set(head, g);
    }
    return { plain, groups: [...groups.values()].sort((x, y) => x.rank - y.rank) };
  }

  /** What a trigger or ability on the stack does: the card's own sentence when it can be matched, else the generated text. */
  function stackEffect(item: GameState['stack'][number]): string {
    return item.kind === 'spell' ? '' : (printedSentence(item) ?? abilityText(item.ability));
  }

  /** The sentence printed on the card for this trigger or ability, when it can be matched. */
  function printedSentence(item: GameState['stack'][number]): string | undefined {
    if (item.kind === 'spell') return undefined;
    const def = gs.objects[item.source]?.def;
    const lines = (def?.text ?? '').split('\n').map((l) => l.replace(/\s*\([^)]*\)/g, '').trim()).filter(Boolean);
    // Pending triggers rebuild the ability object, but share its effects list with the card.
    const pickLine = (list: readonly { effects: unknown }[] | undefined, re: RegExp) => {
      const i = list ? list.findIndex((x) => x === item.ability || x.effects === item.ability.effects) : -1;
      const ls = lines.filter((l) => re.test(l));
      return i >= 0 && list && ls.length === list.length ? ls[i] : undefined;
    };
    const own =
      item.kind === 'trigger'
        ? (pickLine(def?.triggers, /^(?:[^—]{1,40} — )?(?:When|Whenever|At)\b/) ?? pickLine(def?.saga, /^[IV]+(?:, [IV]+)* —/))
        : pickLine(def?.activated, /^[^.]*?:\s/);
    return own;
  }

  const optionsFor = (id: number) =>
    [...legal, ...xOpts, ...manual, ...undo.filter((u) => !legal.some((a) => sameAction(a, u)))].filter((a) => ((a.type === 'Discard' || a.type === 'SacrificeChoice' || a.type === 'TapChoice' || a.type === 'TapMana' || a.type === 'Unattack') && a.id === id) || (a.type === 'Unblock' && a.blocker === id) || (a.type === 'PlayLand' || a.type === 'Cast' || a.type === 'Activate' || a.type === 'Attack' || a.type === 'Foretell' || a.type === 'Ninjutsu') && a.id === id || (a.type === 'Block' && a.blocker === id));

  const primary = $derived.by(() => {
    const p = legal.find((a) => ['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking'].includes(a.type));
    if (!p) return null;
    const label =
      p.type === 'PassPriority' ? 'Pass priority' :
      p.type === 'DoneAttacking' ? (gs.combat?.attackers.length ? 'Done attacking' : 'Skip attack') :
      p.type === 'DoneBlocking' ? 'Done blocking' :
      gs.step === 'main1' ? 'To combat' :
      !desktop && gs.combatAfterMain === gs.turn ? 'Extra combat' : 'End turn';
    return { a: p, label };
  });

  const attackTargets = $derived(
    [...new Set(legal.filter((a): a is Extract<Action, { type: 'Attack' }> => a.type === 'Attack').map((a) => a.target))],
  );
  const attackAvailable = $derived(legal.filter((a) => a.type === 'Attack'));
  /** "Attacks each combat if able", goaded or told whom to attack: until it attacks there is no "Done attacking", so say which creature must go. */
  const mustAttack = $derived.by(() => {
    if (gs.step !== 'attackers' || legal.some((a) => a.type === 'DoneAttacking')) return null;
    const a = legal.find((x): x is Extract<Action, { type: 'Attack' }> => x.type === 'Attack' && mustAttackNow(gs, obj(x.id)));
    return a ? obj(a.id) : null;
  });

  /** One creature blocks an attacker with menace: a second one must join, or the block is taken back. */
  const loneBlock = $derived.by(() => {
    const a = legal.find((x): x is Extract<Action, { type: 'Unblock' }> => x.type === 'Unblock');
    const b = a && gs.combat?.blocks.find((x) => x.blocker === a.blocker);
    return a && b ? { a, attacker: obj(b.attacker) } : null;
  });

  /** Take back every attacker declared so far (those with an attack tax paid stay). */
  function cancelAttacks() {
    for (const a of undo) {
      try {
        session.apply(a);
      } catch {
        /* already gone */
      }
    }
    refresh();
  }

  const walkerTargets = $derived([...new Set(attackAvailable.flatMap(a => a.pw === undefined ? [] : [a.pw]))]);

  async function attackAll(target: number, pw?: number) {
    sheet = null;
    // An earlier attack can spend mana needed to attack this defender.
    for (const choice of attackAvailable) {
      if (choice.target !== target || choice.pw !== pw) continue;
      const current = session.legal().find(a => a.type === 'Attack' && a.id === choice.id && a.target === target && a.pw === pw);
      if (current) session.apply(current);
    }
    await refresh();
    if (!desktop) void advance();
  }

  /** The bullets picked so far for a "choose two" spell on the open card sheet. */
  let pickedModes = $state<number[]>([]);
  /** Tick or untick mode i; `pick` is how many may be ticked (1: choosing another replaces it, 2: the oldest goes, 'any': no limit). */
  function toggleMode(i: number, pick: 1 | 2 | 3 | 'any') {
    // The same mode may be chosen again: a tap adds it, the minus button takes one away.
    if (pick === 3) {
      if (pickedModes.length < 3) pickedModes = [...pickedModes, i];
      return;
    }
    if (pickedModes.includes(i)) pickedModes = pickedModes.filter((x) => x !== i);
    else if (pick === 1) pickedModes = [i];
    else if (pick === 2 && pickedModes.length >= 2) pickedModes = [pickedModes[1]!, i];
    else pickedModes = [...pickedModes, i];
  }
  /** modeOptions lists the pairs in order (1+2, 1+3, ..., 3+4): the index of pair i<j among n modes. */
  const pairIndex = (i: number, j: number, n: number) => i * n - (i * (i + 1)) / 2 + (j - i - 1);
  /** The engine's mode index for the ticked modes, or null while the choice is incomplete. */
  function modeIndex(picked: number[], pick: 1 | 2 | 3 | 'any', n: number): number | null {
    const t = picked.slice().sort((x, y) => x - y);
    if (pick === 1) return t.length === 1 ? t[0]! : null;
    if (pick === 3) return t.length === 3 ? modeTriples(n).findIndex((x) => x.join() === t.join()) : null;
    if (pick === 2) return t.length === 2 ? pairIndex(t[0]!, t[1]!, n) : null;
    return t.length ? t.reduce((m, i) => m | (1 << i), 0) - 1 : null;
  }
  /** The target ticked for an activated ability with several targets on the open card sheet: `${groupKey}|${target}`. */
  let pickedAct = $state<string | null>(null);
  /** What to sacrifice, ticked before the target when an ability asks for both (an `actKey`). */
  let pickedSac = $state<string | null>(null);
  /** The permanent an ability gives up, with what matters about it: its mana value (Bosh) or its size. */
  function sacLabel(a: Extract<Action, { type: 'Activate' }>): string {
    const o = obj(a.sac!);
    const mv = obj(a.id).def.activated?.[a.ability]?.sacCreature?.mv;
    return `${o.def.name}${mv ? ` (mana value ${manaValue(o.def.cost)})` : o.def.type === 'creature' ? ` (${creatureStats(gs, o).join('/')})` : ''}`;
  }
  const actKey = (a: Extract<Action, { type: 'Activate' }>) => `${a.ability}:${a.sac ?? ''}:${a.crew?.join(',') ?? ''}:${a.x ?? ''}:${a.from ?? ''}`;
  function groupBy<T>(xs: T[], key: (x: T) => string): [string, T[]][] {
    const m = new Map<string, T[]>();
    for (const x of xs) {
      const k = key(x);
      const list = m.get(k);
      if (list) list.push(x);
      else m.set(k, [x]);
    }
    return [...m.entries()];
  }
  /** Up-to choice (Soldiers, Kujata): the creatures ticked so far. */
  let upToPicked = $state<number[]>([]);
  /** Divided damage being assigned on the divide sheet: target id (players are -(seat+1)) to damage. */
  let divideAlloc = $state<Record<number, number>>({});
  /** A combat damage split starts from the engine's suggestion; the player changes it from there. */
  $effect(() => {
    const ask = myUpTo;
    if (ask?.what === 'divide' && ask.goal === 'combatDamage') divideAlloc = suggestDivision(gs, ask);
    // The order of triggers seldom matters: the engine's order is ticked already.
    else if (ask?.goal === 'triggerOrder') namePick = 0;
  });
  async function confirmDivide() {
    // Tramplers assign to what they attack only after every blocker has lethal damage.
    const last = String(myUpTo?.trampleTo);
    const spread = myUpTo?.goal === 'distribute' ? myUpTo.source : undefined;
    const parts = Object.entries(divideAlloc).filter(([, n]) => n > 0).sort((a, b) => Number(a[0] === last) - Number(b[0] === last));
    divideAlloc = {};
    try {
      for (const [id, n] of parts) if (gs.upToAsks.length) session.apply({ type: 'UpToChoice', id: Number(id), x: n });
      // Counters left over: "up to that many".
      const next = gs.upToAsks[0];
      if (spread !== undefined && next?.goal === 'distribute' && next.source === spread && (!parts.length || next.chosen.length)) session.apply({ type: 'UpToChoice' });
    } catch {
      /* the choice changed under us */
    }
    // Like act(): the bots go on if they decide next (a Promise of Loyalty keep used to stop the game here).
    await refresh();
    void advance();
  }
    /** Flameblast Dragon: the X picked on the pay-X sheet (null: the engine's suggestion). */
  let payX = $state<number | null>(null);
  async function confirmUpTo(max: number) {
    const ids = upToPicked.slice(0, max);
    upToPicked = [];
    try {
      const first = gs.upToAsks[0];
      // A choice with only one answer left finishes by itself: stop when the next question is up.
      const same = () => gs.upToAsks[0]?.sourceName === first?.sourceName && gs.upToAsks[0]?.goal === first?.goal;
      for (const id of ids) if (same()) session.apply({ type: 'UpToChoice', id });
      if (ids.length < max && same()) session.apply({ type: 'UpToChoice' });
    } catch {
      /* the choice changed under us */
    }
    // Like act(): the bots go on if they decide next (a Promise of Loyalty keep used to stop the game here).
    await refresh();
    void advance();
  }
  /** The ticked option of a 'name' ask (colour, type or mode), confirmed with its button. */
  let namePick = $state<number | null>(null);
  /** Counters to move on the move sheet (null: all of them). */
  let moveN = $state<number | null>(null);
  /** What an option of a 'name' ask stands for, where its name alone does not say (a Saga's chapter, an ability on the stack). */
  function nameLabel(ask: NonNullable<typeof myUpTo>, label: string, k: number): string {
    if (ask.goal === 'readAhead' && ask.source !== undefined) {
      const text = chapterText(gs.objects[ask.source]?.def.text, k);
      return text ? `${label}: ${text}` : label;
    }
    if (ask.goal === 'redirect') {
      const to = ask.attack?.to[k];
      if (to) return `${k === 0 ? 'Keep attacking ' : ''}${to.pw !== undefined ? `${gs.objects[to.pw]?.def.name} (${names[to.target]})` : k === 0 && to.target === mySeat ? 'you' : names[to.target]}`;
    }
    if (ask.goal === 'giftTo' || ask.goal === 'demonstrateTo' || ask.goal === 'whichOpp' || ask.goal === 'dackTo') {
      const seat = ask.seats?.[k];
      if (seat !== undefined) return `${names[seat]} (${gs.players[seat]!.hand.length} in hand)`;
    }
    if (ask.goal === 'myriad' || ask.goal === 'stormsinger' || ask.goal === 'dinoAttack') {
      const to = ask.attack?.to[k];
      if (to) return to.pw !== undefined ? `Attack ${gs.objects[to.pw]?.def.name} (${names[to.target]})` : `Attack ${names[to.target]}`;
      return 'No token';
    }
    if (ask.goal === 'counterAbility' || ask.goal === 'copyTrigger') {
      const item = gs.stack.find((i) => i.id === ask.carry?.[k]);
      if (item) return `${stackName(item)} (${names[item.controller]}): ${abilityText(item.ability)}`;
    }
    return label;
  }
  /** Hideaway: the ways to play the hidden card now, and the ticked one. */
  const playNow = $derived(myUpTo?.what === 'play' ? legal.filter((a) => a.type === 'Cast' || a.type === 'PlayLand') : []);
  let playPick = $state<number | null>(null);
  /** A trigger's "choose one" waiting on the mode sheet: the ticked option. */
  let triggerMode = $state<number | null>(null);
  const bulletsOf = (def: { text?: string }) => (def.text ?? '').split('\n').filter((l) => l.startsWith('•')).map((l) => l.replace(/^•\s*/, '').replace(/\s*\(.*\)\s*$/, ''));

  function tapCard(id: number, stack?: number[], browser?: ZoneView) {
    pickedModes = [];
    pickedAct = null;
    pickedSac = null;
    xChoice = null;
    sheet = { kind: 'card', id, browser, zone: browser ? sheet?.zone : undefined, stack: stack && stack.length > 1 ? stack : undefined };
  }

  const lastLog = $derived(gs.log.slice(-2));
  let overHidden = $state(false);

  // ---- life changes float up from each player's life total ("-3", "+2") ----
  type Float = { key: number; pid: number; n: number; at: number };
  // Raw state: the timeout below removes floats by key, and they must never come back when a view is re-drawn.
  let floats = $state.raw<Float[]>([]);
  let floatKey = 0;
  let lastLife: number[] | null = null;
  $effect(() => {
    const now = gs.players.map((p) => p.life);
    const before = lastLife;
    lastLife = now;
    if (!before || replay) return;
    const fresh: Float[] = [];
    now.forEach((l, pid) => {
      const d = l - (before[pid] ?? l);
      if (d !== 0) fresh.push({ key: ++floatKey, pid, n: d, at: Date.now() });
    });
    if (!fresh.length) return;
    floats = [...floats, ...fresh];
    const keys = new Set(fresh.map((f) => f.key));
    setTimeout(() => (floats = floats.filter((f) => !keys.has(f.key))), 1600);
  });
  const floatsFor = (pid: number) => floats.filter((f) => f.pid === pid);
  // The big badge in the middle shows one opponent at a time: switching to another seat never replays
  // a change that happened before that seat was shown.
  let shownAt = $state(0);
  let shownId = -1;
  $effect(() => {
    if (oppId !== shownId) {
      shownId = oppId;
      shownAt = Date.now();
    }
  });
  const centerFloats = (pid: number) => floats.filter((f) => f.pid === pid && f.at >= shownAt);
  const winnerText = $derived(
    gs.status === 'won' ? (gs.winner === mySeat ? 'You win!' : `${names[gs.winner as number]} wins`) : gs.status === 'draw' ? 'Draw' : '',
  );

  function zoneCards(seat: number, zone: 'graveyard' | 'exile') {
    return (gs.players[seat] as Player)[zone].map(obj);
  }

  const stashed = $derived.by(() => {
    const sources = new Map<number, number>();
    for (const source of Object.values(gs.objects)) {
      for (const card of source.stash ?? []) sources.set(card, source.owner);
    }
    return sources;
  });
  const canSee = (o: GameObject) => visibleExile(o, mySeat, stashed.get(o.id));
  const inExile = (o: GameObject) => gs.players.some(p => p.exile.includes(o.id));
  const outside = $derived.by(() => {
    const choices = new Set(legal.flatMap(a => a.type === 'Cast' || a.type === 'PlayLand' ? [a.id] : []));
    return gs.players.flatMap(p => [
      ...p.exile.map(obj).filter(o => o.foretold === undefined && canSee(o) && (choices.has(o.id) ||
        (o.impulse && (o.impulse.by ?? o.owner) === mySeat && o.impulse.until >= gs.turn)))
        .map(o => ({ o, label: o.preparedBy !== undefined ? 'Prepared' : o.def.adventure ? 'Adventure' : 'Exile', can: choices.has(o.id) })),
      ...p.graveyard.filter(id => choices.has(id)).map(id => ({ o: obj(id), label: 'Graveyard', can: true })),
      // The top card of the library, when a permanent lets you play it (Augur of Autumn, Summoning Materia).
      ...p.library.filter(id => choices.has(id)).map(id => ({ o: obj(id), label: 'Top card', can: true })),
    ]);
  });

  async function shareLink(note?: string) {
    const frag = await encodeGame(session.toShared(note ? { note } : {}));
    // Always copy: it is predictable, and the link is long enough that a share sheet can truncate it.
    try {
      await navigator.clipboard.writeText(linkFor(frag));
    } catch {
      sheet = null;
      flash('Could not copy the replay link.');
      return false;
    }
    flash(note ? 'Bug report link copied. Paste it into your report.' : 'Replay link copied.');
    sheet = null;
    return true;
  }

  function setSpeed(s: Speed) {
    speed = s;
    localStorage.setItem('deck-tester:speed', s);
  }
  function toggleImages() {
    showImages = !showImages;
    localStorage.setItem('deck-tester:images', showImages ? 'on' : 'off');
  }

  const attackingIds = $derived(new Set((gs.combat?.attackers ?? []).map((a) => a.id)));
  const sheetCard = $derived.by(() => {
    if (sheet?.kind !== 'card' || sheet.id === undefined) return null;
    const card = gs.objects[sheet.id];
    return card && (!inExile(card) || canSee(card)) ? card : null;
  });

  /** Paint a scrollbar inside the row padding without taking height from cards. */
  function trackLane(row: HTMLElement) {
    function update() {
      const overflow = row.scrollWidth - row.clientWidth;
      if (overflow <= 1) {
        row.style.removeProperty('--thumb');
        row.style.removeProperty('--offset');
        return;
      }
      row.style.setProperty('--thumb', `${100 * row.clientWidth / row.scrollWidth}%`);
      row.style.setProperty('--offset', `${100 * Math.min(1, Math.max(0, row.scrollLeft / overflow))}%`);
    }
    const sizes = new ResizeObserver(update);
    function observeTiles() {
      sizes.disconnect();
      sizes.observe(row);
      for (const child of row.children) sizes.observe(child);
    }
    const changes = new MutationObserver(observeTiles);
    changes.observe(row, { childList: true });
    observeTiles();
    row.addEventListener('scroll', update, { passive: true });
    return () => {
      sizes.disconnect();
      changes.disconnect();
      row.removeEventListener('scroll', update);
    };
  }

  const fieldCreature = (o: GameObject) => desktop ? isCreatureObj(o) : isCreature(o);
  const sheetOnField = $derived(sheetCard && gs.players.some(p => p.battlefield.includes(sheetCard!.id)));
  const sheetCreature = $derived(sheetCard && (sheetOnField ? fieldCreature(sheetCard) : isCreatureObj(sheetCard)));

  const PHASES = [
    { k: 'main1', label: 'Main 1', icon: 'M12 2 21 12 12 22 3 12Z M12 7V17', help: 'Play a land or cast spells before combat.' },
    { k: 'attackers', label: 'Attack', icon: 'M4 20 20 4M15 4H20V9M4 14 10 20M4 4 20 20M9 4H4V9M14 20 20 14', help: 'Choose attackers and who they attack.' },
    { k: 'blockers', label: 'Block', icon: 'M12 2 21 6V11Q21 18 12 22Q3 18 3 11V6ZM12 6V17', help: 'Defenders assign blockers before combat damage.' },
    { k: 'main2', label: 'Main 2', icon: 'M12 2 21 12 12 22 3 12Z M10 9V15M14 9V15', help: 'Make remaining plays before ending the turn.' },
  ] as const;
  const phase = $derived(PHASES.find(ph => ph.k === gs.step)!);
  const priorityWindow = $derived(!desktop && gs.window ? windows[gs.window] : undefined);
  const oppSeats = $derived(gs.players.filter((p) => p.id !== mySeat));
  /** Identical tokens in the same state (same age, tapped, damage...) share one tile with a count. */

  /** Auras and Equipment on the battlefield, by the permanent they are attached to. */
  /** Cards exiled "until this leaves the battlefield" (Grasp of Fate) or imprinted (Duplicant), keyed by the permanent holding them. */
  const held = $derived.by(() => {
    const m = new Map<number, GameObject[]>();
    for (const p of gs.players) {
      for (const id of p.exile) {
        const o = obj(id);
        const by = o.heldBy ?? o.imprintedOn;
        if (by !== undefined) m.set(by, [...(m.get(by) ?? []), o]);
      }
    }
    return m;
  });
  const attachments = $derived.by(() => {
    const onField = new Set(gs.players.flatMap((p) => p.battlefield));
    const m = new Map<number, GameObject[]>();
    for (const p of gs.players) {
      for (const id of p.battlefield) {
        const o = obj(id);
        if (o.attachedTo === undefined || !onField.has(o.attachedTo)) continue;
        m.set(o.attachedTo, [...(m.get(o.attachedTo) ?? []), o]);
      }
    }
    return m;
  });
  const isAttached = (o: GameObject) => o.attachedTo !== undefined && attachments.get(o.attachedTo)?.includes(o) === true;

  /** What a small card in a sheet shows: its counters, and its power and toughness with everything counted. */
  function tileStats(c: GameObject) {
    const creature = isCreature(c);
    const [power, toughness] = creature ? creatureStats(gs, c) : [undefined, undefined];
    return { counters: c.counters, creature, power, toughness };
  }
  function stacksOf(list: GameObject[]): Stack[] {
    const out: Stack[] = [];
    const seen = new Map<string, Stack>();
    for (const o of list) {
      if (!o.isToken || attachments.has(o.id) || (!desktop && (held.has(o.id) || stackTargets.has(o.id) || sacrificeIds.has(o.id)))) {
        out.push({ o, n: 1, ids: [o.id] });
        continue;
      }
      const atk = gs.combat?.attackers.find((a) => a.id === o.id);
      const blk = gs.combat?.blocks.find((x) => x.blocker === o.id);
      const key = [o.def.name, o.summoningSick, o.tapped, o.counters, o.loyalty, o.loyaltyUsed, o.damage, desktop ? '' : o.shield, desktop ? '' : o.charge, creatureStats(gs, o).join('/'), atk?.target ?? '-', desktop ? '' : atk?.pw ?? '-', blk?.attacker ?? '-'].join('|');
      const hit = seen.get(key);
      if (hit) {
        hit.n++;
        hit.ids.push(o.id);
      } else {
        const st = { o, n: 1, ids: [o.id] };
        seen.set(key, st);
        out.push(st);
      }
    }
    return out;
  }

  const arrange = (list: Stack[]) => desktop ? list : groupCopies(list);
  const countCards = (list: Stack[]) => list.reduce((total, st) => total + st.n, 0);
  // Reserve space for the visible edges of stacked cards and the gaps between tiles.
  function laneStyle(list: Stack[], extra = 0) {
    const count = list.length + extra;
    const gap = count >= 5 ? 8 : count >= 3 ? 10 : 12;
    const edges = list.filter(st => st.n > 1).length * 6;
    return `--tiles:${Math.max(count, 1)}; --gap:${gap}px; --reserved:${edges + Math.max(0, count - 1) * gap}px`;
  }

  const boardOf = (p: Player) => {
    // Auras and Equipment are drawn tucked under the permanent they are attached to.
    const all = p.battlefield.map(obj).filter((o) => !isAttached(o));
    const front = (o: GameObject) => o.def.type === 'planeswalker' || (desktop ? o.def.type === 'creature' : isCreature(o));
    return {
      crit: arrange(stacksOf(all.filter(front))),
      support: arrange(stacksOf(all.filter((o) => !front(o) && o.def.type !== 'land'))),
      lands: arrange(landStacks(all.filter((o) => o.def.type === 'land' && !front(o)), id =>
        attachments.has(id) || held.has(id) || stackTargets.has(id))),
      seat: p.id,
      command: p.command.map(obj),
      /** Foretold cards: exiled face down, shown with the permanents so they are easy to find and cast. */
      foretold: p.exile.map(obj).filter((o) => o.foretold !== undefined),
      graveyard: p.graveyard.length,
      exile: p.exile.length,
    };
  };
  const myBoard = $derived(boardOf(me));
  const oppBoard = $derived(boardOf(gs.players[focus === mySeat ? firstOpp : focus] as Player));
  const short = (o: GameObject) => o.def.name.split(',')[0] as string;

  function defenderLabel(a: { target: number; pw?: number }, full = false) {
    const walker = a.pw !== undefined ? gs.objects[a.pw] : undefined;
    if (!walker || desktop) return names[a.target];
    return full ? `${walker.def.name} · ${names[a.target]} · ${walker.loyalty} loyalty` : short(walker);
  }

  /** What each creature in combat is doing, so it can be labelled on its tile. */
  function combatNote(o: GameObject): string {
    const c = gs.combat;
    if (!c) return '';
    const atk = c.attackers.find((a) => a.id === o.id);
    if (atk) return `⚔ ${defenderLabel(atk)}`;
    const blk = c.blocks.find((b) => b.blocker === o.id);
    return blk ? `🛡 ${short(obj(blk.attacker))}` : '';
  }
  const matchups = $derived.by(() => {
    const c = gs.combat;
    if (desktop || !c) return [];
    return c.attackers.map(a => {
      const blocks = c.blocks.filter(b => b.attacker === a.id);
      const menace = gs.step === 'blockers' && c.pendingDefenders[0] === mySeat && a.target === mySeat &&
        hasKeyword(obj(a.id), 'menace') && blocks.length < 2;
      return {
        ...a, blocks,
        warning: menace ? (blocks.length ? 'Menace needs 1 more blocker' : 'Menace needs 2 blockers') : '',
        options: legal.filter((x): x is Extract<Action, { type: 'Block' }> => x.type === 'Block' && x.attacker === a.id),
      };
    });
  });
  // Clear a review opened while bots were acting when their combat ends.
  $effect(() => {
    if (sheet?.kind === 'combat' && !matchups.length) sheet = null;
  });
  const combatHint = $derived(matchups.find(m => m.warning && m.blocks.length)?.warning ||
    matchups.find(m => m.warning)?.warning ||
    (gs.combat?.blocks.length ? `${gs.combat.blocks.length} blocking` :
      [...new Set(matchups.map(m => defenderLabel(m)))].join(', ')));

  const combatLines = $derived.by(() => {
    const c = gs.combat;
    if (!desktop || !c || c.attackers.length === 0) return [] as string[];
    const lines: string[] = [];
    const byTarget = new Map<number, Map<string, number>>();
    for (const a of c.attackers) {
      const o = obj(a.id);
      const label = `${short(o)} ${creatureStats(gs, o).join('/')}`;
      const m = byTarget.get(a.target) ?? new Map<string, number>();
      m.set(label, (m.get(label) ?? 0) + 1);
      byTarget.set(a.target, m);
    }
    for (const [t, m] of byTarget) {
      lines.push(`⚔ ${names[gs.active]} ${gs.active === mySeat ? 'attack' : 'attacks'} ${names[t]}: ${[...m].map(([l, n]) => (n > 1 ? `${l} ×${n}` : l)).join(', ')}`);
    }
    for (const b of c.blocks) lines.push(`🛡 ${names[obj(b.blocker).owner]}'s ${short(obj(b.blocker))} blocks ${short(obj(b.attacker))}`);
    return lines;
  });

  // The table follows the bot whose turn it is.
  let lastActive = -1;
  $effect(() => {
    const a = gs.active;
    if (a === lastActive) return;
    lastActive = a;
    if (a !== mySeat && !replay) focus = a;
  });
  const oppId = $derived(focus === mySeat ? firstOpp : focus);
  const oppP = $derived(gs.players[oppId] as Player);

  /** Fan layout: rotate each card around a point below the hand, like Arena. */
  function fan(i: number, n: number, deg = 3.2, drop = 1.6): string {
    const mid = (n - 1) / 2;
    const d = i - mid;
    return `transform: rotate(${(d * deg).toFixed(1)}deg) translateY(${(d * d * drop).toFixed(1)}px);`;
  }

  /** Switch which opponent's side of the table is shown: tap a seat, or swipe across the opponent's board. */
  function cycleOpp(dir: 1 | -1) {
    const ids = oppSeats.map((p) => p.id);
    const i = ids.indexOf(oppId);
    focus = ids[(i + dir + ids.length) % ids.length] as number;
  }
  let peekId = $state<number>();
  const touchCard = $derived.by(() => {
    const card = peekId === undefined ? undefined : gs.objects[peekId];
    return card && (!inExile(card) || canSee(card)) ? card.def : undefined;
  });
  function inspect(id?: number) {
    if (desktop && id !== undefined) inspected = obj(id).def;
    else peekId = id;
  }

  let aim = $state.raw<Aim>();
  const combatSources = $derived(new Set(desktop ? [] : legal.flatMap(a =>
    a.type === 'Attack' ? [a.id] : a.type === 'Block' ? [a.blocker] : [])));
  const plays = (id: number) => optionsFor(id).filter(a => destination(a) !== undefined);
  const aiming = $derived(aim ? plays(aim.id) : []);
  const targets = $derived(new Set(aiming.flatMap(a => destination(a) ?? [])));
  const hovered = $derived(aim && hit(aim.x, aim.y, targets));
  const hint = $derived.by(() => {
    const action = aiming.find(a => destination(a) === hovered);
    if (action?.type === 'Attack' && action.pw !== undefined) {
      return `Attack ${short(obj(action.pw))} · ${obj(action.pw).loyalty} loyalty`;
    }
    if (action) return optionLabel(action);
    if (targets.has('field')) return 'Drag onto the battlefield';
    if (aiming[0]?.type === 'Attack') return aiming.some(a => a.type === 'Attack' && a.pw !== undefined) ? 'Aim at a portrait or planeswalker' : 'Aim at an opponent portrait';
    if (aiming[0]?.type === 'Block') return 'Aim at an attacker';
    return 'Aim at a glowing target';
  });
  const gesture: Gesture = {
    canStart: id => !desktop && !sheet && !animating && (combatSources.has(id) ||
      (me.hand.includes(id) && plays(id).length > 0)),
    move: next => { aim = next; },
    drop: point => {
      if (desktop || sheet || animating || !aim || Math.hypot(point.startY - point.y, point.startX - point.x) < 24) return;
      const key = hit(point.x, point.y, targets);
      if (!key) return;
      const matches = plays(point.id).filter(a => destination(a) === key);
      const action = matches[0];
      if (!action) return;
      // Let the existing picker handle modes, variable costs and alternate casts.
      if (matches.length > 1 || (action.type === 'Cast' && (action.mode !== undefined ||
        action.x !== undefined || action.choose !== undefined || action.with !== undefined))) {
        tapCard(point.id);
      } else void act(action);
    },
  };

  let swipeX: number | null = null;
  const swipeStart = (e: PointerEvent) => (swipeX = desktop || (e.target as Element).closest('.host') ? null : e.clientX);
  function swipeEnd(e: PointerEvent) {
    if (swipeX === null || touchCard) return;
    const dx = e.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 70) cycleOpp(dx < 0 ? 1 : -1);
  }

  /** Tapping a card in hand always opens its preview first (lands too). */
  function tapHand(id: number) {
    tapCard(id);
  }
</script>

{#snippet tiles(list: Stack[], size: 'xs' | 'sm' | 'md')}
  {#each list as st (st.o.id)}
    {@const o = st.o}
    {@const att = [...(attachments.get(o.id) ?? []), ...(held.get(o.id) ?? [])]}
    <span class="host" class:combatSource={combatSources.has(o.id)} data-drop={'object-' + o.id} class:aimable={targets.has('object-' + o.id)} class:locked={hovered === 'object-' + o.id} data-peek={o.id} data-oids={st.ids.join(' ')} style:--att={Math.min(att.length, 3)} data-testid={att.length ? 'host' : undefined}>
      {#each att as a, i (a.id)}
        {@const exiled = a.heldBy === o.id || a.imprintedOn === o.id}
        <span class="attached" data-drop={'object-' + a.id} class:aimable={targets.has('object-' + a.id)} class:locked={hovered === 'object-' + a.id} data-peek={a.id} class:heldcard={exiled} style:--i={i} aria-label={exiled ? `${a.def.name}, exiled by ${o.def.name}` : `${a.def.name}, attached to ${o.def.name}`} data-testid={exiled ? 'held' : undefined}>
          <CardTile fullCard={!desktop} def={a.def} tapped={false} size={size} {showImages} note={exiled ? 'exiled' : ''} onclick={() => tapCard(a.id)} />
        </span>
      {/each}
      <CardTile battlefield fullCard={!desktop} def={o.def} tapped={o.tapped} sick={o.summoningSick} counters={o.counters} shield={o.shield ?? 0} damage={o.damage} charge={o.charge}
        loyalty={!desktop && o.def.type === 'planeswalker' ? o.loyalty : undefined}
        creature={fieldCreature(o)} power={fieldCreature(o) ? creatureStats(gs, o)[0] : undefined} toughness={fieldCreature(o) ? creatureStats(gs, o)[1] : undefined}
        attacking={attackingIds.has(o.id)} selected={sacrificeIds.has(o.id) || stackTargets.has(o.id)} count={st.n} note={combatNote(o)} commander={o.isCommander}
        {size} {showImages} onclick={() => {
          if (o.def.type === 'land') sheet = { kind: 'lands', zone: o.owner, stack: st.ids };
          else tapCard(o.id, st.ids);
        }} />
      {#if !desktop && motion && !reduced.current && marks.has(o.id)}
        <span class="damage-mark" data-testid="combat-damage" aria-hidden="true">−{marks.get(o.id)}</span>
      {/if}
    </span>
  {/each}
{/snippet}

{#snippet zonePills(seat: number, who: string)}
  {@const pl = gs.players[seat] as Player}
  <div class="zones" data-testid={`${who}-zones`}>
    <button onclick={() => (sheet = { kind: 'zone', zone: seat, part: 'graveyard' })} data-testid={`${who}-graveyard`} aria-label={`${names[seat]}'s graveyard: ${pl.graveyard.length}`}><span class="zone-name">Graveyard</span>{#if !desktop}<span class="abbr">GY</span>{/if} {pl.graveyard.length}</button>
    <button onclick={() => (sheet = { kind: 'zone', zone: seat, part: 'exile' })} data-testid={`${who}-exile`} aria-label={`${names[seat]}'s exile: ${pl.exile.length}`}><span class="zone-name">Exile</span>{#if !desktop}<span class="abbr">EX</span>{/if} {pl.exile.length}</button>
    {#if pl.phased?.length}<button onclick={() => (sheet = { kind: 'seat', zone: seat })} data-testid={`${who}-phased`} aria-label={`${names[seat]}'s phased-out permanents: ${pl.phased.length}`}>{desktop ? 'Phased out' : 'PH'} {pl.phased.length}</button>{/if}
    {#if pl.poison}<button onclick={() => (sheet = { kind: 'seat', zone: seat })} data-testid={`${who}-poison`} aria-label={`${names[seat]}: ${pl.poison} poison counters`}>☠ {pl.poison}</button>{/if}
    {#if pl.experience}<button onclick={() => (sheet = { kind: 'seat', zone: seat })} data-testid={`${who}-experience`} aria-label={`${names[seat]}: ${pl.experience} experience counters`}>XP {pl.experience}</button>{/if}
    {#if pl.sealed}<button onclick={() => (sheet = { kind: 'seat', zone: seat })} data-testid={`${who}-sealed`} aria-label={`${names[seat]} has protection from everything`}>🛡</button>{/if}
  </div>
{/snippet}

{#snippet board(b: ReturnType<typeof boardOf>, mine: boolean, prefix: string)}
  {const player = $derived(gs.players[b.seat]!)}
  <div class="rows">
    <div class="row crit" data-lane="crit" {@attach desktop ? undefined : trackLane} style={desktop ? undefined : laneStyle(b.crit)} class:vacant={!b.crit.length} aria-label="Creatures and planeswalkers">
      {@render tiles(b.crit, mine ? 'md' : 'sm')}
    </div>
    <div class="row support" data-lane="support" {@attach desktop ? undefined : trackLane} style={desktop ? undefined : laneStyle(b.support, b.foretold.length)} class:vacant={!(desktop && b.lands.length) && !b.support.length && !b.foretold.length}
      aria-label={desktop ? 'Lands, artifacts and enchantments' : 'Artifacts and enchantments'}
      data-testid={`${prefix}-${desktop ? 'resources' : 'support'}`}>
      {#if desktop}{@render tiles(b.lands, 'sm')}{/if}
      {@render tiles(b.support, mine ? 'sm' : 'xs')}
      {#each b.foretold as o (o.id)}
        {@const can = mine && (legal.some((a) => a.type === 'Cast' && a.id === o.id) || zeroIds.includes(o.id))}
        <span class="foretold" class:can data-testid={`${prefix}-foretold`}>
          <CardTile fullCard={!desktop} def={mine ? o.def : FACE_DOWN} size={mine ? 'sm' : 'xs'} {showImages} onclick={() => { if (mine) tapCard(o.id); }} />
          <span class="foretag">Foretold</span>
        </span>
      {/each}
    </div>
    {#if !desktop && b.lands.length}
      <div class="row lands" data-lane="lands" {@attach desktop ? undefined : trackLane} style={laneStyle(b.lands)} aria-label="Lands" data-testid={`${prefix}-resources`}>
        {@render tiles(b.lands, 'sm')}
      </div>
    {/if}
  </div>
  {#if shortScreen.current && [b.crit.length, b.support.length + b.foretold.length, b.lands.length].filter(Boolean).length > 1}
    <RowNav {prefix} counts={[countCards(b.crit), countCards(b.support) + b.foretold.length, countCards(b.lands)]} />
  {/if}
  <div class="leftcol">
    <ManaDisplay {gs} {player} {prefix} onOpen={() => (sheet = { kind: 'mana', zone: b.seat })} />
    {#if player.flashType?.turn === gs.turn}<span class="turn-effect">Flash · {player.flashType.type}</span>{/if}
    {#if player.mogCopyTurn === gs.turn}<span class="turn-effect">Noncreature spells copy a token</span>{/if}
    {#if b.command.length}
      <div class="cmdzone" aria-label="Command zone" data-testid={`${prefix}-command`}>
        {#each b.command as o (o.id)}
          {@const can = mine && (legal.some((a) => a.type === 'Cast' && a.id === o.id) || zeroIds.includes(o.id))}
          <span class="cmdslot" class:can>
            <CardTile def={o.def} size="xs" commander {showImages} onclick={() => tapCard(o.id)} />
            {#if o.castCount}<span class="tax">+{2 * o.castCount}</span>{/if}
          </span>
        {/each}
        <span class="cmdlabel">Command</span>
      </div>
    {/if}
  </div>
{/snippet}

{#snippet combatCard(o: GameObject, label: string)}
  {const stats = $derived(creatureStats(gs, o))}
  <CardTile def={o.def} creature power={stats[0]} toughness={stats[1]} size="xs" {showImages} onclick={() => tapCard(o.id)} />
  <div class="grow">
    <span class="small">{label}</span>
    <b>{o.def.name} · {stats.join('/')}</b>
    {#if o.damage}<small class="warning">{o.damage} damage marked</small>{/if}
  </div>
{/snippet}

{#snippet stackPanel()}
  <aside class="stackbox" data-testid="stack">
    {#if matchups.length}
      <button class="stacktitle fight-count" aria-label="Review combat" onclick={() => sheet = { kind: 'combat' }}>
        Stack {gs.stack.length}<span>⚔ {matchups.length} ›</span>
      </button>
    {:else}
    <div class="stacktitle">Stack{#if desktop || gs.stack.length > 1}<span class="chip">{gs.stack.length}</span>{/if}</div>
    {/if}
    {#if !gs.stack.length && desktop}<p class="empty small dim">No spells or abilities pending.</p>{/if}
    {#each [...gs.stack].reverse() as item (item.id)}
      {@const src = gs.objects[item.objectId ?? item.source]}
      {const copy = $derived(copyLabel(item))}
      <button class="item" data-drop={'item-' + item.id} class:aimable={targets.has('item-' + item.id)} class:locked={hovered === 'item-' + item.id} onpointerenter={() => src && desktop && (inspected = src.def)} onfocus={() => src && desktop && (inspected = src.def)} data-item={item.id} onclick={() => src && tapCard(src.id)} data-testid="stack-item">
        {#if src}<span class="stacktile"><CardTile def={src.def} size="xs" {showImages} /></span>{/if}
        <span class="grow">
          {#if copy}<span class="copybadge" data-testid="stack-copy">{copy}</span>{/if}
          <b>{stackName(item)}</b> <span class="dim">{names[item.controller]}</span>
          {#if item.kind !== 'spell'}<span class="fx" data-testid="stack-effect">{#if !copy}{item.kind === 'trigger' ? 'Trigger' : 'Ability'}: {/if}{stackEffect(item)}</span>{/if}
          {#if item.target}<br /><span class="tgt">→ {targetLabel(gs, names, item.target)}</span>{/if}
          {#if item.picks?.length}<br /><span class="tgt">→ {item.picks.map(pickName).join(', ')}</span>{/if}
          {#if aimedAt(item).length}<br /><span class="tgt" data-testid="stack-aimed">→ {aimedAt(item).map(pickName).join(', ')}</span>{/if}
        </span>
      </button>
    {/each}
    {#each (desktop ? landShow : []) as l (l.key)}
      {@const land = gs.objects[l.id]}
      {#if land}
        <button class="item landplay" onclick={() => tapCard(l.id)} data-testid="stack-land">
          <span class="stacktile"><CardTile def={land.def} size="xs" {showImages} /></span>
          <span class="grow"><b>{land.def.name}</b> <span class="dim">{names[l.owner]}</span><span class="fx">Land played (lands don't use the stack)</span></span>
        </button>
      {/if}
    {/each}
  </aside>
{/snippet}

<div class="game" class:desktop data-mat={$mat} class:motion class:fast={speed === 'fast'} data-testid="game">
  <TableEffects bind:this={effects} />
  {#if !desktop && gs.combat?.attackers.length && !gs.combat.damageDone && !replay}
    <CombatLinks combat={gs.combat} me={mySeat} opponent={oppId} animate={motion && !reduced.current} fast={speed === 'fast'} />
  {/if}
  {#if !desktop && motion && !reduced.current}
    <MobileFeedback me={mySeat} bind:this={feedback} />
  {/if}
  {#if desktop}
    <CardInspector card={inspected ?? commandersOf(session.cfg.commanders, mySeat)[0] ?? me.hand.map(obj)[0]?.def} {showImages} />
    <aside class="activity" aria-label="Match activity">
      <div class="tools">
        <span class="display">Table</span>
        <button class="ghost" onclick={() => (sheet = { kind: 'menu' })} aria-label="Menu">⚙ Menu</button>
      </div>
      {@render stackPanel()}
      <TableHistory log={gs.log} {names} />
    </aside>
    <header class="opponents" style:--opps={oppSeats.length}>
      {#each oppSeats as p (p.id)}
        <div class="opponent" class:active={p.id === gs.active} class:out={p.eliminated}>
          <button class="avatar" data-testid={`opp-${p.id}`} aria-label={`${names[p.id]}, ${p.life} life, player details`}
            onclick={() => (sheet = { kind: 'seat', zone: p.id })}>
            <CommanderSeal player={p} commander={commandersOf(session.cfg.commanders, p.id)[0]} {showImages} active={gs.active === p.id} />
            <b class="portrait-label" data-testid={`opp-${p.id}-life`}>{p.life}</b>
            {#each floatsFor(p.id) as f (f.key)}
              <span class="life-ring" class:gain={f.n > 0}></span>
              <span class="lifefloat" class:gain={f.n > 0}>{f.n > 0 ? '+' : ''}{f.n}</span>
            {/each}
          </button>
          <div class="seat-info">
            <b>{names[p.id]}{p.monarch ? ' ♛' : ''}{p.eliminated ? ' · Out' : p.id === gs.active ? ' · Active' : ''}</b>
            <span class="ellipsis" title={deckNames[p.id]}>{deckNames[p.id]}</span>
            <span class="dim" data-testid={`opp-${p.id}-hand`}>Hand {p.hand.length}</span>
          </div>
          <button class="pile" data-testid={`opp-${p.id}-library`} aria-label={`${names[p.id]} library, graveyard and exile`}
            onclick={() => (sheet = { kind: 'zone', zone: p.id })}>{p.library.length}</button>
        </div>
      {/each}
    </header>
  {:else}
  <header class="top">
    <div class="seats" role="tablist" aria-label="Opponents (tap or swipe to switch view)">
      {#each oppSeats as p (p.id)}
        <button class="seat" role="tab" data-drop={'player-' + p.id} class:aimable={targets.has('player-' + p.id)} class:locked={hovered === 'player-' + p.id} aria-selected={oppId === p.id} class:focus={oppId === p.id} class:active={gs.active === p.id} class:out={p.eliminated}
          onclick={() => (focus = p.id)} data-testid={`opp-${p.id}`} aria-label={`${names[p.id]}, ${p.life} life`}>
          <span class="avatar">
            <CommanderSeal player={p} commander={commandersOf(session.cfg.commanders, p.id)[0]} {showImages} active={gs.active === p.id} />
            <span class="portrait-label">{p.life}</span>
            {#each floatsFor(p.id) as f (f.key)}<span class="life-ring" class:gain={f.n > 0}></span><span class="lifefloat" class:gain={f.n > 0} data-testid="life-float">{f.n > 0 ? '+' : ''}{f.n}</span>{/each}
          </span>
          <span class="seatname ellipsis">{names[p.id]}{#if p.monarch} ♛{/if}</span>
        </button>
      {/each}
    </div>
    <div class="oppcenter" aria-label={`${names[oppId]} hand and life`}>
      <div class="backs" data-testid="opp-hand">
        {#each Array(Math.min(oppP.hand.length, 12)) as _, i}<span class="back" style={fan(i, Math.min(oppP.hand.length, 12), 2.4, 0.5)}></span>{/each}
      </div>
      <button class="lifebadge" data-testid="opp-life" data-drop={'player-' + oppId} class:aimable={targets.has('player-' + oppId)} class:locked={hovered === 'player-' + oppId} aria-label={`${names[oppId]}, ${oppP.life} life, player details`}
        onclick={() => (sheet = { kind: 'seat', zone: oppId })}>{oppP.life}
        {#each centerFloats(oppId) as f (f.key)}<span class="life-ring" class:gain={f.n > 0}></span><span class="lifefloat big" class:gain={f.n > 0}>{f.n > 0 ? '+' : ''}{f.n}</span>{/each}
      </button>
    </div>
    <div class="topright">
      <span class="dim small ellipsis oppname">{names[oppId]} · {deckNames[oppId]}</span>
      <button class="pile" data-testid="opp-library" title="Library (tap for graveyard and exile)" onclick={() => (sheet = { kind: 'zone', zone: oppId })}>{oppP.library.length}</button>
      <button class="ghost icon" onclick={() => (sheet = { kind: 'log' })} aria-label="Log">📜</button>
      <button class="ghost icon" aria-label="Menu" onclick={() => (sheet = { kind: 'menu' })}>⚙</button>
    </div>
  </header>
  {/if}

  <section class="field" aria-label="Battlefield" role="region" {@attach node => inspectTouch(node, inspect, desktop ? undefined : gesture)} class:pending={!desktop && (gs.stack.length > 0 || matchups.length > 0)} data-testid="board" onpointerdown={swipeStart} onpointerup={swipeEnd}>
    {#if gs.status === 'playing'}
      {#key gs.turn}
        {#if motion && !gs.mulligan && gs.turn !== resumedTurn}
          <div class="turn-banner display" class:human={gs.active === mySeat} data-testid="turn-banner" aria-hidden="true">
            <span>Turn {gs.turn}</span>
            {gs.active === mySeat ? 'Your turn' : `${names[gs.active]}'s turn`}
          </div>
        {/if}
      {/key}
    {/if}
    {#if combatLines.length}
      <div class="combatbar" data-testid="combat" role="status">{#each combatLines as l}<div>{l}</div>{/each}</div>
    {/if}
    {#if desktop}
      <div class="opponents" style:--opps={oppSeats.length}>
        {#each oppSeats as p (p.id)}
          <div class="half opp-half" class:active={p.id === gs.active} aria-label={`${names[p.id]} battlefield`} data-testid={`board-${p.id}`}>
            {@render board(boardOf(p), false, `opp-${p.id}`)}
            {@render zonePills(p.id, `opp-${p.id}`)}
          </div>
        {/each}
      </div>
    {:else}
      <div class="half opp-half" class:landing={targets.has('field')} aria-label="Opponent battlefield">
        {@render board(oppBoard, false, 'opp')}
        {@render zonePills(oppId, 'opp')}
      </div>
    {/if}

    <div class="half my-half" class:landing={targets.has('field')} aria-label="Your battlefield">
      {@render board(myBoard, true, 'my')}
      {@render zonePills(mySeat, 'my')}
    </div>

    {#if !desktop && gs.stack.length}
      {@render stackPanel()}
    {:else if matchups.length}
      <button class="combat-review" class:linked={!!gs.combat?.blocks.length && !matchups.some(m => m.warning)} data-testid="combat" onclick={() => sheet = { kind: 'combat' }}>
        <b>⚔ {matchups.length} attacking</b>
        <span class="ellipsis" class:warning={matchups.some(m => m.warning)}>{combatHint}</span>
        <strong>Review ›</strong>
      </button>
    {:else if !desktop && landShow.length}
      <div class="land-notice" role="status">
        {#each landShow as l (l.key)}
          {#if gs.objects[l.id]}<span>{names[l.owner]} played {obj(l.id).def.name}</span>{/if}
        {/each}
      </div>
    {/if}
  </section>

  <section class="me">
    <div class="mybadges">
      <button class="avatar me-avatar" data-drop={'player-' + mySeat} class:aimable={targets.has('player-' + mySeat)} class:locked={hovered === 'player-' + mySeat} aria-label={`Your commander and damage, ${me.life} life`} onclick={() => (sheet = { kind: 'seat', zone: mySeat })}>
        <CommanderSeal player={me} commander={commandersOf(session.cfg.commanders, mySeat)[0]} {showImages} active={gs.active === mySeat} />
        <span class="lifebadge mine" data-testid="my-life">{me.life}
          {#each floatsFor(mySeat) as f (f.key)}<span class="life-ring" class:gain={f.n > 0}></span><span class="lifefloat big" class:gain={f.n > 0} data-testid="my-life-float">{f.n > 0 ? '+' : ''}{f.n}</span>{/each}
        </span>
        {#if Object.keys(me.commanderDamage).length}
          <span class="cmdr" title="Highest commander damage">{Math.max(...Object.values(me.commanderDamage))}/21</span>
        {/if}
      </button>
      <button class="pile mypile" data-testid="my-library" onclick={() => (sheet = { kind: 'zone', zone: mySeat })} aria-label="Your library, graveyard and exile">{me.library.length}<small>Gy {me.graveyard.length}</small></button>
    </div>
    {#if outside.length}
      <div class="outside" data-testid="outside" aria-label="Playable from exile, graveyard and library">
        {#each outside as extra (extra.o.id)}
          <CardTile def={extra.o.def} size="xs" note={extra.label} selected={extra.can} {showImages} onclick={() => tapCard(extra.o.id)} />
        {/each}
      </div>
    {/if}
    <div class="hand" data-testid="hand" {@attach node => inspectTouch(node, inspect, desktop ? undefined : gesture)} style:--gaps={Math.max(1, me.hand.length - 1)}>
      {#each me.hand as id, i (id)}
        {@const can = legal.some((a) => (a.type === 'PlayLand' || a.type === 'Cast' || a.type === 'Discard' || a.type === 'Ninjutsu' || (!desktop && a.type === 'Activate')) && a.id === id) || zeroIds.includes(id)}
        {const offset = $derived(handOffset(i, me.hand.length))}
        <span class="slot" class:can class:inspecting={peekId === id} style:--angle={offset.angle + 'deg'} style:--drop={offset.drop + 'px'} data-peek={id} data-hid={id}><CardTile def={obj(id).def} size="md" {showImages} onclick={() => tapHand(id)} /></span>
      {/each}
      {#if me.hand.length === 0}<span class="dim small">Empty hand</span>{/if}
    </div>
  </section>

  {#if aim && !desktop}
    <TouchAim {aim} label={hint} ready={!!hovered} />
  {/if}
  {#if touchCard && !desktop}
    <aside class="touchCard" data-testid="touch-preview" inert>
      <CardTile def={touchCard} size="lg" {showImages} />
      <div>
        <strong class="display">{touchCard.name}</strong>
        <div class="small dim">{touchCard.typeLine ?? touchCard.type} {touchCard.type === 'land' ? '' : costText(touchCard.cost)}</div>
        <p>{touchCard.text || rulesSummary(touchCard).join(' ')}</p>
      </div>
    </aside>
  {/if}

  <footer class="actions">
    <button class="phases" data-testid="phase-track" onclick={() => (sheet = { kind: 'phases' })}
      aria-label={`Turn ${gs.turn}, ${names[gs.active]}, ${priorityWindow?.label ?? phase.label}. Show turn phases`}>
      <span class="turn">T{gs.turn} · {names[gs.active]}{gs.dayNight ? ` · ${gs.dayNight}` : ''} {#if !priorityWindow}<b>{phase.label}</b>{/if}</span>
      {#if priorityWindow}
        <span class="window-label" data-testid="priority-window" aria-current="step">{priorityWindow.label}</span>
      {:else}
        <span class="pips">
          {#each PHASES as ph}
            <span class="pip" title={ph.label} class:on={gs.step === ph.k} class:mine={gs.active === mySeat} aria-current={gs.step === ph.k ? 'step' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ph.icon} /></svg>
            </span>
          {/each}
        </span>
      {/if}
    </button>
    {#if replay}
      <input type="range" min="0" max={session.actions.length} value={step} oninput={(e) => seek(Number(e.currentTarget.value))} aria-label="Replay position" />
      <button onclick={onExit}>Close</button>
    {:else if gs.status !== 'playing'}
      <b class="result">{winnerText}</b>
      <button onclick={() => (overHidden = false)}>Stats</button>
      <button class="primary" onclick={onExit}>New game</button>
    {:else if myMulligan}
      <b class="result discardask" data-testid="mulligan-prompt">{myMulligan.putBack ? `Tap ${myMulligan.putBack} card${myMulligan.putBack > 1 ? 's' : ''} to put back` : 'Keep this hand?'}</b>
    {:else if myUpTo}
      <b class="result discardask" data-testid="upto-prompt">{myUpTo.sourceName}: {myUpTo.what === 'play' ? 'play the hidden card?' : myUpTo.what === 'may' ? 'yes or no?' : myUpTo.what === 'name' ? 'choose one' : myUpTo.what === 'divide' ? myUpTo.goal === 'divideCounters' ? `distribute ${myUpTo.n} counters` : myUpTo.goal === 'distribute' ? `distribute ${myUpTo.n} +1/+1 counter${myUpTo.n === 1 ? '' : 's'}` : `divide ${myUpTo.n} damage` : myUpTo.what === 'search' ? 'choose a card' : myUpTo.what === 'payX' ? (myUpTo.goal === 'payLife' ? 'pay any amount of life' : 'pay X?') : myUpTo.what === 'cards' ? `choose ${myUpTo.exact ? '' : 'up to '}${myUpTo.max} card${myUpTo.max === 1 ? '' : 's'}` : `choose up to ${myUpTo.max} creatures`}</b>
      <button class="primary orb" onclick={() => (upToHidden = null)} data-testid="primary-upto">Choose</button>
    {:else if myScry}
      <b class="result discardask" data-testid="scry-prompt">{myScry.sourceName}: {myScry.toGraveyard ? 'surveil' : 'scry'} {myScry.cards.length}</b>
      <button class="primary orb" onclick={() => (scryHidden = null)} data-testid="primary-scry">Choose</button>
    {:else if mySearch}
      <b class="result discardask" data-testid="search-prompt">{mySearch.sourceName}: {mySearch.placing ? 'place the lands found' : 'search for a land'}</b>
      <button class="primary orb" onclick={() => (searchHidden = null)} data-testid="primary-search">Choose</button>
    {:else if myPickAsk}
      <b class="result discardask" data-testid="pick-prompt">{myPickAsk.item.sourceName}: choose the target {myPickAsk.kind}</b>
      <button class="primary orb" onclick={() => (pickHidden = null)} data-testid="primary-pick">Choose</button>
    {:else if tapPayment}
      <b class="result discardask" data-testid="tap-prompt">Escalate · Tap {tapPayment.remaining} more</b>
      <button class="primary orb" onclick={() => tapHidden = null}>Choose</button>
    {:else if myTapAsk}
      <b class="result discardask" data-testid="tap-prompt">Tap {myTapAsk.n} more creature{myTapAsk.n > 1 ? 's' : ''} for the cost: tap one of yours</b>
    {:else if mySacrifice}
      <b class="result discardask" data-testid="sacrifice-prompt">Sacrifice {mySacrifice.n > 1 ? `${mySacrifice.n} creatures` : mySacrifice.greatest ? 'a creature with the greatest power' : 'a creature'}: tap one of yours</b>
    {:else if myTargetAsk}
      <b class="result discardask">{targetPromptName(myTargetAsk.item)}: choose a target</b>
      <button class="primary orb" onclick={() => (targetHidden = null)} data-testid="primary-target">Choose</button>
    {:else if myModeAsk}
      <b class="result discardask">{myModeAsk.item.sourceName}: choose one</b>
      <button class="primary orb" onclick={() => (modeHidden = null)} data-testid="primary-mode">Choose</button>
    {:else if myDiscard}
      {#if myDiscard.artifactEnds && myDiscard.n === 2}
        <b class="result discardask" data-testid="discard-prompt">Discard one artifact card, or any two cards: tap a card in your hand</b>
      {:else if myDiscard.optional}
        <b class="result discardask" data-testid="discard-prompt">You may discard a card{myDiscard.draw ? ` to draw ${myDiscard.draw}` : ''}: tap one in your hand</b>
        <button onclick={() => act({ type: 'DeclineDiscard' })} data-testid="decline-discard">Don't discard</button>
      {:else}
        <b class="result discardask" data-testid="discard-prompt">Choose {myDiscard.n} card{myDiscard.n > 1 ? 's' : ''} to discard{myDiscard.endTurn ? ' (hand size)' : ''}: tap a card in your hand</b>
      {/if}
    {:else if myTurn && mustAttack}
      <b class="result discardask" data-testid="must-attack">{short(mustAttack)} must attack: choose whom</b>
      <button class="primary orb" onclick={() => tapCard(mustAttack.id)} data-testid="primary-must-attack">Choose</button>
    {:else if myTurn && loneBlock}
      <b class="result discardask" data-testid="lone-block">{short(loneBlock.attacker)} has menace: add a second blocker</b>
      <button class="primary orb" onclick={() => act(loneBlock.a)} data-testid="primary-unblock">Take back</button>
    {:else if myTurn && primary}
      {#if gs.step === 'attackers' && undo.length}
        <button class="secondary" onclick={cancelAttacks} data-testid="cancel-attacks">Cancel attacks</button>
      {:else if gs.step === 'attackers' && attackAvailable.length}
        <button class="secondary" onclick={() => (sheet = { kind: 'attackAll' })}>All attack</button>
      {/if}
      <button class="primary orb" data-step={primary.a.type === 'PassPriority' ? 'priority' : gs.step} onclick={() => act(primary.a)} data-testid="primary">{primary.label}</button>
    {:else}
      <button class="primary orb" disabled data-testid="primary">{friend && gs.decider !== mySeat && (gs.active === mySeat || gs.mulligan) ? `${friendName} decides` : gs.active === mySeat ? 'Resolving…' : `${names[gs.active]}'s turn`}</button>
    {/if}
    <span class="lastlog dim small">{logLine(lastLog[lastLog.length - 1] ?? '', names).text}</span>
  </footer>

  {#if friend && !replay && gs.status === 'playing'}
    {#if tie.problem}
      <div class="link stopped" role="alert" data-testid="link-problem">
        <b>{tie.problem === 'other-game' ? 'That phone is in another game' : 'The game had to stop'}</b>
        <span class="small">
          {tie.problem === 'data' ? `Your phones have different card data. Open the app online on both, then start a new game.`
            : tie.problem === 'apart' ? `Your phone and ${friendName}'s no longer agree on the game, so it can't go on.`
            : `Connect again once ${friendName} has opened this game.`}
        </span>
        <div class="row">
          {#if tie.problem === 'other-game'}<button class="primary grow" onclick={onReconnect}>Connect again</button>{/if}
          <button class="grow" onclick={onExit}>Leave game</button>
        </div>
      </div>
    {:else if !tie.connected}
      <div class="link stopped" role="alert" data-testid="link-lost">
        <b>{tie.left ? `${friendName} left the game` : `Not connected to ${friendName}`}</b>
        <span class="small">The game is saved on both phones. Connect again to go on from here.</span>
        <div class="row">
          <button class="primary grow" onclick={onReconnect}>Connect again</button>
          <button class="grow" onclick={onExit}>Leave game</button>
        </div>
      </div>
    {:else if tie.quiet}
      <div class="link" role="status" data-testid="link-quiet"><span class="small">{friendName}'s phone isn't answering. It may be locked.</span>
        <button class="small" onclick={onReconnect}>Connect again</button></div>
    {/if}
  {/if}

  {#if toast}<div class="toast" role="status">{toast}</div>{/if}

  {#if myMulligan}
    <div class="mullscrim" role="presentation"></div>
    <div class="mull" role="dialog" aria-label="Opening hand" data-testid="mulligan">
      <h2>Opening hand</h2>
      <p class="dim small">
        {#if myMulligan.putBack}
          You took {myMulligan.taken} mulligan{myMulligan.taken === 1 ? '' : 's'}{firstFree ? ' (the first is free)' : ''}: choose {myMulligan.putBack} card{myMulligan.putBack > 1 ? 's' : ''} to put on the bottom of your library. Tap a card to see it.
        {:else if myMulligan.taken === 0}
          {me.hand.filter((id) => obj(id).def.type === 'land').length} lands. {firstFree ? 'Your first mulligan is free.' : 'With two players no mulligan is free: each one puts a card back.'}
        {:else}
          Mulligan {myMulligan.taken} · {me.hand.filter((id) => obj(id).def.type === 'land').length} lands. Keeping puts {mulliganCost(gs, myMulligan.taken)} card{mulliganCost(gs, myMulligan.taken) === 1 ? '' : 's'} back.
        {/if}
      </p>
      <div class="mullcards">
        {#each me.hand as id (id)}<CardTile def={obj(id).def} size="md" {showImages} selected={putPick.includes(id)} note={putPick.includes(id) ? 'put back' : ''} onclick={() => mulliganTap(id)} />{/each}
      </div>
      {#if myMulligan.putBack && peek !== null && me.hand.includes(peek)}
        <div class="peek" data-testid="put-preview">
          <CardTile def={obj(peek).def} size="lg" {showImages} />
          <div class="grow rules">
            <b>{obj(peek).def.name}</b>
            <div class="dim small">{obj(peek).def.typeLine ?? obj(peek).def.type} · {costText(obj(peek).def.cost)}</div>
            {#each (obj(peek).def.text ?? '').split('\n') as line}<p class="small">{line}</p>{/each}
            <button class:primary={!putPick.includes(peek)} onclick={() => peek !== null && togglePut(peek)} data-testid="toggle-put"
              disabled={!putPick.includes(peek) && putPick.length >= myMulligan.putBack}>{putPick.includes(peek) ? 'Keep in hand' : 'Put this back'}</button>
          </div>
        </div>
      {/if}
      {#if myMulligan.putBack}
        <button class="primary" disabled={putPick.length !== myMulligan.putBack} onclick={confirmPutBack} data-testid="confirm-put">
          Put back {putPick.length}/{myMulligan.putBack}
        </button>
      {/if}
      {#if !myMulligan.putBack}
        <div class="row">
          <button class="grow primary" onclick={() => act({ type: 'Keep' })} data-testid="keep">Keep</button>
          {#if legal.some((a) => a.type === 'Mulligan')}
            <button class="grow" onclick={() => act({ type: 'Mulligan' })} data-testid="mulligan-again">
              Mulligan{mulliganCost(gs, myMulligan.taken + 1) === 0 ? ' (free)' : ` (put ${mulliganCost(gs, myMulligan.taken + 1)} back)`}
            </button>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  {#if gs.status !== 'playing' && !replay && !overHidden}
    {#await import('./MatchSummary.svelte') then summary}
      <summary.default {session} {names} decks={deckNames} {motion} {showImages} {onExit} {onRematch}
        onBoard={() => (overHidden = true)} onShare={() => shareLink()} />
    {:catch}
      <div class="toast" role="alert">Summary unavailable. <button onclick={() => (overHidden = true)}>View board</button></div>
    {/await}
  {/if}

</div>

{#if myModeAsk && modeHidden !== myModeAsk.item.id}
  {const checks = $derived(myModeAsk.checks)}
  {const mask = $derived((triggerMode ?? -1) + 1)}
  <Sheet title={`${myModeAsk.item.sourceName} — choose one${checks.length ? ' or more' : ''}`} onClose={() => (modeHidden = myModeAsk.item.id)}>
    <div data-testid="mode-choice" class="modepick">
      {#if checks.length}
        {#each checks as label, i}
          {const bit = $derived(1 << i)}
          <button class="modeopt" class:on={!!(mask & bit)} aria-pressed={!!(mask & bit)}
            onclick={() => (triggerMode = (mask ^ bit) - 1)} data-testid="mode-option">
            <span class="tick">{mask & bit ? '✓' : ''}</span><span>{label}</span>
          </button>
        {/each}
      {:else}
        {#each myModeAsk.actions as a (a.mode)}
          <button class="modeopt" class:on={triggerMode === a.mode} aria-pressed={triggerMode === a.mode} onclick={() => (triggerMode = a.mode)} data-testid="mode-option">
            <span class="tick radio">{triggerMode === a.mode ? '✓' : ''}</span><span>{myModeAsk.labels[a.mode]}</span>
          </button>
        {/each}
      {/if}
    </div>
    {@const sel = myModeAsk.actions.find((a) => a.mode === triggerMode)}
    <button class="primary" disabled={!sel} onclick={() => { const a = sel; if (a) { triggerMode = null; act(a); } }} data-testid="confirm-mode">{sel ? 'Confirm' : 'Choose an option'}</button>
  </Sheet>
{:else if myUpTo && myUpTo.what === 'divide' && upToHidden !== upToKey(myUpTo)}
  {@const ids = [...new Set(myUpTo.goal === 'combatDamage' ? myUpTo.candidates : myUpTo.left)]}
  {@const total = myUpTo.n - myUpTo.chosen.length}
  {@const given = Object.values(divideAlloc).reduce((x, y) => x + y, 0)}
  {@const used = Object.values(divideAlloc).filter((x) => x > 0).length}
  {@const fight = myUpTo.goal === 'combatDamage' ? myUpTo.source : undefined}
  {@const short1 = fight === undefined ? 0 : ids.reduce((n, id) => n + (id === myUpTo.trampleTo ? 0 : Math.max(0, lethalDamage(gs, id, fight) - (divideAlloc[id] ?? 0))), 0)}
  {@const counters = myUpTo.goal === 'distribute' || myUpTo.goal === 'divideCounters'}
  <Sheet title={counters ? `${myUpTo.sourceName} — ${myUpTo.goal === 'distribute' ? 'up to' : 'distribute'} ${total} +1/+1 counter${total === 1 ? '' : 's'}` : `${myUpTo.sourceName} — divide ${total} damage`} onClose={() => (upToHidden = upToKey(myUpTo))}>
    {#if fight !== undefined}
    <p class="dim small" data-testid="combat-split">{myUpTo.sourceName} deals {total} combat damage: divide it as you choose{myUpTo.trampleTo !== undefined ? '. It tramples: once every blocker has lethal damage, the rest may go to what it attacks' : ' among its blockers'} ({total - given} left). Tap a card to see it.</p>
    {:else if myUpTo.goal === 'divideCounters'}
    <p class="dim small">Distribute {total} +1/+1 counter{total === 1 ? '' : 's'} among any number of creatures you control ({total - given} left). Tap a card to see it.</p>
    {:else}
    {#if counters}<p class="dim small" data-testid="distribute-prompt">Distribute up to {total} +1/+1 counter{total === 1 ? '' : 's'} among any number of other target creatures ({total - given} left). Tap a card to see it.</p>{:else}
    <p class="dim small">Divide {total} damage as you choose among up to {myUpTo.maxTargets ?? total} target{(myUpTo.maxTargets ?? total) > 1 ? 's' : ''} ({total - given} left). Tap a card to see it.</p>{/if}
    {/if}
    <div class="holdlist" data-testid="divide-options">
      {#each ids as id (id)}
        {@const c = id >= 0 ? obj(id) : null}
        {@const v = divideAlloc[id] ?? 0}
        <div class="holdrow">
          {#if c}<CardTile def={c.def} tapped={c.tapped} size="sm" {showImages} {...tileStats(c)} onclick={() => preview(id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />{/if}
          <span class="grow">{c ? c.def.name : names[-id - 1]} <span class="small dim">{c ? `(${isCreatureObj(c) ? `${creatureStats(gs, c)[0]}/${creatureStats(gs, c)[1] - c.damage}` : `loyalty ${c.loyalty}`}${c.owner !== mySeat ? ` · ${names[c.owner]}` : ''})` : `(life ${gs.players[-id - 1]!.life})`}</span></span>
          <div class="xpick">
            <button aria-label={counters ? 'Fewer counters' : 'Less damage'} disabled={v <= 0} onclick={() => (divideAlloc = { ...divideAlloc, [id]: v - 1 })} data-testid="divide-minus">−</button>
            <b data-testid="divide-value">{v}</b>
            <button aria-label={counters ? 'More counters' : 'More damage'} disabled={given >= total || (id === myUpTo.trampleTo && short1 > 0) || (v === 0 && used >= (myUpTo.maxTargets ?? total))} onclick={() => (divideAlloc = { ...divideAlloc, [id]: v + 1 })} data-testid="divide-plus">+</button>
          </div>
        </div>
      {/each}
    </div>
    <button class="primary" disabled={(given !== total && !counters) || (short1 > 0 && (divideAlloc[myUpTo.trampleTo ?? NaN] ?? 0) > 0)} onclick={confirmDivide} data-testid="divide-done">{given === total ? (short1 > 0 && (divideAlloc[myUpTo.trampleTo ?? NaN] ?? 0) > 0 ? 'Blockers need lethal damage first' : 'Confirm') : counters ? (given ? `Put ${given} counter${given === 1 ? '' : 's'}` : 'Put no counters') : `Assign ${total - given} more`}</button>
  </Sheet>
{:else if myUpTo && myUpTo.what === 'vote' && upToHidden !== upToKey(myUpTo)}
  <Sheet title={`${myUpTo.sourceName} — vote`} onClose={() => (upToHidden = upToKey(myUpTo))}>
    <p class="dim small">Each player votes for wild or free{myUpTo.caster !== undefined && myUpTo.caster !== mySeat ? `, for ${names[myUpTo.caster]}` : ''}. Wild: reveal cards from the top of the library until a creature card for each wild vote; they go onto the battlefield. Free: a permanent card from hand onto the battlefield for each free vote.</p>
    <p class="small" data-testid="vote-tally">Votes so far: {myUpTo.votes?.wild ?? 0} wild, {myUpTo.votes?.free ?? 0} free</p>
    <button class="primary" onclick={() => act({ type: 'UpToChoice', x: 0 })} data-testid="vote-wild">Vote wild</button>
    <button class="primary" onclick={() => act({ type: 'UpToChoice', x: 1 })} data-testid="vote-free">Vote free</button>
  </Sheet>
{:else if myUpTo && myUpTo.what === 'endCombat' && upToHidden !== upToKey(myUpTo)}
  <Sheet title={`${myUpTo.sourceName} — end combat?`} onClose={() => (upToHidden = upToKey(myUpTo))}>
    <p class="dim small">You may end the combat phase. Attackers and blockers leave combat, and every spell and ability on the stack is exiled.</p>
    {#if gs.combat?.attackers.length}
      <div class="holdlist" data-testid="endcombat-attackers">
        {#each gs.combat.attackers as a (a.id)}
          {@const c = obj(a.id)}
          <div class="holdrow">
            <CardTile def={c.def} size="sm" {showImages} {...tileStats(c)} onclick={() => preview(c.id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />
            <span class="grow">{c.def.name} <span class="small dim">({creatureStats(gs, c).join('/')}{c.owner !== mySeat ? ` · ${names[c.owner]}` : ''}, attacking {a.target === mySeat ? 'you' : names[a.target]})</span></span>
          </div>
        {/each}
      </div>
    {/if}
    <button class="primary" onclick={() => act({ type: 'UpToChoice', x: 1 })} data-testid="endcombat-yes">End combat</button>
    <button class="ghost" onclick={() => act({ type: 'UpToChoice' })} data-testid="endcombat-no">Keep fighting</button>
  </Sheet>
{:else if myUpTo && myUpTo.what === 'may' && upToHidden !== upToKey(myUpTo)}
  {@const q = mayPrompt(myUpTo, names)}
  {@const asks = myUpTo.resume?.item}
  <Sheet title={myUpTo.sourceName} onClose={() => (upToHidden = upToKey(myUpTo))}>
    {#if asks && asks.kind !== 'spell'}
      <p class="dim small" data-testid="may-source">{asks.controller === mySeat ? 'Your' : `${names[asks.controller]}'s`} {asks.sourceName}{printedSentence(asks) ? `: “${printedSentence(asks)}”` : ''}</p>
    {/if}
    <p data-testid="may-prompt">{q.text}</p>
    {#each mayCards(gs, myUpTo) as id (id)}
      <div class="holdrow" data-testid="may-card">
        <CardTile def={obj(id).def} size="sm" {showImages} onclick={() => preview(id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />
        <span class="grow">{obj(id).def.name}</span>
      </div>
    {/each}
    <button class="primary" onclick={() => act({ type: 'UpToChoice', x: 1 })} data-testid="may-yes">{q.yes}</button>
    <button class="ghost" onclick={() => act({ type: 'UpToChoice' })} data-testid="may-no">{q.no}</button>
  </Sheet>
{:else if myUpTo && myUpTo.goal === 'moveCount' && upToHidden !== upToKey(myUpTo)}
  {@const all = (myUpTo.names?.length ?? 1) - 1}
  {@const mv = Math.min(all, moveN ?? all)}
  {@const [from, to] = (myUpTo.carry ?? []).map((id) => gs.objects[id])}
  {@const kind = (myUpTo.names?.[0] ?? '').replace(/^\d+ /, '').replace(/s$/, '')}
  <Sheet title={myUpTo.sourceName} onClose={() => (upToHidden = upToKey(myUpTo))}>
    <p class="dim small" data-testid="move-prompt">Move how many {kind}s from {from?.def.name} onto {to?.def.name}?</p>
    <div class="holdrow">
      {#each [from, to] as c, k (k)}
        {#if c}<CardTile def={c.def} size="sm" {showImages} {...tileStats(c)} onclick={() => preview(c.id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />{#if !k}<span aria-hidden="true">→</span>{/if}{/if}
      {/each}
    </div>
    <div class="xpick">
      <button aria-label="Fewer counters" disabled={mv <= 0} onclick={() => (moveN = mv - 1)} data-testid="move-minus">−</button>
      <b data-testid="move-value">{mv}</b>
      <button aria-label="More counters" disabled={mv >= all} onclick={() => (moveN = mv + 1)} data-testid="move-plus">+</button>
      <span class="dim small">of {all}</span>
    </div>
    <button class="primary" onclick={() => { moveN = null; void act({ type: 'UpToChoice', x: all - mv }); }} data-testid="move-done">{mv ? `Move ${mv} ${kind}${mv === 1 ? '' : 's'}` : 'Move none'}</button>
  </Sheet>
{:else if myUpTo && myUpTo.what === 'name' && upToHidden !== upToKey(myUpTo)}
  <Sheet title={myUpTo.sourceName} onClose={() => (upToHidden = upToKey(myUpTo))}>
    <p class="dim small" data-testid="name-prompt">{namePrompt(myUpTo.goal, myUpTo.goal === 'chosen' ? (myUpTo.resume ? myUpTo.sourceName : undefined) : myUpTo.goal === 'dackTo' ? gs.objects[myUpTo.source ?? -1]?.def.name : myUpTo.attack && gs.objects[myUpTo.attack.id]?.def.name)}</p>
    {#if myUpTo.attack && gs.objects[myUpTo.attack.id]}
      {@const atk = obj(myUpTo.attack.id)}
      <div class="holdrow" data-testid="name-attacker">
        <CardTile def={atk.def} size="sm" {showImages} {...tileStats(atk)} onclick={() => preview(atk.id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />
        <span class="grow">{atk.def.name} <span class="small dim">({choiceDetails(gs, atk, mySeat, names)})</span></span>
      </div>
    {/if}
    {#if myUpTo.goal === 'dackTo' && gs.objects[myUpTo.source ?? -1]}
      <CardTile def={obj(myUpTo.source!).def} size="sm" {showImages} onclick={() => preview(myUpTo.source!, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />
    {/if}
    {#if myUpTo.goal === 'fofPick'}
      {#each [myUpTo.looked ?? [], myUpTo.carry ?? []] as pile, k (k)}
        <p class="dim small">Pile {k + 1}:{pile.length ? '' : ' no cards'}</p>
        {#if pile.length}
          <div class="holdrow wrap" data-testid={`fof-pile-${k + 1}`}>
            {#each pile as id (id)}
              <CardTile def={obj(id).def} size="sm" {showImages} onclick={() => preview(id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />
            {/each}
          </div>
        {/if}
      {/each}
    {/if}
    {#if myUpTo.goal === 'pilePick' && myUpTo.looked?.length}
      <p class="dim small">The face-up pile:</p>
      <div class="holdrow" data-testid="pile-up">
        {#each myUpTo.looked as id (id)}
          <CardTile def={obj(id).def} size="sm" {showImages} onclick={() => preview(id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />
        {/each}
      </div>
    {/if}
    {#if myUpTo.goal === 'triggerOrder'}
      {#each [...new Map((myUpTo.keys ?? []).map((k) => gs.pending.find((t) => t.key === k)).filter((t) => !!t).map((t) => [t.label, t])).values()] as t (t.key)}
        <p class="small" style:margin="2px 0" data-testid="trigger-line"><b>{t.label ?? t.sourceName}</b>: {abilityText(t.ability)}</p>
      {/each}
    {/if}
    <div class="holdlist" data-testid="name-options">
      {#each myUpTo.names ?? [] as label, k (k)}
        {@const swatch = optionColor(label)}
        {@const from = (myUpTo.goal === 'counterAbility' || myUpTo.goal === 'copyTrigger') ? gs.objects[gs.stack.find((i) => i.id === myUpTo.carry?.[k])?.source ?? -1] : undefined}
        <div class="holdrow">
          {#if from}<CardTile def={from.def} size="sm" {showImages} onclick={() => preview(from.id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />{/if}
          <button class="modeopt grow" class:on={namePick === k} aria-pressed={namePick === k} onclick={() => (namePick = k)} data-testid="name-option">
            <span class="tick radio">{namePick === k ? '✓' : ''}</span>{#if swatch}<span class="swatch {swatch}" aria-hidden="true"></span>{/if}<span>{nameLabel(myUpTo, label, k)}</span>
          </button>
        </div>
      {/each}
    </div>
    <button class="primary" disabled={namePick === null} onclick={() => { const x = namePick ?? 0; namePick = null; act({ type: 'UpToChoice', x }); }} data-testid="name-done">Confirm</button>
  </Sheet>
{:else if myUpTo && myUpTo.what === 'play' && upToHidden !== upToKey(myUpTo)}
  {@const hidden = gs.objects[myUpTo.candidates[0] ?? -1]}
  {@const picked = playNow.length === 1 ? 0 : playPick}
  {@const freeText = myUpTo.free && hidden ? freeCastPrompt(myUpTo.free, hidden.def.name) : null}
  <Sheet title={`${myUpTo.sourceName} — ${freeText ? 'cast for free' : 'hidden card'}`} onClose={() => (upToHidden = upToKey(myUpTo))}>
    <p class="dim small" data-testid="play-prompt">{#if freeText}{freeText.text}{:else}You may play {hidden?.def.name ?? 'the hidden card'} without paying its mana cost. If you don't, it stays hidden.{/if}</p>
    {#if hidden}
      <CardTile def={hidden.def} tapped={false} size="sm" {showImages} onclick={() => preview(hidden.id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />
    {/if}
    <div class="holdlist" data-testid="play-options">
      {#each playNow as a, k (k)}
        <button class="modeopt grow" class:on={picked === k} aria-pressed={picked === k} onclick={() => (playPick = k)} data-testid="play-option">
          <span class="tick">{picked === k ? '✓' : ''}</span><span>{optionLabel(a)}</span>
        </button>
      {/each}
    </div>
    <button class="primary" disabled={picked === null || !playNow[picked]} onclick={() => { const a = playNow[picked ?? 0]!; playPick = null; void act(a); }} data-testid="play-done">{hidden?.def.type === 'land' ? 'Play it' : 'Cast it'}</button>
    <button class="ghost" onclick={() => { playPick = null; void act({ type: 'UpToChoice' }); }} data-testid="play-none">{freeText?.no ?? "Don't play it"}</button>
  </Sheet>
{:else if myUpTo && myUpTo.what === 'ward' && upToHidden !== upToKey(myUpTo)}
  {@const wardCost = [myUpTo.xCost ? costText(myUpTo.xCost) : '', myUpTo.wardLife ? `${myUpTo.wardLife} life` : '', myUpTo.wardSac ? `a permanent with mana value ${myUpTo.wardSac.minMv ?? 0} or more` : ''].filter(Boolean).join(' and ')}
  {@const wardTarget = gs.stack.find((i) => i.id === myUpTo.wardItem)}
  <Sheet title={`${myUpTo.sourceName} — ${myUpTo.unless ? 'pay or be countered' : 'ward'}`} onClose={() => (upToHidden = upToKey(myUpTo))}>
    <p class="dim small">{myUpTo.unless ? '' : `${myUpTo.sourceName} has ward. `}{myUpTo.wardSac ? 'Sacrifice' : 'Pay'} {wardCost}, or {wardTarget?.sourceName ?? 'your spell or ability'} is countered.</p>
    {#if legal.some((a) => a.type === 'UpToChoice' && a.x === 1)}
      <button class="primary" onclick={() => act({ type: 'UpToChoice', x: 1 })} data-testid="ward-pay">{myUpTo.wardSac ? 'Sacrifice' : 'Pay'} {wardCost}</button>
    {:else}
      <p class="dim small" data-testid="ward-short">You can't {myUpTo.wardSac ? 'sacrifice' : 'pay'} {wardCost} now.</p>
    {/if}
    <button class="ghost" onclick={() => act({ type: 'UpToChoice' })} data-testid="ward-decline">Don't pay</button>
  </Sheet>
{:else if myUpTo && myUpTo.what === 'payX' && upToHidden !== upToKey(myUpTo)}
  {@const xv = Math.min(myUpTo.max, Math.max(1, payX ?? myUpTo.xBest ?? 1))}
  {@const life = myUpTo.goal === 'payLife'}
  <Sheet title={`${myUpTo.sourceName} — pay ${life ? 'any amount of life' : myUpTo.xColor ? `any amount of {${myUpTo.xColor}}` : '{X}{R}'}?`} onClose={() => (upToHidden = upToKey(myUpTo))}>
    {#if life}<p class="dim small" data-testid="paylife-prompt">As {myUpTo.sourceName} enters, pay any amount of life (you have {gs.players[mySeat]!.life}). The amount you pay is its X for the rest of the game.</p>
    {#if xv >= myUpTo.max}<p class="small">Paying all your life loses the game.</p>{/if}{:else}
    <p class="dim small">You may pay {myUpTo.xColor ? `any amount of {${myUpTo.xColor}}` : '{X}{R}'}. If you do, {myUpTo.sourceName} deals {myUpTo.xColor ? 'that much' : 'X'} damage to {myUpTo.resume?.item.target?.t === 'player' ? names[myUpTo.resume.item.target.id] : myUpTo.resume?.item.target?.t === 'object' && gs.objects[myUpTo.resume.item.target.id] ? gs.objects[myUpTo.resume.item.target.id]!.def.name : 'its target'}.</p>
    {/if}
    <div class="xpick" data-testid="payx-pick">
      <span>{life ? 'Life' : 'X ='}</span>
      <button aria-label="Lower X" disabled={xv <= 1} onclick={() => (payX = xv - 1)} data-testid="payx-minus">−</button>
      <b data-testid="payx-value">{xv}</b>
      <button aria-label="Raise X" disabled={xv >= myUpTo.max} onclick={() => (payX = xv + 1)} data-testid="payx-plus">+</button>
      <span class="dim small">up to {myUpTo.max}</span>
    </div>
    <button class="primary" onclick={() => { const x = xv; payX = null; act({ type: 'UpToChoice', x }); }} data-testid="payx-pay">{life ? `Pay ${xv} life` : `Pay X=${xv}`}</button>
    <button class="ghost" onclick={() => { payX = null; act({ type: 'UpToChoice' }); }} data-testid="payx-decline">{life ? 'Pay no life' : "Don't pay"}</button>
  </Sheet>
{:else if myUpTo && upToHidden !== upToKey(myUpTo)}
  <Sheet title={`${myUpTo.sourceName} — ${myUpTo.what === 'punish' ? (myUpTo.loseOnly || myUpTo.loseDrawFor !== undefined ? 'sacrifice or lose life' : 'sacrifice or take damage') : myUpTo.what === 'legend' ? 'keep one' : upToMust ? `choose ${upToMust}` : `choose up to ${myUpTo.max}`}`} onClose={() => (upToHidden = upToKey(myUpTo))}>
    <p class="dim small">
      {#if choicePrompt}
        {choicePrompt}
      {:else}
      {myUpTo.what === 'damage' ? `${myUpTo.sourceName} deals ${myUpTo.n} damage to each creature you choose.` : myUpTo.what === 'noBlock' ? "The creatures you choose can't block this turn." : myUpTo.what === 'shield' ? `Each creature you choose gets a shield counter (it prevents the next damage or destroy).${myUpTo.gain ? ` You gain ${myUpTo.gain} life.` : ''}` : myUpTo.what === 'move' ? `Move a counter from ${myUpTo.source !== undefined && gs.objects[myUpTo.source] ? gs.objects[myUpTo.source]!.def.name : myUpTo.sourceName} onto each creature you choose (or none).` : myUpTo.what === 'destroy' ? 'Destroy the artifact you choose (or none).' : myUpTo.what === 'fromTop' ? `You looked at the top ${myUpTo.looked?.length ?? 8} cards of your library. You may put the card you choose onto the battlefield; the rest go to the bottom in a random order.` : myUpTo.what === 'courser' ? 'You may put the commander you choose onto the battlefield with haste. It returns to the command zone at the next end step.' : myUpTo.what === 'drain' ? `Remove all counters from the permanents you choose. ${myUpTo.sourceName} gets twice that many +1/+1 counters.` : myUpTo.what === 'fight' ? `${myUpTo.source !== undefined && gs.objects[myUpTo.source] ? gs.objects[myUpTo.source]!.def.name : myUpTo.sourceName} fights the creature you choose (or none).` : myUpTo.what === 'sacrifice' ? 'Sacrifice a creature. If you do, draw a card, then you may put a creature card and a land card from your hand onto the battlefield.' : myUpTo.what === 'keep' ? (myUpTo.max === 2 ? 'Choose up to two creatures to keep.' : 'Choose the creature that keeps a vow counter. You sacrifice your other creatures.') : myUpTo.what === 'toHand' ? 'Return the cards you choose from your graveyard to your hand.' : myUpTo.what === 'toBattlefield' ? 'Put the card you choose from your hand onto the battlefield (or none).' : myUpTo.what === 'punish' && (myUpTo.loseOnly || myUpTo.loseDrawFor !== undefined) ? `Sacrifice a nontoken creature, or lose ${myUpTo.n} life${myUpTo.loseDrawFor !== undefined ? ` and ${names[myUpTo.loseDrawFor]} draws two cards` : ''}.` : myUpTo.what === 'punish' ? `Sacrifice the creature you choose, or choose none and take ${myUpTo.n} damage.` : myUpTo.what === 'shuffleIn' ? `Shuffle the cards you choose from ${myUpTo.zoneOf !== undefined && myUpTo.zoneOf !== mySeat ? `${names[myUpTo.zoneOf]}'s` : 'your'} graveyard into that library.` : `Each creature you choose gets ${myUpTo.n > 1 ? `${myUpTo.n} +1/+1 counters` : 'a +1/+1 counter'}.`}
      {/if}
      {upToMust ? `Choose ${upToMust}` : `Choose up to ${myUpTo.max}`} ({upToPicked.length} chosen). Tap a card to see it.
      {#if groupHeading(gs, myUpTo, 0, mySeat, names)}<span data-testid="upto-others">You may choose other players' cards too, but you don't have to.</span>{/if}
      {#if myUpTo.aim}<span data-testid="upto-aim">These are targets: you choose them now, and it happens when {myUpTo.sourceName} resolves.</span>{/if}
    </p>
    <div class="holdlist" data-testid="upto-options">
      {#each myUpTo.left as id, at (id)}
        {@const on = upToPicked.includes(id)}
        {@const heading = groupHeading(gs, myUpTo, at, mySeat, names)}
        {#if heading}<h3 class="holdhead" data-testid="upto-heading">{heading}</h3>{/if}
        {#if id < 0}
          {@const q = gs.players[-id - 1]!}
          <div class="holdrow">
            <button class="modeopt grow" class:on aria-pressed={on} disabled={!on && myUpTo.max > 1 && upToPicked.length >= myUpTo.max} onclick={() => (upToPicked = on ? upToPicked.filter((x) => x !== id) : myUpTo.max === 1 ? [id] : [...upToPicked, id])} data-testid="upto-option">
              <span class="tick" class:radio={myUpTo.max === 1}>{on ? (ordered(myUpTo) ? upToPicked.indexOf(id) + 1 : '✓') : ''}</span><span>{q.id === mySeat ? 'You' : names[q.id]} <span class="small dim">({myUpTo.goal === 'gyExile' ? `${q.graveyard.length} in graveyard` : myUpTo.goal === 'proliferate' ? [q.poison ? `${q.poison} poison` : '', q.experience ? `${q.experience} experience` : ''].filter(Boolean).join(', ') : `life ${q.life}`})</span></span>
            </button>
          </div>
        {:else}
        {@const c = obj(id)}
        <div class="holdrow">
          <CardTile def={c.def} tapped={c.tapped} size="sm" {showImages} {...tileStats(c)} onclick={() => preview(id, () => (upToHidden = upToKey(myUpTo)), () => (upToHidden = null))} />
          <button class="modeopt grow" class:on aria-pressed={on} disabled={!on && ((myUpTo.max > 1 && upToPicked.length >= myUpTo.max) || !budgetFits(gs, myUpTo, [...upToPicked, id]))} onclick={() => (upToPicked = on ? upToPicked.filter((x) => x !== id) : myUpTo.max === 1 ? [id] : [...upToPicked, id])} data-testid="upto-option">
            <span class="tick" class:radio={myUpTo.max === 1}>{on ? (ordered(myUpTo) ? upToPicked.indexOf(id) + 1 : '✓') : ''}</span><span>{c.def.name} <span class="small dim">({myUpTo.what === 'legend' ? `${origin(c)} · ` : ''}{choiceDetails(gs, c, mySeat, names)}{myUpTo.what === 'legend' && isCreature(c) && c.summoningSick ? ' · just arrived' : ''})</span>{#if myUpTo.what === 'copy' && copyClash(gs, myUpTo, id)}<span class="small" style="display: block" data-testid="copy-clash">You already control this legend: you'll keep only one.</span>{/if}</span>
          </button>
        </div>
        {/if}
      {/each}
    </div>
    {#if myUpTo.budget !== undefined}
      <p class="dim small" data-testid="upto-budget">Total mana value {upToPicked.reduce((n, id) => n + manaValue(obj(id).def.cost), 0)} of {myUpTo.budget}.</p>
    {/if}
    {#if !myUpTo.exact && myUpTo.left.length > 3 && budgetFits(gs, myUpTo, myUpTo.left) && myUpTo.max >= myUpTo.left.length}
      <button class="ghost" onclick={() => (upToPicked = upToPicked.length === myUpTo.left.length ? [] : [...myUpTo.left])} data-testid="upto-all">{upToPicked.length === myUpTo.left.length ? 'Clear all' : `Choose all ${myUpTo.left.length}`}</button>
    {/if}
    {#if myUpTo.goal === 'delve' && !myUpTo.exact && upToPicked.length < myUpTo.max}
      <p class="dim small" data-testid="delve-mana">{delveFits(gs, myUpTo, upToPicked.length) ? `You pay ${myUpTo.max - upToPicked.length} more mana.` : `You can't pay ${myUpTo.max - upToPicked.length} more mana: choose more cards.`}</p>
    {/if}
    {#if myUpTo.goal === 'convoke' && upToPicked.length === myUpTo.max && !convokeFits(gs, myUpTo, upToPicked)}
      <p class="dim small" data-testid="convoke-short">These creatures can't pay the coloured mana this spell still needs ({(myUpTo.pips ?? []).map((c) => `{${c}}`).join('')}).</p>
    {/if}
    <button class="primary" disabled={(myUpTo.goal === 'convoke' && !convokeFits(gs, myUpTo, upToPicked)) || (myUpTo.goal === 'delve' && !delveFits(gs, myUpTo, upToPicked.length)) || (((myUpTo.what === 'keep' && myUpTo.caster !== undefined) || myUpTo.what === 'legend') && !upToPicked.length) || (myUpTo.what === 'putBack' && upToPicked.length < myUpTo.max) || (!!myUpTo.exact && upToPicked.length < Math.min(myUpTo.max, myUpTo.left.length))} onclick={() => confirmUpTo(myUpTo.max)} data-testid="upto-done">{upToPicked.length ? (myUpTo.what === 'legend' ? 'Keep this one' : `Confirm (${upToPicked.length})`) : myUpTo.what === 'punish' && (myUpTo.loseOnly || myUpTo.loseDrawFor !== undefined) ? `Lose ${myUpTo.n} life` : myUpTo.what === 'punish' ? `Take ${myUpTo.n} damage` : myUpTo.what === 'legend' ? 'Choose the one to keep' : upToMust ? `Choose ${upToMust}` : 'Choose none'}</button>
  </Sheet>
{:else if myScry && scryHidden !== scryKey(myScry)}
  <Sheet title={`${myScry.sourceName} — ${myScry.toGraveyard ? 'surveil' : 'scry'} ${myScry.cards.length}`} onClose={() => (scryHidden = scryKey(myScry))}>
    <p class="dim small">
      Put each card on top of your library or {myScry.toGraveyard ? 'into your graveyard' : 'on the bottom'}.{myScry.cards.length > 1 ? ' The first card you keep ends up on top.' : ''} Tap a card to see it.
    </p>
    {#if myScry.top.length || myScry.bottom.length}
      <p class="dim small" data-testid="scry-done">
        {#if myScry.top.length}On top: {myScry.top.map((id) => obj(id).def.name).join(', ')}.{/if}
        {#if myScry.bottom.length} {myScry.toGraveyard ? 'Graveyard' : 'Bottom'}: {myScry.bottom.map((id) => obj(id).def.name).join(', ')}.{/if}
      </p>
    {/if}
    <div class="holdlist" data-testid="scry-options">
      {#each myScry.left as id (id)}
        {@const c = obj(id)}
        <div class="holdrow">
          <CardTile def={c.def} size="sm" {showImages} onclick={() => preview(id, () => (scryHidden = scryKey(myScry)), () => (scryHidden = null))} />
          <button class="primary grow" onclick={() => act({ type: 'ScryChoice', id, top: true })} data-testid="scry-top">Top</button>
          <button class="grow" onclick={() => act({ type: 'ScryChoice', id, top: false })} data-testid="scry-bottom">{myScry.toGraveyard ? 'Graveyard' : 'Bottom'}</button>
        </div>
      {/each}
    </div>
  </Sheet>
{:else if mySearch && searchHidden !== searchKey(mySearch)}
  <Sheet title={`${mySearch.sourceName} — ${mySearch.placing ? 'place the lands' : 'search your library'}`} onClose={() => (searchHidden = searchKey(mySearch))}>
    <p class="dim small">
      {#if mySearch.placing}
        Which land goes onto the battlefield{mySearch.tapped ? ' tapped' : ''}? The other goes into your hand.
      {:else if mySearch.found}
        Choose up to {mySearch.field + mySearch.hand} lands ({mySearch.found.length} found). Then you choose which goes onto the battlefield and which into your hand.
      {:else}
        {mySearch.field > 0 ? `Choose a land to put onto the battlefield${mySearch.tapped ? ' tapped' : ''}` : 'Choose a land to put into your hand'}{mySearch.field + mySearch.hand > 1 ? ` (${mySearch.field + mySearch.hand} to find)` : ''}.
      {/if}
      Your library is shuffled afterwards. Tap a card to see it.
    </p>
    {#if mySearch.found?.length && !mySearch.placing}
      <p class="dim small" data-testid="search-found">Found: {mySearch.found.map((o) => o.def.name).join(', ')}</p>
    {/if}
    <div class="holdlist" data-testid="search-options">
      {#each mySearch.options as opt (opt.def.name)}
        <div class="holdrow">
          <CardTile def={opt.def} size="sm" {showImages} count={opt.copies} onclick={() => preview(opt.id, () => (searchHidden = searchKey(mySearch)), () => (searchHidden = null))} />
          <button class="primary grow" onclick={() => act(opt.action)}>{mySearch.placing ? `${opt.def.name} onto the battlefield` : opt.def.name} {#if !mySearch.placing}<span class="small">({opt.copies} left)</span>{/if}</button>
        </div>
      {/each}
    </div>
    {#if !mySearch.placing}
      <button onclick={() => act({ type: 'SearchChoice' })} data-testid="search-none">{mySearch.found?.length ? 'Stop searching' : 'Find nothing'}</button>
    {/if}
  </Sheet>
{:else if myPickAsk && pickHidden !== pickKey(myPickAsk)}
  <Sheet title={`${myPickAsk.item.sourceName} — target ${myPickAsk.kind}`} onClose={() => (pickHidden = pickKey(myPickAsk))}>
    {@const modeNo = /\(mode (\d+)(?:, choice \d+)?\)$/.exec(myPickAsk.kind)?.[1]}
    {@const modeText = modeNo ? bulletsOf(gs.objects[myPickAsk.item.source]?.def ?? {})[Number(modeNo) - 1] : undefined}
    <p class="dim small" data-testid="pick-kind">Choose target {myPickAsk.kind}{modeText ? `: ${modeText}` : '.'}</p>
    {#if !desktop && myPickAsk.item.ability.extraTargets}
      <div class="choice-summary" data-testid="target-progress">
        <b>Target {(myPickAsk.item.picks?.length ?? 0) + (myPickAsk.item.ability.target ? 2 : 1)} of {myPickAsk.optional ? 'up to ' : ''}{myPickAsk.item.ability.extraTargets.length + (myPickAsk.item.ability.target ? 1 : 0)}</b>
        {#if myPickAsk.item.target}<span>First target · {targetLabel(gs, names, myPickAsk.item.target)}</span>{/if}
      </div>
    {/if}
    {#if myPickAsk.item.picks?.length}
      <p class="dim small">Chosen: {myPickAsk.item.picks.map(pickName).join(', ')}</p>
    {/if}
    <div class="holdlist" data-testid="pick-options">
      {#each myPickAsk.actions as a (a.id)}
        {#if a.id < 0}
          <div class="holdrow">
            <button class="primary grow" onclick={() => act(a)} data-testid="pick-player">{-a.id - 1 === mySeat ? 'You' : names[-a.id - 1]} <span class="small">(life {gs.players[-a.id - 1]!.life})</span></button>
          </div>
        {:else}
          {@const c = obj(a.id)}
          {@const ownerSeat = gs.players.find((q) => q.battlefield.includes(c.id))?.id ?? c.owner}
          <div class="holdrow">
            <CardTile def={c.def} tapped={c.tapped} size="sm" {showImages} {...tileStats(c)} onclick={() => preview(c.id, () => (pickHidden = pickKey(myPickAsk)), () => (pickHidden = null))} />
            <button class="primary grow" onclick={() => act(a)}>{c.def.name} <span class="small">({names[ownerSeat]})</span></button>
          </div>
        {/if}
      {/each}
    </div>
    {#if myPickAsk.optional}
      <button onclick={() => act({ type: 'PickTarget' })} data-testid="pick-none">{myPickAsk.item.ability.extraTargets ? 'No more targets' : 'None'}</button>
    {/if}
  </Sheet>
{:else if tapPayment && tapHidden !== tapPayment.item.id}
  <Sheet title={`${tapPayment.item.sourceName} — Escalate`} onClose={() => tapHidden = tapPayment.item.id}>
    <p>Choose {tapPayment.remaining} more creature{tapPayment.remaining === 1 ? '' : 's'} to tap for this spell.</p>
    {#each tapPayment.choices as a (a.id)}
      {const creature = $derived(obj(a.id))}
      <div class="holdrow">
        <CardTile def={creature.def} size="sm" creature power={creatureStats(gs, creature)[0]} toughness={creatureStats(gs, creature)[1]} {showImages} onclick={() => preview(a.id, () => tapHidden = tapPayment.item.id, () => tapHidden = null)} />
        <button class="primary grow" data-testid="escalate-tap" onclick={() => act(a)}>Tap {creature.def.name} · {creatureStats(gs, creature).join('/')}</button>
      </div>
    {/each}
  </Sheet>
{:else if myTargetAsk && targetHidden !== myTargetAsk.item.id}
  {@const g = groupTargets(myTargetAsk.actions)}
  <Sheet title={`${targetPromptName(myTargetAsk.item)} — choose a target`} onClose={() => (targetHidden = myTargetAsk.item.id)}>
    {const controller = $derived(myTargetAsk.item.ability.targetFilter?.controller)}
    <div data-testid="target-choice" class="modes">
      {#if typeof controller === 'number' && myTargetAsk.decline}<p>Choose a creature controlled by {names[controller]}, or none.</p>{/if}
      <p class="dim small">{abilityText(myTargetAsk.item.ability)}</p>
      {#if !desktop && myTargetAsk.item.copy && myTargetAsk.item.target}
        <div>Original target · {targetLabel(gs, names, myTargetAsk.item.target)}</div>
      {/if}
      {#each g.groups as grp (grp.head)}
        <div class="grouphead">{grp.head}</div>
        {#each grp.items as a}<button class="primary" onclick={() => act(a)}>{optionLabel(a)}</button>{/each}
      {/each}
      {#if myTargetAsk.decline}<button onclick={() => act(myTargetAsk.decline as Action)} data-testid="decline-target">Choose no target</button>{/if}
    </div>
  </Sheet>
{:else if sheet?.kind === 'card' && sheetCard}
  {@const o = sheetCard}
  {@const allOpts = optionsFor(o.id)}
  {@const xMax = o.def.spell?.mvX ? 0 : Math.max(0, ...allOpts.map((a) => (a.type === 'Cast' && a.x !== undefined ? a.x : 0)))}
  {@const xMin = Math.min(xMax, ...allOpts.map((a) => (a.type === 'Cast' && a.x !== undefined ? a.x : xMax)))}
  {@const xNow = Math.max(xMin, Math.min(xChoice ?? xMax, xMax))}
  {@const opts = allOpts.filter((a) => !(a.type === 'Cast' && a.x !== undefined && a.x !== xNow && !o.def.spell?.mvX))}
  {@const other = o.frontDef ?? o.def.back}
  {@const shown = other && otherFace === o.id ? other : o.def}
  {const lines = $derived(shown.text ? shown.text.split('\n') : rulesSummary(shown))}
  {#snippet printedRules()}
    {#each lines as line}<p>{line}</p>{/each}
  {/snippet}
  <Sheet title={shown.name} onClose={closeCard}>
    {#if sheet.stack}
      {@const pile = sheet.stack.filter((id) => gs.players.some((p) => p.battlefield.includes(id)))}
      {#if pile.length > 1}
        <div class="stackstrip" data-testid="stack-strip" aria-label={`In this stack (${pile.length})`}>
          <span class="dim small">In this stack ({pile.length})</span>
          <div class="lane">
            {#each pile as id (id)}
              {@const c = obj(id)}
              <CardTile def={c.def} tapped={c.tapped} size="xs" {showImages} selected={id === o.id} counters={c.counters} damage={c.damage}
                onclick={() => tapCard(id, sheet?.stack)} />
            {/each}
          </div>
        </div>
      {/if}
    {/if}
    <div class="detail" class:compact={!desktop}>
      <CardTile def={shown} tapped={false} size={desktop ? 'lg' : 'md'} {showImages} counters={o.counters} damage={o.damage}
        creature={shown === o.def ? !!sheetCreature : undefined} power={sheetCreature && shown === o.def ? creatureStats(gs, o)[0] : undefined} toughness={sheetCreature && shown === o.def ? creatureStats(gs, o)[1] : undefined} />
      {#if desktop}
        <div class="grow rules">
          <div class="dim">{shown.typeLine ?? shown.type} · {costText(shown.cost)}</div>
          {@render printedRules()}
          {#if other}<button class="ghost" data-testid="other-face" onclick={() => (otherFace = otherFace === o.id ? null : o.id)}>⟲ Show {shown === o.def ? other.name : o.def.name}</button>{/if}
          {#if o.def.flagged}<div class="warn small">⚠ Not fully implemented: {o.def.flagged.slice(0, 160)}</div>{/if}
        </div>
      {:else}
        <div class="identity">
          <strong>{shown.typeLine ?? shown.type}</strong>
          {#if shown.type !== 'land'}
            <div class="printed-cost" role="group" aria-label="Mana cost">
              {#each costText(shown.cost).split(' ') as symbol}
                <span data-mana={symbol}>{symbol}</span>
              {/each}
            </div>
          {/if}
          {#if other}<button class="ghost" data-testid="other-face" onclick={() => (otherFace = otherFace === o.id ? null : o.id)}>⟲ Show {shown === o.def ? other.name : o.def.name}</button>{/if}
        </div>
      {/if}
    </div>
    {#if !desktop}
      {#if o.def.triggers?.some(t => t.on === 'attacks' && t.effects.some(e => e.k === 'pickOne' && e.randomUnlessDiscarded))}
        {const discarded = $derived(gs.players[o.owner]?.discarded?.turn === gs.turn)}
        <div class="attack-note" class:discarded data-testid="attack-note">
          <strong>{discarded ? 'Controller chooses on attack' : 'Random choice on attack'}</strong>
          {names[o.owner]} · {discarded ? 'Discarded this turn' : 'No discard yet this turn'}
        </div>
      {/if}
      {#key o.id}
        {#if lines.length}
          <details class="printed rules" open>
            <summary>Card text</summary>
            {@render printedRules()}
          </details>
        {/if}
      {/key}
      {#if o.def.flagged}<div class="warn small">⚠ Not fully implemented: {o.def.flagged.slice(0, 160)}</div>{/if}
      {#if o.exileAfterCast}<span class="chip">Exile after casting</span>{/if}
      {#if o.conduitTurn === gs.turn && gs.players[o.owner]?.graveyard.includes(o.id)}
        <span class="chip">Conduit of Worlds · Cast from graveyard this turn</span>
      {/if}
    {/if}
    {#if !desktop && gs.returns?.includes(o.id)}<span class="chip">Returns at the next end step</span>{/if}
    {#if inExile(o)}
      {#if o.rebound}<span class="chip">Rebound</span>{/if}
      {#if o.phasedUntil !== undefined}<span class="chip">Phased out until its controller's next turn begins</span>{/if}
      {#if o.def.id === 'manifest' && o.owner === mySeat && o.baseDef}<span class="chip" data-testid="face-down-name">Face down: {o.baseDef.name}</span>{/if}
      {#if o.def.adventure && o.impulse}<span class="chip">On an adventure</span>{/if}
      {#if o.jailedBy !== undefined}<span class="chip">Held until the monarch changes</span>{/if}
    {/if}
    {#if o.advGyUntil !== undefined && o.advGyUntil >= gs.turn && gs.players[o.owner]?.graveyard.includes(o.id)}
      <span class="chip">Adventure from graveyard through turn {o.advGyUntil}</span>
    {/if}
    {#each gs.stack.filter((i) => (i.objectId ?? i.source) === o.id) as item (item.id)}
      {@const tgt = item.target}
      <div class="now" data-testid="on-stack">
        <div class="nowhead">{copyLabel(item) || 'On the stack'} · {names[item.controller]}</div>
        {#if tgt?.t === 'object' && gs.objects[tgt.id]}<button class="ghost small linkish" onclick={() => tapCard(tgt.id)}>Targets {targetLabel(gs, names, tgt)} ›</button>
        {:else if tgt?.t === 'item'}
          {@const hit = gs.stack.find((i) => i.id === tgt.id)}
          <button class="ghost small linkish" onclick={() => hit && tapCard(hit.objectId ?? hit.source)}>Targets the spell {targetLabel(gs, names, tgt)} ›</button>
        {:else if tgt}<div class="small">Targets {targetLabel(gs, names, tgt)}</div>{/if}
      </div>
    {/each}
    {#if sheetOnField}
      {@const att = attachments.get(o.id) ?? []}
      {@const st = objectStatus(gs, o, att)}
      {@const host = o.attachedTo !== undefined ? gs.objects[o.attachedTo] : undefined}
      <div class="now" data-testid="now">
        <div class="nowhead">On the battlefield{#if st.stats && (desktop || isCreature(o))}<b class="nowstats">{st.stats}</b>{/if}</div>
        {#if !desktop}
          {#if o.def.type === 'planeswalker'}<div>Loyalty · {o.loyalty}</div>{/if}
          {#if o.def.station}
            <div>Station · {o.charge ?? 0}/{o.def.station.at} charge counters · {isCreature(o) ? 'Artifact creature' : 'Spacecraft'}</div>
          {:else if o.charge !== undefined}
            <div>{o.charge} {counterKind(o.def) ?? ''} {o.charge === 1 ? 'counter' : 'counters'}</div>
          {/if}
          {#if o.hidden !== undefined && gs.objects[o.hidden]}
            {@const kept = gs.objects[o.hidden]!}
            <div data-testid="hidden-card">Hidden card · {kept.faceDown === mySeat ? kept.def.name : 'face down'}</div>
          {/if}
          {#if o.linked?.length}<div>Linked cards · {o.linked.length}</div>{/if}
          {#if gs.bottoms?.includes(o.id)}<div>Next end step · Goes to the bottom of the library and its controller draws a card</div>{/if}
        {/if}
        {#if o.def.name === 'Glorious Purpose'}<div>Plan counters · {o.charge ?? 0}/6</div>{/if}
        {#if o.def.name === "Reaper's Scythe"}<div>Soul counters · {o.counters}</div>{/if}
        {#if !desktop}
          {#if o.def.notHandReduce}<div>Class level · {o.level ?? 1}</div>{/if}
          {#if o.prepared !== undefined}<div>Prepared · You may cast a copy of its spell from exile</div>{/if}
          {#if o.finality}<div>Finality · Exile instead of putting this card into a graveyard</div>{/if}
          {#if o.forcedAt && o.forcedAt.until >= gs.turn}
            <div>Must attack {names[o.forcedAt.player]} if able through turn {o.forcedAt.until}</div>
          {/if}
          {#if o.tauntUntil !== undefined && gs.turn < o.tauntUntil}<div>Can’t block before turn {o.tauntUntil}</div>{/if}
          {#if o.modesUsed?.length}<div>Modes used · {o.modesUsed.map(i => i + 1).join(', ')}</div>{/if}
          {#if o.hitBy?.turn === gs.turn}
            <div>Damaged this turn by {[...new Set(o.hitBy.ids)].map(id => gs.objects[id]?.def.name ?? 'Unknown source').join(', ')}</div>
          {/if}
          {#each o.portalIds ?? [] as id}
            {#if gs.players.some(p => p.exile.includes(id))}<div>Exiled with portal · {obj(id).def.name}</div>{/if}
          {/each}
        {/if}
        {#if o.enchantedPlayer !== undefined}<div>Enchanting {names[o.enchantedPlayer]}</div>{/if}
        {#if o.returnTurn2 !== undefined}<div>Returns at the end of {o.returnTurn2 === gs.turn ? 'this turn' : `turn ${o.returnTurn2}`}</div>{/if}
        {#if o.unearthed}<div>Unearthed · Exile at end step or when it leaves</div>{/if}
        {#if o.guarding !== undefined && gs.objects[o.guarding]}<div>Guarding {obj(o.guarding).def.name}</div>{/if}
        {#each gs.players as p}
          {#if p.dynasty && p.dynasty.until >= gs.turn && p.dynasty.ids.includes(o.id)}
            <div>Kang Dynasty · {names[p.id]} {p.id === mySeat ? 'draw' : 'draws'} when this deals combat damage to a player.</div>
          {/if}
        {/each}
        {#each st.parts as line}<div class="small">{line}</div>{/each}
        {#if st.keywords.length}<div class="small">Keywords: {st.keywords.join(', ')}{#if st.gained.length} <span class="gain">(gained: {st.gained.join(', ')})</span>{/if}</div>{/if}
        {#if st.flags.length}<div class="small dim">{st.flags.join(' · ')}</div>{/if}
        {#if host}<button class="ghost small linkish" onclick={() => tapCard(host.id)}>Attached to {host.def.name} ›</button>{/if}
        {#each att as a (a.id)}<button class="ghost small linkish" onclick={() => tapCard(a.id)}>{a.def.type === 'enchantment' ? 'Enchanted by' : 'Equipped with'} {a.def.name} ›</button>{/each}
        {#each held.get(o.id) ?? [] as h (h.id)}<button class="ghost small linkish" onclick={() => tapCard(h.id)}>{h.imprintedOn === o.id ? 'Exiled with it' : 'Exiled until it leaves'}: {h.def.name} ›</button>{/each}
      </div>
    {/if}
    {#if xMax > xMin}
      <div class="xpick" data-testid="x-pick">
        <span>{o.def.paidTimes ? `${o.def.paidTimes.kind === 'squad' ? 'Squad' : 'Replicate'} (${costText(o.def.paidTimes.cost)} each)` : o.def.kickX ? 'Kicks (2 each)' : o.def.strive ? 'Targets' : 'X ='}</span>
        <button aria-label="Lower X" disabled={xNow <= xMin} onclick={() => (xChoice = xNow - 1)} data-testid="x-minus">−</button>
        <b data-testid="x-value">{xNow}</b>
        <button aria-label="Raise X" disabled={xNow >= xMax} onclick={() => (xChoice = xNow + 1)} data-testid="x-plus">+</button>
        <span class="dim small">up to {xMax}</span>
      </div>
    {/if}
    {@const spellModes = o.def.spell?.modes ?? []}
    {@const pick = (o.def.spell?.pick ?? 1) as 1 | 2 | 3 | 'any'}
    {@const modeCasts = spellModes.length ? opts.filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && a.mode !== undefined && a.gy === undefined) : []}
    {@const actTargeted = opts.filter((a): a is Extract<Action, { type: 'Activate' }> => a.type === 'Activate' && !!a.target)}
    {@const actGroups = groupBy(actTargeted, actKey).filter(([, xs]) => xs.length > 1)}
    {@const inPicker = new Set<Action>(actGroups.flatMap(([, xs]) => xs))}
    {@const g = groupTargets(opts.filter((a) => !inPicker.has(a) && !(modeCasts as Action[]).includes(a)))}
    {#if modeCasts.length}
      {@const n = spellModes.length}
      {@const bl = bulletsOf(o.def)}
      {@const idx = modeIndex(pickedModes, pick, n)}
      {@const chosen = idx === null ? [] : modeCasts.filter((a) => a.mode === idx)}
      {@const need = pick === 2 || pick === 3 ? pick - pickedModes.length : pickedModes.length ? 0 : 1}
      <div class="grouphead">{pick === 2 ? 'Choose two' : pick === 3 ? 'Choose three: the same one can be chosen again' : pick === 'any' ? 'Choose one or more' : 'Choose one'}</div>
      <div class="modepick" data-testid="mode-pick">
        {#each spellModes as m, i}
          {@const usable = pick !== 1 || modeCasts.some((a) => a.mode === i)}
          {@const times = pickedModes.filter((x) => x === i).length}
          <button class="modeopt" class:on={times > 0} aria-pressed={times > 0} disabled={!usable || (pick === 3 && pickedModes.length >= 3)} onclick={() => toggleMode(i, pick)} data-testid="mode-option">
            <span class="tick" class:radio={pick === 1}>{times ? (pick === 3 ? `×${times}` : '✓') : ''}</span>
            <span>{bl.length === n ? bl[i] : abilityText(m)}{m.extraCost && !(bl.length === n && /\{/.test(bl[i] ?? '')) ? ` (+${costText(m.extraCost)})` : ''}{#if !usable}<span class="small dim"> · no legal target</span>{/if}</span>
          </button>
          {#if pick === 3 && times}
            <button class="ghost small" onclick={() => (pickedModes = pickedModes.filter((_, k) => k !== pickedModes.indexOf(i)))} data-testid="mode-less" aria-label={`Choose this mode once less: ${bl[i] ?? ''}`}>− one less</button>
          {/if}
        {/each}
      </div>
      {#if idx !== null && !o.def.spell?.escalate && modeOptions(o.def.spell)[idx]?.extraTargets?.length}
        <p class="dim small" data-testid="modes-after">After casting: {modeOptions(o.def.spell)[idx]!.extraTargets!.map((t) => t.kind).join(', then ')}</p>
      {/if}
      {#if !desktop && o.def.spell?.escalate}
        {const option = $derived(idx === null ? undefined : modeOptions(o.def.spell)[idx])}
        <div class="choice-summary" aria-live="polite" data-testid="escalate-cost">
          <b>{pickedModes.length} selected · Escalate</b>
          <strong>{escalateText(option)}</strong>
          {#if pickedModes.length && !chosen.length}
            <span>This combination is unavailable. Change your selection.</span>
          {:else if option?.extraTargets?.length}
            <span>After casting · {option.extraTargets.map(t => t.kind).join(' → ')}</span>
          {/if}
        </div>
      {/if}
      {#if need > 0}
        <button class="primary" disabled data-testid="cast-modes">{pick === 1 ? 'Choose an option' : `Choose ${need} more`}</button>
      {:else if !chosen.length}
        <button class="primary" disabled data-testid="cast-modes">Can't cast {pickedModes.length > 1 ? 'these' : 'this'} right now</button>
      {:else}
        {#each chosen as a}
          <button class="primary" onclick={() => act(a)} data-testid="cast-modes">
            Cast{a.target ? ` → ${targetLabel(gs, names, a.target)}` : ''}
            {#if !desktop && pick === 'any' && a.target?.t === 'object'}
              <span class="small">({names[obj(a.target.id).owner]})</span>
            {/if}
          </button>
        {/each}
      {/if}
    {/if}
    {#each g.plain as a}
      <button class="primary" onclick={() => act(a)}>{optionLabel(a)}</button>
    {/each}
    {#each actGroups as [key, xs] (key)}
      {@const sel = xs.find((a) => pickedAct === `${key}|${JSON.stringify(a.target)}`)}
      {@const sacs = xs[0]!.sac === undefined ? [] : actGroups.filter(([, ys]) => ys[0]!.sac !== undefined && ys[0]!.ability === xs[0]!.ability && ys[0]!.x === xs[0]!.x)}
      <!-- An ability with X and a target: the value of X first, then what it hits. -->
      {@const exes = xs[0]!.x === undefined || sacs.length > 1 ? [] : actGroups.filter(([, ys]) => ys[0]!.x !== undefined && ys[0]!.ability === xs[0]!.ability && ys[0]!.from === xs[0]!.from)}
      {#if exes.length > 1}
        {#if exes[0]![0] === key}
          <div class="abilityhead" data-testid="ability-head">{optionLabel({ ...xs[0]!, target: undefined, x: undefined })}</div>
          <div class="grouphead">First choose X</div>
          <div class="modepick" data-testid="x-pick">
            {#each exes as [k2, ys] (k2)}
              <button class="modeopt" class:on={pickedSac === k2} aria-pressed={pickedSac === k2} onclick={() => { pickedSac = pickedSac === k2 ? null : k2; pickedAct = null; }} data-testid="x-option">
                <span class="tick radio">{pickedSac === k2 ? '✓' : ''}</span><span>X = {ys[0]!.x}</span>
              </button>
            {/each}
          </div>
        {/if}
      {:else if sacs.length > 1 && sacs[0]![0] === key}
        <div class="abilityhead" data-testid="ability-head">{optionLabel({ ...xs[0]!, target: undefined, sac: undefined })}</div>
        <div class="grouphead">First choose what to sacrifice</div>
        <div class="modepick" data-testid="sac-pick">
          {#each sacs as [k2, ys] (k2)}
            <button class="modeopt" class:on={pickedSac === k2} aria-pressed={pickedSac === k2} onclick={() => { pickedSac = pickedSac === k2 ? null : k2; pickedAct = null; }} data-testid="sac-option">
              <span class="tick radio">{pickedSac === k2 ? '✓' : ''}</span><span>{sacLabel(ys[0]!)}</span>
            </button>
          {/each}
        </div>
      {:else if sacs.length <= 1}
        <div class="abilityhead" data-testid="ability-head">{optionLabel({ ...xs[0]!, target: undefined })}</div>
      {/if}
      {#if (sacs.length <= 1 && exes.length <= 1) || pickedSac === key}
      {#each groupTargets(xs).groups as tg (tg.head)}
        <div class="grouphead">{tg.head}</div>
        <div class="modepick" data-testid="target-pick">
          {#each tg.items as a}
            {@const k = `${key}|${JSON.stringify((a as Extract<Action, { type: 'Activate' }>).target)}`}
            {const price = $derived(equipPrice(a))}
            <button class="modeopt" class:on={pickedAct === k} aria-pressed={pickedAct === k} onclick={() => (pickedAct = pickedAct === k ? null : k)} data-testid="target-option">
              <span class="tick radio">{pickedAct === k ? '✓' : ''}</span><span>{targetLabel(gs, names, (a as Extract<Action, { type: 'Activate' }>).target!)}</span>
              {#if price}<span class="equipprice">{price}</span>{/if}
            </button>
          {/each}
        </div>
      {/each}
      {const selectedPrice = $derived(sel && equipPrice(sel))}
      <button class="primary" disabled={!sel} onclick={() => { const a = sel; if (a) { pickedAct = null; act(a); } }} data-testid="confirm-target">{sel ? `${selectedPrice ? 'Equip ' + selectedPrice : 'Activate'} → ${targetLabel(gs, names, sel.target!)}` : 'Choose a target'}</button>
      {/if}
    {/each}
    {#each g.groups as grp (grp.head)}
      <div class="grouphead">{grp.head}</div>
      {#each grp.items as a}
        <button class="primary" onclick={() => act(a)}>{optionLabel(a)}</button>
      {/each}
    {/each}
    {#if o.owner === mySeat && gs.status === 'playing'}
      {@const why = explainUnavailable(gs, mySeat, o.id)}
      {#if why.length}
        <div class="why" data-testid="unavailable">
          {#each why as w}
            {@const ab = w.ability !== undefined ? (o.def.activated ?? [])[w.ability] : undefined}
            <div class="whyrow">
              <span class="whatlabel">{w.kind === 'land' ? 'Play land' : w.kind === 'cast' ? 'Cast' : ab ? `${ab.loyalty !== undefined ? `${ab.loyalty > 0 ? '+' : ''}${ab.loyalty}: ` : ''}${abilityText(ab) || 'Ability'}` : 'Ability'}</span>
              <span class="reason">{w.reason}</span>
            </div>
          {/each}
        </div>
      {:else if opts.length === 0}<p class="dim small">Nothing to do with this card right now.</p>{/if}
    {/if}
  </Sheet>
{:else if sheet?.kind === 'lands' && sheet.zone !== undefined}
  {@const list = (sheet.stack ?? []).map(obj)}
  <Sheet title={`${names[sheet.zone]} · ${list[0]?.def.name ?? 'Lands'} (${list.length})`} onClose={() => (sheet = null)}>
    <p class="dim small">{list.filter((o) => !o.tapped).length} untapped · {list.filter((o) => o.tapped).length} tapped{sheet.zone === mySeat ? '. Tap a land for mana with its button, or open it.' : ''}</p>
    <div class="landview" data-testid="land-view">
      {#each list as o (o.id)}
        {@const auras = attachments.get(o.id) ?? []}
        {@const taps = manual.filter((a): a is Extract<Action, { type: 'TapMana' }> => a.type === 'TapMana' && a.id === o.id)}
        <div class="landcell">
          <CardTile def={o.def} tapped={o.tapped} size="sm" {showImages} note={o.tapped ? 'tapped' : ''} onclick={() => tapCard(o.id, list.map((x) => x.id))} />
          {#each auras as a (a.id)}<button class="ghost small linkish" onclick={() => tapCard(a.id)}>✦ {a.def.name}</button>{/each}
          {#each taps as a (JSON.stringify(a))}<button class="small tapbtn" onclick={() => act(a)}>Tap {tapShort(gs, a)}</button>{/each}
          {#if !o.tapped && o.def.mana?.filter && sheet.zone === mySeat && !taps.some((a) => a.pay !== undefined)}
            <small class="dim" data-testid="filter-hint">{o.def.mana.filter === 'prism' ? 'Any color' : 'Two mana'}: first tap {o.def.mana.filter !== 'hybrid' ? 'another source' : `a source of ${o.def.mana.colors.join(' or ')}`} into your pool</small>
          {/if}
        </div>
      {/each}
    </div>
  </Sheet>
{:else if sheet?.kind === 'combat' && matchups.length}
  <Sheet title="Combat review" onClose={() => (sheet = null)}>
    {#each matchups as m (m.id)}
      <div class="matchup">
        <div class="fighter">
          {@render combatCard(obj(m.id), `${names[gs.active]} → ${defenderLabel(m, true)}${m.taxed ? ' · Attack tax paid' : ''}`)}
          {#each undo.filter(a => a.type === 'Unattack' && a.id === m.id) as action}
            <button onclick={() => act(action)}>Undo attack</button>
          {/each}
        </div>
        {#each m.blocks as b (b.blocker)}
          <div class="fighter defender">
            {@render combatCard(obj(b.blocker), b.taxed ? 'Blocking · Block tax paid' : 'Blocking')}
            {#each undo.filter(a => a.type === 'Unblock' && a.blocker === b.blocker) as action}
              <button onclick={() => act(action)}>Undo block</button>
            {/each}
          </div>
        {/each}
        {#if m.warning}<strong class="warning">{m.warning}</strong>{/if}
        {#if m.options.length}
          <details>
            <summary>Choose blocker ({m.options.length})</summary>
            {#each m.options as action (action.blocker)}
              <button class="block-choice" onclick={() => act(action)}>{obj(action.blocker).def.name} · {creatureStats(gs, obj(action.blocker)).join('/')}</button>
            {/each}
          </details>
        {/if}
      </div>
    {/each}
    <button class="primary" onclick={() => sheet = null}>Back to battlefield</button>
  </Sheet>
{:else if sheet?.kind === 'attackAll'}
  <Sheet title="Attack with everything" onClose={() => (sheet = null)}>
    {#if !desktop}<p class="small dim">Choose a defender. You can review attacks before finishing. Attacks that pay a tax can’t be undone.</p>{/if}
    {#each attackTargets as t}
      <button class="primary" onclick={() => attackAll(t)}>Attack {names[t]} ({(gs.players[t] as Player).life} life)</button>
      {#if !desktop}
        {#each walkerTargets.filter(id => attackAvailable.some(a => a.target === t && a.pw === id)) as pw}
          <button class="walker-target" onclick={() => attackAll(t, pw)}>
            Attack {obj(pw).def.name}
            <small>{names[t]} · {obj(pw).loyalty} loyalty</small>
          </button>
        {/each}
      {/if}
    {/each}
  </Sheet>
{:else if sheet?.kind === 'log'}
  <Sheet title="Game log" onClose={() => (sheet = null)}>
    <div class="log small">{#each gs.log.slice(-120) as line}{@const l = logLine(line, names)}<div>{l.turn ? `Turn ${l.turn} · ${l.player}: ` : ''}{l.text}</div>{/each}</div>
  </Sheet>
{:else if !desktop && sheet?.kind === 'zone' && sheet.zone !== undefined}
  {const seat = $derived(sheet.zone)}
  {const player = $derived(gs.players[seat]!)}
  <Sheet title={`${names[seat]} · Graveyard & exile`} onClose={() => sheet = null}>
    <MobileZones initial={sheet.browser ?? { part: sheet.part ?? (!player.graveyard.length && player.exile.length ? 'exile' : 'graveyard'), query: '', scroll: 0 }}
      graveyard={zoneCards(seat, 'graveyard')} exile={zoneCards(seat, 'exile')} suspended={player.suspended}
      {canSee} {showImages} inspect={(id, view) => tapCard(id, undefined, view)} />
  </Sheet>
{:else if sheet?.kind === 'zone' && sheet.zone !== undefined}
  <Sheet title={`${names[sheet.zone]} · ${sheet.part ?? 'graveyard & exile'}`} onClose={() => (sheet = null)}>
    {#if sheet.part !== 'exile'}
      {#if !sheet.part}<h3 class="small dim">Graveyard</h3>{/if}
      <div class="lane wrap">{#each zoneCards(sheet.zone, 'graveyard') as o (o.id)}<CardTile def={o.def} size="sm" {showImages} onclick={() => tapCard(o.id)} />{/each}</div>
      {#if sheet.part && !zoneCards(sheet.zone, 'graveyard').length}<p class="dim small">Empty.</p>{/if}
    {/if}
    {#if sheet.part !== 'graveyard'}
    {#if !sheet.part}<h3 class="small dim">Exile</h3>{/if}
    {#if sheet.part && !zoneCards(sheet.zone, 'exile').length}<p class="dim small">Empty.</p>{/if}
    {const suspended = $derived(gs.players[sheet.zone]?.suspended)}
    <div class="lane wrap">
      {#each zoneCards(sheet.zone, 'exile') as o (o.id)}
        {const visible = $derived(canSee(o))}
        {const timer = $derived(suspended?.find(c => c.id === o.id))}
        <CardTile def={visible ? o.def : FACE_DOWN} size="sm" {showImages}
          note={!visible ? '' : timer ? `Suspended · ${timer.time}` : o.rebound ? 'Rebound' : o.jailedBy !== undefined ? 'Jailed' : o.preparedBy !== undefined ? 'Prepared' : o.def.adventure && o.impulse ? 'Adventure' : ''}
          onclick={() => { if (visible) tapCard(o.id); }} />
      {/each}
    </div>
    {/if}
  </Sheet>
{:else if sheet?.kind === 'mana' && sheet.zone !== undefined}
  {const seat = $derived(sheet.zone)}
  <Sheet title={`${names[seat]} · Mana`} onClose={() => (sheet = null)}>
    <ManaDisplay {gs} player={gs.players[seat]!} prefix="details" details actions={seat === mySeat ? manual : []} onTap={act} />
  </Sheet>
{:else if sheet?.kind === 'seat' && sheet.zone !== undefined}
  {const seat = $derived(sheet.zone)}
  {const player = $derived(gs.players[seat]!)}
  {const commanders = $derived(commandersOf(session.cfg.commanders, seat))}
  {const commander = $derived(commanders[0])}
  <Sheet title={`${names[seat]} · ${player.life} life`} onClose={() => (sheet = null)}>
    <div class="profile" data-testid="seat-details">
      <span class="avatar"><CommanderSeal {player} {commander} {showImages} active={gs.active === seat} /></span>
      <div class="grow">
        <b class="display">{commanders.map((c) => c.name).join(' and ') || deckNames[seat]}</b>
        <div class="small dim">{deckNames[seat]}{player.monarch ? ' · Monarch' : ''}{player.eliminated ? ' · Out' : gs.active === seat ? ' · Active' : ''}</div>
        <div class="small">Hand {player.hand.length} · Library {player.library.length} · Graveyard {player.graveyard.length}</div>
      </div>
    </div>
    {#if !desktop}
      {#if player.vox?.turn === gs.turn}
        {#if player.vox.creature}<span class="chip">Next artifact creature has undaunted</span>{/if}
        {#if player.vox.craft}<span class="chip">Next Spacecraft has undaunted</span>{/if}
      {/if}
      {#if player.vengeanceTurn === gs.turn}<span class="chip">Right of Vengeance this turn</span>{/if}
      {#if player.noAttackUntil !== undefined && gs.turn < player.noAttackUntil}<span class="chip">Can’t be attacked until turn {player.noAttackUntil}</span>{/if}
      {#if player.diedIds?.turn === gs.turn}<span class="chip">Died this turn · {player.diedIds.ids.length}</span>{/if}
      {#if player.noSpellsTurn === gs.turn}<span class="chip">No more spells this turn</span>{/if}
      {#if player.galvanicTurn === gs.turn}<span class="chip">Next instant or sorcery is copied</span>{/if}
      {#if player.lumpkin && (player.lumpkin.turn === undefined || player.lumpkin.turn === gs.turn)}
        <div>Can’t attack {names[player.lumpkin.who]} {player.lumpkin.turn === undefined ? 'on their next turn' : 'this turn'}</div>
      {/if}
      {#if player.redirect?.turn === gs.turn}
        {const target = $derived(gs.objects[player.redirect.id])}
        {#if target && gs.players.some(p => p.battlefield.includes(target.id)) && isCreatureObj(target)}
          <div>Damage to {names[seat]} and their creatures goes to {target.def.name} this turn.</div>
        {/if}
      {/if}
    {/if}
    {#if player.poison}<div data-testid="seat-poison">Poison counters · {player.poison}/10</div>{/if}
    {#if player.experience}<div data-testid="seat-experience">Experience counters · {player.experience}</div>{/if}
    {#if player.nextSpellCut?.turn === gs.turn}<div>The next spell this turn costs {player.nextSpellCut.n} less</div>{/if}
    {#if player.sealed}<div data-testid="seat-sealed">Protection from everything, and their life total can’t change, until their next turn.</div>{/if}
    {#if player.typeWards?.length}<div>Protection from {player.typeWards.map((w) => `${w.toLowerCase()}s`).join(' and ')}</div>{/if}
    {#if player.emblems?.includes('elspeth')}<div>Emblem · Creatures you control get +2/+2 and have flying</div>{/if}
    {#if player.emblems?.includes('jaya')}<div>Emblem · Can cast instants and sorceries from the graveyard; they are exiled afterwards</div>{/if}
    {#if player.phased?.length}
      <b>Phased out · back as {seat === mySeat ? 'your' : 'their'} next turn begins</b>
      <div class="holdrow wrap" data-testid="seat-phased">
        {#each player.phased as id (id)}
          <CardTile def={obj(id).def} tapped={obj(id).tapped} size="sm" {showImages} {...tileStats(obj(id))} onclick={() => tapCard(id)} />
        {/each}
      </div>
    {/if}
    <b>Commander damage received</b>
    {#each Object.entries(player.commanderDamage) as [id, damage]}
      <div class="damage-line">
        <span>{obj(Number(id)).def.name}</span><b>{damage}/21</b>
        <progress max="21" value={damage} aria-label={obj(Number(id)).def.name}></progress>
      </div>
    {:else}
      <span class="dim small">No commander damage taken.</span>
    {/each}
  </Sheet>
{:else if sheet?.kind === 'phases'}
  <Sheet title={`Turn ${gs.turn} · ${names[gs.active]}`} onClose={() => (sheet = null)}>
    {#if !desktop && gs.combatAfterMain === gs.turn}<span class="chip">Extra combat after this main phase</span>{/if}
    {#if !desktop && gs.extraCombats}<span class="chip">Additional combats · {gs.extraCombats}</span>{/if}
    {#if gs.stack.length}<p class="small">Stack · {gs.stack.length} pending. The step stays active while players respond.</p>{/if}
    {#if priorityWindow}
      <div class="phase-row current"><div><b>{priorityWindow.label} · Now</b><div class="small">{priorityWindow.help}</div></div></div>
    {/if}
    {#if !desktop && !replay}<PriorityStops {stops} change={changeStops} />{/if}
    {#each PHASES as ph}
      <div class="phase-row" class:current={!priorityWindow && gs.step === ph.k}>
        <span class="pip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ph.icon} /></svg></span>
        <div><b>{ph.label}{!priorityWindow && gs.step === ph.k ? ' · Now' : ''}</b><div class="small">{ph.help}</div></div>
      </div>
    {/each}
  </Sheet>
{:else if sheet?.kind === 'menu'}
  <Sheet title="Menu" onClose={() => ((sheet = null), (conceding = false))}>
    <div class="row">
      {#each ['normal', 'fast', 'instant'] as const as sp}
        <button class="grow" class:primary={speed === sp} onclick={() => setSpeed(sp)}>{sp}</button>
      {/each}
    </div>
    {#if !desktop && !replay}<PriorityStops {stops} change={changeStops} />{/if}
    <TableSettings />
    <button onclick={toggleImages}>Card images: {showImages ? 'on' : 'off'}</button>
    {#if friend && !replay && gs.status === 'playing'}
      <p class="dim small">Replay and bug report links show both hands, so they come back when the game is over.</p>
    {:else}
      <button onclick={() => shareLink()}>Share replay link</button>
      <button onclick={() => shareLink('bug report')}>Report a bug (copies replay link)</button>
    {/if}
    {#if !replay && canConcede(gs, mySeat)}
      <button onclick={() => (conceding ? act({ type: 'Concede', seat: mySeat }) : (conceding = true))} data-testid="concede">{conceding ? 'Tap again to concede' : 'Concede'}</button>
    {/if}
    <button onclick={onExit}>{replay ? 'Close replay' : 'Leave game'}</button>
    <p class="dim small" data-testid="menu-version">Deck Tester v{__APP_VERSION__}</p>
  </Sheet>
{/if}

<style>
  /* Portrait-first table in the style of MTG Arena: the opponent's hand, life and library sit across the top,
     your hand fans along the bottom with your life at its centre, and the Next button is bottom right. */
  .game {
    --edge: max(8px, env(safe-area-inset-left));
    position: relative; height: 100%; width: 100%; overflow: hidden;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 72px minmax(0, 1fr) 58px 124px;
    grid-template-areas: 'top' 'field' 'actions' 'me';
    background:
      repeating-linear-gradient(35deg, #ffffff03 0 1px, transparent 1px 4px),
      radial-gradient(ellipse, var(--core, #222338f2), var(--rim, #101320fc) 75%),
      url('./compass.svg') center / min(82%, 380px) auto no-repeat, #101320;
  }
  /* Fixed layers keep the inlay centred on the combat line in either orientation. */
  .game[data-mat="Astral Court"] {
    background:
      linear-gradient(#050810ec, transparent 22% 62%, #040916f5),
      radial-gradient(ellipse at 50% 42%, #518184 0%, #24505c 38%, #102436 72%, #090e19),
      url('./slate.webp') center / cover;
    background-blend-mode: normal, hard-light, normal;
  }
  .game[data-mat="Astral Court"] .field::before {
    content: ""; position: absolute; inset: 0; pointer-events: none;
    background: url('./astrolabe.svg') 50% 50% / min(118%, 78vh) auto no-repeat;
    opacity: .65;
  }
  .game[data-mat="Dragon’s Forge"] {
    --core: #58261de8; --rim: #180e14fc;
    background-image:
      radial-gradient(circle, #ffb95055 1px, transparent 1.5px),
      linear-gradient(0deg, #e94c1226, transparent 38%),
      radial-gradient(ellipse, var(--core), var(--rim)), url('./compass.svg');
    background-size: 77px 91px, cover, cover, min(82%, 380px) auto;
    background-repeat: repeat, no-repeat, no-repeat, no-repeat;
  }
  .game[data-mat="Emerald Grove"] {
    background-image:
      repeating-radial-gradient(ellipse at 50% 120%, transparent 0 24px, #a0d3930a 25px 26px),
      radial-gradient(ellipse, #19453bee, #081c1bfc), url('./compass.svg');
  }
  .game[data-mat="Celestial Temple"] {
    --core: #233763df; --rim: #101431fa;
    background-image: radial-gradient(circle, #fff5 0.6px, transparent 1px), radial-gradient(ellipse, var(--core), var(--rim)), url('./compass.svg');
    background-size: 47px 59px, cover, min(90%, 420px) auto;
    background-repeat: repeat, no-repeat, no-repeat;
  }
  .link {
    position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); z-index: 15; width: min(330px, 86%);
    display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 14px;
    background: var(--panel); border: 1px solid var(--gold); box-shadow: 0 10px 40px #000b;
  }
  .link.stopped { flex-direction: column; align-items: stretch; text-align: center; padding: 16px; gap: 10px; }
  .game[data-mat="Minimal"] { background: #101722; }
  .top .icon {
    min-width: 38px; min-height: 40px; color: #ffe1ac; border-radius: 50%;
    background: radial-gradient(#223347, #09111b 70%); border: 1px solid #cfa56b80;
  }
  .top .seatname { color: #fff0d4; font-size: 10px; text-shadow: 0 1px 3px black; }
  .top .oppname { position: absolute; top: 43px; right: var(--edge); max-width: 116px; font-size: 10px; color: #e2e5e9; text-shadow: 0 1px 3px black; }
  .game .back, .game .pile {
    background: radial-gradient(ellipse, #274260, #0c1529 80%); border: 1px solid #ae8b59;
    box-shadow: inset 0 0 0 2px #0d121e, inset 0 0 0 3px #c498514f, 0 3px 5px #000a;
  }
  .back::after { content: "✧"; display: grid; height: 100%; place-items: center; color: #dfbc77; }
  .game .pile { padding: 0; width: 34px; }
  .game .lifebadge {
    padding: 0; min-height: 0;
    background: radial-gradient(ellipse at top, #344656, #0a101a 80%);
    box-shadow: 0 3px 6px #000c, inset 0 0 0 2px #060c16, 0 0 15px #68dbec55;
    border-color: #edce8f; font-family: Georgia, serif; font-size: 24px;
  }
  @media (max-width: 374px) {
    .top .seat { width: 40px; }
    .top .icon { min-width: 34px; }
    .top .oppname { max-width: 95px; }
  }
  .game:not(.desktop) .mypile { margin-bottom: 6px; }
  .game > * { min-width: 0; min-height: 0; }
  .icon { min-height: 30px; min-width: 32px; padding: 0; border: 0; }

  .top { grid-area: top; position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; padding: 2px var(--edge) 0; background: linear-gradient(#0a0710d0, transparent); z-index: 3; }
  .seats { display: flex; gap: 2px; }
  .seat { display: flex; flex-direction: column; align-items: center; gap: 5px; width: 46px; min-height: 0; padding: 2px 0; border: 0; background: transparent; opacity: 0.86; }
  .seat .avatar { width: 38px; height: 38px; }
  .seat.focus .seatname { color: #ffda8c; border-bottom: 2px solid currentColor; }
  .seat.focus .portrait-label { border-color: #ffd587; }
  .seatname { font-size: 9px; max-width: 46px; color: var(--dim); }
  .seat.focus { opacity: 1; }
  .seat.out { opacity: 0.3; }
  .avatar { position: relative; display: block; padding: 0; border: 0; background: none; flex: none; min-height: 0; border-radius: 50%; }
  .oppcenter { position: relative; height: 100%; display: flex; justify-content: center; overflow: hidden; }
  .backs { display: flex; justify-content: center; height: 100%; padding-top: 0; transform: translateY(-10px); }
  .back { width: 22px; height: 32px; margin-left: -13px; border-radius: 4px; border: 1px solid #0007; background: repeating-linear-gradient(45deg, #5a3d8a 0 4px, #3f2a66 4px 8px); box-shadow: 0 2px 4px #0008; transform-origin: 50% 160%; }
  .lifebadge { position: absolute; left: 50%; top: 18px; transform: translateX(-50%); width: 52px; height: 36px; display: grid; place-items: center; font-size: 22px; font-weight: 800; color: #fff; border-radius: 40% 40% 50% 50%; background: radial-gradient(circle at 50% 30%, #4c4c58, #17171f); border: 2px solid #b9a36a; box-shadow: 0 0 12px #4cc3ff55; z-index: 4; }
  .topright { display: flex; align-items: center; justify-content: flex-end; gap: 4px; min-width: 0; }
  .oppname { max-width: 72px; }
  .pile { flex: none; display: grid; place-items: center; width: 28px; height: 38px; border-radius: 4px; font-size: 11px; font-weight: 700; color: #fff; background: repeating-linear-gradient(45deg, #3a4f7a 0 4px, #2a3b5e 4px 8px); border: 1px solid #0008; }

  .xpick { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; font-size: 18px; }
  .xpick button { min-width: 44px; min-height: 44px; border-radius: 12px; border: 1px solid #ffffff2a; background: #ffffff10; color: inherit; font-size: 22px; }
  .xpick button:disabled { opacity: 0.35; }
  .xpick b { min-width: 28px; text-align: center; font-size: 22px; }
  .modepick { display: flex; flex-direction: column; gap: 6px; margin-bottom: 8px; }
  .choice-summary {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 10px;
    padding: 10px 12px; background: linear-gradient(110deg, #282332, #122033);
    border: 1px solid #d9b37375; border-radius: 12px; font-size: 13px;
  }
  .choice-summary b { color: var(--gold); }
  .choice-summary strong { color: #b6f2dc; font-size: 15px; }
  .choice-summary span { flex-basis: 100%; color: #d2def0; line-height: 1.4; }
  .modeopt { display: flex; align-items: flex-start; gap: 10px; text-align: left; padding: 10px 12px; min-height: 44px; border-radius: 12px; border: 1px solid #ffffff2a; background: #ffffff08; color: inherit; }
  .equipprice, .copybadge { display: inline-block; padding: 2px 7px; border-radius: 6px; font-size: 12px; font-weight: 800; }
  .equipprice { margin-left: auto; flex: none; color: var(--gold); background: #e8c36a20; }
  .copybadge { color: #bceaff; background: #235070; }
  .modeopt.on { border-color: var(--gold); background: #e8c36a22; }
  .modeopt:disabled { opacity: 0.45; }
  .abilityhead { font-weight: 650; margin: 10px 0 2px; line-height: 1.35; }
  .modeopt .tick.radio { border-radius: 50%; }
  .modeopt .tick { flex: none; width: 20px; height: 20px; border-radius: 6px; border: 1px solid #ffffff55; display: grid; place-items: center; font-size: 13px; color: var(--gold); }
  .modeopt.on .tick { border-color: var(--gold); }
  .swatch { flex: none; width: 16px; height: 16px; border-radius: 50%; border: 1px solid #0006; }
  .swatch.W { background: #f8f1cf; } .swatch.U { background: #3f8fd6; } .swatch.B { background: #57505c; } .swatch.R { background: #d8492f; } .swatch.G { background: #35905a; }
  .turn-banner, .life-ring { display: none; pointer-events: none; }
  .slot.can { position: relative; }
  .slot.can::after, .cmdslot.can::after {
    content: ''; position: absolute; inset: -1px; border-radius: 8px;
    border: 1px solid #a5f4ff; box-shadow: inset 0 4px 9px #6fddff66; pointer-events: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .motion .slot.can::after, .motion .cmdslot.can::after { animation: ready 1.7s ease-in-out infinite alternate; }
    .motion .turn-banner {
      display: grid; position: absolute; inset: 50% 0 auto; z-index: 5; text-align: center;
      color: #ffe2bb; font-size: 22px; text-shadow: 0 2px 5px #000; padding: 8px;
      background: linear-gradient(90deg, transparent, #20121cf5 30% 70%, transparent);
      border-block: 1px solid; border-image: linear-gradient(90deg, transparent, currentColor, transparent) 1;
      animation: announce 1.1s ease-out both;
    }
    .motion .turn-banner.human { color: #aff3ff; background: linear-gradient(90deg, transparent, #092034f5 30% 70%, transparent); }
    .turn-banner span { font: 650 10px Inter, sans-serif; text-transform: uppercase; letter-spacing: .2em; }
    .motion.fast .turn-banner { animation-duration: .48s; }
    .motion .life-ring {
      display: block; position: absolute; inset: -3px; border-radius: inherit; color: #ff665c;
      border: 2px solid; box-shadow: 0 0 12px currentColor, inset 0 0 8px currentColor;
      animation: pulse .62s ease-out both;
    }
    .motion .life-ring.gain { color: #7df9b3; }
  }
  @keyframes ready { from { opacity: .5; } to { box-shadow: 0 0 12px #71eaff, inset 0 0 8px #97efff99; } }
  @keyframes announce {
    0% { opacity: 0; transform: translateY(-35%) scale(.94); }
    18%, 65% { opacity: 1; transform: translateY(-50%); }
    100% { opacity: 0; transform: translateY(-65%); }
  }
  @keyframes pulse { to { opacity: 0; transform: scale(1.48); } }
  @media (prefers-reduced-motion: reduce) {
    .game .lifefloat { animation: none; transform: translate(-50%, -12px); }
  }
  .field { grid-area: field; position: relative; display: grid; grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 0 var(--edge); touch-action: auto; }
  .half { position: relative; display: flex; flex-direction: row; align-items: stretch; gap: 8px; min-height: 0; overflow: hidden; padding: 3px 4px; border-radius: 12px; }
  /* Reserve a scrollable strip for spells. A land notification never captures taps. */
  .field.pending { grid-template-rows: minmax(0, 1fr) auto minmax(0, 1fr); gap: 3px; }
  .field .stackbox {
    grid-row: 2; position: static; transform: none; justify-self: center; width: min(100%, 410px);
    display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: 10px;
    /* Keep trigger rows at their full content height. A capped grid otherwise
       shrinks the tracks while their buttons and text paint over each other. */
    grid-auto-rows: max-content; align-content: start; overscroll-behavior: contain;
    max-height: min(14vh, 108px); padding: 2px 10px; border-radius: 12px;
    border-color: #d5bc828f; background: #091522ee; scrollbar-width: thin;
  }
  .field .stacktitle { position: sticky; top: 2px; align-self: start; text-align: center; color: #ffdb99; }
  .field .stacktitle .chip { display: block; margin-top: 2px; padding: 0 4px; color: var(--gold); }
  .field .stackbox .item { grid-column: 2; min-height: max-content; border-top: 0; overflow-wrap: anywhere; }
  .field .stackbox .item + .item { border-top: 1px solid #ffffff24; }
  .land-notice {
    position: absolute; z-index: 3; left: 50%; top: 50%; transform: translate(-50%, -50%);
    pointer-events: none; display: grid; gap: 2px; text-align: center; width: max-content; max-width: 78%;
    font-size: 11px; color: #ffedcc; background: #071221e8; padding: 4px 12px;
    border-block: 1px solid #d1ae72a6; border-radius: 10px;
  }
  .field::after {
    content: ""; position: absolute; inset: 50% 0 auto; height: 1px; pointer-events: none;
    background: linear-gradient(90deg, transparent, #f7cb84aa 12%, transparent 47% 53%, #f7cb84aa 88%, transparent);
  }
  .hand :global(.tile) { box-shadow: 0 3px 5px #0009; }
  .turn-effect { font-size: 9px; color: #ffe1ac; background: #141929; border-radius: 4px; padding: 2px; overflow-wrap: anywhere; }
  .field .cmdzone { justify-content: center; border: 1px solid #dabe7e88; background: #09122299; }
  .field .zones button {
    background: linear-gradient(#1c303def, #09111cf5); border: 1px solid #b69d7080;
    box-shadow: 0 2px 4px #0006; color: #f6e8ca;
  }
  .field .zones button { min-height: 28px; }

  .field .row { align-items: safe center; overflow-y: auto; }
  .field .row.vacant { display: none; }
  @media (max-height: 740px) and (orientation: portrait) {
    .game .field .leftcol { gap: 2px; }
  }
  .game:not(.desktop) .leftcol { justify-content: safe center; margin-bottom: 43px; overflow: auto; scrollbar-width: none; padding-top: 6px; }
  @media (max-height: 520px) and (orientation: landscape) {
    .game:not(.desktop) .leftcol { padding: 0; margin-block: 0; }

    .game:not(.desktop) .cmdzone { align-self: center; }
    .field .rows { margin-right: 0; }
    .game:not(.desktop) .field .zones { position: static; flex-direction: column; justify-content: center; width: 74px; flex: none; }
    .field .zones button { padding: 0 2px; font-size: 9px; }
    .field .stackbox { max-height: 46px; padding-block: 0; }
    .field .stackbox .stacktile { display: none; }
    .field .stackbox .item { min-height: 40px; }
    .field .stackbox .item br { display: none; }
    .field .stackbox .tgt { margin-left: 6px; }
  }
  .lane { display: flex; gap: 5px; align-items: center; min-height: 0; }
  .rows { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; min-height: 0; }
  .row { display: flex; gap: 5px; align-items: center; min-height: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
  .row::-webkit-scrollbar { display: none; }
  :global(.lunging) { position: relative; z-index: 12; }
  .stackstrip { display: flex; flex-direction: column; gap: 2px; }
  .stackstrip .lane { display: flex; gap: 4px; overflow-x: auto; padding-bottom: 2px; }
  .row.crit { flex: 1.25; --piece: clamp(62px, 9vh, 88px); }
  .row.support { --piece: clamp(51px, 7.4vh, 68px); }
  .field .row { padding-inline: 3px; scrollbar-width: thin; scrollbar-color: #b8a07170 transparent; }
  .field .row::-webkit-scrollbar { display: block; height: 3px; width: 3px; }
  .field .row::-webkit-scrollbar-thumb { background: #b8a07170; }
  /* Each mobile lane scrolls horizontally. Short screens can also pan between lanes. */
  .game:not(.desktop) .rows {
    overflow-y: auto; scrollbar-width: thin; scrollbar-color: #b8a07180 transparent;
  }
  .game:not(.desktop) .rows .row {
    container-type: size; flex: 1 0 49px; gap: var(--gap); justify-content: safe center;
    padding-inline: 7px; scrollbar-width: none; scroll-padding-inline: 7px;
    scroll-snap-type: x proximity; overscroll-behavior-inline: contain;
    background: linear-gradient(90deg, transparent, #f1d59aaf 8% 92%, transparent)
      var(--offset, 0%) bottom / var(--thumb, 0%) 2px no-repeat,
      linear-gradient(90deg, transparent, #f5d59842 25% 75%, transparent) top / var(--divider, 0%) 1px no-repeat;
  }
  .game:not(.desktop) .rows .host { scroll-snap-align: start; }
  .game:not(.desktop) .rows .row::-webkit-scrollbar { display: none; }
  .game:not(.desktop) .rows .row:not(.vacant) ~ .row:not(.vacant) {
    --divider: 100%;
  }
  .game:not(.desktop) .opp-half .rows .row { background-position: var(--offset, 0%) top, bottom; }
  @media (orientation: landscape) and (max-height: 520px) {
    .game:not(.desktop) .rows { scroll-snap-type: y mandatory; }
    .game:not(.desktop) .rows .row { flex-basis: 100%; scroll-snap-align: start; }
    .abbr { display: none; }
  }
  @media (orientation: portrait), (min-height: 521px) {
    .game:not(.desktop) .zones { left: 4px; right: auto; gap: 2px; }
    .game:not(.desktop) .zones button {
      width: 31px; padding: 0; min-height: 39px; border-radius: 9px; font-weight: 700; font-size: 12px;
    }
    .game:not(.desktop) .zone-name { display: none; }
    .abbr { display: block; color: #f3cf8b; font-size: 9px; letter-spacing: .05em; }
  }
  .field .host { user-select: none; -webkit-touch-callout: none; }
  @media (orientation: landscape) and (max-height: 520px) {
    .field .row.crit { --piece: 68px; }
    .field .row.support { --piece: 59px; }
    .field .rows { scrollbar-width: thin; }
  }
  @media (min-height: 960px) {
    .desktop .row.crit { --piece: 112px; }
    .desktop .row.support { --piece: 84px; }
  }
  /* Attached Auras and Equipment peek out above their permanent, Arena style. */
  .host { position: relative; flex: none; display: inline-flex; padding-top: calc(var(--att) * 9px); }
  .damage-mark {
    position: absolute; z-index: 4; left: 50%; top: 44%; pointer-events: none;
    border: 1px solid #ff9371; border-radius: 50%; padding: 3px 5px;
    font: 800 14px/1.1 Inter, sans-serif; color: #fff6de; background: #781c1c;
    box-shadow: 0 0 12px #ff643baf; animation: mark-impact 1s ease-out both;
  }
  .fast .damage-mark { animation-duration: .62s; }
  @keyframes mark-impact {
    from { transform: translate(-50%, -50%) scale(.6); }
    15% { transform: translate(-50%, -50%) scale(1.2); }
    65% { opacity: 1; transform: translate(-50%, -60%); }
    to { opacity: 0; transform: translate(-50%, -95%); }
  }
  .host > :global(.tile) { position: relative; z-index: 1; }
  .attached { position: absolute; left: calc(4px + var(--i) * 3px); top: calc(var(--i) * 9px); z-index: 0; opacity: 0.95; }
  .attached :global(.tile) { filter: brightness(0.85); }
  /* The opponent's half mirrors ours: their creatures sit next to the middle of the table. */
  .opp-half .rows { flex-direction: column-reverse; }
  .row.support { flex: 1; }
  .walker-target { border-color: #bca1ff; background: #302749; padding: 8px; }
  .walker-target small { display: block; color: #d9cbff; margin-top: 3px; }
  .combat-review {
    grid-row: 2; justify-self: center; width: min(100%, 480px); display: flex; align-items: center;
    gap: 8px; padding: 0 10px; font-size: 12px; border: 1px solid #bf795a; border-radius: 12px;
    background: linear-gradient(110deg, #4c221eff, #191e33 60%); box-shadow: inset 0 1px #ffdbac40, 0 3px 12px #080e2080;
  }
  /* Let combat links cross the bar behind its labels. */
  .combat-review > * { position: relative; z-index: 3; text-shadow: 0 1px 2px #080f1d, 0 0 4px #080f1d; }
  .combat-review.linked { display: grid; grid-template-columns: auto 1fr auto; gap: 0; text-align: left; }
  .combat-review.linked span { grid-area: 2 / 1; color: #a0eaff; }
  .combat-review.linked strong { grid-area: 1 / 3 / 3; }
  .combat-review b, .combat-review strong { flex: none; color: #ffe1ae; }
  .combat-review span { flex: 1; min-width: 0; }
  @media (max-width: 374px) {
    .combat-review { padding: 0 7px; gap: 4px; font-size: 11px; }
    .combat-review .warning { white-space: normal; line-height: 1.2; }
  }
  .fight-count { padding: 0 4px; font-size: 11px; }
  .fight-count span { display: block; color: #ffbd99; }
  .matchup { padding: 10px; border-radius: 12px; border: 1px solid #db97665e; background: linear-gradient(130deg, #582b263d, #101929); }
  .fighter { display: flex; align-items: center; gap: 8px; font-size: 13px; overflow-wrap: anywhere; }
  .fighter b { display: block; }
  .fighter span { color: #ffd49e; }
  .fighter > button { padding-inline: 8px; flex: none; }
  .defender { margin: 8px 0 0 10px; border-left: 2px solid #6cc7dd; padding-left: 8px; }
  .defender span, .matchup summary { color: #a6eaff; }
  .warning { color: #ffca8c; }
  .matchup strong { display: block; margin-top: 8px; font-size: 13px; }
  .matchup summary { line-height: 44px; font-size: 14px; }
  .block-choice { width: 100%; margin-top: 4px; text-align: left; }
  .combatbar { position: absolute; left: var(--edge); right: var(--edge); top: 2px; z-index: 6; pointer-events: none; padding: 4px 8px; border-radius: 10px; background: #2a0f0fd9; border: 1px solid #b34a38; font-size: 11px; line-height: 1.35; }
  .lane.main { flex: 1; min-width: 0; flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
  .lane.main::-webkit-scrollbar { display: none; }
  .lane.wrap { flex-wrap: wrap; overflow: visible; }
  .leftcol { order: -1; flex: none; width: 64px; display: flex; flex-direction: column; gap: 4px; min-height: 0; }
  .opp-half .leftcol { flex-direction: column-reverse; }
  .cmdzone { flex: none; position: relative; display: flex; gap: 3px; align-items: flex-end; padding: 2px; border-radius: 8px; border: 1px dashed #e8c36a66; background: #e8c36a12; }
  .cmdslot { position: relative; }
  .cmdslot.can :global(.tile) { box-shadow: 0 0 0 2px #4cc3ff, 0 0 10px #4cc3ff99; }
  .tax { position: absolute; right: -3px; bottom: -3px; font-size: 9px; font-weight: 800; padding: 0 3px; border-radius: 5px; background: #000c; color: var(--gold); }
  .cmdlabel { position: absolute; top: -7px; left: 4px; font-size: 7px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--gold); background: var(--bg); padding: 0 2px; }
  .landview { display: flex; flex-wrap: wrap; gap: 8px; }
  .landcell { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 84px; }
  .tapbtn { min-height: 30px; padding: 0 8px; width: 100%; }
  .zones { position: absolute; right: 4px; bottom: 3px; display: flex; gap: 4px; z-index: 2; }
  .zones button { min-height: 22px; font-size: 10px; padding: 0 8px; border-radius: 99px; }
  .foretold { position: relative; display: inline-block; flex: none; }
  .foretold :global(.tile) { outline: 1px dashed #b98cff; outline-offset: 1px; }
  .foretold.can :global(.tile) { outline: 2px solid var(--gold); }
  .foretag { position: absolute; left: 50%; bottom: 2px; transform: translateX(-50%); padding: 0 5px; border-radius: 6px; background: #5a3d8acc; color: #f1e6ff; font-size: 9px; font-weight: 700; letter-spacing: 0.03em; pointer-events: none; white-space: nowrap; }
  .stacktitle { font-size: 12px; color: var(--dim); }
  .stackbox { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(300px, 55%); max-height: 78%; overflow: hidden; padding: 6px 10px; border-radius: 12px; background: #0b1424f2; border: 1px solid #5d89c4; box-shadow: 0 6px 24px #000a; z-index: 3; font-size: 12px; }
  .stackbox { pointer-events: auto; overflow-y: auto; }
  .stackbox .item { display: flex; gap: 6px; align-items: center; width: 100%; min-height: 0; padding: 3px 0; border: 0; border-top: 1px solid #ffffff14; border-radius: 0; background: transparent; text-align: left; font-size: 12px; color: inherit; }
  .stackbox .stacktile { flex: none; pointer-events: none; }
  .stackbox .landplay { animation: landfade 0.25s ease-out; }
  @keyframes landfade { from { opacity: 0; transform: translateY(-4px); } }
  .stackbox .tgt { color: #ffb36b; }
  .stackbox .fx { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; margin-top: 2px; color: #b9c7dc; font-size: 11px; line-height: 1.3; }
  .stackbox :global(.countered) { position: relative; }
  .stackbox :global(.countered)::after { content: 'Countered'; position: absolute; right: 4px; top: 50%; transform: translateY(-50%) rotate(-8deg); padding: 1px 6px; border: 2px solid #ff6b5b; border-radius: 4px; color: #ff6b5b; font-weight: 900; font-size: 13px; letter-spacing: 1px; }
  .stackbox.ghostbox { top: auto; bottom: 2px; transform: translateX(-50%); background: transparent; border: 0; box-shadow: none; pointer-events: none; text-align: center; }

  .me { grid-area: me; position: relative; display: flex; align-items: flex-end; overflow: visible; z-index: 2; }
  .mybadges { position: absolute; left: var(--edge); bottom: 6px; z-index: 4; display: flex; align-items: flex-end; gap: 6px; }
  .portrait-label {
    position: absolute; bottom: -5px; left: 50%; translate: -50%; padding: 0 5px;
    min-width: 29px; font: 700 14px/16px Georgia, serif; border: 1px solid #968975;
    color: white; border-radius: 8px 8px 12px 12px; background: linear-gradient(#293549, #070914);
    box-shadow: 0 2px 4px #000a; text-align: center;
  }
  .me-avatar { width: 52px; height: 52px; margin-bottom: 14px; }
  .profile, .phase-row { display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; background: #ffffff07; }
  .profile .avatar { width: 64px; height: 64px; }
  .profile b, .phase-row.current b { color: var(--gold); }
  .phase-row.current { box-shadow: inset 0 0 0 1px var(--gold); background: #bf88371c; }
  .damage-line { display: grid; grid-template-columns: 1fr auto; gap: 4px; }
  .damage-line progress { width: 100%; grid-column: 1/-1; accent-color: #f79d61; }
  .mypile { width: 34px; height: 46px; border: 1px solid #0008; padding: 0; min-height: 0; flex-direction: column; line-height: 1.1; }
  .mypile small { font-size: 8px; font-weight: 400; color: #cfe; }
  .cmdr { position: absolute; top: 1px; right: -15px; padding: 1px 4px; background: #631e14; color: white; border-radius: 8px; font-size: 10px; }
  .lifefloat { position: absolute; left: 50%; top: -4px; transform: translateX(-50%); font-size: 16px; font-weight: 900; color: #ff5b4a; text-shadow: 0 1px 3px #000, 0 0 8px #000; pointer-events: none; white-space: nowrap; z-index: 9; animation: lifefloat 1.5s ease-out forwards; }
  .lifefloat.big { font-size: 24px; }
  .lifefloat.gain { color: #6ee08a; }
  @keyframes lifefloat {
    0% { opacity: 0; transform: translate(-50%, 6px) scale(0.7); }
    15% { opacity: 1; transform: translate(-50%, -4px) scale(1.15); }
    70% { opacity: 1; transform: translate(-50%, -22px) scale(1); }
    100% { opacity: 0; transform: translate(-50%, -34px) scale(1); }
  }
  .game .lifebadge.mine { top: auto; bottom: -15px; height: 29px; width: auto; min-width: 46px; padding: 0 5px; font-size: 21px; }
  .outside {
    position: absolute; left: var(--edge); top: 0; width: 90px; overflow-x: auto;
    display: flex; padding: 3px; gap: 6px; z-index: 5; scrollbar-width: thin;
  }
  .outside :global(.tile) { width: 52px; height: 44px; }
  @media (max-height: 520px) and (orientation: landscape) {
    .game .me:has(.outside) .hand { margin-left: 190px; }
    .outside { left: 102px; top: 16px; }
  }
  .touchCard {
    position: absolute; z-index: 20; left: 50%; top: 42%; transform: translate(-50%, -50%);
    pointer-events: none; display: flex; gap: 12px; align-items: center; padding: 12px;
    width: min(94%, 460px); background: #0a101dfa; border: 1px solid #efd197;
    border-radius: 14px; box-shadow: 0 10px 38px #000b; overflow-wrap: anywhere;
  }
  .touchCard p { font-size: 12px; margin: 6px 0 0; max-height: 30vh; overflow: hidden; }
  .touchCard strong { color: #ffe1ac; }
  .hand {
    flex: 1; min-width: 0; display: flex; justify-content: safe center; align-items: flex-end;
    height: 100%; overflow: auto hidden; margin-inline: 102px 2px; padding: 0 12px;
    scrollbar-width: none; user-select: none; -webkit-touch-callout: none; container-type: inline-size;
  }
  .slot { flex: none; margin-bottom: 14px; border-radius: 8px; transition: margin-bottom .12s; }
  .game:not(.desktop) .combatSource {
    touch-action: pan-x; border-radius: 8px; box-shadow: 0 0 7px #ffb04c;
  }
  .game:not(.desktop) .landing {
    box-shadow: inset 0 0 24px #4de2ff33; outline: 1px dashed #90edff99; outline-offset: -3px;
  }
  .game:not(.desktop) .aimable {
    outline: 2px solid #ffe19a; outline-offset: -2px; border-radius: 8px; box-shadow: 0 0 10px #ffac38;
  }
  .game:not(.desktop) .locked { outline-color: #afffff; box-shadow: 0 0 16px #42eaff; }
  .game:not(.desktop) .hand { touch-action: none; }
  .game:not(.desktop) .slot {
    /* Leave the centre of every card exposed. Longer hands scroll once the minimum size is reached. */
    --width: clamp(50px, calc(100cqw / (1 + .58 * var(--gaps))), 68px);
    transform: translateY(var(--drop)) rotate(var(--angle)); transform-origin: 50% 110%;
  }
  .game:not(.desktop) .slot:not(:first-child) {
    margin-left: clamp(calc(-.42 * var(--width)), calc((100cqw - var(--width)) / var(--gaps) - var(--width)), 4px);
  }
  .game:not(.desktop) .slot :global(.tile) { width: var(--width); height: auto; aspect-ratio: 5 / 7; }
  .hand .slot.inspecting { z-index: 5; outline: 2px solid #f4da96; }
  .slot.can { margin-bottom: 22px; box-shadow: 0 0 0 2px #7fe0ffaa, 0 0 14px #4cc3ff88; }
  .slot:active { margin-bottom: 22px; z-index: 5; }
  @media (hover: hover) { .slot:hover { margin-bottom: 22px; z-index: 5; } }

  .actions { grid-area: actions; display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 8px; padding: 4px max(10px, env(safe-area-inset-right)) 4px var(--edge); z-index: 5; }
  .phases {
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    background: transparent; border: 0; padding: 0; min-width: 0;
  }
  .turn { font-size: 10px; font-weight: 600; color: #dae7ee; white-space: nowrap; }
  .window-label { max-width: 100%; padding: 4px 8px; font-weight: 700; font-size: 12px; line-height: 1.15; color: #c1f7ff; border: 1px solid #5cbfdc; background: #11334c; border-radius: 10px; }
  .turn b { color: #ffdb9c; margin-left: 3px; }
  .pips { display: flex; gap: 5px; align-items: center; background: linear-gradient(transparent 47%, #a48455 48% 52%, transparent 53%); }
  .pip {
    flex: none; width: 22px; height: 22px; display: grid; place-items: center; color: #b3c3d5; border-radius: 50%;
    background: #101829; border: 1px solid #7c6f58;
  }
  .pip svg { width: 72%; stroke: currentColor; fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .pip.on { background: radial-gradient(#ba6033, #682828); color: white; border-color: #ffc283; box-shadow: 0 0 8px #e37347ad; }
  .pip.on.mine { background: radial-gradient(#319cbe, #153c72); border-color: #aff5ff; box-shadow: 0 0 10px #6fdefdb8; }
  .orb { width: 128px; flex: none; height: 46px; border-radius: 24px; padding: 0 6px; font-size: 14px; font-weight: 800; line-height: 1.1; border: 2px solid #ffc08a; background: linear-gradient(#ff9a4d, #e2561a); color: #fff; text-shadow: 0 1px 2px #0008; box-shadow: 0 0 14px #ff8a3d66; white-space: normal; }
  .actions .orb:enabled {
    background: linear-gradient(#ffb65a, #d9501c 52%, #972a17);
    border-color: #ffda98; box-shadow: inset 0 0 0 2px #953815, 0 2px 5px #000b, 0 0 16px #ff903f88;
    text-shadow: 0 1px 3px #391208;
  }
  .actions .orb[data-step="priority"]:enabled, .actions .orb[data-step="blockers"]:enabled {
    background: linear-gradient(#38bfd4, #176a98 55%, #143868); border-color: #aff9ff;
    box-shadow: inset 0 0 0 2px #194b71, 0 0 16px #37bcfa77;
  }
  .actions .orb[data-step="main2"]:enabled {
    background: linear-gradient(#ffdc94, #e0a24d); border-color: #ffedbf; color: #371e0b;
    text-shadow: none; box-shadow: inset 0 0 0 2px #aa6f2a, 0 0 14px #f1b45460;
  }
  .orb:disabled { background: linear-gradient(#3d4a6b, #232c44); border-color: #4a5880; color: #c9d4ee; box-shadow: none; text-shadow: none; font-weight: 600; font-size: 12px; }
  .secondary { min-height: 34px; padding: 0 5px; font-size: 12px; border-radius: 99px; }
  .actions input { width: 100%; padding: 0; }
  .result { font-size: 14px; text-align: center; }
  .discardask { grid-column: 2 / -1; font-size: 13px; color: var(--gold, #e6c15e); }
  .actions button { min-height: 40px; }
  .actions .orb { min-height: 46px; }
  @media (max-width: 374px) {
    .actions:has(.secondary) { gap: 4px; }
    .actions:has(.secondary) .orb { width: 105px; font-size: 13px; }
    .actions:has(.secondary) .pips { gap: 2px; }
    .secondary { max-width: 74px; white-space: normal; }
  }
  .lastlog { display: none; font-size: 9px; text-align: center; max-height: 24px; overflow: hidden; line-height: 1.2; }
  .toast { position: absolute; left: 50%; transform: translateX(-50%); bottom: 100px; background: var(--panel2); border: 1px solid var(--line); padding: 8px 12px; border-radius: 10px; z-index: 30; max-width: 70%; }
  .now { display: flex; flex-direction: column; gap: 3px; padding: 8px 10px; border-radius: 10px; background: #ffffff0a; border: 1px solid var(--line); }
  .nowhead { display: flex; justify-content: space-between; align-items: baseline; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--dim, #9aa6bd); }
  .nowstats { font-size: 18px; color: var(--text, #fff); letter-spacing: 0; }
  .gain { color: #7fd48a; }
  .linkish { text-align: left; padding: 4px 0; }
  .modes { display: flex; flex-direction: column; gap: 8px; }
  .modes .primary { text-align: left; white-space: normal; line-height: 1.3; padding: 10px 12px; }
  .why { display: flex; flex-direction: column; gap: 6px; }
  .whyrow { display: flex; flex-direction: column; gap: 1px; padding: 7px 10px; border-radius: 10px; border: 1px dashed var(--line); opacity: 0.9; }
  .whatlabel { font-weight: 650; }
  .reason { font-size: 12px; color: #ffb38a; }
  .grouphead { margin-top: 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--dim, #9aa6bd); }
  .mullscrim { position: fixed; inset: 0; background: #000c; z-index: 15; }
  .mull { position: fixed; z-index: 16; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(520px, 96vw); max-height: 92%; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding: 14px; border-radius: 16px; background: var(--panel); border: 1px solid var(--line); box-shadow: 0 10px 40px #000c; text-align: center; }
  .mull h2 { margin: 0; font-size: 18px; }
  .holdlist { display: flex; flex-direction: column; gap: 6px; }
  .holdhead { margin: 6px 0 0; font-size: 13px; font-weight: 700; color: var(--gold); }
  .holdrow { display: flex; gap: 8px; align-items: center; }
  .holdrow.wrap { flex-wrap: wrap; }
  .attached.heldcard { filter: saturate(0.5) brightness(0.8); }
  .peek { display: flex; gap: 10px; text-align: left; padding: 8px; border-radius: 12px; background: #ffffff0d; }
  .peek .rules p { margin: 4px 0; }
  .mullcards { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
  .detail { display: flex; gap: 12px; align-items: flex-start; }
  .detail.compact { align-items: center; background: linear-gradient(110deg, #263348, #141e30); border: 1px solid #ffffff1c; border-radius: 12px; padding: 8px; }
  .identity { min-width: 0; overflow-wrap: anywhere; font-size: 15px; line-height: 1.35; }
  .printed-cost { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  .printed-cost span { display: grid; place-items: center; min-width: 22px; padding-inline: 3px; height: 22px; border-radius: 50%; font-weight: 800; font-size: 13px; background: #ccd2dc; color: #101523; box-shadow: inset 0 -2px #0003; }
  .printed-cost [data-mana=W] { background: #fff2bd; }
  .printed-cost [data-mana=U] { background: #8ed6ff; }
  .printed-cost [data-mana=B] { background: #c4b6cd; }
  .printed-cost [data-mana=R] { background: #ff997f; }
  .printed-cost [data-mana=G] { background: #88d4a0; }
  .attack-note { padding: 8px 12px; border-left: 3px solid #ffc17c; background: #ffb96b12; font-size: 13px; }
  .attack-note strong { display: block; color: #ffce92; font-size: 15px; }
  .attack-note.discarded { border-color: #82ead1; background: #68efc110; }
  .attack-note.discarded strong { color: #82ead1; }
  .printed.rules { font-size: 15px; line-height: 1.5; overflow-wrap: anywhere; border-bottom: 1px solid var(--line); padding-bottom: 6px; }
  .printed summary { padding: 11px 0; font-weight: 650; cursor: pointer; color: #ffe1ac; }
  .printed.rules p { margin: 0 0 8px; }
  .rules { font-size: 14px; line-height: 1.4; }
  .rules p { margin: 6px 0 0; }
  .log div { padding: 2px 0; border-bottom: 1px solid var(--line); }
  .wrap { flex-wrap: wrap; }
  .warn { color: var(--warn); }
  /* Landscape (tablets, desktops, phones turned sideways): the Arena-style table with the action column on the right. */
  @media (orientation: landscape) and (max-height: 520px) {
    .game {
      grid-template-columns: minmax(0, 1fr) 118px;
      grid-template-rows: 58px minmax(0, 1fr) 86px;
      grid-template-areas: 'top top' 'field actions' 'me actions';
    }
    .seat .avatar { width: 32px; height: 32px; }
    .game:not(.desktop) .leftcol { flex-direction: row; width: 126px; align-items: center; gap: 6px; }
    .game:not(.desktop) .leftcol .cmdzone { flex: none; width: 54px; }
    .turn-effect { display: block; min-width: 48px; }
    .top { grid-template-columns: 150px minmax(0, 1fr) 190px; }
    .oppcenter { overflow: visible; }
    .back { width: 30px; height: 42px; margin-left: -12px; }
    .oppname { max-width: 100px; }
    .game:not(.desktop) .slot { --width: 58px; }
    .slot { margin-bottom: -6px; }
    .slot.can, .slot:active, .slot:hover { margin-bottom: 0; }
    .actions { flex-direction: column; align-items: stretch; justify-content: flex-end; gap: 6px; padding: 6px max(8px, env(safe-area-inset-right)) 8px 0; }
    .orb { width: 100%; }
    .pips { gap: 2px; }
    .pip { width: 20px; height: 20px; }
    .lastlog { display: block; }
    .toast { left: 40%; }
  }
  @media (orientation: landscape) and (max-height: 340px) {
    .game { grid-template-rows: 50px minmax(0, 1fr) 92px; }
  }
  /* Mid-size windows retain the portrait table. */
  @media (min-width: 640px) and (min-height: 521px) {
    .game { max-width: 520px; margin: 0 auto; box-shadow: 0 0 40px #000a; }
  }
  .game.desktop {
    --side: clamp(208px, 19vw, 322px);
    --edge: clamp(8px, 1vw, 20px);
    max-width: 2080px;
    grid-template-columns: var(--side) minmax(0, 1fr) var(--side);
    grid-template-rows: 78px minmax(0, 1fr) 60px clamp(126px, 18vh, 194px);
    grid-template-areas:
      'inspect top activity'
      'inspect field activity'
      'inspect actions activity'
      'inspect me activity';
  }
  .activity {
    grid-area: activity; display: grid; grid-template-rows: auto minmax(145px, 32%) minmax(0, 1fr);
    background: #0c1019f5; border-left: 1px solid var(--line);
  }
  .tools, .activity .stacktitle { display: flex; align-items: center; justify-content: space-between; }
  .tools { height: 62px; padding: 0 12px 0 16px; border-bottom: 1px solid var(--line); font-size: 18px; color: #ffe0a3; }
  .tools button { padding: 0 10px; min-height: 36px; font-size: 13px; color: var(--text); }
  .activity .stackbox {
    position: static; transform: none; max-height: none; width: auto;
    padding: 0 14px 12px; background: transparent; border: 0; box-shadow: none; scrollbar-width: thin;
  }
  .activity .stacktitle {
    position: sticky; top: 0; z-index: 2; background: #0d111a; color: var(--text); padding: 14px 0;
    font: 700 17px Cinzel, Georgia, serif;
  }
  .activity .stacktitle span { font: 600 12px Inter, sans-serif; padding: 2px 9px; color: var(--gold); }
  .activity .item { padding: 9px 0; gap: 8px; overflow-wrap: anywhere; }
  .activity .item:hover { background: #ffffff0b; }
  .activity .empty { border: 1px dashed var(--line); border-radius: 10px; padding: 18px 12px; text-align: center; margin: 0; }
  .opponents { display: grid; grid-template-columns: repeat(var(--opps), minmax(0, 1fr)); gap: 6px; min-height: 0; }
  header.opponents { grid-area: top; padding: 8px var(--edge) 0; }
  .opponent {
    display: flex; align-items: center; gap: 8px; min-width: 0; padding: 8px;
    background: #0a0d17b0; border: 1px solid #ffffff19; border-radius: 12px 12px 0 0;
  }
  .opponent .avatar { width: 44px; height: 44px; }
  .opponent .portrait-label { font-size: 16px; line-height: 18px; }
  .opponent.active { border-color: #dcb47194; background: linear-gradient(115deg, #604125a8, #131521); color: #ffe2a6; }
  .opponent.out { opacity: .48; }
  .seat-info { flex: 1; min-width: 0; display: grid; font-size: 12px; }
  .seat-info b { font-size: 13px; }
  .desktop .half { padding: 8px 6px 34px; border-inline: 1px solid #efce8c35; }
  .desktop .opp-half { border-radius: 0 0 12px 12px; border-top: 0; }
  .desktop .opp-half.active { border-color: #dcb47170; }
  .desktop .my-half { border: none; padding-inline: 12px; }
  .desktop .leftcol, .desktop .row { scrollbar-width: thin; scrollbar-color: #655f70 transparent; }
  .desktop .leftcol { overflow-y: auto; overflow-x: hidden; padding-top: 6px; }
  .desktop .row { align-items: safe center; overflow-y: auto; gap: 9px; padding-inline: 4px; }
  .desktop .row::-webkit-scrollbar { display: block; height: 5px; }
  .desktop .row::-webkit-scrollbar-thumb { background: #655f70; }
  .desktop .row.crit { flex: 1.3; }
  .desktop .zones { bottom: 4px; right: 6px; }
  .desktop .zones button { font-size: 11px; min-height: 26px; }
  .desktop .actions { margin: 4px var(--edge); border-radius: 12px; }
  .desktop .phases { flex-direction: row; gap: 10px; }
  .desktop .turn { font-size: 13px; }
  .desktop .pip { width: 28px; height: 28px; }
  .desktop .orb { width: 154px; }
  .desktop .mybadges { bottom: 5px; }
  .desktop .hand {
    min-width: 0; overflow-x: auto; margin: 0 16px 0 112px; padding: 0 8px;
    justify-content: safe center; scrollbar-width: thin;
  }
  .desktop .slot { margin-left: 0; margin-right: 8px; }
  .desktop .slot :global(.tile) { width: clamp(62px, calc(12.85vh - 28px), 110px); height: auto; aspect-ratio: 5 / 7; }
  .desktop .slot:focus-within, .desktop .slot:hover { margin-bottom: 25px; outline: 2px solid var(--gold); }
  .desktop .mull { width: min(890px, 90vw); padding: 24px; }
  .desktop .mullcards { gap: 12px; }
  .desktop .mullcards :global(.tile) { width: 102px; height: 143px; }
  .desktop .combatbar { top: 49%; transform: translateY(-50%); max-height: 25%; overflow: auto; }
  @media (max-height: 789px) {
    .desktop .half { padding-block: 4px 32px; }
    .desktop .leftcol { gap: 2px; }
  }
  @media (min-height: 790px) {
    .desktop .my-half .leftcol { width: 90px; }
    .desktop .my-half .cmdslot :global(.tile) { width: 55px; height: 77px; }
    .desktop .my-half .cmdzone { justify-content: center; }
  }

</style>

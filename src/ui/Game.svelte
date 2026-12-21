<script lang="ts">
  import { onMount } from 'svelte';
  import {
    creatureStats,
    legalActions,
    replayGame,
    type Action,
    type GameObject,
    type GameState,
    type Player,
  } from '../engine';
  import CardTile from './CardTile.svelte';
  import type { Library } from './data';
  import { abilityText, costText, rulesSummary, targetLabel } from './describe';
  import { HUMAN, type Session } from './session';
  import Sheet from './Sheet.svelte';
  import { encodeGame, linkFor } from './share';

  interface Props {
    session: Session;
    lib: Library;
    replay?: boolean;
    onExit: () => void;
  }
  let { session, lib, replay = false, onExit }: Props = $props();

  type Speed = 'normal' | 'fast' | 'instant';
  const SPEED_MS: Record<Speed, number> = { normal: 450, fast: 80, instant: 0 };

  let gs = $state.raw<GameState>(session.state);
  let focus = $state(HUMAN);
  let speed = $state<Speed>((localStorage.getItem('deck-tester:speed') as Speed) || 'normal');
  let showImages = $state(localStorage.getItem('deck-tester:images') !== 'off');
  let sheet = $state<null | { kind: 'card' | 'menu' | 'log' | 'zone' | 'attackAll'; id?: number; zone?: number }>(null);
  let toast = $state('');
  let step = $state(session.actions.length); // replay position
  let busy = false;
  let dead = false;

  const names = session.cfg.decks.map((_, i) => (i === HUMAN ? 'You' : `Bot ${i}`));
  const deckNames = session.cfg.decks.map((_, i) => lib.decks.find((x) => x.id === session.game.decks[i])?.name.replace(/^Practice: /, '') ?? '');

  const obj = (id: number): GameObject => gs.objects[id] as GameObject;
  const me = $derived(gs.players[HUMAN] as Player);
  const legal = $derived<Action[]>(!replay && gs.status === 'playing' && gs.decider === HUMAN ? legalActions(gs) : []);
  const myTurn = $derived(gs.decider === HUMAN && gs.status === 'playing');

  function refresh() {
    gs = session.state;
  }

  async function advance() {
    if (busy || replay) return;
    busy = true;
    try {
      let n = 0;
      while (!dead && session.state.status === 'playing') {
        const auto = session.autoAction();
        if (auto) {
          session.apply(auto);
          refresh();
          continue;
        }
        if (session.state.decider === HUMAN) break;
        const ms = SPEED_MS[speed];
        if (ms > 0 || ++n % 20 === 0) await new Promise((r) => setTimeout(r, ms));
        session.botStep();
        refresh();
      }
    } finally {
      busy = false;
    }
  }

  function act(a: Action) {
    sheet = null;
    try {
      session.apply(a);
    } catch (e) {
      flash((e as Error).message);
      return;
    }
    refresh();
    void advance();
  }

  function flash(msg: string) {
    toast = msg;
    setTimeout(() => (toast = ''), 2500);
  }

  onMount(() => {
    void advance();
    return () => {
      dead = true;
    };
  });

  // ---- replay ----
  function seek(n: number) {
    step = n;
    gs = replayGame(session.cfg, session.actions.slice(0, n));
  }
  if (replay) seek(session.actions.length);

  // ---- describing things ----
  const stepLabel = $derived(
    gs.stack.length > 0
      ? 'stack'
      : ({ main1: 'main', attackers: 'attack', blockers: 'blocks', main2: 'main 2' } as const)[gs.step],
  );

  function optionLabel(a: Action): string {
    const t = (a.type === 'Cast' || a.type === 'Activate') && a.target ? ` → ${targetLabel(gs, names, a.target)}` : '';
    switch (a.type) {
      case 'PlayLand': return 'Play as land';
      case 'Cast': {
        const o = obj(a.id);
        const tax = o.isCommander && o.castCount ? ` (tax +${2 * o.castCount})` : '';
        const x = a.x !== undefined ? ` X=${a.x}` : '';
        const modeAb = a.mode !== undefined ? o.def.spell?.modes?.[a.mode] : undefined;
        const mode = modeAb ? `: ${abilityText(modeAb)}` : '';
        return `Cast${x}${tax}${mode}${t}`;
      }
      case 'Activate': {
        const ab = (obj(a.id).def.activated ?? [])[a.ability];
        const loy = ab?.loyalty !== undefined ? `${ab.loyalty > 0 ? '+' : ''}${ab.loyalty}: ` : '';
        const equip = ab?.effects.some((e) => e.k === 'attach') ? 'Equip' : '';
        return `${loy}${equip || (ab ? abilityText(ab) || 'Activate' : 'Activate')}${t}`;
      }
      case 'Attack': return `Attack ${names[a.target]}`;
      case 'Block': return `Block ${obj(a.attacker).def.name} (${creatureStats(gs, obj(a.attacker)).join('/')})`;
      default: return a.type;
    }
  }

  const optionsFor = (id: number) =>
    legal.filter((a) => (a.type === 'PlayLand' || a.type === 'Cast' || a.type === 'Activate' || a.type === 'Attack') && a.id === id || (a.type === 'Block' && a.blocker === id));

  const primary = $derived.by(() => {
    const p = legal.find((a) => ['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking'].includes(a.type));
    if (!p) return null;
    const label =
      p.type === 'PassPriority' ? 'Pass priority' :
      p.type === 'DoneAttacking' ? (gs.combat?.attackers.length ? 'Done attacking' : 'Skip attack') :
      p.type === 'DoneBlocking' ? 'Done blocking' :
      gs.step === 'main1' ? 'To combat' : 'End turn';
    return { a: p, label };
  });

  const attackTargets = $derived(
    [...new Set(legal.filter((a): a is Extract<Action, { type: 'Attack' }> => a.type === 'Attack').map((a) => a.target))],
  );
  const attackAvailable = $derived(legal.filter((a) => a.type === 'Attack'));

  function attackAll(target: number) {
    sheet = null;
    const ids = [...new Set(legal.filter((a) => a.type === 'Attack').map((a) => (a as Extract<Action, { type: 'Attack' }>).id))];
    for (const id of ids) {
      try {
        session.apply({ type: 'Attack', id, target });
      } catch {
        /* a creature that cannot attack is simply skipped */
      }
    }
    refresh();
  }

  function tapCard(id: number) {
    sheet = { kind: 'card', id };
  }

  const lastLog = $derived(gs.log.slice(-2));
  const winnerText = $derived(
    gs.status === 'won' ? (gs.winner === HUMAN ? 'You win!' : `${names[gs.winner as number]} wins`) : gs.status === 'draw' ? 'Draw' : '',
  );

  function zoneCards(seat: number, zone: 'graveyard' | 'exile') {
    return (gs.players[seat] as Player)[zone].map(obj);
  }

  async function shareLink(note?: string) {
    const frag = await encodeGame(session.toShared(note ? { note } : {}));
    // Always copy: it is predictable, and the link is long enough that a share sheet can truncate it.
    await navigator.clipboard?.writeText(linkFor(frag)).catch(() => {});
    flash(note ? 'Bug report link copied. Paste it into your report.' : 'Replay link copied.');
    sheet = null;
  }

  function setSpeed(s: Speed) {
    speed = s;
    localStorage.setItem('deck-tester:speed', s);
  }
  function toggleImages() {
    showImages = !showImages;
    localStorage.setItem('deck-tester:images', showImages ? 'on' : 'off');
  }

  const focusP = $derived(gs.players[focus] as Player);
  const board = $derived.by(() => {
    const all = focusP.battlefield.map(obj);
    return {
      creatures: all.filter((o) => o.def.type === 'creature'),
      lands: all.filter((o) => o.def.type === 'land'),
      other: all.filter((o) => o.def.type !== 'creature' && o.def.type !== 'land'),
    };
  });
  const attackingIds = $derived(new Set((gs.combat?.attackers ?? []).map((a) => a.id)));
  const sheetCard = $derived(sheet?.kind === 'card' && sheet.id !== undefined ? obj(sheet.id) : null);
</script>

<div class="game" data-testid="game">
  <header class="top row">
    <button class="ghost menu" aria-label="Menu" onclick={() => (sheet = { kind: 'menu' })}>☰</button>
    <div class="grow ellipsis small">
      <b>Turn {gs.turn}</b> · {names[gs.active]} · <span class="chip">{stepLabel}</span>
    </div>
    <button class="ghost" onclick={() => (sheet = { kind: 'log' })} aria-label="Log">📜</button>
  </header>

  <section class="opps">
    {#each gs.players as p (p.id)}
      {#if p.id !== HUMAN}
        <button class="opp" class:focus={focus === p.id} class:active={gs.active === p.id} class:out={p.eliminated} onclick={() => (focus = p.id)} data-testid={`opp-${p.id}`}>
          <span class="ellipsis small"><b>{names[p.id]}</b> <span class="dim">{deckNames[p.id]}</span></span>
          <span class="stats">
            <b class="life">♥ {p.life}</b>
            <span class="dim">✋{p.hand.length}</span>
            <span class="dim">⚔{p.battlefield.filter((id) => obj(id).def.type === 'creature').length}</span>
          </span>
          {#if p.eliminated}<span class="chip warn">out</span>{/if}
        </button>
      {/if}
    {/each}
  </section>

  <section class="boardwrap">
    <div class="who row small">
      <button class="chip" class:good={focus === HUMAN} onclick={() => (focus = HUMAN)}>You</button>
      <span class="grow ellipsis dim">{focus === HUMAN ? 'Your battlefield' : `${names[focus]} · ${deckNames[focus]}`}</span>
      <button class="chip" onclick={() => (sheet = { kind: 'zone', zone: focus })}>Gy {focusP.graveyard.length} · Ex {focusP.exile.length} · Lib {focusP.library.length}</button>
    </div>
    <div class="board" data-testid="board">
      <div class="lane">
        {#each board.creatures as o (o.id)}
          <CardTile def={o.def} tapped={o.tapped} sick={o.summoningSick} counters={o.counters} damage={o.damage}
            power={creatureStats(gs, o)[0]} toughness={creatureStats(gs, o)[1]} attacking={attackingIds.has(o.id)}
            {showImages} onclick={() => tapCard(o.id)} />
        {/each}
        {#if board.creatures.length === 0}<span class="dim small">No creatures</span>{/if}
      </div>
      {#if board.other.length}
        <div class="lane">
          {#each board.other as o (o.id)}
            <CardTile def={o.def} tapped={o.tapped} size="sm" {showImages} onclick={() => tapCard(o.id)} />
          {/each}
        </div>
      {/if}
      <div class="lane lands">
        {#each board.lands as o (o.id)}
          <CardTile def={o.def} tapped={o.tapped} size="sm" {showImages} onclick={() => tapCard(o.id)} />
        {/each}
      </div>
    </div>
  </section>

  <section class="stack" data-testid="stack">
    {#if gs.stack.length}
      {#each [...gs.stack].reverse() as item (item.id)}
        <div class="item small"><span class="chip">{item.kind}</span> <b>{item.sourceName}</b> <span class="dim">({names[item.controller]})</span>{#if item.target} → {targetLabel(gs, names, item.target)}{/if}</div>
      {/each}
    {:else}
      {#each lastLog as line}<div class="small dim ellipsis">{line}</div>{/each}
    {/if}
  </section>

  <section class="you">
    <div class="row small">
      <b class="life" data-testid="my-life">♥ {me.life}</b>
      {#each Object.entries(me.commanderDamage) as [id, n]}
        <span class="chip warn">cmdr dmg {n}/21 from {obj(Number(id)).def.name.split(',')[0]}</span>
      {/each}
      <span class="grow"></span>
      <span class="dim">Lib {me.library.length}</span>
    </div>
    <div class="hand" data-testid="hand">
      {#each me.command as id (id)}
        <CardTile def={obj(id).def} selected size="md" {showImages} onclick={() => tapCard(id)} />
      {/each}
      {#each me.hand as id (id)}
        {@const can = legal.some((a) => (a.type === 'PlayLand' || a.type === 'Cast') && a.id === id)}
        <span class="slot" class:can><CardTile def={obj(id).def} {showImages} onclick={() => tapCard(id)} /></span>
      {/each}
      {#if me.hand.length + me.command.length === 0}<span class="dim small">Empty hand</span>{/if}
    </div>
  </section>

  <footer class="bar">
    {#if replay}
      <input type="range" min="0" max={session.actions.length} value={step} oninput={(e) => seek(Number(e.currentTarget.value))} aria-label="Replay position" />
      <button onclick={onExit}>Close</button>
    {:else if gs.status !== 'playing'}
      <b class="grow">{winnerText}</b>
      <button onclick={() => shareLink()}>Replay link</button>
      <button class="primary" onclick={onExit}>New game</button>
    {:else if myTurn && primary}
      {#if gs.step === 'attackers' && attackAvailable.length}
        <button onclick={() => (sheet = { kind: 'attackAll' })}>Attack with all</button>
      {/if}
      <button class="primary grow" onclick={() => act(primary.a)} data-testid="primary">{primary.label}</button>
    {:else}
      <button class="primary grow" disabled data-testid="primary">Opponent's move…</button>
    {/if}
  </footer>

  {#if toast}<div class="toast" role="status">{toast}</div>{/if}
</div>

{#if sheet?.kind === 'card' && sheetCard}
  {@const o = sheetCard}
  {@const opts = optionsFor(o.id)}
  <Sheet title={o.def.name} onClose={() => (sheet = null)}>
    <div class="detail">
      <CardTile def={o.def} tapped={false} {showImages} power={o.def.type === 'creature' ? creatureStats(gs, o)[0] : undefined} />
      <div class="grow small">
        <div class="dim">{o.def.typeLine ?? o.def.type} · {costText(o.def.cost)}</div>
        {#each rulesSummary(o.def) as line}<div>{line}</div>{/each}
        {#if o.def.flagged}<div class="warn small">⚠ Not fully implemented: {o.def.flagged.slice(0, 160)}</div>{/if}
      </div>
    </div>
    {#each opts as a}
      <button class="primary" onclick={() => act(a)}>{optionLabel(a)}</button>
    {/each}
    {#if opts.length === 0 && myTurn}<p class="dim small">Nothing to do with this card right now.</p>{/if}
  </Sheet>
{:else if sheet?.kind === 'attackAll'}
  <Sheet title="Attack with everything" onClose={() => (sheet = null)}>
    {#each attackTargets as t}
      <button class="primary" onclick={() => attackAll(t)}>Attack {names[t]} ({(gs.players[t] as Player).life} life)</button>
    {/each}
  </Sheet>
{:else if sheet?.kind === 'log'}
  <Sheet title="Game log" onClose={() => (sheet = null)}>
    <div class="log small">{#each gs.log.slice(-80) as line}<div>{line}</div>{/each}</div>
  </Sheet>
{:else if sheet?.kind === 'zone' && sheet.zone !== undefined}
  <Sheet title={`${names[sheet.zone]} · graveyard & exile`} onClose={() => (sheet = null)}>
    <h3 class="small dim">Graveyard</h3>
    <div class="lane wrap">{#each zoneCards(sheet.zone, 'graveyard') as o (o.id)}<CardTile def={o.def} size="sm" {showImages} onclick={() => tapCard(o.id)} />{/each}</div>
    <h3 class="small dim">Exile</h3>
    <div class="lane wrap">{#each zoneCards(sheet.zone, 'exile') as o (o.id)}<CardTile def={o.def} size="sm" {showImages} onclick={() => tapCard(o.id)} />{/each}</div>
  </Sheet>
{:else if sheet?.kind === 'menu'}
  <Sheet title="Menu" onClose={() => (sheet = null)}>
    <div class="row">
      {#each ['normal', 'fast', 'instant'] as const as sp}
        <button class="grow" class:primary={speed === sp} onclick={() => setSpeed(sp)}>{sp}</button>
      {/each}
    </div>
    <button onclick={toggleImages}>Card images: {showImages ? 'on' : 'off'}</button>
    <button onclick={() => shareLink()}>Share replay link</button>
    <button onclick={() => shareLink('bug report')}>Report a bug (copies replay link)</button>
    <button onclick={onExit}>{replay ? 'Close replay' : 'Leave game'}</button>
  </Sheet>
{/if}

<style>
  .game { height: 100%; width: 100%; overflow: hidden; display: flex; flex-direction: column; padding-top: env(safe-area-inset-top); }
  .game > * { min-width: 0; }
  .top { padding: 2px 6px; min-height: 40px; }
  .menu { min-width: 44px; padding: 0; }
  .opps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; padding: 0 6px; }
  .opp { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 4px 8px; min-height: 56px; overflow: hidden; text-align: left; }
  .opp.focus { border-color: var(--gold); }
  .opp.active { box-shadow: inset 0 0 0 1px var(--good); }
  .opp.out { opacity: 0.45; }
  .stats { display: flex; gap: 8px; align-items: baseline; }
  .life { color: var(--good); }
  .boardwrap { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 4px 6px 0; }
  .who { padding: 2px 0; }
  .who .chip { min-height: 28px; display: inline-flex; align-items: center; padding: 0 8px; }
  .board { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding: 4px 0; }
  .lane { display: flex; gap: 6px; flex-wrap: wrap; align-items: flex-start; }
  .lane.lands { gap: 4px; opacity: 0.9; }
  .stack { min-height: 44px; max-height: 76px; overflow: hidden; padding: 4px 10px; background: var(--panel); border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  .stack .item { padding: 1px 0; }
  .you { padding: 4px 6px 0; }
  .hand { display: flex; gap: 6px; overflow-x: auto; padding: 6px 2px 8px; }
  .hand .slot { flex: none; border-radius: 10px; }
  .hand .slot.can { box-shadow: 0 0 0 2px #e8c36a66; }
  .bar { display: flex; gap: 8px; padding: 6px 8px calc(8px + env(safe-area-inset-bottom)); align-items: center; }
  .bar button { min-height: 48px; }
  .bar input { flex: 1; padding: 0; }
  .toast { position: fixed; left: 50%; transform: translateX(-50%); bottom: 84px; background: var(--panel2); border: 1px solid var(--line); padding: 8px 12px; border-radius: 10px; z-index: 30; max-width: 90%; }
  .detail { display: flex; gap: 10px; }
  .log div { padding: 2px 0; border-bottom: 1px solid var(--line); }
  .wrap { flex-wrap: wrap; }
  .warn { color: var(--warn); }
</style>

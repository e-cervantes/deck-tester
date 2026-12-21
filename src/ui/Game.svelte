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

  const attackingIds = $derived(new Set((gs.combat?.attackers ?? []).map((a) => a.id)));
  const sheetCard = $derived(sheet?.kind === 'card' && sheet.id !== undefined ? obj(sheet.id) : null);

  const PHASES = [
    { k: 'main1', label: 'Main' },
    { k: 'attackers', label: 'Attack' },
    { k: 'blockers', label: 'Block' },
    { k: 'main2', label: 'Main 2' },
  ] as const;
  const oppSeats = $derived(gs.players.filter((p) => p.id !== HUMAN));
  const myBoard = $derived.by(() => {
    const all = me.battlefield.map(obj);
    return {
      creatures: all.filter((o) => o.def.type === 'creature'),
      lands: all.filter((o) => o.def.type === 'land'),
      other: all.filter((o) => o.def.type !== 'creature' && o.def.type !== 'land'),
    };
  });
  const oppBoard = $derived.by(() => {
    const all = (gs.players[focus === HUMAN ? 1 : focus] as Player).battlefield.map(obj);
    return {
      creatures: all.filter((o) => o.def.type === 'creature'),
      lands: all.filter((o) => o.def.type === 'land'),
      other: all.filter((o) => o.def.type !== 'creature' && o.def.type !== 'land'),
    };
  });
  const oppId = $derived(focus === HUMAN ? 1 : focus);

  /** Tapping a card in hand plays a land straight away when that is the only thing it can do. */
  function tapHand(id: number) {
    const opts = optionsFor(id);
    if (opts.length === 1 && opts[0]!.type === 'PlayLand') act(opts[0]!);
    else tapCard(id);
  }
</script>

<div class="game" data-testid="game">
  <header class="topbar">
    <button class="ghost icon" aria-label="Menu" onclick={() => (sheet = { kind: 'menu' })}>☰</button>
    <div class="phases" aria-label="Turn phase">
      <span class="turn">T{gs.turn} · {names[gs.active]}</span>
      {#each PHASES as ph}
        <span class="pip" class:on={gs.step === ph.k && gs.stack.length === 0} class:mine={gs.active === HUMAN}>{ph.label}</span>
      {/each}
      {#if gs.stack.length}<span class="pip on stackpip">Stack</span>{/if}
      <span class="lastlog dim ellipsis">{lastLog[lastLog.length - 1] ?? ''}</span>
    </div>
    <button class="ghost icon" onclick={() => (sheet = { kind: 'log' })} aria-label="Log">📜</button>
  </header>

  <section class="opps">
    {#each oppSeats as p (p.id)}
      <button class="plate" class:focus={oppId === p.id && focus !== HUMAN} class:active={gs.active === p.id} class:out={p.eliminated} onclick={() => (focus = p.id)} data-testid={`opp-${p.id}`}>
        <span class="avatar" style:--ring={`var(--${p.identity.length === 1 ? p.identity[0] : 'gold'})`}>{p.life}</span>
        <span class="info">
          <b class="ellipsis">{names[p.id]}</b>
          <span class="dim ellipsis">{deckNames[p.id]}</span>
          <span class="dim counts">✋{p.hand.length} 📚{p.library.length} ⚔{p.battlefield.filter((id) => obj(id).def.type === 'creature').length}</span>
        </span>
        {#if p.monarch}<span class="crown" title="Monarch">♛</span>{/if}
        {#if p.eliminated}<span class="chip warn">out</span>{/if}
      </button>
    {/each}
  </section>

  <section class="field" data-testid="board">
    <div class="half opp-half" aria-label="Opponent battlefield">
      <div class="lane main">
        {#each oppBoard.creatures as o (o.id)}
          <CardTile def={o.def} tapped={o.tapped} sick={o.summoningSick} counters={o.counters} damage={o.damage}
            power={creatureStats(gs, o)[0]} toughness={creatureStats(gs, o)[1]} attacking={attackingIds.has(o.id)}
            size="sm" {showImages} onclick={() => tapCard(o.id)} />
        {/each}
        {#each oppBoard.other as o (o.id)}<CardTile def={o.def} tapped={o.tapped} size="xs" {showImages} onclick={() => tapCard(o.id)} />{/each}
        {#if oppBoard.creatures.length + oppBoard.other.length === 0}<span class="dim small">No permanents</span>{/if}
      </div>
      <div class="lands">
        {#each oppBoard.lands as o (o.id)}<span class="land"><CardTile def={o.def} tapped={o.tapped} size="xs" {showImages} onclick={() => tapCard(o.id)} /></span>{/each}
      </div>
      <button class="zones" onclick={() => (sheet = { kind: 'zone', zone: oppId })}>Gy {(gs.players[oppId] as Player).graveyard.length}</button>
    </div>

    <div class="half my-half" aria-label="Your battlefield">
      <div class="lane main">
        {#each myBoard.creatures as o (o.id)}
          <CardTile def={o.def} tapped={o.tapped} sick={o.summoningSick} counters={o.counters} damage={o.damage}
            power={creatureStats(gs, o)[0]} toughness={creatureStats(gs, o)[1]} attacking={attackingIds.has(o.id)}
            size="md" {showImages} onclick={() => tapCard(o.id)} />
        {/each}
        {#each myBoard.other as o (o.id)}<CardTile def={o.def} tapped={o.tapped} size="sm" {showImages} onclick={() => tapCard(o.id)} />{/each}
        {#if myBoard.creatures.length + myBoard.other.length === 0}<span class="dim small">No permanents</span>{/if}
      </div>
      <div class="lands">
        {#each myBoard.lands as o (o.id)}<span class="land"><CardTile def={o.def} tapped={o.tapped} size="xs" {showImages} onclick={() => tapCard(o.id)} /></span>{/each}
      </div>
    </div>

    {#if gs.stack.length}
      <aside class="stackbox" data-testid="stack">
        <div class="small dim">Stack</div>
        {#each [...gs.stack].reverse() as item (item.id)}
          <div class="item"><b>{item.sourceName}</b> <span class="dim">{names[item.controller]}</span>{#if item.target} → {targetLabel(gs, names, item.target)}{/if}</div>
        {/each}
      </aside>
    {/if}
  </section>

  <section class="me">
    <button class="avatar me-avatar" data-testid="my-life" onclick={() => (focus = HUMAN)} aria-label="Your life">
      <b>{me.life}</b><small>You{#if me.monarch} ♛{/if}</small>
    </button>
    {#each Object.entries(me.commanderDamage) as [id, n]}
      <span class="chip warn cmdr">⚔ {n}/21 {obj(Number(id)).def.name.split(',')[0]}</span>
    {/each}
    <div class="hand" data-testid="hand">
      {#each me.command as id (id)}
        <span class="slot cmd"><CardTile def={obj(id).def} selected size="md" {showImages} onclick={() => tapCard(id)} /></span>
      {/each}
      {#each me.hand as id (id)}
        {@const can = legal.some((a) => (a.type === 'PlayLand' || a.type === 'Cast') && a.id === id)}
        <span class="slot" class:can><CardTile def={obj(id).def} size="md" {showImages} onclick={() => tapHand(id)} /></span>
      {/each}
      {#if me.hand.length + me.command.length === 0}<span class="dim small">Empty hand</span>{/if}
    </div>
    <button class="ghost libcount" onclick={() => (sheet = { kind: 'zone', zone: HUMAN })} aria-label="Your graveyard and exile">📚{me.library.length}<br />Gy {me.graveyard.length}</button>
  </section>

  <footer class="actions">
    {#if replay}
      <input type="range" min="0" max={session.actions.length} value={step} oninput={(e) => seek(Number(e.currentTarget.value))} aria-label="Replay position" />
      <button onclick={onExit}>Close</button>
    {:else if gs.status !== 'playing'}
      <b class="result">{winnerText}</b>
      <button onclick={() => shareLink()}>Replay link</button>
      <button class="primary" onclick={onExit}>New game</button>
    {:else if myTurn && primary}
      {#if gs.step === 'attackers' && attackAvailable.length}
        <button class="secondary" onclick={() => (sheet = { kind: 'attackAll' })}>All attack</button>
      {/if}
      <button class="primary orb" onclick={() => act(primary.a)} data-testid="primary">{primary.label}</button>
    {:else}
      <button class="primary orb" disabled data-testid="primary">Opponent…</button>
    {/if}
  </footer>

  {#if toast}<div class="toast" role="status">{toast}</div>{/if}

  <div class="rotate" role="note">
    <span class="phone">📱</span>
    <b>Rotate your phone</b>
    <span class="dim small">Deck Tester plays in landscape.</span>
  </div>
</div>

{#if sheet?.kind === 'card' && sheetCard}
  {@const o = sheetCard}
  {@const opts = optionsFor(o.id)}
  <Sheet title={o.def.name} onClose={() => (sheet = null)}>
    <div class="detail">
      <CardTile def={o.def} tapped={false} size="md" {showImages} power={o.def.type === 'creature' ? creatureStats(gs, o)[0] : undefined} />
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
  /* Landscape-first, Arena-like table: opponents on top, their board, your board, your hand along the bottom,
     and the big action button on the right. */
  .game {
    --edge: max(8px, env(safe-area-inset-left));
    position: relative; height: 100%; width: 100%; overflow: hidden;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 104px;
    grid-template-rows: 30px 50px minmax(0, 1fr) 96px;
    grid-template-areas: 'top top' 'opps opps' 'field actions' 'me actions';
    background: radial-gradient(120% 90% at 50% 0%, #1c2b46 0%, #0d1424 55%, #080c16 100%);
  }
  .game > * { min-width: 0; min-height: 0; }
  .topbar { grid-area: top; display: flex; align-items: center; gap: 6px; padding: 0 var(--edge); background: #070b14cc; border-bottom: 1px solid #ffffff14; }
  .icon { min-height: 28px; min-width: 36px; padding: 0; border: 0; }
  .phases { flex: 1; display: flex; align-items: center; justify-content: center; gap: 4px; overflow: hidden; }
  .turn { font-size: 11px; color: var(--dim); margin-right: 8px; white-space: nowrap; }
  .pip { font-size: 10px; padding: 2px 8px; border-radius: 99px; background: #ffffff0d; color: var(--dim); white-space: nowrap; }
  .pip.on { background: linear-gradient(#f3d27a, #c9902e); color: #1b1608; font-weight: 700; }
  .pip.on:not(.mine) { background: linear-gradient(#e8806a, #b34a38); color: #fff; }
  .pip.stackpip { background: linear-gradient(#7fb2f0, #3a6ea8); color: #fff; }

  .opps { grid-area: opps; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; padding: 4px var(--edge) 2px; }
  .plate { display: flex; align-items: center; gap: 8px; padding: 2px 8px 2px 4px; min-height: 0; height: 100%; border-radius: 28px; background: #0d1626e6; overflow: hidden; text-align: left; position: relative; }
  .plate.focus { border-color: var(--gold); box-shadow: 0 0 10px #e8c36a55; }
  .plate.active:not(.focus) { border-color: var(--good); }
  .plate.out { opacity: 0.4; }
  .avatar { flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 16px; color: #fff; background: radial-gradient(circle at 35% 30%, #35496e, #131b2c); border: 3px solid var(--ring, var(--gold)); }
  .info { display: flex; flex-direction: column; min-width: 0; font-size: 11px; line-height: 1.2; }
  .counts { font-size: 10px; }
  .crown { position: absolute; right: 8px; top: 2px; color: var(--gold); }

  .field { grid-area: field; position: relative; display: grid; grid-template-rows: minmax(0, 0.8fr) minmax(0, 1fr); gap: 2px; padding: 2px var(--edge); }
  .half { position: relative; display: flex; flex-direction: row; align-items: stretch; gap: 8px; min-height: 0; overflow: hidden; padding: 3px 4px; border-radius: 12px; }
  .opp-half { background: linear-gradient(#ffffff06, transparent); }
  .my-half { background: linear-gradient(transparent, #4fa3d114); border-top: 1px solid #ffffff10; }
  .lane { display: flex; gap: 5px; align-items: center; min-height: 0; }
  .lane.main { flex: 1; min-width: 0; flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
  .lane.main::-webkit-scrollbar { display: none; }
  .lane.wrap { flex-wrap: wrap; overflow: visible; }
  /* Lands stack up like Arena: a small overlapping pile on the right of each side. */
  .lands { flex: none; width: 150px; justify-content: flex-end; display: flex; flex-wrap: wrap; align-content: flex-start; padding-top: 2px; overflow: hidden; }
  .land { margin-right: -6px; margin-bottom: -24px; }
  .zones { position: absolute; left: 4px; bottom: 3px; min-height: 22px; font-size: 10px; padding: 0 8px; border-radius: 99px; z-index: 2; }
  .lastlog { font-size: 10px; max-width: 240px; margin-left: 8px; }
  .stackbox { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(300px, 55%); max-height: 78%; overflow: hidden; padding: 6px 10px; border-radius: 12px; background: #0b1424f2; border: 1px solid #5d89c4; box-shadow: 0 6px 24px #000a; z-index: 3; font-size: 12px; }
  .stackbox .item { padding: 2px 0; border-top: 1px solid #ffffff14; }
  .stackbox.ghostbox { top: auto; bottom: 2px; transform: translateX(-50%); background: transparent; border: 0; box-shadow: none; pointer-events: none; text-align: center; }

  .me { grid-area: me; position: relative; display: flex; align-items: flex-end; gap: 6px; padding: 0 0 0 var(--edge); overflow: hidden; }
  .me-avatar { position: absolute; left: var(--edge); top: 2px; z-index: 4; flex-direction: column; width: 54px; height: 54px; min-height: 0; padding: 0; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #3d5b88, #121a2b); border: 3px solid var(--gold); display: flex; align-items: center; justify-content: center; line-height: 1; }
  .me-avatar b { font-size: 19px; color: var(--good); }
  .me-avatar small { font-size: 9px; color: var(--dim); }
  .cmdr { position: absolute; left: calc(var(--edge) + 60px); top: 4px; z-index: 4; }
  .hand { flex: 1; display: flex; justify-content: center; align-items: flex-end; padding: 0 12px 0 70px; height: 100%; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
  .hand::-webkit-scrollbar { display: none; }
  .slot { flex: none; margin-left: -8px; margin-bottom: -22px; transition: transform 0.12s, margin-bottom 0.12s; border-radius: 8px; }
  .slot:first-child { margin-left: 0; }
  .slot.can { margin-bottom: -6px; box-shadow: 0 0 0 2px #7fe0ffaa, 0 0 14px #4cc3ff88; }
  .slot:active, .slot:hover { margin-bottom: -4px; z-index: 5; }
  .slot.cmd { box-shadow: 0 0 0 2px #e8c36aaa; }
  .libcount { flex: none; align-self: center; font-size: 10px; line-height: 1.3; min-height: 40px; padding: 0 6px; border: 0; color: var(--dim); }

  .actions { grid-area: actions; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 8px; padding: 6px max(8px, env(safe-area-inset-right)) 10px 4px; }
  .orb { width: 92px; height: 92px; border-radius: 50%; padding: 0; font-size: 13px; line-height: 1.15; border: 3px solid #f3d27a; background: radial-gradient(circle at 35% 25%, #ffe9a8, #d9a032 60%, #9a6a14); color: #241a05; box-shadow: 0 0 18px #e8c36a66, inset 0 -6px 12px #0003; white-space: normal; }
  .orb:disabled { background: radial-gradient(circle at 35% 25%, #4a5670, #232c40); border-color: #3a4560; color: var(--dim); box-shadow: none; }
  .secondary { min-height: 34px; padding: 0 12px; font-size: 12px; border-radius: 99px; }
  .actions input { width: 90px; padding: 0; }
  .result { font-size: 14px; text-align: center; }
  .actions button { min-height: 40px; }
  .actions .orb { min-height: 92px; }
  .toast { position: absolute; left: 40%; transform: translateX(-50%); bottom: 100px; background: var(--panel2); border: 1px solid var(--line); padding: 8px 12px; border-radius: 10px; z-index: 30; max-width: 70%; }
  .detail { display: flex; gap: 10px; }
  .log div { padding: 2px 0; border-bottom: 1px solid var(--line); }
  .wrap { flex-wrap: wrap; }
  .warn { color: var(--warn); }
  .rotate { display: none; }
  @media (orientation: portrait) and (max-width: 760px) {
    .rotate { position: absolute; inset: 0; z-index: 50; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; background: #080c16f5; text-align: center; padding: 24px; }
    .phone { font-size: 52px; transform: rotate(90deg); }
  }
  @media (max-height: 340px) {
    .game { grid-template-rows: 26px 44px minmax(0, 1fr) 84px; }
  }
</style>

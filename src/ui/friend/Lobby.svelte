<script lang="ts">
  import { deckCoverage, type DeckEntry } from '../../data/library';
  import CommanderArt from '../CommanderArt.svelte';
  import DeckPicker from '../DeckPicker.svelte';
  import type { Library } from '../data';
  import type { FriendLink, Player } from './link';

  /** Both players see both decks here, may change their own, and the host starts the game. */
  let { link, tick, me, lib, onDeck, onStart, onReconnect, onClose }: {
    link: FriendLink;
    tick: number;
    me: Player;
    lib: Library;
    onDeck: (id: string) => void;
    onStart: () => void;
    onReconnect: () => void;
    onClose: () => void;
  } = $props();

  let picking = $state(false);
  const now = $derived((void tick, { peer: link.peer, here: link.peerInLobby, connected: link.connected, left: link.left }));
  const hosting = $derived(link.seat === 0);
  const them = $derived(now.peer?.name || 'Your friend');
  const cover = (d: DeckEntry) => deckCoverage(d, lib.cards);
</script>

{#snippet seat(p: Player, mine: boolean)}
  {const c = $derived(cover(p.deck))}
  <section class="card" data-testid={mine ? 'lobby-me' : 'lobby-friend'}>
    <CommanderArt id={lib.cards[p.deck.commanders[0] ?? '']?.scryfallId} identity={p.deck.identity} />
    <div class="info">
      <span class="label">{mine ? 'You' : p.name}</span>
      <b class="display">{p.deck.name}</b>
      <span class="small">{p.deck.commanders.join(' and ')}</span>
      {#if !c.fully}<span class="chip warn">{Math.round((100 * c.supported) / c.total)}% · {c.unsupported.length} card{c.unsupported.length === 1 ? '' : 's'} not finished: they play as plain cards</span>{/if}
    </div>
    {#if mine}<button class="change small" onclick={() => (picking = true)}>Change ›</button>{/if}
  </section>
{/snippet}

<div class="lobby" data-testid="lobby">
  <header class="row">
    <h2 class="grow display">Commander 1v1</h2>
    <button class="ghost" onclick={onClose} aria-label="Leave the lobby">✕</button>
  </header>
  {@render seat(me, true)}
  <b class="vs display">vs</b>
  {#if now.peer}{@render seat(now.peer, false)}{:else}<p class="dim">Waiting for your friend's deck…</p>{/if}

  {#if !now.connected}
    <p role="alert">{now.left ? `${them} left.` : `Not connected to ${them}.`}</p>
    <button class="primary big" onclick={onReconnect}>Connect again</button>
  {:else if hosting}
    <button class="primary gilded display big" disabled={!now.peer || !now.here} onclick={onStart}>{now.here ? 'Start game' : `Waiting for ${them}`}</button>
  {:else}
    <p class="dim" role="status">{now.here ? `Waiting for ${them} to start the game` : `Waiting for ${them}`}</p>
  {/if}
</div>

{#if picking}
  <DeckPicker {lib} title="Your deck" selected={me.deck.id} onPick={(id) => ((picking = false), onDeck(id))} onClose={() => (picking = false)} />
{/if}

<style>
  .lobby {
    max-width: 560px; min-height: 100%; box-sizing: border-box; margin: 0 auto; display: flex; flex-direction: column; gap: 10px;
    padding: 10px max(14px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
  }
  h2 { font-size: 20px; margin: 0; }
  p { text-align: center; margin: 4px 0; }
  .card { position: relative; overflow: hidden; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); }
  .info {
    position: relative; display: flex; flex-direction: column; justify-content: end; align-items: start; gap: 4px;
    min-height: clamp(120px, 24svh, 190px); padding: 14px; text-shadow: 0 1px 4px #000; background: linear-gradient(8deg, #080b13 5%, #080b13cc 42%, transparent 80%);
  }
  .info b { font-size: 20px; }
  .label { color: var(--gold); font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .change { position: absolute; top: 8px; right: 8px; background: #070915cf; color: #ffe0a3; }
  .vs { text-align: center; color: var(--gold); }
  .big { min-height: 54px; margin-top: auto; }
</style>

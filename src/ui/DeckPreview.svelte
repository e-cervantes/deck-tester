<script lang="ts">
  import { onMount } from 'svelte';
  import type { DeckEntry, CardLibrary } from '../data/library';
  import { deckStats } from './collection';
  import Identity from './Identity.svelte';

  let { deck, cards, locked, onPick, onClose }: {
    deck: DeckEntry; cards: CardLibrary; locked: boolean;
    onPick: (id: string) => void; onClose: () => void;
  } = $props();
  const stats = $derived(deckStats(deck, cards));
  const max = $derived(Math.max(1, ...stats.curve));
  let dialog: HTMLDialogElement;
  onMount(() => dialog.showModal());
</script>

<dialog bind:this={dialog} aria-label="Deck details" oncancel={onClose}>
  <div class="row">
    <Identity identity={deck.identity} />
    <span class="dim grow small">{deck.code}</span>
    <button aria-label="Close details" onclick={onClose}>✕</button>
  </div>
  <h2 class="display">{deck.name}</h2>
  <p class="dim">{deck.commanders.join(' · ')}</p>
  <div class="counts">
    <span><b>{stats.lands}</b>Lands</span>
    <span><b>{stats.creatures}</b>Creatures</span>
    <span><b>{stats.other}</b>Other</span>
  </div>
  <h3>Mana curve</h3>
  <div class="curve">
    {#each stats.curve as n, i}
      <div aria-label={`${i === 7 ? '7+' : i} mana, ${n} cards`}>
        {n}
        <span style:height={`${n / max * 74}px`}></span>
        <b>{i === 7 ? '7+' : i}</b>
      </div>
    {/each}
  </div>
  <p class="dim small">Nonland cards in the starting library. X counts as zero.</p>
  {#if stats.missing}<p class="small">Includes stand-ins for missing cards.</p>{/if}
  <button class="primary" disabled={locked} onclick={() => onPick(deck.id)}>Choose deck</button>
</dialog>

<style>
  dialog { width: min(92vw, 390px); max-height: 94dvh; color: var(--text); background: var(--panel); border: 1px solid #d4af6266; border-radius: 16px; }
  dialog::backdrop { background: #070a10cd; }
  h2 { font-size: 21px; margin-top: 8px; }
  h3 { font-size: 14px; }
  p { margin: 6px 0 16px; }
  .counts, .curve { display: flex; justify-content: space-around; text-align: center; font-size: 12px; }
  .counts { padding: 12px 0; margin-bottom: 20px; background: var(--panel2); border-radius: 10px; }
  .counts b { display: block; color: var(--gold); font-size: 22px; }
  .curve { align-items: end; margin-top: 12px; }
  .curve span { display: block; width: 18px; background: linear-gradient(#fde3a2, #a27b43); margin: 5px auto; border-radius: 4px 4px 0 0; }
  .curve b { color: var(--dim); }
  .primary { width: 100%; }
</style>

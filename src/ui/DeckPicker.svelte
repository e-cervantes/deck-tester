<script lang="ts">
  import { deckCoverage, FOCUS_DECK_IDS, isLocked, type DeckEntry } from '../data/library';
  import CommanderArt from './CommanderArt.svelte';
  import Identity from './Identity.svelte';
  import type { Library } from './data';

  /** Full-screen deck chooser: fully supported precons, precons not yet fully supported, and practice decks, with search. */
  interface Props {
    lib: Library;
    title: string;
    selected: string;
    onPick: (id: string) => void;
    onClose: () => void;
  }
  let { lib, title, selected, onPick, onClose }: Props = $props();

  const coverage = new Map<string, ReturnType<typeof deckCoverage>>();
  const cov = (d: DeckEntry) => {
    let c = coverage.get(d.id);
    if (!c) coverage.set(d.id, (c = deckCoverage(d, lib.cards)));
    return c;
  };
  type Tab = 'full' | 'partial' | 'practice';
  const tabOf = (d: DeckEntry | undefined): Tab => (!d || d.kind === 'practice' || d.id.startsWith('custom-') ? 'practice' : cov(d).fully ? 'full' : 'partial');
  // The picker opens on the tab of the deck already chosen for this seat.
  const startTab = (): Tab => (selected.startsWith('custom-') ? 'practice' : tabOf(lib.decks.find((d) => d.id === selected)));
  let tab = $state<Tab>(startTab());
  let query = $state('');
  const fullCount = $derived(lib.decks.filter((d) => d.kind === 'precon' && cov(d).fully).length);
  const locked = (d: DeckEntry) => isLocked(d, lib.decks, lib.cards);
  let grid = $state(localStorage.getItem('deck-tester:view') !== 'list');
  function toggleView() {
    grid = !grid;
    localStorage.setItem('deck-tester:view', grid ? 'grid' : 'list');
  }

  const matches = (d: DeckEntry) => {
    const q = query.trim().toLowerCase();
    return !q || d.name.toLowerCase().includes(q) || d.commanders.join(' ').toLowerCase().includes(q) || d.code.toLowerCase() === q;
  };
  // Fully supported precons: Foundations Commander first. Not yet supported: closest to done first.
  const featured = $derived(tab === 'full' ? lib.decks.filter((d) => FOCUS_DECK_IDS.includes(d.id) && d.kind === 'precon' && cov(d).fully && matches(d)) : []);
  const rest = $derived.by(() => {
    const list = lib.decks.filter((d) => tabOf(d) === tab && !(tab === 'full' && FOCUS_DECK_IDS.includes(d.id))).filter(matches);
    if (tab === 'partial') list.sort((a, b) => cov(b).supported / cov(b).total - cov(a).supported / cov(a).total);
    return list.slice(0, 200);
  });

  $effect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
</script>

{#snippet item(d: DeckEntry)}
  {@const c = cov(d)}
  {@const lk = locked(d)}
  <li>
    <button class="deck" class:chosen={selected === d.id} class:locked={lk} disabled={lk} onclick={() => onPick(d.id)}>
      {#if grid}
        <span class="banner"><CommanderArt id={lib.cards[d.commanders[0] ?? '']?.scryfallId} identity={d.identity} lazy /></span>
      {/if}
      <span class="grow">
        <b class="ellipsis" style="display:block">{lk ? '🔒 ' : ''}{d.name.replace(/^Practice: /, '')}</b>
        <span class="small dim ellipsis" style="display:block">{d.commanders[0]} · {d.code}</span>
      </span>
      <Identity identity={d.identity} />
      {#if lk}<span class="chip">locked</span>
      {:else if c.fully}<span class="chip good">✓ supported</span>
      {:else}<span class="chip warn">{Math.round((100 * c.supported) / c.total)}%</span>{/if}
    </button>
  </li>
{/snippet}

<div class="picker" role="dialog" aria-label={title} data-testid="deck-picker">
  <header class="row">
    <h2 class="grow ellipsis display">{title}</h2>
    <button onclick={toggleView}>{grid ? 'List view' : 'Grid view'}</button>
    <button class="ghost" onclick={onClose} aria-label="Close deck list">✕</button>
  </header>
  <div class="row tabs">
    <button class="grow" class:primary={tab === 'full'} onclick={() => (tab = 'full')} data-testid="tab-full">✓ 100% ({fullCount})</button>
    <button class="grow" class:primary={tab === 'partial'} onclick={() => (tab = 'partial')} data-testid="tab-partial">Not yet</button>
    <button class="grow" class:primary={tab === 'practice'} onclick={() => (tab = 'practice')} data-testid="tab-practice">Practice</button>
  </div>
  <input type="search" placeholder="Search deck or commander" bind:value={query} />
  <ul class="decks" class:grid>
    {#if featured.length}
      <li class="group">Foundations Commander</li>
      {#each featured as d (d.id)}{@render item(d)}{/each}
      {#if rest.length}<li class="group">More fully supported precons</li>{/if}
    {/if}
    {#if tab === 'partial' && rest.length}<li class="group">Closest to done first · missing cards play as plain bodies</li>{/if}
    {#each rest as d (d.id)}{@render item(d)}{/each}
    {#if featured.length + rest.length === 0}<li class="dim">No decks match.</li>{/if}
  </ul>
  <p class="small dim legend">✓ every non-basic card's rules are implemented. A percentage is the share implemented; the rest play as plain creatures or do nothing (⚠ in game).</p>
</div>

<style>
  .picker {
    position: fixed; inset: 0; z-index: 30; display: flex; flex-direction: column; gap: 8px; background: var(--bg, #12141a);
    padding: max(10px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
    max-width: 640px; margin: 0 auto; animation: up 0.18s ease-out;
  }
  h2 { font-size: 18px; margin: 0; }
  .tabs button { padding: 0 6px; }
  .decks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; overflow-y: auto; flex: 1; min-height: 0; }
  .decks.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; gap: 10px; }
  .grid .group { grid-column: 1 / -1; }
  .grid .deck { display: grid; grid-template-columns: 1fr auto; gap: 7px 0; padding: 0 8px 9px; overflow: hidden; }
  .grid .grow, .banner { grid-column: 1 / -1; }
  .banner { position: relative; margin: 0 -8px; aspect-ratio: 1.85; }
  .grid .chip { font-size: 10px; padding-inline: 5px; }
  .grid .deck.chosen { outline: 2px solid var(--gold); outline-offset: -2px; }
  .group { font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--dim, #9aa6bd); padding: 6px 2px 0; }
  .deck { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; padding: 6px 10px; min-height: 52px; white-space: nowrap; }
  .deck .grow { min-width: 0; }
  .deck.chosen { border-color: var(--gold); box-shadow: 0 0 0 1px var(--gold); }
  .deck.locked { opacity: 0.5; }
  .legend { margin: 0; }
  @media (prefers-reduced-motion: reduce) { .picker { animation: none; } }
  @keyframes up { from { transform: translateY(24px); } }
</style>

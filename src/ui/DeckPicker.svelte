<script lang="ts">
  import { deckCoverage, FOCUS_DECK_IDS, isLocked, type DeckEntry } from '../data/library';
  import { COLORS, type Color } from '../engine';
  import { savedIds } from './collection';
  import CommanderArt from './CommanderArt.svelte';
  import Identity from './Identity.svelte';
  import type { Library } from './data';

  /** Full-screen deck chooser: fully supported precons, precons not yet fully supported, and custom decks, with search. */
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
  let shelf = $state('all');
  let colors = $state<Color[]>([]);
  let favorites = $state(savedIds('favorites'));
  const recent = savedIds('recent');
  let preview = $state.raw<DeckEntry | null>(null);

  function favorite(id: string) {
    favorites = favorites.includes(id) ? favorites.filter((key) => key !== id) : [id, ...favorites];
    try { localStorage.setItem('deck-tester:favorites', JSON.stringify(favorites)); } catch { /* Keep in memory. */ }
  }
  const fullCount = $derived(lib.decks.filter((d) => d.kind === 'precon' && cov(d).fully).length);
  const locked = (d: DeckEntry) => isLocked(d, lib.decks, lib.cards);
  let grid = $state(localStorage.getItem('deck-tester:view') !== 'list');
  function toggleView() {
    grid = !grid;
    localStorage.setItem('deck-tester:view', grid ? 'grid' : 'list');
  }

  const matches = (d: DeckEntry) => {
    if (!colors.every((color) => d.identity.includes(color))) return false;
    const q = query.trim().toLowerCase();
    return !q || d.name.toLowerCase().includes(q) || d.commanders.join(' ').toLowerCase().includes(q) || d.code.toLowerCase() === q;
  };
  // Fully supported precons: Foundations Commander first. Not yet supported: closest to done first.
  const featured = $derived(shelf === 'all' && tab === 'full' ? lib.decks.filter((d) => FOCUS_DECK_IDS.includes(d.id) && d.kind === 'precon' && cov(d).fully && matches(d)) : []);
  const rest = $derived.by(() => {
    if (shelf !== 'all') {
      const ids = shelf === 'favorites' ? favorites : recent;
      return ids.map((id) => lib.decks.find((d) => d.id === id)).filter((d): d is DeckEntry => !!d && matches(d));
    }
    const list = lib.decks.filter((d) => tabOf(d) === tab && !(tab === 'full' && FOCUS_DECK_IDS.includes(d.id))).filter(matches);
    if (tab === 'partial') list.sort((a, b) => cov(b).supported / cov(b).total - cov(a).supported / cov(a).total);
    return list.slice(0, 200);
  });

  $effect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !preview && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
</script>

{#snippet item(d: DeckEntry)}
  {@const c = cov(d)}
  {@const lk = locked(d)}
  <li class="entry">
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
    <button class="star" aria-label={`Favorite ${d.name}`} aria-pressed={favorites.includes(d.id)}
      onclick={() => favorite(d.id)}>{favorites.includes(d.id) ? '★' : '☆'}</button>
    <button class="details" aria-label={`Details for ${d.name}`} onclick={() => (preview = d)}>ⓘ</button>
  </li>
{/snippet}

<div class="picker" role="dialog" aria-label={title} data-testid="deck-picker">
  <header class="row">
    <h2 class="grow ellipsis display">{title}</h2>
    <button onclick={toggleView}>{grid ? 'List view' : 'Grid view'}</button>
    <button class="ghost" onclick={onClose} aria-label="Close deck list">✕</button>
  </header>
  <div class="row filters">
    <select aria-label="Collection" bind:value={shelf}>
      <option value="all">All decks</option>
      <option value="favorites">Favorites</option>
      <option value="recent">Recent</option>
    </select>
    {#each COLORS as color}
      <button aria-label={`Includes ${color}`} aria-pressed={colors.includes(color)} style:--color={`var(--${color})`}
        onclick={() => (colors = colors.includes(color) ? colors.filter((c) => c !== color) : [...colors, color])}>{color}</button>
    {/each}
  </div>
  {#if shelf === 'all'}
    <div class="row tabs">
      <button class="grow" class:primary={tab === 'full'} onclick={() => (tab = 'full')} data-testid="tab-full">✓ 100% ({fullCount})</button>
      <button class="grow" class:primary={tab === 'partial'} onclick={() => (tab = 'partial')} data-testid="tab-partial">Not yet</button>
      <button class="grow" class:primary={tab === 'practice'} onclick={() => (tab = 'practice')} data-testid="tab-practice">My decks</button>
    </div>
  {/if}
  <input type="search" placeholder="Search deck or commander" bind:value={query} />
  <ul class="decks" class:grid>
    {#if featured.length}
      <li class="group">Foundations Commander</li>
      {#each featured as d (d.id)}{@render item(d)}{/each}
      {#if rest.length}<li class="group">More fully supported precons</li>{/if}
    {/if}
    {#if shelf === 'all' && tab === 'partial' && rest.length}<li class="group">Closest to done first · missing cards play as plain bodies</li>{/if}
    {#each rest as d (d.id)}{@render item(d)}{/each}
    {#if featured.length + rest.length === 0}<li class="dim empty">
      {#if shelf === 'favorites' && !favorites.length}Tap ☆ on a deck to save it here.
      {:else if shelf === 'recent' && !recent.length}Start a game to see your deck here.
      {:else if shelf === "all" && tab === "practice" && !query && !colors.length}Your custom decks will appear here.
      {:else}No decks match. <button onclick={() => { colors = []; query = ''; }}>Clear filters</button>{/if}
    </li>{/if}
  </ul>
  <p class="small dim legend">✓ every non-basic card's rules are implemented. A percentage is the share implemented; the rest play as plain creatures or do nothing (⚠ in game).</p>
</div>

{#if preview}
  {#await import('./DeckPreview.svelte') then module}
    <module.default deck={preview} cards={lib.cards} locked={locked(preview)} {onPick} onClose={() => (preview = null)} />
  {:catch}
    <p class="load-error" role="alert">Could not open deck details. <button onclick={() => (preview = null)}>Close</button></p>
  {/await}
{/if}

<style>
  .load-error { position: fixed; top: 40%; z-index: 40; background: var(--panel); padding: 12px; }
  .filters { gap: 3px; }
  .filters select { flex: 1; min-width: 0; padding: 0 3px; }
  .filters button { width: clamp(34px, 11vw, 44px); padding: 0; color: var(--color); font-weight: 700; }
  .filters button[aria-pressed=true] { background: var(--color); color: #090c14; box-shadow: inset 0 0 0 2px #fff9; }
  .entry { display: flex; position: relative; align-items: center; min-width: 0; }
  .entry button.deck { min-width: 0; }
  .decks:not(.grid) .entry .deck {
    display: grid; grid-template-columns: 1fr auto; gap: 4px; padding: 8px;
  }
  .decks:not(.grid) .deck .grow { grid-column: 1 / -1; }
  .entry .star, .entry .details { flex: none; width: 40px; padding: 0; border: 0; background: transparent; font-size: 22px; }
  .star[aria-pressed=true] { color: var(--gold); }
  .grid .star, .grid .details { position: absolute; top: 0; text-shadow: 0 1px 4px black; background: #070b13b8; }
  .grid .star { right: 0; border-radius: 0 10px 0 12px; }
  .grid .details { left: 0; border-radius: 10px 0 12px 0; }
  .empty { grid-column: 1 / -1; padding: 12px; }
  @media (max-height: 440px) {
    .picker { overflow-y: auto; }
    .picker .decks { min-height: 150px; }
  }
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
  @media (min-width: 1024px) and (min-height: 640px) {
    .picker { max-width: 1060px; padding: 28px 36px; gap: 14px; box-shadow: 0 0 0 100vw #04070dcc; }
    .decks.grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
    .grid .deck { font-size: 15px; }
    .filters { gap: 8px; }
    .filters select { max-width: 210px; }
  }
</style>

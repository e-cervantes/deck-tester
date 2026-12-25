<script lang="ts" module>
  export type ZoneView = { part: 'graveyard' | 'exile'; query: string; scroll: number };
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import type { GameObject, Player } from '../engine';
  import CardTile from './CardTile.svelte';
  import { zoneResults } from './table';

  let { initial, graveyard, exile, suspended, canSee, showImages, inspect }: {
    initial: ZoneView;
    graveyard: GameObject[];
    exile: GameObject[];
    suspended: Player['suspended'];
    canSee: (card: GameObject) => boolean;
    showImages: boolean;
    inspect: (id: number, view: ZoneView) => void;
  } = $props();

  let part = $state(untrack(() => initial.part));
  let query = $state(untrack(() => initial.query));
  let list: HTMLDivElement;
  const cards = $derived(part === 'graveyard' ? graveyard : exile);
  const results = $derived(zoneResults(cards, o => part === 'graveyard' || canSee(o), query));

  function note(o: GameObject) {
    if (part !== 'exile') return '';
    const timer = suspended?.find(c => c.id === o.id);
    return timer ? `Suspended · ${timer.time}` : o.faceDown !== undefined ? 'Face down' : o.foretold !== undefined ? 'Foretold' :
      o.rebound ? 'Rebound' : o.jailedBy !== undefined ? 'Jailed' : o.preparedBy !== undefined ? 'Prepared' : o.def.adventure && o.impulse ? 'Adventure' : '';
  }
</script>

<div class="zones">
  <div class="switcher" role="group" aria-label="Card zone">
    {#each (['graveyard', 'exile'] as const) as zone}
      <button aria-pressed={part === zone} onclick={() => {
        if (zone === part) return;
        part = zone;
        query = '';
        list.scrollTop = 0;
      }}>{zone === 'graveyard' ? 'Graveyard' : 'Exile'} <b>{zone === 'graveyard' ? graveyard.length : exile.length}</b></button>
    {/each}
  </div>
  <input type="search" aria-label="Search by name or type" placeholder="Search by name or type" bind:value={query}
    oninput={() => list.scrollTop = 0} />
  <div class="results" data-testid="zone-results" bind:this={list} {@attach el => { el.scrollTop = initial.scroll; }}>
    {#each results as card}
      {#if card}
        {const status = $derived(note(card))}
        <div class="entry">
          <div inert aria-hidden="true"><CardTile def={card.def} size="sm" {showImages} /></div>
          <button onclick={() => inspect(card.id, { part, query, scroll: list.scrollTop })}>
            <span><strong>{card.def.name}</strong>
              <small>{card.def.typeLine ?? card.def.type}</small>
              {#if status}<em>{status}</em>{/if}
            </span>
            <span aria-hidden="true">›</span>
          </button>
        </div>
      {:else}
        <div class="hidden"><span aria-hidden="true">✦</span> Face-down card</div>
      {/if}
    {:else}
      <p role="status">{cards.length ? 'No matching cards.' : part === 'graveyard' ? 'Graveyard is empty.' : 'Exile is empty.'}</p>
      {#if query}<button class="ghost" onclick={() => query = ''}>Clear search</button>{/if}
    {/each}
  </div>
</div>

<style>
  .zones { display: flex; flex-direction: column; min-height: 0; gap: 8px; }
  .switcher { display: flex; gap: 5px; }
  .switcher button { flex: 1; padding: 0 4px; font-weight: 650; font-size: 14px; }
  button[aria-pressed=true] { color: #ffe4a7; border-color: #dfb46a; background: linear-gradient(120deg, #4a3929, #2c2730); }
  b { margin-left: 4px; font-variant-numeric: tabular-nums; }
  input { font-size: 16px; background: #0c1320; }
  .results { overflow-y: auto; overscroll-behavior: contain; min-height: 86px; }
  .entry, .hidden { display: flex; align-items: center; position: relative; border-bottom: 1px solid var(--line); padding: 7px 2px; }
  .entry button { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 6px 0 12px; border: none; background: transparent; text-align: left; font-size: 15px; overflow-wrap: anywhere; }
  .entry button::after { content: ''; position: absolute; inset: 0; }
  button span:last-child { font-size: 22px; color: #dfbd80; }
  small, em { display: block; margin-top: 3px; color: #b6c5db; }
  em { color: #99e8fb; font: 600 12px system-ui; }
  .hidden, p { color: #b6c5db; }
  .hidden span { width: 45px; height: 63px; display: grid; place-items: center; background: #243650; border: 1px solid #bda375; border-radius: 6px; margin-right: 12px; }
</style>

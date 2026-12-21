<script lang="ts">
  import type { CardDef } from '../engine';
  import { costText } from './describe';
  import { images } from './images';

  interface Props {
    def: CardDef;
    tapped?: boolean;
    sick?: boolean;
    counters?: number;
    damage?: number;
    power?: number;
    toughness?: number;
    selected?: boolean;
    attacking?: boolean;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    showImages?: boolean;
    onclick?: () => void;
  }
  let { def, tapped = false, sick = false, counters = 0, damage = 0, power, toughness, selected = false, attacking = false, size = 'md', showImages = true, onclick }: Props = $props();

  let src = $state<string | null>(null);
  $effect(() => {
    src = null;
    const id = def.scryfallId;
    if (!showImages || !id) return;
    let live = true;
    images.get(id, 'small').then((u) => live && (src = u));
    return () => {
      live = false;
    };
  });

  const color = $derived.by(() => {
    if (def.type === 'land') return 'land';
    const cs = (['W', 'U', 'B', 'R', 'G'] as const).filter((c) => (def.cost[c] ?? 0) > 0);
    return cs.length > 1 ? 'multi' : (cs[0] ?? 'C');
  });
</script>

<button
  class="tile {size}"
  class:tapped
  class:sick
  class:selected
  class:attacking
  data-color={color}
  data-name={def.name}
  {onclick}
  aria-label={def.name}
>
  {#if src}
    <img {src} alt={def.name} draggable="false" />
  {:else}
    <span class="name">{def.name}</span>
    {#if def.type !== 'land'}<span class="cost">{costText(def.cost)}</span>{/if}
    <span class="type">{def.type}</span>
  {/if}
  {#if def.type === 'creature'}
    <span class="pt" class:hurt={damage > 0}>{power ?? def.power}/{(toughness ?? def.toughness) - damage}</span>
  {/if}
  {#if counters > 0}<span class="badge counters">+{counters}</span>{/if}
  {#if def.flagged}<span class="badge flag" title={def.flagged}>⚠</span>{/if}
</button>

<style>
  .tile { position: relative; flex: none; display: flex; flex-direction: column; justify-content: space-between; text-align: left; padding: 4px; overflow: hidden; border-radius: 8px; border: 2px solid var(--line); background: var(--panel); min-height: 0; transition: transform 0.15s; }
  .tile.lg { width: 140px; height: 196px; padding: 6px; }
  .tile.lg .name { font-size: 14px; }
  .tile.lg .pt { font-size: 15px; }
  .tile.md { width: 56px; height: 78px; }
  .tile.sm { width: 45px; height: 63px; padding: 3px; }
  .tile.xs { width: 34px; height: 47px; padding: 2px; border-width: 1px; border-radius: 5px; }
  .tile img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 6px; }
  .tile.tapped { transform: rotate(14deg) scale(0.92); opacity: 0.75; filter: saturate(0.6); }
  .tile.sick:not(.tapped) { opacity: 0.85; }
  .tile.selected { border-color: var(--gold); box-shadow: 0 0 0 2px var(--gold); }
  .tile.attacking { border-color: var(--bad); box-shadow: 0 0 0 2px var(--bad); }
  .tile[data-color='W'] { border-color: #c9c08c; } .tile[data-color='U'] { border-color: #3d79ad; }
  .tile[data-color='B'] { border-color: #6b5a7c; } .tile[data-color='R'] { border-color: #b4503c; }
  .tile[data-color='G'] { border-color: #438652; } .tile[data-color='multi'] { border-color: var(--gold); }
  .tile.selected, .tile.attacking { border-width: 2px; }
  .name { font-size: 10px; line-height: 1.1; font-weight: 600; z-index: 1; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .sm .name { font-size: 8px; -webkit-line-clamp: 2; line-clamp: 2; }
  .xs .name { font-size: 6px; -webkit-line-clamp: 3; line-clamp: 3; }
  .xs .pt { font-size: 8px; padding: 0 2px; }
  .cost { font-size: 9px; color: var(--gold); z-index: 1; }
  .type { font-size: 8px; color: var(--dim); text-transform: capitalize; z-index: 1; }
  .sm .cost, .sm .type, .xs .cost, .xs .type { display: none; }
  .pt { position: absolute; right: 2px; bottom: 2px; z-index: 2; font-size: 11px; font-weight: 700; padding: 0 4px; border-radius: 6px; background: #000c; color: #fff; }
  .pt.hurt { color: var(--bad); }
  .badge { position: absolute; z-index: 2; font-size: 10px; font-weight: 700; border-radius: 6px; padding: 0 4px; background: #000c; }
  .badge.counters { left: 2px; bottom: 2px; color: var(--good); }
  .badge.flag { right: 2px; top: 2px; color: var(--warn); }
</style>

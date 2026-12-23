<script lang="ts">
  import { getInspector } from './inspection';
  import type { CardDef } from '../engine';
  import { costText } from './describe';
  import { images, tokenKey } from './images';

  interface Props {
    def: CardDef;
    tapped?: boolean;
    sick?: boolean;
    counters?: number;
    /** Shield counters. */
    shield?: number;
    damage?: number;
    power?: number;
    /** It is a creature now although its card isn't (Sarkhan, Atarka Monument until end of turn). */
    creature?: boolean;
    toughness?: number;
    selected?: boolean;
    attacking?: boolean;
    battlefield?: boolean;
    fullCard?: boolean;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    showImages?: boolean;
    /** How many identical tokens this tile stands for. */
    count?: number;
    /** A short label such as the player an attacker is going for. */
    note?: string;
    /** A commander: shows a crown. */
    commander?: boolean;
    onclick?: () => void;
  }
  let { def, tapped = false, sick = false, counters = 0, shield = 0, damage = 0, power, toughness, creature, selected = false, attacking = false, battlefield = false, fullCard = false, size = 'md', showImages = true, count = 1, note = '', commander = false, onclick }: Props = $props();
  const inspect = getInspector();
  const isC = $derived(creature ?? def.type === 'creature');
  // Power/toughness above or below the printed card shows in green or red.
  const pt = $derived.by(() => {
    if (!isC) return '';
    if (def.type !== 'creature') return 'up';
    const p = power ?? def.power;
    const t = toughness ?? def.toughness;
    if (p > def.power || t > def.toughness) return p < def.power || t < def.toughness ? 'mixed' : 'up';
    if (p < def.power || t < def.toughness) return 'down';
    return '';
  });

  let src = $state<string | null>(null);
  $effect(() => {
    src = null;
    const id =
      def.scryfallId ??
      (def.id.startsWith('token:')
        ? tokenKey({ name: def.name, creature: def.type === 'creature', power: def.power, toughness: def.toughness, colors: def.colors })
        : undefined);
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
  class:battlefield
  class:fullCard
  class:tapped
  class:sick
  class:selected
  class:attacking
  class:stacked={count > 1}
  data-color={color}
  data-kind={def.type}
  style:--land-color={def.type === 'land' ? `var(--${def.mana?.colors[0] ?? 'gold'}, var(--gold))` : undefined}
  data-name={def.name}
  onpointerenter={() => inspect(def)}
  onfocus={() => inspect(def)}
  {onclick}
  aria-label={def.name}
>
  {#if src}
    <img {src} alt={def.name} draggable="false" />
  {/if}
  {#if (battlefield && !fullCard) || !src}
    <span class="name">{def.name}</span>
    {#if !battlefield && def.type !== 'land'}<span class="cost">{costText(def.cost)}</span>{/if}
    {#if !battlefield}<span class="type">{def.type}</span>{/if}
  {/if}
  {#if isC}
    <span class="pt {pt}" class:hurt={damage > 0}>{power ?? def.power}/{(toughness ?? def.toughness) - damage}</span>
  {/if}
  {#if counters > 0}<span class="badge counters">+{counters}</span>{/if}
  {#if shield > 0}<span class="badge shield" title="Shield counters">🛡{shield > 1 ? shield : ''}</span>{/if}
  {#if count > 1}<span class="badge count">×{count}</span>{/if}
  {#if commander}<span class="crown" title="Commander" aria-label="Commander">👑</span>{/if}
  {#if note}<span class="note">{note}</span>{/if}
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
  .badge.shield { left: 2px; top: 2px; color: #9fd0ff; }
  .badge.count { left: 2px; top: 2px; color: #1b1405; background: var(--gold); }
  .tile.stacked { box-shadow: 3px 3px 0 -1px var(--line), 6px 6px 0 -2px var(--line); margin-right: 6px; }
  .note { position: absolute; left: 0; right: 0; bottom: 0; z-index: 3; font-size: 8px; font-weight: 700; line-height: 1.2; text-align: center; padding: 1px 2px; color: #fff; background: #b34a38e6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .badge.flag { right: 2px; top: 2px; color: var(--warn); }
  .pt.up:not(.hurt) { color: #7fe08f; }
  .pt.down:not(.hurt) { color: #ff8a7a; }
  .pt.mixed:not(.hurt) { color: #ffd479; }
  .crown { position: absolute; top: 2px; right: 2px; padding: 1px 2px; border-radius: 6px; background: #000b; font-size: 11px; line-height: 1; filter: drop-shadow(0 1px 2px #000); pointer-events: none; z-index: 2; }
  .tile.xs .crown { font-size: 8px; top: 1px; right: 1px; padding: 0 1px; }
  .tile.lg .crown { font-size: 20px; top: 6px; right: 6px; }
  /* Crop the cached small printing locally so offline games use the same artwork. */
  .tile.battlefield {
    width: var(--piece, 68px); height: calc(var(--piece, 68px) * .82);
    padding: 0; border-radius: 7px; background: radial-gradient(ellipse at top, #334156, #101622);
    box-shadow: 0 3px 5px #0008;
  }
  .battlefield img { inset: auto; left: -8%; top: -25%; width: 116%; height: auto; border-radius: 0; }
  .battlefield .name {
    padding: 2px 3px; width: 100%; font-size: clamp(9px, calc(var(--piece, 68px) * .14), 12px);
    color: #fff9e8; text-shadow: 0 1px 2px #000; background: linear-gradient(#070910ed, #07091091);
    -webkit-line-clamp: 2; line-clamp: 2;
  }
  .battlefield[data-color='land'] {
    border-color: var(--land-color);
    background: linear-gradient(145deg, color-mix(in srgb, var(--land-color) 48%, #111a22), #09131e);
  }
  .battlefield.stacked { box-shadow: 3px 2px #495060, 5px 4px #101420, 6px 5px #a79978; }
  .battlefield .badge.count { top: auto; bottom: 2px; }
  .battlefield .badge.counters { font-size: 9px; padding: 0 2px; }
  .battlefield.stacked .counters { bottom: 16px; }
  .battlefield .pt { font-size: 11px; padding: 0 3px; background: #0a0d14ee; }
  .battlefield:has(.note) .pt { bottom: 12px; }
  .battlefield.selected { border-color: var(--gold); box-shadow: inset 0 0 6px var(--gold); }
  .battlefield.attacking { border-color: var(--bad); }
  .battlefield.tapped { transform: rotate(12deg) scale(.85); filter: brightness(.72) saturate(.45); }
  .battlefield.tapped::after {
    content: "↷"; position: absolute; right: 1px; bottom: 1px; color: #fff; padding: 0 3px;
    border-radius: 6px; background: #000d; font-size: 12px;
  }
  .battlefield.tapped:has(.pt)::after { display: none; }
  /* Use the complete printing at the same 5:7 ratio as the hand. */
  .tile.fullCard {
    --fit-width: calc((100cqw - var(--reserved)) / var(--tiles));
    --fit-height: calc((100cqh - 8px - var(--att, 0) * 9px) * 5 / 7);
    width: clamp(29px, min(var(--fit-height), max(42px, var(--fit-width))), 76px);
    height: auto; aspect-ratio: 5 / 7; border-radius: 5px; border-width: 1px;
  }
  .fullCard img { inset: 0; width: 100%; height: 100%; object-fit: contain; border-radius: 4px; }
  .tile.fullCard .name { padding: 2px 1px; overflow-wrap: anywhere; font-size: clamp(7px, 12cqh, 9px); -webkit-line-clamp: 3; line-clamp: 3; }
  .tile.fullCard .pt { font-size: clamp(9px, 15cqh, 11px); padding: 0 2px; right: 1px; bottom: 1px; }
  .fullCard:has(.note) .pt { bottom: 12px; }
  .fullCard.stacked .pt { bottom: 14px; }
  .fullCard.tapped { transform: rotate(10deg) scale(.94); filter: saturate(.65); opacity: .9; }
  .fullCard.tapped::after { padding: 0 2px; font-size: 11px; }
  .fullCard .badge.count { padding: 0 2px; font-size: 9px; }
</style>

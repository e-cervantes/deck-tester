<script lang="ts">
  import { getInspector } from './inspection';
  import { counterKind, type CardDef } from '../engine';
  import { costText } from './describe';
  import { images, tokenKey } from './images';

  interface Props {
    def: CardDef;
    tapped?: boolean;
    sick?: boolean;
    counters?: number;
    /** -1/-1 counters. */
    minus?: number;
    charge?: number;
    loyalty?: number;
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
  let { def, tapped = false, sick = false, counters = 0, minus = 0, charge, loyalty, shield = 0, damage = 0, power, toughness, creature, selected = false, attacking = false, battlefield = false, fullCard = false, size = 'md', showImages = true, count = 1, note = '', commander = false, onclick }: Props = $props();
  const inspect = getInspector();
  const isC = $derived(creature ?? def.type === 'creature');
  const mobileField = $derived(fullCard && battlefield);
  const progress = $derived(def.station ? `${charge ?? 0}/${def.station.at}` : charge);
  const kind = $derived(mobileField && !def.station && charge !== undefined ? counterKind(def) : undefined);
  const description = $derived(mobileField ? [
    commander && 'Commander', tapped && 'Tapped', count > 1 && `${count} copies`,
    isC && `${power ?? def.power}/${(toughness ?? def.toughness) - damage}`,
    counters && `+${counters} counters`, minus && `${minus} -1/-1 counters`, shield && `${shield} shield counters`,
    loyalty !== undefined && `${loyalty} loyalty`,
    progress !== undefined && (kind ? `${progress} ${kind} ${charge === 1 ? 'counter' : 'counters'}` : `${def.station ? 'Station' : 'Counters'} ${progress}`), note,
  ].filter(Boolean).join(', ') : undefined);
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
    const cs = (['W', 'U', 'B', 'R', 'G'] as const).filter((c) => (def.cost[c] ?? 0) > 0 || !!def.cost.hybrid?.some((h) => h.includes(c)));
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
  aria-label={description ? `${def.name}, ${description}` : def.name}
>
  {#if src}
    <img {src} alt={def.name} draggable="false" />
  {/if}
  {#if mobileField}
    <span class="markers">
      {#if commander}<span class="leader" title="Commander">
        <svg viewBox="0 0 16 14" aria-hidden="true"><path d="M1 3l4 3 3-5 3 5 4-3-2 8H3ZM3 12h10v1H3Z"/></svg>
      </span>{/if}
      {#if count > 1}<span class="count copies">×{count}</span>{/if}
      {#if shield > 0}<span class="guard" title="Shield counters">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1 2 3v5q0 4 6 7 6-3 6-7V3Z"/></svg>{shield}
      </span>{/if}
      {#if def.flagged}<span title={def.flagged}>⚠</span>{/if}
      {#if tapped}
        <span class="tap-mark" title="Tapped">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 11V8a5 5 0 0 1 10 0v4m-3-3 3 3 3-3"/></svg>
        </span>
      {/if}
    </span>
    {#if !src}<span class="name">{def.name}</span>{/if}
    <span class="readout">
      {#if loyalty !== undefined}<span class="loyalty" data-testid="loyalty">◆ {loyalty}</span>{/if}
      {#if progress !== undefined}<span class="charge" data-testid="charge">{kind ? `${progress} ${kind}` : progress}</span>{/if}
      {#if counters > 0}<span class="bonus">+{counters}</span>{/if}
      {#if minus > 0}<span class="bonus minus" title="-1/-1 counters">−{minus}</span>{/if}
      {#if isC}<span class="pt {pt}" class:hurt={damage > 0}>{power ?? def.power}/{(toughness ?? def.toughness) - damage}</span>{/if}
    </span>
    {#if note}<span class="note">{note}</span>{/if}
  {:else}
    {#if (battlefield && !fullCard) || !src}
      <span class="name">{def.name}</span>
      {#if !battlefield && def.type !== 'land'}<span class="cost">{costText(def.cost)}</span>{/if}
      {#if !battlefield}<span class="type">{def.type}</span>{/if}
    {/if}
    {#if isC}
      <span class="pt {pt}" class:hurt={damage > 0}>{power ?? def.power}/{(toughness ?? def.toughness) - damage}</span>
    {/if}
    {#if counters > 0}<span class="badge counters">+{counters}</span>{:else if minus > 0}<span class="badge counters minus" title="-1/-1 counters">−{minus}</span>{/if}
    {#if shield > 0}<span class="badge shield" title="Shield counters">🛡{shield > 1 ? shield : ''}</span>{/if}
    {#if count > 1}<span class="badge count">×{count}</span>{/if}
    {#if commander}<span class="crown" title="Commander" aria-label="Commander">👑</span>{/if}
    {#if note}<span class="note">{note}</span>{/if}
    {#if def.flagged}<span class="badge flag" title={def.flagged}>⚠</span>{/if}
  {/if}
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
  .badge.counters.minus, .bonus.minus { color: var(--bad, #ff8a80); }
  /* Small cards are too narrow for both side by side: the counters go above the power and toughness. */
  .tile.sm:not(.battlefield):has(.pt) .badge.counters { bottom: 19px; }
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
  /* Keep mobile status in flow. A narrow card can wrap counters above its stats. */
  .tile.fullCard.battlefield {
    container-type: inline-size; justify-content: flex-start; isolation: isolate;
    font-variant-numeric: tabular-nums; line-height: 1; background-color: #0a1524;
  }
  .fullCard.battlefield .name {
    min-height: 0; flex-shrink: 1; padding: 1px 2px; font-size: clamp(7px, 18cqw, 10px);
    background: linear-gradient(#08101eba, #08101e45); text-wrap: balance;
  }
  .fullCard.battlefield .markers, .fullCard.battlefield .readout {
    display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 1px; width: 100%;
    position: relative; z-index: 2; pointer-events: none; font-weight: 800;
    font-size: clamp(8px, 21cqw, 10px);
  }
  .fullCard .readout { margin-top: auto; justify-content: flex-end; }
  .markers > span, .tile.fullCard .readout > span {
    position: static; background: #07101df5; border-radius: 4px; padding: 2px;
    white-space: nowrap; letter-spacing: -.25px; box-shadow: inset 0 0 0 1px #ffffff30;
  }
  .tile.fullCard .readout .pt { font-size: clamp(8px, 25cqw, 12px); }
  .markers svg { display: block; width: 1.2em; height: 1.2em; fill: currentColor; }
  .readout .loyalty { color: #e2d2ff; background: #251939; white-space: nowrap; }
  .readout .charge { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .markers .leader, .readout .charge { color: #ffdd89; }
  .markers .copies { color: #211907; background: #f4d28e; }
  .markers .guard { display: flex; align-items: center; color: #abe4ff; }
  .markers .tap-mark { margin-left: auto; color: #ffdea3; background: #26190af5; }
  .tap-mark svg { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 2.3; }
  .tile.fullCard .readout .bonus { color: #a3f6cc; background: #07392e; margin-right: auto; }
  .tile.fullCard .readout .bonus.minus { color: #ffb3a8; background: #4a1512; }
  .tile.fullCard .note { position: relative; flex: none; width: 100%; padding: 1px; }
  .tile.fullCard.tapped { transform: rotate(8deg) scale(.94); opacity: 1; filter: none; }
  .fullCard.tapped img { filter: brightness(.76) saturate(.68); }
  .tile.fullCard.tapped::after { content: none; }
  .tile.fullCard.stacked { box-shadow: 2px 2px #38465d, 3px 3px #a9956b, 5px 4px #101827; }
  .tile.fullCard.selected { border-color: var(--gold); box-shadow: 0 0 0 1px var(--gold), 0 0 8px #ffcb65a8; }
  .tile.fullCard.attacking { border-color: #ff9274; box-shadow: 0 0 0 1px #b33927, 0 0 7px #ea674a7a; }
</style>

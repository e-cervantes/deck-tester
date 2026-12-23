<script lang="ts">
  // On short screens the three rows share the same viewport. Follow both taps and swipes.
  let { counts, prefix }: { counts: number[]; prefix: string } = $props();
  const lanes = [
    { key: 'crit', label: 'Creatures and planeswalkers', icon: 'M3 3l4 1 12 12-3 3L4 7ZM13 20l7-7M18 18l4 4M4 20l6-6M3 14l7 7M14 9l5-5 3-1-1 3-5 5' },
    { key: 'support', label: 'Artifacts and enchantments', icon: 'M12 2 3 9l9 13 9-13ZM3 9h18M12 2 8 9l4 13 4-13Z' },
    { key: 'lands', label: 'Lands', icon: 'M2 20 10 5l5 9 3-5 5 11ZM7 11l3 2 3-2' },
  ];
  let nav: HTMLElement;
  let active = $state('');
  const rows = () => nav.closest('.half')!.querySelector<HTMLElement>('.rows')!;
  function jump(key: string) {
    const viewport = rows();
    const row = viewport.querySelector<HTMLElement>('.' + key)!;
    viewport.scrollTop += row.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
  }
  $effect(() => {
    const viewport = rows();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio > .5) active = (entry.target as HTMLElement).dataset.lane!;
      }
    }, { root: viewport, threshold: .5 });
    for (const [i, lane] of lanes.entries()) {
      if (counts[i]) observer.observe(viewport.querySelector('.' + lane.key)!);
    }
    return () => observer.disconnect();
  });
</script>

<div class="switcher" bind:this={nav} role="group" aria-label="Battlefield rows">
  {#each lanes as lane, i}
    {#if counts[i]}
      <button aria-label={`Show ${lane.label} (${counts[i]})`} aria-pressed={active === lane.key}
        data-testid={`${prefix}-jump-${lane.key}`} onclick={() => jump(lane.key)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={lane.icon} /></svg>
        {counts[i]}
      </button>
    {/if}
  {/each}
</div>

<style>
  .switcher { display: flex; align-items: center; gap: 3px; }
  button {
    display: grid; place-items: center; gap: 2px; padding: 4px 0; width: 36px;
    font-size: 11px; line-height: 1; font-weight: 750;
    border: 1px solid #ad966056; background: #0b1421e6; color: #cedae5;
  }
  svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
  button[aria-pressed="true"] {
    color: #ffe4a6; border-color: #eac27e; background: linear-gradient(#594224, #191c26);
    box-shadow: inset 0 0 6px #fabe5726, 0 0 8px #edb76130;
  }
</style>

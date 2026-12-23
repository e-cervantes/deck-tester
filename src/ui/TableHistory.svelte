<script lang="ts">
  let { log, names }: { log: string[]; names: string[] } = $props();

  // Match the existing log sheet's history window. Keep new entries at the top.
  const entries = $derived(log.slice(-80).reverse().map((line) => {
    const match = /^T(\d+) P(\d+): (.*)$/s.exec(line);
    return {
      turn: match?.[1],
      player: names[Number(match?.[2])],
      text: (match?.[3] ?? line).replace(/\bP(\d+)\b/g, (label, id) => names[Number(id)] ?? label),
    };
  }));
</script>

<section aria-label="Game history" data-testid="history">
  <h2 class="display">Game history</h2>
  <div class="timeline">
    {#each entries as entry, i}
      {#if !i || entry.turn !== entries[i - 1]?.turn}
        <div class="turn">Turn {entry.turn} · {entry.player}</div>
      {/if}
      <div class="event">{entry.text}</div>
    {:else}
      <p class="dim">Waiting for the first play.</p>
    {/each}
  </div>
</section>

<style>
  section { display: flex; flex-direction: column; min-height: 0; border-top: 1px solid var(--line); }
  h2 { font-size: 17px; padding: 16px 16px 10px; }
  .timeline { overflow: auto; padding: 0 16px 16px; font-size: 13px; scrollbar-width: thin; overflow-wrap: anywhere; }
  .turn { padding: 12px 0 6px; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--gold); }
  .event { color: #c3cad9; padding: 6px 0 6px 12px; line-height: 1.45; border-left: 2px solid var(--line); }
  .event:nth-child(2) { border-color: var(--gold); color: var(--text); background: linear-gradient(90deg,#e8c36a10,transparent); }
</style>

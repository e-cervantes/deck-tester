<script lang="ts">
  import { windowKeys, windows, type PriorityWindow } from './priority';
  let { stops, change }: { stops: PriorityWindow[]; change: (next: PriorityWindow[]) => void } = $props();
</script>

<details class="stops">
  <summary>Priority stops <span>{stops.length ? `${stops.length} on` : 'Default'}</span></summary>
  <p>Pause on any player’s turn when you can cast a spell or activate an ability. Off keeps the usual automatic passes.</p>
  {#each windowKeys as key}
    {const enabled = $derived(stops.includes(key))}
    <button aria-pressed={enabled} data-testid={`stop-${key}`} aria-label={windows[key].label}
      onclick={() => change(enabled ? stops.filter(w => w !== key) : [...stops, key])}>
      <span>{windows[key].label}<small>{windows[key].help}</small></span>
      <i aria-hidden="true"></i>
    </button>
  {/each}
  {#if stops.length}<button class="reset" onclick={() => change([])}>Restore default stops</button>{/if}
</details>

<style>
  .stops { flex: none; border: 1px solid var(--line); border-radius: 12px; background: var(--panel2); }
  summary { padding: 12px 14px; min-height: 44px; cursor: pointer; }
  summary span { float: right; color: var(--gold); font-size: 14px; font-weight: 700; }
  p, small { font-size: 13px; line-height: 1.4; color: #bdccde; }
  p { margin: 0 14px 10px; }
  button { width: 100%; display: flex; align-items: center; justify-content: space-between; text-align: left; gap: 10px; border: none; border-top: 1px solid var(--line); border-radius: 0; background: transparent; padding: 10px 14px; font-size: 15px; }
  small { display: block; margin-top: 2px; }
  i { flex: none; width: 40px; padding: 3px; border-radius: 20px; background: #101827; border: 1px solid #72829a; }
  i::after { content: ''; display: block; height: 16px; width: 16px; border-radius: 50%; background: #aabed4; }
  [aria-pressed=true] i { background: #16596e; border-color: #8deafa; }
  [aria-pressed=true] i::after { margin-left: auto; background: #adf6ff; }
  .reset { color: var(--gold); justify-content: center; }
</style>

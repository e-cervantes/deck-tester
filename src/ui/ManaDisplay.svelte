<script lang="ts">
  import type { Action, GameState, Player } from '../engine';
  import { manaAvailable, poolOf, poolTagged } from '../engine';
  import { limitWords, tapLong, tapShort } from './describe';

  let { gs, player, prefix, details = false, actions = [], onTap, onOpen }: {
    gs: GameState;
    player: Player;
    prefix: string;
    details?: boolean;
    actions?: Action[];
    onTap?: (action: Action) => void;
    onOpen?: () => void;
  } = $props();

  const colors = ['W', 'U', 'B', 'R', 'G', 'C'] as const;
  const labels = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless' };
  const ready = $derived(manaAvailable(gs, player.id));
  const tagged = $derived(poolTagged(gs, player));
  const limited = $derived(tagged.filter(t => t.only));
  const pool = $derived.by(() => {
    const all = { ...poolOf(gs, player) };
    for (const t of tagged) if (!t.only) all[t.color] = (all[t.color] ?? 0) + 1;
    return all;
  });
  const floating = $derived(colors.reduce((n, c) => n + (pool[c] ?? 0), 0) + limited.length);
  const available = $derived(colors.filter(c => ready.colors[c]));
</script>

{#snippet gem(c: typeof colors[number])}
  <span class="gem" title={labels[c]} style:--tint={`var(--${c}, #bec9db)`}>{c === 'C' ? '◇' : c}</span>
{/snippet}

{#if !details}
  <button class="meter" data-testid={`${prefix}-mana`} aria-label={`Mana · ${ready.total} available · ${floating} pooled`}
    aria-haspopup="dialog" onclick={onOpen}>
    <span class="ready">
      <svg viewBox="0 0 16 20" width="11" height="14" aria-hidden="true">
        <path fill="#ffe2a1" d="M8 0 15 8 8 20 1 8Z"/><path fill="#b47230" d="M8 0 15 8 8 20 8 9Z"/>
        <path fill="white" d="M8 0 8 9 1 8Z"/>
      </svg>
      {ready.total}
      {#if available.length}
        <span class="cluster">{#each available as c}{@render gem(c)}{/each}</span>
      {/if}
    </span>
    {#if floating}<span class="pool" data-testid={`${prefix}-pool`}>Pool {floating}</span>{/if}
  </button>
{:else}
  <div class="summary">
    <section>
      <span>Available</span><strong data-testid="available-total">{ready.total}</strong>
      <div class="options">
        {#each available as c}<span>{@render gem(c)} {ready.colors[c]}</span>{/each}
      </div>
    </section>
    <section>
      <span>In pool</span><strong data-testid="pool-total">{floating}</strong>
      <div class="options">
        {#each colors as c}{#if pool[c]}<span>{@render gem(c)} {pool[c]}</span>{/if}{/each}
        {#each limited as t}<span data-testid="pool-limited">{@render gem(t.color)} {limitWords(t.only)} only</span>{/each}
      </div>
    </section>
  </div>
  <div class="small dim">A source that offers several colors counts once toward the available total. Pooled mana is spent first.</div>
  {#if actions.some(a => a.type === 'ChannelMana')}
    <h4 class="display">Channel</h4>
    <div class="source" data-testid="channel-mana">
      <div class="grow">Until end of turn, pay 1 life for {@render gem('C')} as often as you like <small>(life {player.life})</small></div>
      {#each actions as a}
        {#if a.type === 'ChannelMana'}<button onclick={() => onTap?.(a)} aria-label={`Pay ${a.n} life for ${a.n} colorless mana`}>Pay {a.n} life</button>{/if}
      {/each}
    </div>
  {/if}
  {#if ready.total}
    <h4 class="display">Untapped sources</h4>
    {#each player.battlefield.filter(id => ready.byId[id]) as id (id)}
      {const source = $derived(gs.objects[id]!)}
      <div class="source">
        <div class="grow">{source.def.name} <b>×{ready.byId[id]}</b>
          {#if source.def.mana?.sacrifice}<small> Sacrificed when tapped</small>{/if}
          {#if source.def.mana?.pain}<small> Colored mana costs life</small>{/if}
        </div>
        {#each actions as a}
          {#if a.type === 'TapMana' && a.id === id}
            <button onclick={() => onTap?.(a)} aria-label={a.pay !== undefined || a.limited ? `${source.def.name}: ${tapLong(gs, a)}` : `Tap ${source.def.name} for ${labels[a.color]}${a.color2 ? ` and ${labels[a.color2]}` : ''}`}>
              Tap {#if a.pay !== undefined || a.limited}{tapShort(gs, a)}{:else}{@render gem(a.color)}{#if a.color2}{@render gem(a.color2)}{/if}{/if}</button>
          {/if}
        {/each}
      </div>
    {/each}
  {/if}
{/if}

<style>
  .meter {
    width: 100%; padding: 1px; min-height: 34px; border-radius: 10px; border: 1px solid #d3ae6885;
    box-shadow: inset 0 1px #ffffff15, 0 2px 4px #0006; background: linear-gradient(#26354a, #080f19);
    display: grid; align-content: center; font-weight: 700; font-size: 14px; line-height: 1.1;
  }
  .ready, .options, .options span, .source button, .cluster { display: flex; align-items: center; justify-content: center; gap: 3px; }
  .ready { flex-wrap: wrap; }
  .cluster { gap: 0; }
  .gem {
    display: inline-grid; place-items: center; color: white; font-weight: 800; border-radius: 50%; width: 21px; height: 21px;
    background: radial-gradient(circle at 34% 20%, #ffffff80, transparent 42%), color-mix(in srgb, var(--tint) 60%, #090b10);
    border: 1px solid var(--tint); font-size: 12px; text-shadow: 0 1px 2px black;
  }
  .cluster .gem { width: 13px; height: 13px; font-size: 8px; }
  .cluster .gem + .gem { margin-left: -2px; }
  .pool { color: #9fe8ff; font-size: 10px; }
  .summary { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  section { padding: 12px; border-radius: 10px; text-align: center; background: #0b111e; }
  strong { display: block; font: bold 30px Georgia, serif; margin: 4px; color: var(--gold); }
  section + section strong { color: #9fe8ff; }
  .options { flex-wrap: wrap; gap: 8px; }
  h4 { color: var(--gold); margin: 8px 0 0; }
  .source { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; border-top: 1px solid var(--line); padding-top: 7px; }
  .source .grow { min-width: 120px; overflow-wrap: anywhere; }
  .source b { color: var(--gold); }
  .source button { padding-inline: 9px; }
  small { display: block; color: #ffc485; }
  @media (orientation: landscape) and (max-height: 520px) {
    .meter { min-height: 26px; }
    .cluster:has(.gem:nth-child(4)) { display: none; }
  }
</style>
